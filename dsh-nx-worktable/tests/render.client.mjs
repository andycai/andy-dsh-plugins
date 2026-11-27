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
    folders: {},
    acks: {},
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

/*
 * The Host's conversation runtime, as the frame sees it: rows from
 * `sessions.list` and live flags from `uiSession.sessionStatus`. The harness
 * mutates the flags between checks so each control-room state is rendered from
 * the same source the browser would use — not from props.
 */
let jobsBySession = {}
const sessionList = {
  getSnapshot: () => ({
    byId: {
      'sess-bound-1': { id: 'sess-bound-1', displayTitle: '规划会', updatedAt: now, running: false, cwd: '/tmp/project' },
      'sess-other-1': { id: 'sess-other-1', displayTitle: '普通会话', updatedAt: now, running: false },
    },
    phase: 'ready',
    jobsBySession,
  }),
  subscribe: () => () => {},
}
let sessionStatuses = new Map()
const statusStore = {
  getSnapshot: () => sessionStatuses,
  subscribe: () => () => {},
}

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
    if (name === 'sessions') return { list: sessionList }
    if (name === 'uiSession') return { sessionStatus: statusStore }
    if (name === 'uiConversation') return { binding: () => undefined }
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
/** A main-slot panel by its key: the two pages are separate registrations. */
const byKey = key => registrations.find(entry => entry.options.name === 'main' && entry.options.key === key)
const nav = {
  openSession() {},
  openWorktable() {},
  openDock() { return true },
  startWorkbenchSession: async () => 'sess-new-1',
}

/** The sidebar drawer: the product's front door. */
const drawerProps = () => ({
  ...byName('sidebar.footer.action').options.inject(),
  nav,
})

/** The workbenches page, optionally on another tab. */
// The tab is module scope in the browser, so it persists across renders here
// too; every check states the tab it is about rather than inheriting one.
const pageProps = (tab = 'mine') => {
  moduleExports.__test.setTab(tab)
  return { ...byKey('nx-worktable').options.inject(), nav }
}

/** The make-a-workbench page. */
const authorProps = () => ({ ...byKey('nx-worktable-author').options.inject(), nav })

/**
 * The panel's real host.
 *
 * The management page no longer renders a panel, so a check that wants to see
 * one renders the docked seat — the surface that hosts the same component when
 * the split cannot anchor. Using the real host keeps these checks honest: if the
 * docked seat stops passing the panel its props, they fail here.
 */
const dockedPanel = (sessionId = 'sess-bound-1') => {
  const seat = byName('sidebar.right.pane.tab')
  return h(seat.component, { ...seat.options.inject(sessionId), nav })
}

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

/* 3. Registered but not added: they are listed as available.
 *
 * This is the removal escape hatch. A workbench removed from the drawer is still
 * installed and still registered, so it must be named somewhere an "Add" button
 * sits — otherwise removing it is a one-way door. */
const disposeDemo = service.register({ id: WS, title: '演示工作台', description: '演示用', icon: 'book' }, ({ workbench }) => h('div', { className: 'demo-body' }, `DEMO:${workbench.id}`))
const disposeOther = service.register({ id: WS2, title: '另一个工作台' }, ({ workbench }) => h('div', null, `OTHER:${workbench.id}`))
check('page (registered, none added)', h(byName('main').component, pageProps()), [
  ['可以添加', true],
  ['演示工作台', true],
  ['另一个工作台', true],
  ['DEMO:', false],
])

/* 4. The merged page: one surface for add, install, watch and make.
 *
 * The assertions that matter are the absences: no business panel (its only host
 * is the split), and no second copy of the sidebar list under another name. */
served = ADDED
await service.load()
check('page (one page, three tabs)', h(byName('main').component, pageProps()), [
  ['工作台', true],
  ['已添加', true],
  ['市场', true],
  ['已安装的包', true],
  ['DEMO:demo.workbench', false],
  // The old rail duplicated the sidebar list under this name.
  ['我的工作台', false],
  // Making a workbench is the drawer's own icon, not a third page-level entry.
  ['>制作工作台<', false],
])

/* The one entry for making a workbench is the drawer's spark icon. */
const drawerView = h(byName('sidebar.footer.action').component, drawerProps())
check('drawer (the make entry is the icon)', drawerView, [
  ['aria-label="生成一个新的工作台包，并立刻安装、打开它"', true],
])

/* 4b. The drawer is the list of what the user has: cards, and one way to make more. */
check('drawer (section header)', h(byName('sidebar.footer.action').component, drawerProps()), [
  // A section header like the Host's own "Workspaces" row: a title on the left,
  // icon buttons on the right, and the title never hidden.
  ['nxw-drawer-title', true],
  ['>工作台<', true],
  // Three entries, one meaning each: the list, making one, the market.
  ['aria-label="打开工作台列表"', true],
  ['aria-label="生成一个新的工作台包，并立刻安装、打开它"', true],
  ['aria-label="打开工作台市场"', true],
  ['演示工作台', true],
  // No fake "default workbench", and no full-width row duplicating an icon.
  ['控制室', false],
  ['class="nxw-drawer-create"', false],
])
// A folder is what a card promises, so a workbench with one says so.
served = stateWith({
  added: [WS],
  active: WS,
  folders: { [WS]: '/tmp/project' },
  sessionBindings: { 'sess-bound-1': WS },
})
await service.load()
check('drawer (folder and count)', h(byName('sidebar.footer.action').component, drawerProps()), [
  ['/tmp/project', true],
  ['1 个会话', true],
])
/* A removed workbench is offered back on the management page, not lost. */
check('page (removed workbench is re-addable)', h(byName('main').component, pageProps()), [
  ['可以添加', true],
  ['另一个工作台', true],
])
served = ADDED
await service.load()

/* 5. A panel receives the same inputs on both surfaces. */
let seen = null
const disposeProbe = service.register(
  { id: 'probe.workbench', title: 'Probe' },
  props => { seen = props; return h('div', null, 'PROBE') },
)
served = stateWith({ added: ['probe.workbench'], active: 'probe.workbench' })
await service.load()
check('dock (probe panel)', dockedPanel(), [['PROBE', true]])
if (seen === null) {
  failures.push('panel inputs: the panel was never rendered')
} else {
  const keys = Object.keys(seen).sort()
  // `t` and `sessionId` are part of the panel contract too: docked beside a
  // conversation, the panel receives that conversation's id.
  if (keys.join(',') !== 'actions,service,sessionId,t,workbench') failures.push(`panel inputs: got ${keys.join(',')}`)
  if (seen.sessionId !== 'sess-bound-1') failures.push(`panel inputs: the docked seat passed ${String(seen.sessionId)}`)
  const actionKeys = Object.keys(seen.actions).sort().join(',')
  const expectedActions = 'artifacts,bindSession,embed,folder,mountArtifact,note,openDocked,openFullPage,openSession,pickFolder,sessionId,sessions,setFolder,setNote,startSession,workbenchId'
  if (actionKeys !== expectedActions) failures.push(`panel actions: got ${actionKeys}`)
  rendered.push('panel inputs (workbench, actions, service, sessionId, t)')
}
disposeProbe()

/* 5b. The split gives its panel the whole pane, whatever its frame says. */
const disposeFrame = service.register(
  { id: 'frame.workbench', title: 'Frame WB', frame: 'body' },
  props => h('div', { className: 'frame-body', 'data-fill': String(props.actions.sessions.length) }, 'FULL-FRAME'),
)
served = stateWith({ added: ['frame.workbench'], active: 'frame.workbench' })
await service.load()
check('dock (frame: body)', dockedPanel(), [
  ['FULL-FRAME', true],
  ['nxw-provider-body--fill', true],
])
/* 5d. A `none` workbench draws its own chrome, so the split drops its title bar
 * — but keeps a floating close, or the user is stranded in a page whose
 * navigation no longer exists. This is the dead end the old page shipped once. */
const disposeOwn = service.register(
  { id: 'own.workbench', title: 'Own WB', frame: 'none' },
  () => h('div', { className: 'own-body' }, 'WHOLE-BODY'),
)
served = stateWith({ added: ['own.workbench'], active: 'own.workbench' })
await service.load()
await service.loadCatalog()
check('page (frame: none does not own the page)', h(byName('main').component, pageProps()), [
  // A panel that owns its surface still does not own the management page: the
  // page keeps its own tabs, and the panel stays in the split.
  ['WHOLE-BODY', false],
  ['已安装的包', true],
])
served = stateWith({ added: [WS], active: WS })
await service.load()
disposeOwn()
await service.loadCatalog()

/*
 * The sections are not views any more: adding, installing, watching and making
 * are on one page, so every one of them is reachable whatever is added.
 */
for (const [label, patch] of [
  ['nothing added', { added: [], active: null }],
  ['a body-frame workbench', { added: ['frame.workbench'], active: 'frame.workbench' }],
]) {
  served = stateWith(patch)
  await service.load()
  check(`page (tabs always present: ${label})`, h(byName('main').component, pageProps()), [
    ['已添加', true],
    ['市场', true],
    ['已安装的包', true],
  ])
}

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

/* 7c. The market and the installed list are sections of the same page. */
served = ADDED
await service.load()
await service.loadCatalog()
check('page (market tab)', h(byKey('nx-worktable').component, pageProps('market')), [
  ['演示工作台', true],
  ['安装', true],
  ['Web 版', true],
  // The tabs are the navigation; there is no rail and no second list. The
  // installed *page* is not rendered, only its tab label.
  ['我的工作台', false],
  ['刷新安装信息', false],
])
check('page (installed tab)', h(byKey('nx-worktable').component, pageProps('installed')), [
  ['demo.workbench', true],
  ['v1.2.0', true],
])

/* 7d. Making a workbench is its own page, with the guide, a form and a picker. */
check('page (author page)', h(byKey('nx-worktable-author').component, authorProps()), [
  ['阅读开发规范', true],
  ['包名', true],
  ['选择保存位置', true],
  ['生成包', true],
  ['检查这个目录', true],
  // One heading, not two: the page does not repeat the form's own title.
  ['返回会话', true],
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

/* ------------------------------------------------------------------ */
/* The control room.                                                   */
/* ------------------------------------------------------------------ */

/*
 * The control room is the frame's only view of *what a workbench is doing*.
 * These checks drive the Host's own stores, so the states rendered here are the
 * ones the browser would derive — including the two that are easy to get wrong:
 * an acknowledged 'run ended' stops glowing but stays true, and a replacement
 * question is a new identity that lights up again.
 */
const disposeConsoleDemo = service.register(
  { id: WS, title: '演示工作台', description: '演示用', icon: 'book' },
  ({ workbench }) => h('div', { className: 'demo-body' }, `DEMO:${workbench.id}`),
)
served = ADDED
await service.load()

jobsBySession = { 'sess-bound-1': [{ status: 'running', startedAt: Date.now() - 12_000 }] }
sessionStatuses = new Map([['sess-bound-1', { running: true, pendingInteraction: null }]])
service.runtime.refresh()
check('row (running)', h(byName('main').component, pageProps()), [
  ['运行中', true],
  ['只读镜像', true],
  ['>确认</button>', false],
])

jobsBySession = {}
sessionStatuses = new Map([['sess-bound-1', { running: false, pendingInteraction: { key: 'k1', kind: 'approval' } }]])
service.runtime.refresh()
check('row (needs you)', h(byName('main').component, pageProps()), [
  ['需要你', true],
  ['>确认</button>', true],
])

/** The identity the browser computes for one pending question. */
const needIdentity = (id, kind, key) => 'need:' + JSON.stringify([id, kind, key])

served = stateWith({
  added: [WS],
  active: WS,
  sessionBindings: { 'sess-bound-1': WS },
  recentSessions: { [WS]: 'sess-bound-1' },
  acks: { 'sess-bound-1': needIdentity('sess-bound-1', 'approval', 'k1') },
})
await service.load()
check('row (acknowledged)', h(byName('main').component, pageProps()), [
  ['需要你', true],
  ['>确认</button>', false],
])

// Same kind, different identity: acknowledging one question must not
// acknowledge the next one.
sessionStatuses = new Map([['sess-bound-1', { running: false, pendingInteraction: { key: 'k2', kind: 'approval' } }]])
service.runtime.refresh()
check('row (replacement question)', h(byName('main').component, pageProps()), [
  ['>确认</button>', true],
])

jobsBySession = {}
sessionStatuses = new Map([['sess-bound-1', { running: false, completionUnread: true, pendingInteraction: null }]])
service.runtime.refresh()
served = ADDED
await service.load()
check('row (run ended)', h(byName('main').component, pageProps()), [
  ['本轮已结束', true],
  // The statement that keeps "ended" from reading as "succeeded" survived the
  // console grid: it now sits on the row whose status it qualifies.
  ['不代表任务成功', true],
])

const disposeIdle = service.register({ id: 'idle.workbench', title: 'Idle WB' }, () => null)
served = stateWith({ added: [WS, 'idle.workbench'], active: WS, sessionBindings: { 'sess-bound-1': WS } })
await service.load()
check('row (unbound workbench)', h(byName('main').component, pageProps()), [
  ['未设置目录', true],
])
disposeIdle()

/* ------------------------------------------------------------------ */
/* Composition: one workbench rendering another.                       */
/* ------------------------------------------------------------------ */

/*
 * This is what makes a workspace-shaped workbench possible without the frame
 * knowing anything about tiling. The rules under test are the ones that keep it
 * from becoming an infinite regress: a panel may embed a *registered* panel,
 * never itself, and never deeper than the cap.
 */
const disposeEmbedTarget = service.register(
  { id: 'embed.target', title: 'Embed Target' },
  () => h('div', { className: 'embed-target' }, 'EMBEDDED-TARGET'),
)
const disposeEmbedHost = service.register(
  { id: 'embed.host', title: 'Embed Host' },
  ({ actions }) => h('div', { className: 'embed-host' },
    h('span', null, 'HOST:'),
    actions.embed('embed.target'),
    // Self-embedding is refused rather than recursing.
    actions.embed('embed.host') === null ? h('span', null, 'SELF-REFUSED') : h('span', null, 'SELF-ALLOWED'),
    // An unregistered id is refused too.
    actions.embed('not.registered') === null ? null : h('span', null, 'UNKNOWN-ALLOWED'),
  ),
)
served = stateWith({ added: ['embed.host'], active: 'embed.host' })
await service.load()
check('dock (embedded workbench)', dockedPanel(), [
  ['HOST:', true],
  ['EMBEDDED-TARGET', true],
  ['SELF-REFUSED', true],
  ['SELF-ALLOWED', false],
  ['UNKNOWN-ALLOWED', false],
])

/*
 * The cap: A embeds B, B embeds C, and C is the last level allowed to embed —
 * its own attempt at D is refused. So the deepest panel renders, and the one
 * past it does not, which is what stops two workspace-shaped workbenches from
 * nesting forever.
 */
const disposeDeepD = service.register(
  { id: 'deep.d', title: 'Deep D' },
  () => h('div', null, 'PAST-THE-CAP'),
)
const disposeDeepC = service.register(
  { id: 'deep.c', title: 'Deep C' },
  ({ actions }) => h('div', null, 'C:', actions.embed('deep.d') ?? h('span', null, 'D-REFUSED')),
)
const disposeDeepB = service.register(
  { id: 'deep.b', title: 'Deep B' },
  ({ actions }) => h('div', null, 'B:', actions.embed('deep.c')),
)
const disposeDeepA = service.register(
  { id: 'deep.a', title: 'Deep A' },
  ({ actions }) => h('div', null, 'A:', actions.embed('deep.b')),
)
served = stateWith({ added: ['deep.a'], active: 'deep.a' })
await service.load()
check('dock (embed depth cap)', dockedPanel(), [
  ['A:', true],
  ['B:', true],
  ['C:', true],
  ['D-REFUSED', true],
  ['PAST-THE-CAP', false],
])
disposeDeepA()
disposeDeepB()
disposeDeepC()
disposeDeepD()
disposeEmbedHost()
disposeEmbedTarget()

/* The folder is a Host fact, and the workbench row has to show it rather than
 * invent one. */
served = stateWith({ added: [WS], active: WS, sessionBindings: { 'sess-bound-1': WS }, folders: { [WS]: '/tmp/project' } })
await service.load()
check('page (workbench folder)', h(byName('main').component, pageProps()), [
  ['/tmp/project', true],
  // The folder says how many conversations it holds, which is the fact that
  // makes it worth showing at all.
  ['1 个会话', true],
])

disposeConsoleDemo()
// Reset for the matrix, which asserts each view against each page state.
sessionStatuses = new Map()
jobsBySession = {}
service.runtime.refresh()

/*
 * Every page state, on the one page.
 *
 * The matrix used to cross states with five views. The views are gone — adding,
 * installing, watching and making are sections — so what is left to cross is
 * the states themselves. Each one must still show every section, because a page
 * that hides its market from a user with no workbench is the dead end this file
 * has already shipped once.
 */
const PAGE_STATES = [
  {
    name: 'no plugin registered',
    setup: async () => {
      served = stateWith({ added: [], active: null })
      await service.load()
      return { marker: '还没有可用的工作台', cleanup: () => {} }
    },
  },
  {
    name: 'nothing added',
    setup: async () => {
      const dispose = service.register({ id: 'spare.workbench', title: 'Spare WB' }, () => h('div', null, 'SPARE-PANEL'))
      served = stateWith({ added: [], active: null })
      await service.load()
      return { marker: 'Spare WB', cleanup: dispose }
    },
  },
  {
    name: 'card frame',
    setup: async () => {
      const dispose = service.register({ id: 'card.workbench', title: 'Card WB' }, () => h('div', null, 'CARD-PANEL'))
      served = stateWith({ added: ['card.workbench'], active: 'card.workbench' })
      await service.load()
      return { marker: 'Card WB', cleanup: dispose }
    },
  },
  {
    name: 'none frame',
    setup: async () => {
      const dispose = service.register({ id: 'none.workbench', title: 'None WB', frame: 'none' }, () => h('div', null, 'NONE-PANEL'))
      served = stateWith({ added: ['none.workbench'], active: 'none.workbench' })
      await service.load()
      return { marker: 'None WB', cleanup: dispose }
    },
  },
]

for (const scenario of PAGE_STATES) {
  const { marker, cleanup } = await scenario.setup()
  check(`matrix ${scenario.name}`, h(byName('main').component, pageProps()), [
    [marker, true],
    // No rail: the page's own tabs are the navigation.
    [RAIL, false],
    ['市场', true],
    ['已安装的包', true],
    // The panel never renders here, whatever its frame says.
    ['CARD-PANEL', false],
    ['NONE-PANEL', false],
  ])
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
