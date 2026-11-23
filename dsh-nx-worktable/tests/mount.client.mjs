/**
 * Mount the browser half in jsdom with the real React and drive it like a user.
 *
 * This is a build-time check, not part of `npm test`: it needs React,
 * react-dom and jsdom. Point it at any install that has them:
 *
 *   node tests/mount.client.mjs --modules <node_modules with react, react-dom and jsdom>
 *
 * It covers what static rendering cannot: dialogs that exist only after a
 * click, the removal confirmation's focus and in-dialog error, the add flow, the
 * docked-layout action, and starting a workbench conversation through to its
 * one-time claim.
 */

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(import.meta.url)

const args = process.argv.slice(2)
const modulesIndex = args.findIndex(arg => arg === '--modules')
const modulesRoot = modulesIndex >= 0 ? args[modulesIndex + 1] : undefined

/** A package may live at the root or inside a pnpm store. */
function candidates(root) {
  const list = [root]
  try {
    const { readdirSync } = require('node:fs')
    for (const entry of readdirSync(path.join(root, '.pnpm'))) {
      if (/^(react|react-dom|jsdom)@/u.test(entry)) list.push(path.join(root, '.pnpm', entry, 'node_modules'))
    }
  } catch {}
  return list
}

function requireFromModules(name) {
  for (const base of candidates(modulesRoot)) {
    try {
      return createRequire(path.join(base, 'noop.js'))(name)
    } catch {}
  }
  throw new Error(`cannot resolve ${name}`)
}

let jsdom
try {
  jsdom = requireFromModules('jsdom')
} catch (error) {
  console.log(`mount.client: skipped (pass --modules <node_modules with react, react-dom and jsdom>): ${error.message}`)
  process.exit(0)
}

/*
 * React decides at module load whether it is in a browser (`canUseDOM`), and
 * that decision gates its `onChange` synthesis: loaded before a `document`
 * exists, a controlled input reports `onInput` but never `onChange`, which is
 * what a component listens to. So the DOM comes first and React is required
 * afterwards — see the load below the globals.
 */
let React
let ReactDomClient
let act
function loadReact() {
  try {
    React = requireFromModules('react')
    ReactDomClient = requireFromModules('react-dom/client')
    act = React.act
  } catch (error) {
    console.log(`mount.client: skipped (pass --modules <node_modules with react, react-dom and jsdom>): ${error.message}`)
    process.exit(0)
  }
}

/* ------------------------------------------------------------------ */
/* A DOM.                                                              */
/* ------------------------------------------------------------------ */

const dom = new jsdom.JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://127.0.0.1:3080/',
  pretendToBeVisual: true,
})
const { window: win } = dom
globalThis.window = win
globalThis.document = win.document
globalThis.HTMLElement = win.HTMLElement
globalThis.Element = win.Element
globalThis.Node = win.Node
globalThis.Event = win.Event
globalThis.MouseEvent = win.MouseEvent
globalThis.KeyboardEvent = win.KeyboardEvent
globalThis.getComputedStyle = win.getComputedStyle.bind(win)
globalThis.requestAnimationFrame = win.requestAnimationFrame.bind(win)
globalThis.cancelAnimationFrame = win.cancelAnimationFrame.bind(win)
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true })
win.IS_REACT_ACT_ENVIRONMENT = true
globalThis.IS_REACT_ACT_ENVIRONMENT = true

// Only now is React loaded, so its browser detection sees a document.
loadReact()

/* jsdom has no layout: give offsetParent a value so the focus filter keeps buttons. */
Object.defineProperty(win.HTMLElement.prototype, 'offsetParent', {
  get() { return this.isConnected ? this.parentElement : null },
  configurable: true,
})

/* ------------------------------------------------------------------ */
/* Seed the Host document and load the module.                         */
/* ------------------------------------------------------------------ */

const now = Date.now()
const WS = 'demo.workbench'

function stateWith(patch = {}) {
  return {
    version: 1,
    added: [],
    pinned: [],
    favorites: [],
    active: null,
    sessionBindings: {},
    recentSessions: {},
    notes: {},
    hiddenWorkspaces: {},
    ...patch,
  }
}

let served = stateWith({ added: [WS], active: WS, sessionBindings: { 'sess-bound-1': WS }, recentSessions: { [WS]: 'sess-bound-1' } })

const SESSIONS = {
  ids: ['sess-bound-1'],
  byId: { 'sess-bound-1': { id: 'sess-bound-1', displayTitle: '规划会', updatedAt: now } },
  phase: 'ready',
  projectionsBySession: {},
}
const WORKSPACES = { items: [], archivedSessionIds: [], pinnedSessionIds: [], state: 'idle', phase: 'ready', error: null }

const requests = []
let servedCatalog = {
  title: '工作台目录',
  description: '',
  manager: true,
  bundlesAvailable: true,
  entries: [{
    name: 'demo.workbench', title: '演示工作台', description: '做演示', version: '1.2.0',
    webNative: true, source: 'local', installable: true, installed: false,
  }],
}
let installAnswer = {
  ok: true,
  result: { name: 'demo.workbench', change: { application: 'applied', stage: 'install', changed: true, target: 'demo.workbench' } },
}

let createAnswer = { status: 200, body: input => ({ ok: true, result: { dir: input.targetDir, files: ['client.js'], name: input.name } }) }
let checkAnswer = { ok: true, result: { dir: '/tmp/chosen-dir', name: 'my-workbench', ok: true, findings: [] } }
let installFromDirAnswer = { ok: true, result: { dir: '/tmp/made', change: { application: 'applied', stage: 'install', changed: true, target: '/tmp/made' } } }

const APPLIED = { ok: true, result: { name: 'demo.workbench', change: { application: 'applied', stage: 'install', changed: true, target: 'demo.workbench' } } }
let responder = () => ({ status: 200, body: { ok: true, state: served } })
win.fetch = async (url, init = {}) => {
  const pathname = new win.URL(url, 'http://127.0.0.1:3080/').pathname.replace('/_nx-worktable/api', '')
  requests.push({ pathname, init })
  // The catalog and the market have their own answers; everything else is the
  // workbench document.
  if (pathname === '/catalog') {
    return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, catalog: servedCatalog }) }
  }
  if (pathname === '/docs/authoring') {
    return { ok: true, status: 200, text: async () => '# Authoring a workbench\n\nUse ctx.workbenches.' }
  }
  if (pathname === '/author/create') {
    const body = JSON.parse(init.body)
    const answer = createAnswer
    return { ok: true, status: answer.status, text: async () => JSON.stringify(answer.body(body)) }
  }
  if (pathname === '/author/check') {
    return { ok: true, status: 200, text: async () => JSON.stringify(checkAnswer) }
  }
  if (pathname === '/author/install') {
    return { ok: true, status: 200, text: async () => JSON.stringify(installFromDirAnswer) }
  }
  if (pathname === '/market/install' || pathname === '/market/remove') {
    const body = pathname === '/market/install'
      ? installAnswer
      : { ok: true, result: { name: 'demo.workbench', change: { application: 'applied', stage: 'remove', changed: true, target: 'demo.workbench' } } }
    return { ok: true, status: 200, text: async () => JSON.stringify(body) }
  }
  const { status = 200, body = {} } = responder(pathname, init) ?? {}
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) }
}
globalThis.fetch = win.fetch

const opened = []
const dockOpened = []
const pageOpened = []
let pickResult = 'ok'

const source = readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'client.js'), 'utf8')
const dictionaries = {}
const provided = {}
const registrations = []
const effects = []

win.__ModuleLoader__ = { load: entry => { win.__moduleLoaded = entry } }
new Function(source)()
const registration = win.__moduleLoaded
if (registration === undefined) throw new Error('client.js did not register a module')
const moduleExports = registration.factory(name => {
  if (name === 'react') return React
  if (name === 'react-dom') return modules.reactDom
  throw new Error(`unexpected require: ${name}`)
})

await act(async () => {
  moduleExports.apply({
    effect(factory) {
      const dispose = factory()
      effects.push(dispose)
      return dispose
    },
    locale: {
      register(namespace, values) { dictionaries[namespace] = values; return () => {} },
      bind: namespace => key => (dictionaries[namespace]?.zh ?? {})[key] ?? key,
    },
    reflect: {
      provide(name, value) { provided[name] = value; return () => { delete provided[name] } },
    },
    slots: {
      inject(name, callback) {
        const dispose = callback()
        effects.push(typeof dispose === 'function' ? dispose : () => {})
        return () => {}
      },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
    inject(names, callback) {
      // Optional surfaces: run the callback with a scope that may read the named
      // services, exactly as Cordis does when they are present.
      const parent = this
      const scope = Object.create(parent)
      for (const name of names) Object.defineProperty(scope, name, { get: () => parent.get(name) })
      callback(scope)
      return () => {}
    },
    get(name) {
      if (name === 'uiWorkspace') {
        return {
          openSession(id) { opened.push(id) },
          connectWorkspace: async () => 'sess-new-1',
          pickDirectory: async () => {
            if (pickResult === 'fail') throw new Error('picker unavailable')
            return pickResult === 'cancel' ? null : (pickResult === 'dir' ? '/tmp/chosen-dir' : '/tmp/picked')
          },
        }
      }
      if (name === 'workspaces') return { create: async input => ({ workspaceId: 'ws-2', path: input.path }) }
      if (name === 'layout') return { selectPanel(id) { pageOpened.push(id) } }
      if (name === 'sidebarRight') return { openTab(kind) { dockOpened.push(kind) } }
      if (name === 'sidebarRightTabs') return { register: () => () => {} }
      return undefined
    },
  })
})

const service = provided.workbenches
await act(async () => { await service.load() })

// A plugin registers its business panel, as a real workbench plugin would.
/** Why the demo panel counts its own mounts: see section 8. */
let demoMounts = 0
const panelMounts = () => demoMounts

const disposeDemo = service.register(
  { id: WS, title: '演示工作台', description: '演示用' },
  ({ workbench, actions }) => {
    React.useEffect(() => { demoMounts += 1; return () => { demoMounts -= 1 } }, [])
    return React.createElement('div', null,
      React.createElement('span', { className: 'demo-id' }, `DEMO:${workbench.id}`),
      React.createElement('span', { className: 'demo-actions' },
        `sessions:${String(actions.sessions.length)}|note:${actions.note}|session:${String(actions.sessionId)}`),
    )
  },
)

/* ------------------------------------------------------------------ */
/* Mount the page.                                                     */
/* ------------------------------------------------------------------ */

const panel = registrations.find(entry => entry.options.name === 'main')
const container = win.document.getElementById('root')
const root = ReactDomClient.createRoot(container)
const injected = panel.options.inject()

function Page() {
  return React.createElement(panel.component, {
    ...injected,
    useSessions: selector => selector(SESSIONS),
    useWorkspaces: selector => selector(WORKSPACES),
  })
}

await act(async () => { root.render(React.createElement(Page)) })

/* ------------------------------------------------------------------ */
/* Helpers.                                                            */
/* ------------------------------------------------------------------ */

const failures = []
const passes = []
function expect(name, condition, detail) {
  if (condition) passes.push(name)
  else failures.push(`${name}: ${detail}`)
}

const text = () => win.document.body.textContent ?? ''
const dialog = () => win.document.querySelector('[role="dialog"]')
const buttonByText = (label, scope = win.document) => [...scope.querySelectorAll('button')]
  .find(element => (element.textContent ?? '').trim() === label)

async function flush() {
  await act(async () => { await new Promise(resolve => { setTimeout(resolve, 0) }) })
}

async function click(element) {
  if (element === undefined) throw new Error('nothing to click')
  await act(async () => {
    element.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }))
  })
  await flush()
}

async function press(key, target = win.document.activeElement ?? win.document.body, init = {}) {
  await act(async () => {
    target.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }))
  })
}

/* ------------------------------------------------------------------ */
/* 1. The registered panel is hosted, with its inputs.                 */
/* ------------------------------------------------------------------ */

expect('the business panel renders', text().includes('DEMO:demo.workbench'), text().slice(0, 120))
const actionsLine = win.document.querySelector('.demo-actions')?.textContent ?? ''
expect('the panel receives owned sessions', actionsLine.includes('sessions:1'), actionsLine)
expect('the page passes no session to the panel', actionsLine.includes('session:undefined'), actionsLine)
expect('the owned conversation is listed', text().includes('规划会'), 'conversation missing')

/* 2. The docked layout action reaches the right Sidebar. */
await click(buttonByText('在会话旁打开'))
expect('opening beside the conversation calls the right Sidebar', dockOpened.includes('nx-worktable.workbench'), JSON.stringify(dockOpened))

/* 3. Removal: names its target, keeps focus inside, and reports its failure there. */
await click(buttonByText('从侧栏移除'))
const removeDialog = dialog()
expect('the removal dialog names the workbench', (removeDialog?.textContent ?? '').includes('演示工作台'), 'target not named')
expect('focus moves into the dialog', removeDialog?.contains(win.document.activeElement) === true, `focus on ${String(win.document.activeElement?.tagName)}`)
expect('focus starts on Cancel', win.document.activeElement?.textContent === '取消', `focus on ${String(win.document.activeElement?.textContent)}`)

responder = () => ({ status: 500, body: { ok: false, error: { code: 'internal', message: 'boom' } } })
await click(buttonByText('从侧栏移除', removeDialog))
const inDialog = dialog()?.querySelector('[role="alert"]')
expect('a failed removal reports inside the dialog', inDialog !== null, 'no alert in the dialog')
expect('the failure is localized', (inDialog?.textContent ?? '').length > 0 && !(inDialog.textContent ?? '').includes('boom'), String(inDialog?.textContent))
expect('the dialog stays open for a retry', dialog() !== null, 'dialog closed')

await press('Escape', win.document.activeElement)
expect('Escape closes the dialog', dialog() === null, 'still open')
responder = () => ({ status: 200, body: { ok: true, state: served } })

/* 4. A cancelled folder picker is a notice, not an error. */
pickResult = 'cancel'
await click(buttonByText('新建会话'))
const status = win.document.querySelector('[role="status"]')
expect('a cancelled picker shows a status', status !== null, 'no status line')
expect('and not an error', win.document.querySelector('.nxw-error') === null, String(win.document.querySelector('.nxw-error')?.textContent))

/* 5. Starting a conversation claims it once, then opens it. */
pickResult = 'ok'
responder = pathname => pathname === '/sessions/bind'
  ? { status: 200, body: { ok: true, state: { ...served, sessionBindings: { ...served.sessionBindings, 'sess-new-1': WS } } } }
  : { status: 200, body: { ok: true, state: served } }
await click(buttonByText('新建会话'))
const claim = requests.filter(request => request.pathname === '/sessions/bind').at(-1)
expect('the new conversation is claimed for the workbench',
  claim !== undefined && JSON.parse(claim.init.body).workbenchId === WS,
  'no claim request')
expect('and opened', opened.includes('sess-new-1'), JSON.stringify(opened))

/* 6. Removing the workbench returns the page to the add list. */
served = stateWith({ added: [] })
responder = () => ({ status: 200, body: { ok: true, state: served } })
await act(async () => { await service.load() })
expect('no workbench added shows the add list', text().includes('尚未添加工作台'), text().slice(0, 120))

/* 6b. A throwing panel is isolated, explained, and recoverable. */
const disposeCrash = service.register(
  { id: 'crash.workbench', title: '崩溃工作台' },
  () => { throw new Error('boom from the panel') },
)
served = stateWith({ added: ['crash.workbench'], active: 'crash.workbench' })
await act(async () => { await service.load() })
expect('a throwing panel does not blank the page', text().includes('崩溃工作台'), text().slice(0, 120))
expect('the failure is explained in place', text().includes('没有渲染成功'), text().slice(0, 200))
expect('the reason is shown', text().includes('boom from the panel'), 'reason missing')
expect('a retry is offered', buttonByText('重试') !== undefined, 'no retry')
expect('the crash is recorded as a diagnostic',
  service.diagnostics.some(entry => entry.id === 'crash.workbench' && entry.stage === 'render'),
  JSON.stringify(service.diagnostics))
expect('the diagnostics banner appears', text().includes('个工作台有问题'), text().slice(0, 160))
disposeCrash()
served = stateWith({ added: [], active: null })
await act(async () => { await service.load() })

/* 6c. A refused registration is reported where the user can see it. */
try {
  service.register({ id: 'not a valid id', title: 'X' }, () => null)
} catch {}
await act(async () => { await new Promise(resolve => { setTimeout(resolve, 0) }) })
expect('a registered refusal lands in the banner',
  service.diagnostics.some(entry => entry.id === 'not a valid id' && entry.stage === 'register'),
  JSON.stringify(service.diagnostics))
service.clearDiagnostic('not a valid id')

/* 6d. The market installs, reports the outcome, and asks before running scripts. */
served = stateWith({ added: [WS], active: WS })
await act(async () => { await service.load() })
await click(buttonByText('市场'))
expect('the market view lists the catalog', text().includes('演示工作台'), text().slice(0, 200))

installAnswer = APPLIED
await click(buttonByText('安装'))
const installRequest = requests.filter(request => request.pathname === '/market/install').at(-1)
expect('install posts the entry name, never a spec',
  installRequest !== undefined && JSON.parse(installRequest.init.body).name === 'demo.workbench',
  String(installRequest?.init?.body))
expect('an applied install is reported as live', text().includes('已安装并启用'), text().slice(-200))

// A blocked install answers with the scripts it needs; the page must ask first.
installAnswer = {
  ok: true,
  result: { name: 'demo.workbench', change: { application: 'restart-required', stage: 'install', changed: false, target: 'demo.workbench', pendingBuilds: ['esbuild'] } },
}
await click(buttonByText('安装'))
expect('pending build scripts are surfaced for approval', text().includes('esbuild'), text().slice(-260))
expect('and approved by an explicit click', buttonByText('允许并继续') !== undefined, 'no approval control')
await click(buttonByText('允许并继续'))
const approved = requests.filter(request => request.pathname === '/market/install').at(-1)
expect('the approval is sent with the retry',
  approved !== undefined && JSON.stringify(JSON.parse(approved.init.body).approvedBuilds) === '["esbuild"]',
  String(approved?.init?.body))

// A restart-required change must not be called live.
installAnswer = { ok: true, result: { name: 'demo.workbench', change: { application: 'restart-required', stage: 'install', changed: true, target: 'demo.workbench' } } }
await click(buttonByText('安装'))
expect('restart-required is reported as needing a restart', text().includes('需要重启'), text().slice(-200))

/* 6e. Making a workbench: pick a directory, generate, then install it. */
await click(buttonByText('做一个工作台'))
expect('the authoring view shows the guide control', buttonByText('阅读开发规范') !== undefined || text().includes('做一个工作台'), text().slice(0, 160))

await click(buttonByText('阅读开发规范'))
expect('the guide loads from this bundle', text().includes('Authoring a workbench'), text().slice(0, 300))

const nameInput = win.document.querySelector('input[placeholder="my-workbench"]')
// React remembers each node's last value in a tracker and skips `onChange`
// when the node already reads that value. Writing the value first, then
// clearing the tracker, makes React see a change when the input event arrives —
// the same sequence testing-library uses.
const setInput = async (element, value) => {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value')?.set
    setter.call(element, value)
    element._valueTracker?.setValue('')
    element.dispatchEvent(new win.Event('input', { bubbles: true }))
  })
  await flush()
}
await setInput(nameInput, 'my-workbench')
const titleInputs = [...win.document.querySelectorAll('input')].filter(input => input !== nameInput)
await setInput(titleInputs[0], 'My workbench')

// Generating needs a chosen directory: the picker is the only way to get one.
// A failing picker and a cancelled one must not look the same.
pickResult = 'fail'
await click(buttonByText('选择保存位置…'))
expect('a failed picker is reported honestly', text().includes('picker unavailable'), text().slice(0, 300))

pickResult = 'cancel'
await click(buttonByText('选择保存位置…'))
expect('cancelling says nothing was created', text().includes('未选择位置'), text().slice(0, 300))

pickResult = 'dir'
await click(buttonByText('选择保存位置…'))
expect('the chosen directory is shown', text().includes('/tmp/chosen-dir'), text().slice(0, 400))

await click(buttonByText('生成包'))
const createRequest = requests.filter(request => request.pathname === '/author/create').at(-1)
expect('creation names the chosen directory',
  createRequest !== undefined && JSON.parse(createRequest.init.body).targetDir === '/tmp/chosen-dir',
  String(createRequest?.init?.body))
expect('creation reports where it wrote', text().includes('已生成到'), text().slice(0, 400))

await click(buttonByText('安装这个目录'))
const dirInstall = requests.filter(request => request.pathname === '/author/install').at(-1)
expect('the generated folder is installed through the manager',
  dirInstall !== undefined && JSON.parse(dirInstall.init.body).dir === '/tmp/chosen-dir',
  String(dirInstall?.init?.body))

/* 6f. The check reports findings the author can act on. */
checkAnswer = {
  ok: true,
  result: {
    dir: '/tmp/chosen-dir',
    name: 'my-workbench',
    ok: false,
    findings: [
      { level: 'error', code: 'undeclared-service', message: 'reads ctx.workbenches without declaring it' },
      { level: 'warn', code: 'no-effect', message: 'register() is not wrapped in ctx.effect()' },
    ],
  },
}
await click(buttonByText('检查这个目录'))
const checkRequest = requests.filter(request => request.pathname === '/author/check').at(-1)
expect('the check names the chosen directory',
  checkRequest !== undefined && JSON.parse(checkRequest.init.body).dir === '/tmp/chosen-dir',
  String(checkRequest?.init?.body))
expect('the failing check is reported with the reason',
  text().includes('undeclared-service') && text().includes('ctx.workbenches'),
  text().slice(-400))
expect('errors and warnings are counted apart',
  text().includes('1 个错误需要修') && text().includes('1 条提醒'), text().slice(-300))
checkAnswer = { ok: true, result: { dir: '/tmp/chosen-dir', name: 'my-workbench', ok: true, findings: [] } }

// An occupied destination is explained, not retried blindly.
createAnswer = { status: 409, body: () => ({ ok: false, error: { code: 'target-exists', message: 'exists' } }) }
await click(buttonByText('生成包'))
expect('an occupied directory is explained', text().includes('已经存在文件'), text().slice(0, 400))
createAnswer = { status: 200, body: input => ({ ok: true, result: { dir: input.targetDir, files: [], name: input.name } }) }

/* 7. Back on the workbench view, the add list re-adds and activates. */
served = stateWith({ added: [], active: null })
await act(async () => { await service.load() })
await click(buttonByText('我的工作台'))
expect('the add list is shown again', text().includes('尚未添加工作台'), text().slice(0, 160))
served = stateWith({ added: [WS], active: WS })
await click(buttonByText('添加'))
expect('adding a workbench shows its panel again', text().includes('DEMO:demo.workbench'), text().slice(0, 120))

/* ------------------------------------------------------------------ */
/* 8. The view switch works in every state the page can be in.         */
/*                                                                     */
/* These are the cases that were missing: each branch was tested on its */
/* own, but never "branch A active, user clicks branch B's entry". The  */
/* old page returned a full-frame panel (or an empty-state card) before */
/* it ever looked at the view, so the rail highlighted and the body     */
/* ignored it — a UI that reads as dead keys.                           */
/* ------------------------------------------------------------------ */

/** A full-frame workbench, the shape a ported Desktop panel has. Registered
 *  with the legacy boolean on purpose: a plugin written against it must keep its
 *  layout rather than silently become a card. */
const disposeFrame = service.register(
  { id: 'frame.workbench', title: '全屏工作台', panelTitle: '全屏面板', description: 'd', customFrame: true },
  () => React.createElement('div', { className: 'frame-panel' }, 'FRAME-PANEL'),
)

/** A panel that owns everything, including where the rail would be. */
const disposeOwn = service.register(
  { id: 'own.workbench', title: '自有工作台', panelTitle: '自有面板', description: 'd', frame: 'none' },
  () => React.createElement('div', { className: 'own-panel' }, 'OWN-PANEL'),
)

/* A `none` panel still has to leave a way back: without it the market, the
 * installed list and the authoring guide would be unreachable again. */
served = stateWith({ added: ['own.workbench'], active: 'own.workbench' })
await act(async () => { await service.load() })
expect('a `none` panel renders alone', text().includes('OWN-PANEL'), text().slice(0, 120))
expect('with no rail competing for the width', buttonByText('我的工作台') === undefined, text().slice(0, 160))
const exit = win.document.querySelector('.nxw-exit')
expect('and one control back to the frame', exit !== null, 'no exit control')
if (exit !== null) {
  await act(async () => {
    exit.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }))
  })
  await flush()
}
expect('which brings the rail back', buttonByText('我的工作台') !== undefined, text().slice(0, 160))
expect('and the panel keeps its body', text().includes('OWN-PANEL'), text().slice(0, 160))
served = stateWith({ added: [WS], active: WS })
await act(async () => { await service.load() })

/** Render the page fresh and report what the market view put on screen. */
async function marketIn(patch, label) {
  served = stateWith(patch)
  await act(async () => { await service.load() })
  // Reset the remembered view: each case starts from the workbench view.
  await click(buttonByText('我的工作台'))
  const clicked = buttonByText('市场')
  expect(`${label}: the market entry is reachable`, clicked !== undefined, text().slice(0, 120))
  if (clicked === undefined) return
  await click(clicked)
  expect(`${label}: clicking it renders the market`, text().includes('工作台目录'), text().slice(0, 160))
  const rail = buttonByText('我的工作台')
  expect(`${label}: the rail is still there`, rail !== undefined, text().slice(0, 120))
}

await marketIn({ added: ['frame.workbench'], active: 'frame.workbench' }, 'full-frame workbench active')
await marketIn({ added: [], active: null }, 'nothing added')
await marketIn({ added: [WS], active: WS }, 'ordinary workbench active')

// A view is hidden, not unmounted: the panel keeps its own state and its
// construction cost is paid once.
const mountsBefore = panelMounts()
await click(buttonByText('市场'))
await click(buttonByText('我的工作台'))
expect('switching views does not remount the panel', panelMounts() === mountsBefore,
  `${String(mountsBefore)} -> ${String(panelMounts())}`)

// Adding from the market goes back to the workbench view, so the user sees the
// thing they just added instead of a list.
served = stateWith({ added: [], active: null })
await act(async () => { await service.load() })
await click(buttonByText('市场'))
servedCatalog = { ...servedCatalog, entries: [{ ...servedCatalog.entries[0], installed: true, installedVersion: '1.0.0', removable: true }] }
await act(async () => { await service.loadCatalog() })
served = stateWith({ added: [WS], active: WS })
await click(buttonByText('添加到侧栏'))
expect('adding from the market returns to the workbench view',
  text().includes('DEMO:demo.workbench'), text().slice(0, 200))

// An empty catalog must not be a dead end: this build ships no entries, so the
// market's only useful action is the one that creates a package.
servedCatalog = { ...servedCatalog, entries: [] }
await act(async () => { await service.loadCatalog() })
await click(buttonByText('市场'))
expect('an empty catalog says so', text().includes('没有内置任何工作台条目'), text().slice(0, 200))
expect('and offers to make one', buttonByText('做一个工作台') !== undefined, text().slice(0, 200))
await click(buttonByText('做一个工作台'))
expect('which opens the authoring view', text().includes('新建工作台包'), text().slice(0, 200))
servedCatalog = {
  ...servedCatalog,
  entries: [{
    name: 'demo.workbench', title: '演示工作台', description: '做演示', version: '1.2.0',
    webNative: true, source: 'local', installable: true, installed: false,
  }],
}
await act(async () => { await service.loadCatalog() })

// The empty state must offer a way out: with no plugin registered, the market
// and the authoring view are the only places a workbench can come from.
disposeFrame()
disposeOwn()
await act(async () => { await service.load() })
await click(buttonByText('我的工作台'))
served = stateWith({ added: [], active: null })
await act(async () => { await service.load() })

/* ------------------------------------------------------------------ */
/* Dispose everything the plugin registered.                           */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* 9. One stylesheet for the whole plugin, owned by the document.      */
/*                                                                     */
/* Each surface used to render its own <style> child: three copies of  */
/* the same sheet, a style recalculation on every view change, and no  */
/* styles at all for the session row mark until the page was opened.   */
/* ------------------------------------------------------------------ */

await act(async () => { root.unmount() })
const sheetAfterPage = win.document.querySelectorAll('style[data-nxw]').length
expect('the sheet leaves with the last surface that needed it', sheetAfterPage === 0, String(sheetAfterPage))

const mark = registrations.find(entry => entry.options.name === 'sidebar.session.row.trailing')
expect('the row mark is registered', mark !== undefined, 'no row-mark registration')
if (mark !== undefined) {
  served = stateWith({ added: [WS], active: WS, sessionBindings: { 'sess-bound-1': WS }, recentSessions: { [WS]: 'sess-bound-1' } })
  await act(async () => { await service.load() })
  const markHost = win.document.createElement('div')
  win.document.body.appendChild(markHost)
  const markRoot = ReactDomClient.createRoot(markHost)
  await act(async () => {
    // The slot owner supplies the session; `inject()` carries the service.
    markRoot.render(React.createElement(mark.component, {
      ...mark.options.inject(),
      sessionId: 'sess-bound-1',
    }))
  })
  expect('the row mark renders its badge alone', markHost.textContent !== undefined && markHost.querySelector('.nxw-badge') !== null,
    markHost.innerHTML.slice(0, 120))
  expect('and installs the sheet nobody else mounted', win.document.querySelectorAll('style[data-nxw]').length === 1,
    String(win.document.querySelectorAll('style[data-nxw]').length))
  await act(async () => { markRoot.unmount() })
  markHost.remove()
  expect('the sheet goes when it is no longer needed', win.document.querySelectorAll('style[data-nxw]').length === 0,
    String(win.document.querySelectorAll('style[data-nxw]').length))
}

disposeDemo()
for (const effect of effects.reverse()) effect?.()

console.log(`mount.client: ${String(passes.length)} checks passed`)
for (const line of failures) console.error(`  FAIL ${line}`)
if (failures.length > 0) process.exit(1)
console.log('mount.client: ok')
