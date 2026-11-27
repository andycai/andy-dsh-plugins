/**
 * Render the drawer and both pages to one static HTML file, with the real
 * React and the Host's own design tokens.
 *
 * Not a test: the harnesses already assert the words. This exists because the
 * two things that were rejected were layout problems, and layout is not
 * something a string assertion can see.
 *
 *   node tests/preview.pages.mjs --react <node_modules with react + react-dom>
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)
const args = process.argv.slice(2)
const at = args.findIndex(arg => arg === '--react')
const root = at >= 0 ? args[at + 1] : undefined
if (root === undefined) { console.log('preview: pass --react <dir>'); process.exit(0) }

function resolveReact(base) {
  const bases = [base]
  try {
    for (const entry of readdirSync(path.join(base, '.pnpm'))) {
      if (entry.startsWith('react@') || entry.startsWith('react-dom@')) bases.push(path.join(base, '.pnpm', entry, 'node_modules'))
    }
  } catch {}
  for (const candidate of bases) {
    try {
      const from = createRequire(path.join(candidate, 'noop.js'))
      const React = from('react')
      const server = from('react-dom/server')
      if (typeof server.renderToStaticMarkup === 'function') return { React, render: server.renderToStaticMarkup }
    } catch {}
  }
  return undefined
}

const runtime = resolveReact(root)
const h = runtime.React.createElement
const dir = path.dirname(new URL(import.meta.url).pathname)
const source = readFileSync(path.join(dir, '..', 'client.js'), 'utf8')

const BT = String.fromCharCode(96)
const styleFrom = source.indexOf(BT, source.indexOf('const STYLES = ' + BT)) + 1
const STYLES = source.slice(styleFrom, source.indexOf(BT, styleFrom))

const now = Date.now()
const state = {
  version: 1,
  added: ['probe.layout', 'probe.kanban'],
  pinned: ['probe.layout'],
  favorites: [],
  active: 'probe.layout',
  sessionBindings: {},
  recentSessions: {},
  notes: {},
  hiddenWorkspaces: {},
  folders: { 'probe.layout': '/Users/andy/Workspace/github/andycai/andy-dsh-plugins/dsh-nx-worktable' },
  acks: {},
}

globalThis.document = { baseURI: 'http://127.0.0.1:3080/', activeElement: null }
Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN' }, configurable: true })
const catalog = {
  title: '工作台目录', description: '随附并发布的工作台', manager: true, bundlesAvailable: true,
  entries: [
    { name: 'probe.layout', title: 'Workspace 布局', description: '多标签、可停靠的项目布局', version: '1.2.0', webNative: true, source: 'local', installable: true, installed: true },
    { name: 'probe.files', title: '文件', description: '项目文件浏览与编辑', version: '0.4.1', webNative: true, source: 'local', installable: true, installed: false },
  ],
}
globalThis.fetch = async url => {
  if (String(url).includes('/catalog')) return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, catalog }) }
  if (String(url).includes('/bundles')) {
    return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, available: true,
      bundles: [{ name: 'dsh-nx-worktable', version: '1.2.0', installed: true, enabled: true, removable: false }] }) }
  }
  return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, state }) }
}

let registration = null
globalThis.window = { __ModuleLoader__: { load(entry) { registration = entry } } }
new Function('window', source)(globalThis.window)
const moduleExports = registration.factory(name => {
  if (name === 'react') return runtime.React
  throw new Error('unexpected require: ' + name)
})

const registrations = []
const dictionaries = {}
const provided = {}
const sessionList = { getSnapshot: () => ({ byId: {}, phase: 'ready', jobsBySession: {} }), subscribe: () => () => {} }
const statusStore = { getSnapshot: () => new Map(), subscribe: () => () => {} }
const ctx = {
  effect(factory) { const dispose = factory(); return () => { dispose?.() } },
  locale: {
    // The plugin registers one namespace; binding it is what turns keys into
    // strings, and a preview showing keys is a preview of nothing.
    register(namespace, values) { dictionaries[namespace] = values; return () => {} },
    bind: namespace => (key, params) => {
      let value = dictionaries[namespace]?.zh?.[key] ?? key
      for (const [name, replacement] of Object.entries(params ?? {})) {
        value = value.split('{' + name + '}').join(String(replacement))
      }
      return value
    },
  },
  reflect: { provide(name, value) { provided[name] = value; return () => {} } },
  slots: {
    inject(name, callback) { callback(); return () => {} },
    register(options, component) { registrations.push({ options, component }); return () => {} },
  },
  inject(names, callback) {
    // Cordis exposes the named services as getters on the injected scope.
    const scope = Object.create(this)
    for (const name of names) Object.defineProperty(scope, name, { get: () => this.get(name) })
    callback(scope)
    return () => {}
  },
  get(name) {
    if (name === 'layout') return { selectPanel() {} }
    if (name === 'sessions') return { list: sessionList }
    if (name === 'uiSession') return { sessionStatus: statusStore }
    if (name === 'uiConversation') return { binding: () => undefined }
    if (name === 'sidebarRight') return { openTab() {} }
    if (name === 'sidebarRightTabs') return { register: () => () => {} }
    if (name === 'uiWorkspace') return { openSession() {}, connectWorkspace: async () => 's', pickDirectory: async () => '/tmp' }
    return undefined
  },
}
moduleExports.apply(ctx)

const service = provided.workbenches
service.register({ id: 'probe.layout', title: 'Workspace 布局', description: '多标签、可停靠的项目布局', icon: 'grid' }, () => null)
service.register({ id: 'probe.files', title: '文件', description: '项目文件浏览与编辑', icon: 'folder' }, () => null)
service.register({ id: 'probe.kanban', title: '项目看板', description: '看板视图', icon: 'layers' }, () => null)
await service.load()
await service.loadCatalog().catch(() => {})
await service.loadBundles().catch(() => {})

const nav = {
  openSession() {}, openWorktable() {}, openDock() { return true },
  startWorkbenchSession: async () => 's', openWorkbenches() {}, openAuthor() {}, closeManagement() {},
}
const byKey = key => registrations.find(entry => entry.options.name === 'main' && entry.options.key === key)
const drawer = registrations.find(entry => entry.options.name === 'sidebar.footer.action')
const body = reg => runtime.render(h(reg.component, { ...reg.options.inject(), nav }))
const panel = reg => '<div class="main">' + body(reg) + '</div>'

const TOKENS = readFileSync('/Users/andy/Workspace/github/agent/deepseek-harness/packages/client/ui-theme/src/styles/design-platform.css', 'utf8')
const frame = [
  'html, body { margin: 0; background: #101114; }',
  'body { display: flex; align-items: stretch; font-family: var(--dsw-font-sans, system-ui, sans-serif); color: var(--dsw-alias-label-primary, #e6e6e6); min-height: 100vh; }',
  '.side { width: 300px; flex: none; border-right: 1px solid var(--dsw-alias-border-l1, #2a2b31); padding: 0 10px 0 8px; }',
  '.host-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 6px 4px; color: var(--dsw-alias-label-secondary, #9aa0aa); font-size: 12px; }',
  '.host-row { display: flex; align-items: center; gap: 8px; padding: 5px 6px; font-size: 13px; color: var(--dsw-alias-label-primary, #e6e6e6); }',
  '.nxw-host-footer-actions { display: flex; width: 100%; }',
  '.main { flex: 1 1 auto; min-width: 0; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }',
  '.main + .main { border-left: 1px solid var(--dsw-alias-border-l1, #2a2b31); }',
].join(String.fromCharCode(10))

/** One page of the preview: the drawer at a width, and the panels beside it. */
function page({ sideWidth, tab, panels, collapsed = false }) {
  setTab(tab)
  // The tab is read at mount, so panels are built here — after the switch, not
  // when the variant list is written.
  const rows = [
    '<!doctype html><html lang="zh"><head><meta charset="utf-8">',
    '<style>' + TOKENS + '</style>',
    '<style>' + STYLES + '</style>',
    '<style>' + frame + '</style>',
    '<style>.side { width: ' + String(sideWidth) + 'px; }</style>',
    // The Host puts this attribute on <body> for its dark theme; without it the
    // token file serves the light palette and every label reads as near-black.
    // The Host publishes its collapsed state as an attribute on the frame; the
    // drawer keys its rail layout off that, not off its own width.
    '</head><body data-ds-dark-theme' + (collapsed ? ' data-sidebar-collapsed="true"' : '') + '>',
    '<div class="side">',
    '  <div class="host-head"><span>Workspaces</span><span>search  filter  add</span></div>',
    '  <div class="host-row">dsh-nx-kanban</div>',
    '  <div class="host-row" style="padding-left:22px;color:#9aa0aa">分析并对比工作台设计</div>',
    '  <div class="host-row">andy-dsh-plugins</div>',
    '  <div style="margin-top:auto"></div>',
    // The Host's real context: the drawer is an item of a flex ROW
    // (.footerActions { display: flex }). Rendering it as a block child hides
    // the overflow/width bugs this page exists to catch.
    '  <div class="nxw-host-footer-actions">' + body(drawer) + '</div>',
    '</div>',
    ...panels(),
    '</body></html>',
  ]
  return rows.join(String.fromCharCode(10))
}

// The tab is module scope in the browser; the module's test hook sets it.
const setTab = value => moduleExports.__test.setTab(value)

// Rendered lazily: the tab is read when the component mounts, so building the
// markup before setting the tab would preview the previous tab every time.
const variants = [
  ['preview.mine.html', () => page({ sideWidth: 300, tab: 'mine', panels: () => [panel(byKey('nx-worktable'))] })],
  ['preview.market.html', () => page({ sideWidth: 300, tab: 'market', panels: () => [panel(byKey('nx-worktable'))] })],
  ['preview.installed.html', () => page({ sideWidth: 300, tab: 'installed', panels: () => [panel(byKey('nx-worktable'))] })],
  ['preview.author.html', () => page({ sideWidth: 300, tab: 'mine', panels: () => [panel(byKey('nx-worktable-author'))] })],
  // A collapsed sidebar: the drawer has to survive 168px without a toggle of
  // its own, which is the width the container query switches at.
  ['preview.narrow.html', () => page({ sideWidth: 160, tab: 'mine', panels: () => [panel(byKey('nx-worktable'))] })],
  // The Host's collapsed rail: 56px, padding 10px. This is where a header with
  // three 28px icons either adapts or overflows.
  ['preview.rail.html', () => page({ sideWidth: 70, tab: 'mine', collapsed: true, panels: () => [panel(byKey('nx-worktable'))] })],
  ['preview.rail0.html', () => page({ sideWidth: 56, tab: 'mine', collapsed: true, panels: () => [panel(byKey('nx-worktable'))] })],
]

for (const [name, build] of variants) writeFileSync(path.join(dir, name), build())
console.log('wrote ' + String(variants.length) + ' preview pages')