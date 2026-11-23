/**
 * Render the browser half with the real React, without a browser.
 *
 * This is a build-time check, not part of `npm test`: it needs React and
 * react-dom, which a plain-JS plugin does not depend on. Point it at any
 * install that has them, normally the DSH checkout:
 *
 *   node tests/render.client.mjs --react <path to a node_modules that holds react + react-dom>
 *
 * It loads `client.js` exactly as the module loader does, runs `apply`, then
 * registers a demo workbench through the public service and renders every
 * surface: the full page in each of its states, the docked tab body, and the
 * conversation-row mark. A component that throws -- which blanks the whole
 * panel at runtime -- fails here instead of in the browser.
 */

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(import.meta.url)

const args = process.argv.slice(2)
const reactIndex = args.findIndex(arg => arg === '--react')
const reactRoot = reactIndex >= 0 ? args[reactIndex + 1] : undefined

/** React lives at the root in a normal install and inside .pnpm in a pnpm store. */
function candidates(root) {
  const list = [root]
  try {
    const { readdirSync } = require('node:fs')
    for (const entry of readdirSync(path.join(root, '.pnpm'))) {
      if (entry.startsWith('react@') || entry.startsWith('react-dom@')) list.push(path.join(root, '.pnpm', entry, 'node_modules'))
    }
  } catch {}
  return list
}

function resolveReact(root) {
  if (root === undefined) return undefined
  for (const base of candidates(root)) {
    try {
      const fromBase = createRequire(path.join(base, 'noop.js'))
      const React = fromBase('react')
      const server = fromBase('react-dom/server')
      if (typeof server.renderToStaticMarkup === 'function') return { React, render: server.renderToStaticMarkup }
    } catch {}
  }
  return undefined
}

const runtime = resolveReact(reactRoot)
if (runtime === undefined) {
  console.log('render.client: skipped (pass --react <node_modules with react + react-dom> to run)')
  process.exit(0)
}

const { React, render } = runtime
const h = React.createElement
const dir = path.dirname(new URL(import.meta.url).pathname)
const source = readFileSync(path.join(dir, '..', 'client.js'), 'utf8')

/* ------------------------------------------------------------------ */
/* Seed the document the Host would serve.                             */
/* ------------------------------------------------------------------ */

const now = Date.now()
const WS = 'demo.workbench'
const WS2 = 'other.workbench'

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

const ADDED = stateWith({
  added: [WS],
  pinned: [WS],
  active: WS,
  sessionBindings: { 'sess-bound-1': WS },
  recentSessions: { [WS]: 'sess-bound-1' },
  notes: { [WS]: '一条笔记' },
})

const SESSIONS = {
  ids: ['sess-bound-1', 'sess-other-1'],
  byId: {
    'sess-bound-1': { id: 'sess-bound-1', displayTitle: '规划会', updatedAt: now },
    'sess-other-1': { id: 'sess-other-1', displayTitle: '普通会话', updatedAt: now },
  },
  phase: 'ready',
  projectionsBySession: {},
}
const WORKSPACES = { items: [], archivedSessionIds: [], pinnedSessionIds: [], state: 'idle', phase: 'ready', error: null }

let served = ADDED
globalThis.document = { baseURI: 'http://127.0.0.1:3080/', activeElement: null }
Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN' }, configurable: true })
let servedCatalog = {
  title: '工作台目录',
  description: '随附的工作台',
  manager: true,
  bundlesAvailable: true,
  entries: [{
    name: 'demo.workbench', title: '演示工作台', description: '做演示', version: '1.2.0',
    webNative: true, source: 'local', installable: true, installed: false,
  }],
}
globalThis.fetch = async url => {
  if (String(url).includes('/catalog')) {
    return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, catalog: servedCatalog }) }
  }
  if (String(url).includes('/bundles')) {
    return {
      ok: true, status: 200,
      text: async () => JSON.stringify({
        ok: true, available: true,
        bundles: [{ name: 'demo.workbench', version: '1.2.0', installed: true, enabled: true, removable: true }],
      }),
    }
  }
  return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, state: served }) }
}

/* ------------------------------------------------------------------ */
/* Load the module the way the loader does.                            */
/* ------------------------------------------------------------------ */

let registration = null
globalThis.window = { __ModuleLoader__: { load(entry) { registration = entry } } }
new Function('window', 'fetch', 'document', 'navigator', source)(
  globalThis.window, globalThis.fetch, globalThis.document, globalThis.navigator,
)
if (registration === null) throw new Error('client.js did not register a module')

const moduleExports = registration.factory(name => {
  if (name === 'react') return React
  if (name === 'react-dom') return undefined
  throw new Error(`unexpected require: ${name}`)
})

/* ------------------------------------------------------------------ */
/* A minimal Cordis-ish client context.                                */
/* ------------------------------------------------------------------ */

const dictionaries = {}
const effects = []
const provided = {}
const registrations = []

const ctx = {
  effect(factory) {
    const dispose = factory()
    effects.push(dispose)
    return () => { dispose?.() }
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
      return { openSession() {}, connectWorkspace: async () => 'sess-new-1', pickDirectory: async () => '/tmp/picked' }
    }
    if (name === 'workspaces') return { create: async () => ({ workspaceId: 'ws-2' }) }
    if (name === 'layout') return { selectPanel() {} }
    if (name === 'sidebarRight') return { openTab() {} }
    if (name === 'sidebarRightTabs') return { register: () => () => {} }
    return undefined
  },
}
moduleExports.apply(ctx)

const service = provided.workbenches
if (service === undefined) throw new Error('the client half did not provide ctx.workbenches')

/* ------------------------------------------------------------------ */
/* Render every surface.                                               */
/* ------------------------------------------------------------------ */

const failures = []
const rendered = []

function check(name, element, expectations) {
  let html
  try {
    html = render(element)
  } catch (error) {
    failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`)
    return
  }
  for (const [needle, present] of expectations) {
    const found = html.includes(needle)
    if (found !== present) failures.push(`${name}: expected ${present ? '' : 'no '}${JSON.stringify(needle)}`)
  }
  rendered.push(`${name} (${String(html.length)} chars)`)
}

const byName = name => registrations.find(entry => entry.options.name === name)
const nav = {
  openSession() {},
  openWorktable() {},
  openDock() { return true },
  startWorkbenchSession: async () => 'sess-new-1',
}
const pageProps = () => ({
  ...byName('main').options.inject(),
  nav,
  useSessions: selector => selector(SESSIONS),
  useWorkspaces: selector => selector(WORKSPACES),
})

/* 1. Loading, before the first read. */
// A skeleton, not a line of text: the frame knows the shape it is about to draw.
check('page (loading)', h(byName('main').component, pageProps()), [
  ['nxw-sk', true],
  ['aria-busy="true"', true],
  ['正在读取工作台', true],
])

/* 2. A frame with no workbench plugin at all. */
served = stateWith()
await service.load()
// The no-plugin state has to surface a refusal, because "I installed a
// workbench and it never appeared" lands here.
try { service.register({ id: 'bad id', title: 'Broken' }, () => null) } catch {}
check('page (no provider)', h(byName('main').component, pageProps()), [
  ['1 个工作台有问题', true],
  ['还没有可用的工作台', true],
  ['工作台由插件注册', true],
])
// Clear it so the later surfaces are not all rendered with a warning banner.
service.clearDiagnostic('bad id')

/* 3. Registered but not added: the add list names them. */
const disposeDemo = service.register({ id: WS, title: '演示工作台', description: '演示用', icon: 'book' }, ({ workbench }) => h('div', { className: 'demo-body' }, `DEMO:${workbench.id}`))
const disposeOther = service.register({ id: WS2, title: '另一个工作台' }, ({ workbench }) => h('div', null, `OTHER:${workbench.id}`))
check('page (registered, none added)', h(byName('main').component, pageProps()), [
  ['尚未添加工作台', true],
  ['演示工作台', true],
  ['另一个工作台', true],
  ['DEMO:', false],
])

/* 4. Added: the business panel renders, with its inputs. */
served = ADDED
await service.load()
check('page (added, business panel)', h(byName('main').component, pageProps()), [
  ['DEMO:demo.workbench', true],
  ['演示工作台', true],
  ['规划会', true],
  ['在会话旁打开', true],
  ['一条笔记', false],
])

/* 5. A panel receives the same inputs on both surfaces. */
let seen = null
const disposeProbe = service.register(
  { id: 'probe.workbench', title: 'Probe' },
  props => { seen = props; return h('div', null, 'PROBE') },
)
served = stateWith({ added: ['probe.workbench'], active: 'probe.workbench' })
await service.load()
check('page (probe panel)', h(byName('main').component, pageProps()), [['PROBE', true]])
if (seen === null) {
  failures.push('panel inputs: the panel was never rendered')
} else {
  const keys = Object.keys(seen).sort()
  // `t` and `sessionId` are part of the panel contract too; on the full page
  // there is no session, so it is undefined there.
  if (keys.join(',') !== 'actions,service,sessionId,t,workbench') failures.push(`panel inputs: got ${keys.join(',')}`)
  if (seen.sessionId !== undefined) failures.push(`panel inputs: the full page passed a session (${String(seen.sessionId)})`)
  const actionKeys = Object.keys(seen.actions).sort().join(',')
  const expectedActions = 'bindSession,note,openDocked,openFullPage,openSession,sessionId,sessions,setNote,startSession,workbenchId'
  if (actionKeys !== expectedActions) failures.push(`panel actions: got ${actionKeys}`)
  rendered.push('panel inputs (workbench, actions, service, sessionId, t)')
}
disposeProbe()

/* 5b. A `body` workbench owns its body: header + panel, no card around it. */
const disposeFrame = service.register(
  { id: 'frame.workbench', title: 'Frame WB', frame: 'body' },
  props => h('div', { className: 'frame-body', 'data-fill': String(props.actions.sessions.length) }, 'FULL-FRAME'),
)
served = stateWith({ added: ['frame.workbench'], active: 'frame.workbench' })
await service.load()
check('page (frame: body)', h(byName('main').component, pageProps()), [
  ['FULL-FRAME', true],
  ['nxw-frame-body', true],
  ['nxw-provider-body--fill', true],
  // The style block mentions every class, so assert the rendered attribute
  // instead: a full-frame workbench is not wrapped in a card, and its
  // conversation list stays collapsed until asked for.
  ['class="nxw-card"', false],
  ['class="nxw-frame-extras"', false],
])
/* 5d. A `none` workbench takes the whole body, rail included, and keeps one
 * control back to the frame's own views. Without that control the market and the
 * installed list would have no way in — the dead end this page shipped once. */
const disposeOwn = service.register(
  { id: 'own.workbench', title: 'Own WB', frame: 'none' },
  () => h('div', { className: 'own-body' }, 'WHOLE-BODY'),
)
served = stateWith({ added: ['own.workbench'], active: 'own.workbench' })
await service.load()
await service.loadCatalog()
check('page (frame: none)', h(byName('main').component, pageProps()), [
  ['WHOLE-BODY', true],
  ['nxw-provider-body--fill', true],
  ['nxw-exit', true],
  // No rail, no frame header: the panel is the page.
  ['aria-label="我的工作台"', false],
  ['class="nxw-frame-head"', false],
])
// The market still wins over the panel, so the way in is never a dead end.
check('page (frame: none + market view)', h(byName('main').component, {
  ...pageProps(),
  initialPane: 'market',
}), [
  ['工作台目录', true],
  ['WHOLE-BODY', false],
  ['我的工作台', true],
])
served = stateWith({ added: [WS], active: WS })
await service.load()
disposeOwn()

/* 5c. The view switch outranks the panel's own layout in every state. */
await service.loadCatalog()
/*
 * The page used to return the full-frame panel — or an empty-state card —
 * before it looked at the view, so these three cases rendered the panel while
 * the rail highlighted "市场". Each branch had been checked on its own; the
 * combination was not. */
check('page (frame: body + market view)', h(byName('main').component, {
  ...pageProps(),
  initialPane: 'market',
}), [
  ['工作台目录', true],
  ['FULL-FRAME', false],
  ['我的工作台', true],
])

served = stateWith({ added: [], active: null })
await service.load()
check('page (nothing added + market view)', h(byName('main').component, {
  ...pageProps(),
  initialPane: 'market',
}), [
  ['工作台目录', true],
  // The empty state used to hide the rail entirely, which left the market and
  // the authoring view with no way in.
  ['我的工作台', true],
])

served = stateWith({ added: [WS], active: WS })
await service.load()
disposeFrame()

/* 6. The docked surface: same panel, beside the conversation. */
served = ADDED
await service.load()
const tab = byName('sidebar.right.pane.tab')
check('dock (owned session)', h(tab.component, {
  ...tab.options.inject('sess-bound-1'),
  nav,
}), [
  ['DEMO:demo.workbench', true],
  ['切换工作台', true],
  ['一条笔记', false],
])

/* 7. The conversation-row mark: only for an owned conversation. */
const mark = byName('sidebar.session.row.trailing')
check('row mark (owned)', h(mark.component, { ...mark.options.inject(), sessionId: 'sess-bound-1' }), [
  ['属于工作台', true],
])
check('row mark (ordinary)', h(mark.component, { ...mark.options.inject(), sessionId: 'sess-other-1' }), [
  ['<svg', false],
])

/* 7b. The diagnostics banner renders the reason and the package facts. */
try {
  service.register({ id: 'bad id', title: 'Broken' }, () => null)
} catch {}
served = stateWith({ added: [WS], active: WS })
await service.load()
await service.loadBundles()
// The detail list is collapsed by default; a static render can only see the
// count and the control that opens it. The expanded list is checked in the
// jsdom harness, which can click.
check('page (diagnostics banner)', h(byName('main').component, pageProps()), [
  ['1 个工作台有问题', true],
  ['查看详情', true],
  ['bad id', false],
])
service.clearDiagnostic('bad id')

/* 7c. The market lists the catalog, and the installed view reconciles it. */
served = ADDED
await service.load()
await service.loadCatalog()
check('page (market view)', h(byName('main').component, {
  ...pageProps(),
  initialPane: 'market',
}), [
  ['工作台目录', true],
  ['演示工作台', true],
  ['安装', true],
  ['Web 版', true],
  ['市场', true],
  ['已安装', true],
])

check('page (installed view)', h(byName('main').component, {
  ...pageProps(),
  initialPane: 'installed',
}), [
  ['installedTitle', false],
  ['demo.workbench', true],
  ['v1.2.0', true],
])

/* 7d. The authoring view offers the guide, a form, and a picker. */
served = ADDED
await service.load()
check('page (author view)', h(byName('main').component, {
  ...pageProps(),
  initialPane: 'author',
}), [
  ['做一个工作台', true],
  ['阅读开发规范', true],
  ['包名', true],
  ['选择保存位置', true],
  ['生成包', true],
  ['检查这个目录', true],
])

/* 8. A provider that unregisters while added leaves an honest page. */
disposeDemo()
disposeOther()
check('page (provider unregistered)', h(byName('main').component, pageProps()), [
  ['还没有可用的工作台', true],
])

/* ================================================================== */
/* The matrix: every page state crossed with every view.               */
/*                                                                    */
/* This is the coverage whose absence let the page ship with a switch  */
/* that highlighted and did nothing, and with a rail that vanished in  */
/* the empty state. Each branch was tested alone; no test asked what   */
/* happens when one branch is active and the user picks another view.  */
/*                                                                    */
/* It runs last on purpose: "no plugin registered" is the real state   */
/* here, reached by disposing the demo providers rather than by        */
/* editing `service.providers` — which hands out a copy, so the first  */
/* version of this list silently tested the wrong thing.               */
/* ================================================================== */

/** The rail is present when its own navigation label is in the markup. */
const RAIL = 'aria-label="切换工作台"'

const PANE_STATES = [
  {
    name: 'no plugin registered',
    setup: async () => {
      served = stateWith({ added: [], active: null })
      await service.load()
      return { body: '还没有可用的工作台', rail: true, cleanup: () => {} }
    },
  },
  {
    name: 'nothing added',
    setup: async () => {
      const dispose = service.register({ id: 'spare.workbench', title: 'Spare WB' }, () => h('div', null, 'SPARE-PANEL'))
      served = stateWith({ added: [], active: null })
      await service.load()
      return { body: '尚未添加工作台', rail: true, cleanup: dispose }
    },
  },
  {
    name: 'card frame',
    setup: async () => {
      const dispose = service.register({ id: 'card.workbench', title: 'Card WB' }, () => h('div', null, 'CARD-PANEL'))
      served = stateWith({ added: ['card.workbench'], active: 'card.workbench' })
      await service.load()
      return { body: 'CARD-PANEL', rail: true, cleanup: dispose }
    },
  },
  {
    name: 'body frame',
    setup: async () => {
      const dispose = service.register({ id: 'body.workbench', title: 'Body WB', frame: 'body' }, () => h('div', null, 'BODY-PANEL'))
      served = stateWith({ added: ['body.workbench'], active: 'body.workbench' })
      await service.load()
      return { body: 'BODY-PANEL', rail: true, cleanup: dispose }
    },
  },
  {
    name: 'none frame',
    setup: async () => {
      const dispose = service.register({ id: 'none.workbench', title: 'None WB', frame: 'none' }, () => h('div', null, 'NONE-PANEL'))
      served = stateWith({ added: ['none.workbench'], active: 'none.workbench' })
      await service.load()
      // Deliberate: the panel owns the page, and the floating control that
      // restores the rail is checked in the browser harness, where it can click.
      return { body: 'NONE-PANEL', rail: false, cleanup: dispose }
    },
  },
]

for (const scenario of PANE_STATES) {
  const { body, rail, cleanup } = await scenario.setup()

  check(`matrix ${scenario.name} x workbench`, h(byName('main').component, { ...pageProps(), initialPane: 'workbench' }), [
    [body, true],
    [RAIL, rail],
  ])

  // Every other view wins over the state's own body. This is the assertion that
  // would have failed before the first commit of this series.
  for (const [pane, marker] of [['market', '工作台目录'], ['installed', '已安装的工作台'], ['author', '新建工作台包']]) {
    check(`matrix ${scenario.name} x ${pane}`, h(byName('main').component, { ...pageProps(), initialPane: pane }), [
      [marker, true],
      [body, false],
      // Leaving the workbench view always brings the rail back, so a `none`
      // panel is never a one-way door.
      [RAIL, true],
    ])
  }

  cleanup()
}

/* ------------------------------------------------------------------ */
/* Cleanup and report.                                                 */
/* ------------------------------------------------------------------ */

for (const effect of effects.reverse()) {
  try {
    effect?.()
  } catch (error) {
    failures.push(`dispose: ${error instanceof Error ? error.message : String(error)}`)
  }
}
if (provided.workbenches !== undefined) failures.push('the service was not disposed')

console.log(`render.client: ${String(rendered.length)} surfaces`)
for (const line of rendered) console.log(`  ok  ${line}`)
if (failures.length > 0) {
  for (const line of failures) console.error(`  FAIL ${line}`)
  process.exit(1)
}
console.log('render.client: ok')
