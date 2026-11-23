/**
 * Render the browser half with the real React, without a browser.
 *
 * This is a build-time check, not part of `npm test`: it needs React and
 * react-dom, which a plain-JS plugin does not depend on. Point it at any
 * install that has them, normally the DSH checkout:
 *
 *   node tests/render.client.mjs --react <path to a node_modules that holds react + react-dom>
 *
 * It loads `client.js` exactly as the module loader does, runs `apply`, loads a
 * seeded snapshot through the stubbed fetch, then renders the sidebar icon, the
 * page (empty and populated), and the Session badge to static markup. A
 * component that throws -- which blanks the whole panel at runtime -- fails
 * here instead of in the browser.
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
const worktableId = 'wt_seed000001'
const secondId = 'wt_seed000002'
const SEED = {
  version: 1,
  meta: { createdAt: now, updatedAt: now },
  settings: { selectedWorktableId: worktableId },
  worktables: [
    { id: worktableId, title: '客户项目', description: '本季度交付', icon: 'folder', color: 1, pinned: true, createdAt: now, updatedAt: now },
    { id: secondId, title: '内部研发', description: '', icon: 'layers', color: 2, pinned: false, createdAt: now, updatedAt: now },
  ],
  projects: [
    { id: 'prj_1', worktableId, name: '官网改版', note: '先做首页', status: 'active', createdAt: now, updatedAt: now },
    { id: 'prj_2', worktableId, name: '数据看板', note: '', status: 'paused', createdAt: now, updatedAt: now },
  ],
  sessions: [
    { sessionId: 'sess-bound-0001', worktableId, title: '规划会', workspaceId: 'ws_1', boundAt: now, lastOpenedAt: now },
  ],
  activities: [
    { id: 'act_1', worktableId, kind: 'worktable-created', params: { title: '客户项目' }, at: now - 60_000 },
    { id: 'act_2', worktableId, kind: 'project-added', params: { name: '官网改版' }, at: now - 30_000 },
    { id: 'act_3', worktableId, kind: 'session-bound', params: { title: '规划会' }, at: now - 5_000 },
  ],
}

const SESSIONS = {
  ids: ['sess-bound-0001', 'sess-other-0002'],
  byId: {
    'sess-bound-0001': { id: 'sess-bound-0001', displayTitle: '规划会', running: false },
    'sess-other-0002': { id: 'sess-other-0002', displayTitle: '普通会话', running: false },
  },
  phase: 'ready',
  projectionsBySession: {},
}

const WORKSPACES = {
  items: [
    { workspaceId: 'ws_1', path: '/tmp/ws-1', title: 'project-one', sessionIds: [], createdAt: '', updatedAt: '' },
  ],
  archivedSessionIds: [],
  pinnedSessionIds: [],
  state: 'idle',
  phase: 'ready',
  error: null,
}

let served = SEED
globalThis.document = { baseURI: 'http://127.0.0.1:3080/', activeElement: null }
Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN' }, configurable: true })
globalThis.fetch = async () => ({
  ok: true,
  status: 200,
  text: async () => JSON.stringify({ ok: true, state: served }),
})

/* ------------------------------------------------------------------ */
/* Load the module the way the loader does.                            */
/* ------------------------------------------------------------------ */

let registration = null
globalThis.window = {
  __ModuleLoader__: {
    load(entry) {
      registration = entry
    },
  },
}

// The module body only reaches for the loader global; evaluate it in this realm.
new Function('window', 'fetch', 'document', 'navigator', source)(globalThis.window, globalThis.fetch, globalThis.document, globalThis.navigator)
if (registration === null) throw new Error('client.js did not register a module')
if (registration.id !== 'dsh-nx-worktable') throw new Error(`unexpected module id: ${registration.id}`)

const moduleExports = registration.factory(name => {
  if (name === 'react') return React
  throw new Error(`unexpected require: ${name}`)
})

/* ------------------------------------------------------------------ */
/* A minimal Cordis-ish client context.                                */
/* ------------------------------------------------------------------ */

const dictionaries = {}
const effects = []
const provided = {}
const registrations = []
let nextDispose = 0

const ctx = {
  effect(factory, label) {
    const dispose = factory()
    effects.push({ dispose, label })
    return () => { dispose?.() }
  },
  locale: {
    register(namespace, values) {
      dictionaries[namespace] = values
      return () => {}
    },
    bind(namespace) {
      const dict = () => dictionaries[namespace] ?? {}
      return key => (dict().zh ?? {})[key] ?? key
    },
  },
  reflect: {
    provide(name, value) {
      provided[name] = value
      return () => { delete provided[name] }
    },
  },
  slots: {
    inject(name, callback) {
      effects.push({ dispose: () => {}, label: `inject:${name}` })
      const effect = callback()
      if (typeof effect === 'function') effects.push({ dispose: effect, label: `slot:${name}` })
      return () => {}
    },
    register(options, component) {
      registrations.push({ options, component })
      nextDispose += 1
      return () => {}
    },
  },
  get(name) {
    if (name === 'uiWorkspace') {
      return {
        openSession() {},
        connectWorkspace: async () => 'sess-new-0003',
        pickDirectory: async () => '/tmp/ws-picked',
      }
    }
    if (name === 'workspaces') {
      return { create: async () => ({ workspaceId: 'ws_2' }) }
    }
    if (name === 'layout') return { selectPanel() {} }
    return undefined
  },
}
const moduleObject = { ...moduleExports }
if (typeof moduleObject.apply !== 'function') throw new Error('client module has no apply()')
moduleObject.apply(ctx)

/* ------------------------------------------------------------------ */
/* Render every registration.                                          */
/* ------------------------------------------------------------------ */

const service = provided.worktables
if (service === undefined) throw new Error('the client half did not provide ctx.worktables')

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

const byName = key => registrations.find(entry => entry.options.name === key)

const panel = byName('main')
check('main panel (loading)', h(panel.component, {
  ...panel.options.inject?.() ?? {},
  useSessions: selector => selector(SESSIONS),
  useWorkspaces: selector => selector(WORKSPACES),
}), [['nxw-page', false], ['nxw-spin', true]])

await service.load()

check('main panel (populated)', h(panel.component, {
  ...panel.options.inject?.() ?? {},
  useSessions: selector => selector(SESSIONS),
  useWorkspaces: selector => selector(WORKSPACES),
}), [
  ['客户项目', true],
  ['添加了项目「官网改版」', true],
  ['内部研发', true],
  ['本季度交付', true],
  ['nxw-tabs', true],
])

check('main panel (projects tab)', h(panel.component, {
  ...panel.options.inject?.() ?? {},
  initialTab: 'projects',
  useSessions: selector => selector(SESSIONS),
  useWorkspaces: selector => selector(WORKSPACES),
}), [
  ['官网改版', true],
  ['先做首页', true],
  ['数据看板', true],
  ['暂停', true],
])

check('main panel (sessions tab)', h(panel.component, {
  ...panel.options.inject?.() ?? {},
  initialTab: 'sessions',
  useSessions: selector => selector(SESSIONS),
  useWorkspaces: selector => selector(WORKSPACES),
}), [
  ['规划会', true],
  ['添加已有会话', true],
  ['普通会话', true],
  ['新建会话', true],
  ['项目一', false],
])


served = {
  ...SEED,
  worktables: [],
  projects: [],
  sessions: [],
  activities: [],
  settings: { selectedWorktableId: null },
}
await service.load()

check('main panel (empty)', h(panel.component, {
  ...panel.options.inject?.() ?? {},
  useSessions: selector => selector(SESSIONS),
  useWorkspaces: selector => selector(WORKSPACES),
}), [
  ['还没有工作台', true],
  ['建第一个工作台', true],
])

const icon = byName('sidebar.panellist')
check('sidebar icon', h(icon.component, { size: 20, active: false }), [['svg', true]])

served = SEED
await service.load()

/* A contributed panel: registered by another plugin, rendered as a tab. */
const disposePanel = service.register({ title: '扩展面板', description: '来自其他插件' }, () => h('div', null, 'PANEL-BODY'))
check('main panel (contributed tab)', h(panel.component, {
  ...panel.options.inject?.() ?? {},
  useSessions: selector => selector(SESSIONS),
  useWorkspaces: selector => selector(WORKSPACES),
}), [['扩展面板', true]])
disposePanel()
check('main panel (contribution removed)', h(panel.component, {
  ...panel.options.inject?.() ?? {},
  useSessions: selector => selector(SESSIONS),
  useWorkspaces: selector => selector(WORKSPACES),
}), [['扩展面板', false]])

const badge = byName('sidebar.session.row.trailing')
check('session badge (bound)', h(badge.component, {
  ...badge.options.inject?.() ?? {},
  sessionId: 'sess-bound-0001',
}), [['客户项目', true]])

check('session badge (unbound)', h(badge.component, {
  ...badge.options.inject?.() ?? {},
  sessionId: 'sess-other-0002',
}), [['<svg', false]])

/* ------------------------------------------------------------------ */
/* Cleanup and report.                                                 */
/* ------------------------------------------------------------------ */

for (const effect of effects.reverse()) {
  try {
    effect.dispose?.()
  } catch (error) {
    failures.push(`dispose ${effect.label}: ${error instanceof Error ? error.message : String(error)}`)
  }
}
if (provided.worktables !== undefined) failures.push('the service was not disposed')

console.log(`render.client: ${String(rendered.length)} surfaces`)
for (const line of rendered) console.log(`  ok  ${line}`)
if (failures.length > 0) {
  for (const line of failures) console.error(`  FAIL ${line}`)
  process.exit(1)
}
console.log('render.client: ok')
