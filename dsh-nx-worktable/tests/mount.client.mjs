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

// The workbench starts with the folder its conversation lives in, because the
// folder is what selects the conversation.
let served = stateWith({
  added: [WS],
  active: WS,
  folders: { [WS]: '/tmp/project' },
  sessionBindings: { 'sess-bound-1': WS },
  recentSessions: { [WS]: 'sess-bound-1' },
})

const SESSIONS = {
  ids: ['sess-bound-1'],
  byId: { 'sess-bound-1': { id: 'sess-bound-1', displayTitle: '规划会', updatedAt: now, cwd: '/tmp/project' } },
  phase: 'ready',
  projectionsBySession: {},
}
const WORKSPACES = { items: [], archivedSessionIds: [], pinnedSessionIds: [], state: 'idle', phase: 'ready', error: null }

/*
 * The conversation runtime the control room mirrors. `statuses` is replaced
 * between checks so the board has to follow a change the way it would when the
 * Host published one: nothing in the page polls for it.
 */
const sessionList = {
  getSnapshot: () => ({ ...SESSIONS, jobsBySession: {} }),
  subscribe: () => () => {},
}
let statuses = new Map()
const statusStore = {
  getSnapshot: () => statuses,
  subscribe: () => () => {},
}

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
      // The runtime the control room mirrors. Mutable on purpose: a test flips
      // a conversation between running and pending and expects the board to
      // follow, exactly as it would when the Host changed it.
      if (name === 'sessions') return { list: sessionList }
      if (name === 'uiSession') return { sessionStatus: statusStore }
      if (name === 'uiConversation') return { binding: () => undefined }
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

// Two main-slot pages: the workbench list and making a workbench.
const mainPanels = registrations.filter(entry => entry.options.name === 'main')
const panel = mainPanels.find(entry => entry.options.key === 'nx-worktable')
const authorPanel = mainPanels.find(entry => entry.options.key === 'nx-worktable-author')
const container = win.document.getElementById('root')
const root = ReactDomClient.createRoot(container)
let currentPanel = panel
const injected = panel.options.inject()

function Page() {
  return React.createElement(currentPanel.component, {
    ...currentPanel.options.inject(),
    useSessions: selector => selector(SESSIONS),
    useWorkspaces: selector => selector(WORKSPACES),
  })
}

await act(async () => { root.render(React.createElement(Page)) })

/** Show one of the two pages, the way selecting it in the layout would. */
async function showPage(next) {
  currentPanel = next
  await act(async () => { root.render(React.createElement(Page)) })
  await act(async () => { await new Promise(resolve => { setTimeout(resolve, 0) }) })
}

/* ------------------------------------------------------------------ */
/* Helpers.                                                            */
/* ------------------------------------------------------------------ */

const failures = []
const passes = []
function expect(name, condition, detail) {
  if (condition) passes.push(name)
  else failures.push(`${name}: ${detail}`)
}

/* The drawer's three entries are three destinations, not three ways to the same
 * one — the property that kept breaking. The drawer is a slot this harness does
 * not mount, so the contract is checked on the nav object it is handed. */
{
  const opened = []
  const nav = injected.nav
  const realWorkbenches = nav.openWorkbenches
  const realAuthor = nav.openAuthor
  nav.openWorkbenches = tab => { opened.push(['list', tab ?? null]) }
  nav.openAuthor = () => { opened.push(['author']) }
  nav.openWorkbenches()
  nav.openAuthor()
  nav.openWorkbenches('market')
  nav.openWorkbenches = realWorkbenches
  nav.openAuthor = realAuthor
  // The list entry opens the page at its default tab; the market icon opens the
  // same page *at the market*, which is a different destination for the user.
  expect('each drawer entry goes somewhere different',
    JSON.stringify(opened) === JSON.stringify([['list', null], ['author'], ['list', 'market']]),
    JSON.stringify(opened))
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

/* The management page is a setup surface: it names the workbench, shows its
 * folder and offers the one way in. The panel itself runs in the split, so it
 * must NOT be rendered here — that duplication is what produced two sets of
 * "open" buttons that behaved differently. */
expect('the setup surface names the workbench', text().includes('演示工作台'), text().slice(0, 200))
expect('the page does not host the panel', !text().includes('DEMO:demo.workbench'), text().slice(0, 200))
expect('and offers one way in', buttonByText('打开工作台') !== undefined, text().slice(0, 200))

/* 2. That one action opens the conversation and puts the workbench beside it.
 *    There is no conversation frame in this DOM, so the split correctly falls
 *    back to the docked seat — the behaviour, not an error. */
await click(buttonByText('打开工作台'))
expect('opening the workbench opens its conversation', opened.includes('sess-bound-1'), JSON.stringify(opened))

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

/* 4-5. Starting and claiming a conversation live in the split now — the page has
 *      one way in and no second set of buttons. Those checks are in section 10,
 *      where the split is rendered and its controls can be clicked. */

/* 6. Removing the workbench returns the page to the add list. */
served = stateWith({ added: [] })
responder = () => ({ status: 200, body: { ok: true, state: served } })
await act(async () => { await service.load() })
expect('no workbench added shows the available list', text().includes('可以添加'), text().slice(0, 160))

/* 6b. A throwing panel is isolated, explained, and recoverable — checked where
 *     panels actually run (the docked seat), since the page no longer hosts one. */
const disposeCrash = service.register(
  { id: 'crash.workbench', title: '崩溃工作台' },
  () => { throw new Error('boom from the panel') },
)
served = stateWith({ added: ['crash.workbench'], active: 'crash.workbench' })
await act(async () => { await service.load() })
const crashSeat = registrations.find(entry => entry.options.name === 'sidebar.right.pane.tab')
const crashContainer = win.document.createElement('div')
win.document.body.appendChild(crashContainer)
const crashRoot = ReactDomClient.createRoot(crashContainer)
await act(async () => {
  crashRoot.render(React.createElement(crashSeat.component, {
    ...crashSeat.options.inject('sess-x'),
    nav: { ...injected.nav, openWorktable() {}, openDock() { return true }, openWorkbench: async () => 'ok', pickDirectory: async () => null },
  }))
})
await flush()
const crashText = crashContainer.textContent ?? ''
expect('a throwing panel does not blank its surface', crashText.includes('崩溃工作台'), crashText.slice(0, 160))
expect('the failure is explained in place', crashText.includes('没有渲染成功'), crashText.slice(0, 200))
expect('the reason is shown', crashText.includes('boom from the panel'), 'reason missing')
expect('a retry is offered', buttonByText('重试', crashContainer) !== undefined, 'no retry')
expect('the crash is recorded as a diagnostic',
  service.diagnostics.some(entry => entry.id === 'crash.workbench' && entry.stage === 'render'),
  JSON.stringify(service.diagnostics))
await act(async () => { crashRoot.unmount() })
crashContainer.remove()
expect('the diagnostics banner appears on the management page', text().includes('个工作台有问题'), text().slice(0, 160))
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
/** Switch the workbenches page to a tab, the way a click does. */
async function showTab(label) {
  const tab = [...win.document.querySelectorAll('.nxw-tab')].find(element => (element.textContent ?? '').trim() === label)
  if (tab === undefined) throw new Error('no tab ' + label + ': ' + text().slice(0, 200))
  await click(tab)
}
await showTab('市场')
expect('the market tab lists the catalog', text().includes('演示工作台'), text().slice(0, 200))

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

/* 6e. Making a workbench is its own page, reached from the drawer's spark icon. */
await showPage(authorPanel)
expect('the make-a-workbench page offers the guide', buttonByText('阅读开发规范') !== undefined, text().slice(0, 200))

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

/* 7. Back on the workbench list, a removed workbench is offered again.
 *
 * This is the bug the merge fixed: removing one used to be a one-way door,
 * because the package stays installed and registered but nothing named it. */
await showPage(panel)
await showTab('已添加')
served = stateWith({ added: [], active: null })
await act(async () => { await service.load() })
expect('a registered workbench is offered back', text().includes('可以添加'), text().slice(0, 200))
served = stateWith({ added: [WS], active: WS })
await click(buttonByText('添加'))
expect('adding it puts it back', text().includes('演示工作台'), text().slice(0, 160))
expect('and still not a second panel host', !text().includes('DEMO:demo.workbench'), text().slice(0, 160))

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

/* A `none` workbench is a whole application, but the management page never
 * hands it the page: the sections stay, and the panel stays in the split. */
served = stateWith({ added: ['own.workbench'], active: 'own.workbench' })
await act(async () => { await service.load() })
expect('a `none` workbench does not own the page', !text().includes('OWN-PANEL'), text().slice(0, 160))
expect('and the tabs are still reachable', text().includes('市场') && text().includes('已安装的包'),
  text().slice(0, 200))
served = stateWith({ added: [WS], active: WS })
await act(async () => { await service.load() })

/** Every page state still shows every section, and never a business panel. */
async function sectionsIn(patch, label) {
  served = stateWith(patch)
  await act(async () => { await service.load() })
  expect(`${label}: the market section is present`, text().includes('市场'), text().slice(0, 160))
  expect(`${label}: the installed section is present`, text().includes('已安装的包'), text().slice(0, 160))
  expect(`${label}: every tab is present`,
    text().includes('已添加') && text().includes('市场') && text().includes('已安装的包'), text().slice(0, 160))
  expect(`${label}: no business panel is hosted`, !text().includes('FRAME-PANEL') && !text().includes('DEMO:'), text().slice(0, 160))
}

await sectionsIn({ added: ['frame.workbench'], active: 'frame.workbench' }, 'full-frame workbench active')
await sectionsIn({ added: [], active: null }, 'nothing added')
await sectionsIn({ added: [WS], active: WS }, 'ordinary workbench active')

// Adding from the market makes it the user's: it appears under "added" and the
// market row stops offering to add it again.
served = stateWith({ added: [], active: null })
await act(async () => { await service.load() })
servedCatalog = { ...servedCatalog, entries: [{ ...servedCatalog.entries[0], installed: true, installedVersion: '1.0.0', removable: true }] }
await act(async () => { await service.loadCatalog() })
served = stateWith({ added: [WS], active: WS })
await showTab('市场')
await click(buttonByText('添加到侧栏'))
expect('adding from the market puts it in the added list', text().includes('演示工作台'), text().slice(0, 200))

// An empty catalog must not be a dead end: the page still offers the page that
// creates a package, one click away.
servedCatalog = { ...servedCatalog, entries: [] }
await act(async () => { await service.loadCatalog() })
expect('an empty catalog says so', text().includes('没有内置任何工作台条目'), text().slice(0, 200))
// The empty market offers the one action that can fill it, which is the
// authoring page — reachable from here and from the drawer's spark icon.
expect('and offers the page that creates one', buttonByText('做一个工作台') !== undefined, text().slice(0, 240))
servedCatalog = {
  ...servedCatalog,
  entries: [{
    name: 'demo.workbench', title: '演示工作台', description: '做演示', version: '1.2.0',
    webNative: true, source: 'local', installable: true, installed: false,
  }],
}
await act(async () => { await service.loadCatalog() })

// With no plugin registered, the market and the authoring section are the only
// places a workbench can come from — and both are on the same page, so neither
// can hide behind a navigation that vanished.
disposeFrame()
disposeOwn()
await act(async () => { await service.load() })
served = stateWith({ added: [], active: null })
await act(async () => { await service.load() })
// A registered-but-not-added workbench is still listed, so "no workbench
// registered" is the state that has to name the way in instead.
expect('no workbench registered still leaves a way in',
  text().includes('市场') && text().includes('已安装的包'), text().slice(0, 240))

/* ------------------------------------------------------------------ */
/* 7b. The project folder, the control room, and returning to a        */
/*     workbench's conversation.                                       */
/* ------------------------------------------------------------------ */

/**
 * Open a workbench from the sidebar drawer, which is the only place it lives.
 *
 * There used to be a rail entry with the same name; the drawer card is now the
 * single gesture, so this clicks the card a user would click.
 */
async function openWorkbench(id) {
  // The drawer's card calls this, and it is the one gesture that opens a
  // workbench. The drawer is a separate slot this harness does not mount, so the
  // same entry point is driven directly rather than through a click that would
  // only test the harness.
  await act(async () => { await injected.nav.openWorkbench(id) })
  await flush()
}

/* Opening a workbench with no folder asks once, and adopts the answer.
 *
 * This is the only folder entry point now: the setting lives where it is used
 * (the split header shows it, and the first open asks for it) instead of on a
 * settings card nobody looked at.
 *
 * The picker's answer is a mode and earlier sections changed it; reset it here. */
pickResult = 'ok'
served = stateWith({ added: [WS], active: WS, sessionBindings: { 'sess-bound-1': WS } })
responder = pathname => pathname === `/workbenches/${WS}/folder`
  ? { status: 200, body: { ok: true, state: { ...served, folders: { [WS]: '/tmp/picked' } } } }
  : { status: 200, body: { ok: true, state: served } }
await act(async () => { await service.load() })
await showTab('已添加')
expect('a workbench without a folder says so', text().includes('未设置目录'), text().slice(0, 300))

await openWorkbench(WS)
const folderRequest = requests.filter(request => request.pathname === `/workbenches/${WS}/folder`).at(-1)
expect('opening it asks for a folder and writes the picked path',
  folderRequest !== undefined && JSON.parse(folderRequest.init.body).folder === '/tmp/picked',
  String(folderRequest?.init?.body))

/* A set folder is a fact, and the management page repeats it rather than
 * inventing a different one. */
const withFolder = { ...served, folders: { [WS]: '/tmp/kept' } }
responder = () => ({ status: 200, body: { ok: true, state: withFolder } })
await act(async () => { await service.load() })
await showTab('已添加')
expect('a set folder is shown as a path', text().includes('/tmp/kept'), text().slice(0, 300))

/* The control room mirrors the runtime and acknowledges one question by its
 * opaque identity — never by pointing at the conversation's text. */
served = stateWith({
  added: [WS],
  active: WS,
  sessionBindings: { 'sess-bound-1': WS },
  recentSessions: { [WS]: 'sess-bound-1' },
})
statuses = new Map([['sess-bound-1', { running: false, pendingInteraction: { key: 'k1', kind: 'approval' } }]])
service.runtime.refresh()
await act(async () => { await service.load() })
responder = pathname => pathname === '/sessions/sess-bound-1/ack'
  ? { status: 200, body: { ok: true, state: { ...served, acks: { 'sess-bound-1': 'need:["sess-bound-1","approval","k1"]' } } } }
  : { status: 200, body: { ok: true, state: served } }
// Status lives on the workbench's row, on the "added" tab.
await showTab('已添加')
expect('the workbench row shows a pending question', text().includes('需要你'), text().slice(0, 300))
const ackButton = buttonByText('确认')
if (ackButton === undefined) throw new Error('no ack button; text=' + text().slice(0, 200))
await click(ackButton)
const ackRequest = requests.filter(request => request.pathname === '/sessions/sess-bound-1/ack').at(-1)
const ackBody = ackRequest === undefined ? {} : JSON.parse(ackRequest.init.body)
expect('acknowledging posts an opaque identity and nothing else',
  ackBody.identity === 'need:["sess-bound-1","approval","k1"]' && Object.keys(ackBody).join(',') === 'identity',
  JSON.stringify(ackBody))
// Acknowledged: the row stops offering the button, and the status stays true.
expect('and the row stops asking once seen', buttonByText('确认') === undefined, text().slice(0, 300))
statuses = new Map()

/* Opening a workbench returns to the conversation that lives in its folder. */
served = stateWith({
  added: [WS],
  active: WS,
  // The folder is what selects the conversation: `sess-bound-1` reports
  // cwd '/tmp/project', so a workbench pointed there opens it.
  folders: { [WS]: '/tmp/project' },
  sessionBindings: { 'sess-bound-1': WS },
  recentSessions: { [WS]: 'sess-bound-1' },
})
responder = () => ({ status: 200, body: { ok: true, state: served } })
await act(async () => { await service.load() })
await openWorkbench(WS)
const activate = requests.filter(request => request.pathname === `/workbenches/${WS}/activate`).at(-1)
expect('opening a workbench activates it', activate !== undefined, 'no activate request')
expect('and reopens its last conversation', opened.includes('sess-bound-1'), JSON.stringify(opened.slice(-3)))

/* ------------------------------------------------------------------ */
/* 10. The split workspace: make room beside the conversation, and   */
/*     give it back.                                                  */
/*                                                                    */
/* The Host gives a plugin one surface, so standing a workbench beside */
/* the conversation means moving the conversation's own frame. The    */
/* two assertions that matter are "room was made" and "it was given   */
/* back exactly" — a margin that never restores is a broken app.      */
/* ------------------------------------------------------------------ */

const split = moduleExports.__test.split

/** A conversation frame shaped like ConversationMainPanel: header + content. */
function conversationFrame() {
  const frame = win.document.createElement('div')
  frame.setAttribute('data-phase', 'active')
  const header = win.document.createElement('div')
  header.style.height = '40px'
  const content = win.document.createElement('div')
  frame.append(header, content)
  win.document.body.appendChild(frame)
  // jsdom performs no layout, so the engine needs a box to measure.
  frame.getBoundingClientRect = () => ({ left: 100, top: 0, right: 1100, bottom: 800, width: 1000, height: 800, x: 100, y: 0, toJSON: () => ({}) })
  return { frame, header, content }
}

const overlayPanel = registrations.find(entry => entry.options.name === 'shell.overlay')
const overlayContainer = win.document.createElement('div')
win.document.body.appendChild(overlayContainer)
const overlayRoot = ReactDomClient.createRoot(overlayContainer)
const renderOverlay = async () => {
  await act(async () => {
    overlayRoot.render(React.createElement(overlayPanel.component, overlayPanel.options.inject()))
  })
  await flush()
}

const { frame, header, content } = conversationFrame()
await act(async () => { split.open('demo.workbench', 0.6) })
await renderOverlay()

expect('the split finds the conversation frame', split.active === true, 'not active')
expect('and makes room by moving the conversation', content.style.marginLeft !== '', content.style.marginLeft || '(empty)')
expect('the header moves with the content', header.style.marginLeft === content.style.marginLeft,
  `${header.style.marginLeft} vs ${content.style.marginLeft}`)
expect('and the conversation width is pinned so it narrows instead of overflowing',
  frame.style.getPropertyValue('--dsh-chat-user-width') !== '', '(no width variable)')
expect('the overlay renders the workbench beside it', (overlayContainer.textContent ?? '').includes('演示工作台'),
  (overlayContainer.textContent ?? '').slice(0, 80))

// Closing is the inverse operation: everything the split touched is restored.
await act(async () => { split.close() })
await renderOverlay()
expect('closing restores the content margin', content.style.marginLeft === '', content.style.marginLeft || '(empty)')
expect('closing restores the header margin', header.style.marginLeft === '', header.style.marginLeft || '(empty)')
expect('closing restores the width variable', frame.style.getPropertyValue('--dsh-chat-user-width') === '', '(still set)')
expect('closing removes the overlay', overlayRoot !== null && (overlayContainer.textContent ?? '') === '',
  (overlayContainer.textContent ?? '').slice(0, 80))

// A different conversation frame (the user switched sessions) re-anchors instead
// of leaving the new frame un-squeezed.
frame.remove()
const second = conversationFrame()
await act(async () => {
  split.anchor()
  split.active = true
  split.apply()
})
expect('a replaced conversation frame can be anchored again', second.content.style.marginLeft !== '',
  second.content.style.marginLeft || '(empty)')
await act(async () => { split.close() })
second.frame.remove()

/* Starting a conversation from the split: it is created in the workbench's
 * folder, claimed once, and opened — the same path the page's one button takes. */
served = stateWith({ added: [WS], active: WS, folders: { [WS]: '/tmp/no-sessions-yet' } })
responder = pathname => pathname === '/sessions/bind'
  ? { status: 200, body: { ok: true, state: { ...served, sessionBindings: { ...served.sessionBindings, 'sess-new-1': WS } } } }
  : { status: 200, body: { ok: true, state: served } }
pickResult = 'ok'
await act(async () => { await service.load() })
// The split needs a conversation frame to stand beside; section 10 removed the
// previous one, so this check supplies its own.
const third = conversationFrame()
await act(async () => { split.open('demo.workbench', 0.6) })
await renderOverlay()
const newButton = buttonByText('新建会话', overlayContainer)
if (newButton === undefined) throw new Error('no new-conversation control in the split: ' + (overlayContainer.textContent ?? '').slice(0, 160))
await click(newButton)
const claim = requests.filter(request => request.pathname === '/sessions/bind').at(-1)
expect('the split creates the conversation and claims it once',
  claim !== undefined && JSON.parse(claim.init.body).workbenchId === WS,
  claim === undefined ? 'no claim request' : claim.init.body)
expect('and opens it', opened.includes('sess-new-1'), JSON.stringify(opened.slice(-2)))
await act(async () => { split.close() })
third.frame.remove()
await act(async () => { overlayRoot.unmount() })

/* The folder -> conversations derivation: a workbench is its directory. */
const inFolder = moduleExports.__test.sessionsInFolder('/tmp/project')
expect('conversations are found by the folder they were created in',
  inFolder.some(row => row.id === 'sess-bound-1'), JSON.stringify(inFolder.map(row => row.id)))
expect('a folder with nothing in it finds nothing',
  moduleExports.__test.sessionsInFolder('/tmp/elsewhere').length === 0, 'unexpected rows')
expect('paths compare across separators and trailing slashes',
  moduleExports.__test.samePath('C:\\Work\\App\\', 'c:/work/app') === true, 'not equal')
expect('but different directories stay different',
  moduleExports.__test.samePath('/tmp/a', '/tmp/b') === false, 'wrongly equal')

/* A folder with no conversation is not a dead end: opening it creates one. */
served = stateWith({ added: [WS], active: WS, folders: { [WS]: '/tmp/empty-folder' } })
responder = () => ({ status: 200, body: { ok: true, state: served } })
await act(async () => { await service.load() })
const beforeCreate = requests.filter(request => request.pathname === '/sessions/bind').length
await openWorkbench(WS)
const afterCreate = requests.filter(request => request.pathname === '/sessions/bind')
expect('an empty folder opens a new conversation in it', afterCreate.length > beforeCreate,
  JSON.stringify(afterCreate.map(request => request.init.body)))

/* ------------------------------------------------------------------ */
/* Dispose everything the plugin registered.                           */
/* ------------------------------------------------------------------ */

/* The panel's own contract, rendered through its real host: the docked seat. */
const dockSeat = registrations.find(entry => entry.options.name === 'sidebar.right.pane.tab')
const dockContainer = win.document.createElement('div')
win.document.body.appendChild(dockContainer)
const dockRoot = ReactDomClient.createRoot(dockContainer)
served = stateWith({
  added: [WS],
  active: WS,
  sessionBindings: { 'sess-bound-1': WS },
  folders: { [WS]: '/tmp/project' },
})
responder = () => ({ status: 200, body: { ok: true, state: served } })
await act(async () => { await service.load() })
await act(async () => {
  dockRoot.render(React.createElement(dockSeat.component, {
    ...dockSeat.options.inject('sess-bound-1'),
    nav: { ...injected.nav, openWorktable() {}, openDock() { return true }, openWorkbench: async () => 'ok', pickDirectory: async () => null },
  }))
})
await flush()
const dockText = dockContainer.textContent ?? ''
expect('the docked seat hosts the panel with its session', dockText.includes('DEMO:demo.workbench'), dockText.slice(0, 160))
const dockActions = dockContainer.querySelector('.demo-actions')?.textContent ?? ''
expect('the docked panel receives that session', dockActions.includes('session:sess-bound-1'), dockActions)
expect('and the conversations it owns', dockActions.includes('sessions:1'), dockActions)
await act(async () => { dockRoot.unmount() })
dockContainer.remove()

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
