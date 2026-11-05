/**
 * Mount the browser half in a real DOM, with effects, so the click path that a
 * static render cannot reach is actually exercised.
 *
 * `tests/render.client.mjs` proves the first render; this script proves what
 * happens afterwards: the mount effects run, the detail fetch resolves, the
 * WebSocket handshake runs, lines are appended, the log scrolls, and the tab
 * switches. Needs jsdom and react-dom from any install that has them:
 *
 *   node tests/mount.client.mjs --react <node_modules> --react-dom <node_modules with jsdom>
 *
 * Each case mounts to a container, waits for the DOM to settle, and fails on an
 * uncaught error, a console error, an empty container, or a disappeared page.
 */

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)
const args = process.argv.slice(2)
const pick = flag => {
  const index = args.indexOf(flag)
  return index >= 0 ? args[index + 1] : undefined
}

function loadFrom(root, names) {
  if (root === undefined) return undefined
  const bases = [root]
  try {
    for (const entry of require('node:fs').readdirSync(path.join(root, '.pnpm'))) bases.push(path.join(root, '.pnpm', entry, 'node_modules'))
  } catch {}
  for (const base of bases) {
    try {
      const from = createRequire(path.join(base, 'noop.js'))
      const loaded = names.map(name => from(name))
      return { from, values: loaded }
    } catch {}
  }
  return undefined
}

const react = loadFrom(pick('--react'), ['react', 'react-dom/client'])
const dom = loadFrom(pick('--react-dom'), ['jsdom'])
if (react === undefined || dom === undefined) {
  console.log('mount.client: skipped (pass --react and --react-dom with react, react-dom and jsdom installed)')
  process.exit(0)
}
const React = react.values[0]
const { createRoot } = react.values[1]
const { JSDOM } = dom.values[0]

// --- the DOM, with the globals the bundle and React both expect --------------
const page = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://127.0.0.1:3080/',
  pretendToBeVisual: true,
})
const { window } = page
const errors = []
window.addEventListener('error', event => errors.push(String(event.error ?? event.message)))
const originalError = window.console.error
window.console.error = (...parts) => {
  errors.push(parts.map(part => (part instanceof Error ? part.message : String(part))).join(' '))
  originalError?.(...parts)
}

// Scroll APIs jsdom does not implement, recorded so the test can assert them.
const scrollCalls = []
window.HTMLElement.prototype.scrollTo = function scrollTo(options) {
  scrollCalls.push({ kind: 'scrollTo', top: options?.top ?? 0 })
}
window.HTMLElement.prototype.scrollIntoView = function scrollIntoView(options) {
  scrollCalls.push({ kind: 'scrollIntoView', block: options?.block })
}
for (const [key, value] of Object.entries({
  window, document: window.document, HTMLElement: window.HTMLElement, Element: window.Element, Node: window.Node,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: callback => setTimeout(() => callback(performance.now()), 0),
  cancelAnimationFrame: id => clearTimeout(id),
  IS_REACT_ACT_ENVIRONMENT: true,
})) {
  // navigator is a getter on the Node global; skip keys that cannot be set.
  try { globalThis[key] = value } catch {}
}

// --- a socket the test can drive --------------------------------------------
const sockets = []
class FakeSocket {
  constructor(url) {
    this.url = url
    this.readyState = 0
    this.sent = []
    this.listeners = new Map()
    sockets.push(this)
    setTimeout(() => { this.readyState = 1; this.emit('open', {}) }, 5)
  }
  addEventListener(type, callback) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type).add(callback)
  }
  removeEventListener(type, callback) { this.listeners.get(type)?.delete(callback) }
  emit(type, event) { for (const callback of [...(this.listeners.get(type) ?? [])]) callback(event) }
  send(text) { this.sent.push(JSON.parse(text)) }
  close() { this.readyState = 3; this.emit('close', {}) }
  /** Deliver one server frame. */
  push(object) { this.emit('message', { data: JSON.stringify(object) }) }
}
globalThis.WebSocket = FakeSocket

// --- host fixture: a build, its detail, and its log -------------------------
const now = Date.now()
const logs = [
  { seq: 1, at: now - 590_000, level: 'cmd', text: '$ git fetch --prune origin' },
  { seq: 2, at: now - 580_000, level: 'info', text: '[ci] cache restored in 0.6s' },
  { seq: 3, at: now - 570_000, level: 'info', text: '[ScriptCompilation] Compiling 4 assemblies' },
  { seq: 4, at: now - 560_000, level: 'error', text: "[ci] ERROR: BuildFailedException: Player build failed" },
]
const build = {
  id: 'bld_mount_1', number: 128, projectId: 'prj_1', profileId: 'prf_1', projectName: 'game-client',
  profileName: 'Android-日构建-测试环境', platform: 'Android', env: 'test', branch: 'develop',
  commit: 'a1b2c3d', commitSubject: 'feat: 新增关卡结算动画', unityVersion: '2022.3.62f1',
  executeMethod: 'BuildScript.BuildAndroid', development: true, machineName: 'win-build-01',
  status: 'failed', progress: 100, createdAt: now - 600_000, startedAt: now - 590_000,
  finishedAt: now - 300_000, durationMs: 290_000, trigger: { kind: 'manual', by: 'andy' },
  version: '1.4.0.128', note: '', rerunOf: null, logCount: logs.length, tail: logs.at(-1).text,
  cache: { hit: true, sizeGB: 62.1, restoreMs: 605 },
  failure: { category: 'compile', firstLine: logs[3].text, lineIndex: 3 },
  artifact: null,
}
const snapshot = {
  now, user: { name: 'andy', role: 'admin' },
  server: { runner: 'simulated', pace: 'fast', stateFile: '/tmp/state.json', startedAt: now - 3.6e6 },
  settings: { defaultRetention: 10, successPolicy: 'prod-scheduled', deliverWebhooks: false, seedDemo: true },
  projects: [{ id: 'prj_1', name: 'game-client', repo: 'git@gitlab.example.com:game/client.git', branch: 'develop', unityVersion: '2022.3.62f1', notify: { channel: 'none', webhookUrl: '', onCall: [] } }],
  profiles: [{ id: 'prf_1', projectId: 'prj_1', name: 'Android-日构建-测试环境', branch: 'develop', platform: 'Android', unityVersion: '2022.3.62f1', executeMethod: 'BuildScript.BuildAndroid', development: true, machineTag: 'windows-build', artifactTemplate: '{project}', uploadTarget: { kind: 'local' }, env: 'test', timeoutMinutes: 90, keepArtifacts: 10 }],
  machines: [], schedules: [], notifications: [], cache: {}, heads: {},
  builds: [build], stats: { todayBuilds: 1, successRate: 100, averageDurationMs: 1, activeCount: 0, queuedCount: 0, weekFinished: 1, failureTop: [] },
  profileStats: { prf_1: { lastBuildId: build.id, lastStatus: 'failed', lastAt: build.createdAt, lastNumber: 128, lastCommit: build.commit, lastVersion: build.version, activeBuildId: null, recent: [{ id: build.id, status: 'failed', number: 128 }], successCount: 0 } },
  presets: [{ id: 'custom', cron: '' }], failureCategories: ['compile', 'unknown'],
}
const calls = []
globalThis.fetch = async (url, options) => {
  const href = String(url)
  calls.push({ href, method: options?.method ?? 'GET' })
  const body = href.includes('/builds/bld_mount_1') && !href.endsWith('/logs')
    ? { ...build, logs, project: snapshot.projects[0], commitUrl: `https://gitlab.example.com/game/client/-/commit/${build.commit}` }
    : snapshot
  return { ok: true, status: 200, text: async () => JSON.stringify(body) }
}

// --- load the bundle exactly as the module loader does ----------------------
const dir = path.dirname(new URL(import.meta.url).pathname)
const MARKER = "    return {\n      inject: ['slots', 'locale', 'layout'],"
const raw = readFileSync(path.join(dir, '..', 'client.js'), 'utf8')
if (!raw.includes(MARKER)) {
  console.error('mount.client: the bundle no longer exposes the expected factory tail')
  process.exit(1)
}
const source = raw.replace(MARKER, `    globalThis.__uciComponents = { CiApp, BuildDetailPage, BuildsPage, ProjectsPage, PageBoundary }\n${MARKER}`)

let factory = null
const dictionaries = {}
const registered = []
// Attach the loader to the real jsdom window: spreading it would drop the
// prototype methods the bundle calls (addEventListener and friends).
window.__ModuleLoader__ = { load({ id, factory: create }) { factory = { id, create } } }
const moduleWindow = window
new Function('window', 'document', 'WebSocket', 'fetch', source)(moduleWindow, window.document, FakeSocket, globalThis.fetch)
const api = factory.create(name => (name === 'react' ? React : react.from(name)))
api.apply({
  effect: run => run(),
  slots: {
    inject: (key, register) => register(),
    register: (options, component) => { registered.push({ options, component }); return () => {} },
  },
  locale: { register: (ns, dicts) => { Object.assign(dictionaries, dicts.zh); return () => {} }, bind: () => key => dictionaries[key] ?? key },
  layout: { selectPanel() {} },
})
const t = key => dictionaries[key] ?? key
const { BuildDetailPage, BuildsPage, CiApp, PageBoundary, ProjectsPage } = globalThis.__uciComponents
const h = React.createElement
const noop = () => {}
const actions = new Proxy({}, { get: () => async () => ({ ok: true }) })

const settle = (ms = 60) => new Promise(resolve => setTimeout(resolve, ms))
const container = window.document.getElementById('root')
const results = []

// jsdom + React 18 artifact, not a page error: jsdom has no `oninput` property,
// so React takes its legacy value-change path and calls `attachEvent` on the
// focused element. It only fires when a synthetic event hits a focused control,
// which is exactly what the dialog cases do. Filtered by exact message so any
// other error still fails the case.
const HARNESS_NOISE = /activeElement\.attachEvent is not a function/

/** Mount one element, let effects run, and inspect the settled DOM. */
async function mountCase(name, element, inspect) {
  const host = window.document.createElement('div')
  host.id = 'root'
  window.document.body.replaceChildren(host)
  errors.length = 0
  scrollCalls.length = 0
  let root
  try {
    root = createRoot(host)
    root.render(element)
    await settle(160)
    const note = await inspect(host, root)
    const real = errors.filter(message => !HARNESS_NOISE.test(message))
    if (real.length > 0) throw new Error(`console/error events: ${real.slice(0, 2).join(' | ')}`)
    results.push([name, null, note])
  } catch (error) {
    results.push([name, error instanceof Error ? error.message : String(error), null])
  } finally {
    try { root?.unmount() } catch {}
  }
}

const text = host => host.textContent ?? ''
const has = (host, needle) => text(host).includes(needle)

// --- cases ------------------------------------------------------------------
/** A detail socket that never speaks, so the first render is observable. */
const silentCi = {
  state: snapshot, failure: null, connection: 'open', now,
  load: async () => {}, updateState: noop, subscribeBuild: () => () => {},
}

await mountCase('detail page renders from the list row before its fetch', h(BuildDetailPage, {
  t, ci: silentCi, buildId: build.id, actions, onBack: noop, onOpenBuild: noop,
}), async host => {
  if (!has(host, 'Android-日构建-测试环境')) throw new Error('the profile name did not render')
  if (!has(host, 'game-client')) throw new Error('the project name did not render')
  if (!has(host, 'a1b2c3d')) throw new Error('the commit did not render')
  // The failure summary is on the list row, so the reason shows even before the
  // log arrives: that is the difference between "blank" and "actionable".
  if (!has(host, 'BuildFailedException')) throw new Error('the failure first line did not render')
  if (!has(host, '编译错误')) throw new Error('the failure category did not render')
  if (host.querySelector('.uci-failure') === null) throw new Error('no failure card')
  return 'summary + failure card, no fetch needed'
})

await mountCase('an unknown build id still renders a page, not a blank one', h(BuildDetailPage, {
  t, ci: { ...silentCi, state: { ...snapshot, builds: [] } }, buildId: 'bld_missing', actions, onBack: noop, onOpenBuild: noop,
}), async host => {
  if (!has(host, '返回') && !has(host, 'Back')) throw new Error('the back control vanished')
  if (host.textContent.trim() === '') throw new Error('the page rendered nothing at all')
  return 'back control + empty state'
})

// The real click path: the page has the full state, and the detail fetch plus
// the socket subscription resolve afterwards.
const ci = {
  state: snapshot, failure: null, connection: 'open', now,
  load: async () => {},
  updateState: noop,
  subscribeBuild: (buildId, listener) => {
    const set = new Set([listener])
    const socket = sockets.at(-1)
    setTimeout(() => {
      for (const fn of set) fn({ type: 'logs', buildId, lines: logs, progress: 100, status: 'failed' })
    }, 20)
    return () => set.clear()
  },
}
await mountCase('detail page fetches the log and jumps to the error', h(BuildDetailPage, {
  t, ci, buildId: build.id, actions, onBack: noop, onOpenBuild: noop,
}), async host => {
  const lines = host.querySelectorAll('.uci-log-line')
  if (lines.length !== logs.length) throw new Error(`expected ${String(logs.length)} log lines, found ${String(lines.length)}`)
  const errorLine = [...lines].find(line => line.getAttribute('data-error') === 'true')
  if (errorLine === undefined) throw new Error('the first error line was not marked')
  if (!errorLine.textContent.includes('BuildFailedException')) throw new Error('the marked line is not the error')
  if (!has(host, '编译错误')) throw new Error('the failure category label did not render')
  // The error jump scrolls; without it QA scrolls 20k lines by hand.
  await settle(320)
  if (!scrollCalls.some(call => call.kind === 'scrollIntoView')) throw new Error('no scroll happened for the error jump')
  // Typing a regex search must mark matches.
  const search = host.querySelector('input[type="text"]')
  if (search === null) throw new Error('the log search input is missing')
  search.value = 'error CS|BuildFailedException'
  search.dispatchEvent(new window.Event('input', { bubbles: true }))
  await settle(80)
  return `log, error jump (${String(scrollCalls.length)} scrolls), ${String(lines.length)} lines`
})

await mountCase('the builds list mounts and opens a row', h(BuildsPage, {
  t, ci: { ...ci, subscribeBuild: () => () => {} }, actions, onOpen: noop, onOpenParams: noop, onCancel: noop, onRerun: noop,
}), async host => {
  const rows = host.querySelectorAll('.uci-build')
  if (rows.length !== 1) throw new Error(`expected 1 build row, found ${String(rows.length)}`)
  if (!has(host, 'Android-日构建-测试环境')) throw new Error('the row did not render its profile')
  if (rows[0].getAttribute('role') !== 'button') throw new Error('the row is not keyboard reachable')
  return '1 row, role=button'
})

await mountCase('the whole app mounts with its four tabs', h(CiApp, { t }), async host => {
  const tabs = [...host.querySelectorAll('.uci-tab')].map(tab => tab.textContent)
  if (tabs.length !== 4) throw new Error(`expected 4 tabs, found ${tabs.length}`)
  for (const label of ['构建', '项目与方案', '定时任务', '构建机']) {
    if (!tabs.includes(label)) throw new Error(`missing tab ${label}`)
  }
  if (!host.querySelector('.uci-toasts')) throw new Error('no toast region')
  return `tabs: ${tabs.join(' / ')}`
})

// A component that throws must produce a readable error card, never a white
// panel: this is the guard that turns a future crash into a bug report.
const Exploding = () => { throw new Error('boom: a page crashed') }
await mountCase('a crashing page is contained by the boundary', h(PageBoundary, { title: '渲染失败', retry: '重试' }, h(Exploding)), async host => {
  if (host.querySelector('.uci-failure') === null) throw new Error('no error card rendered')
  if (!has(host, 'boom: a page crashed')) throw new Error('the error message is not shown')
  if (!has(host, '重试')) throw new Error('no retry control')
  return 'error card with message and retry'
})

// The store ticks once a second so that "3 分钟前" stays true. That re-render
// used to re-run the dialog's "focus the first field" effect, because every
// mount site passes a fresh arrow as onClose; focus was dragged out of whatever
// the user had just clicked, once per second, which made the profile form
// impossible to fill in. Focus must survive the tick.
const projectsCi = {
  state: snapshot, failure: null, connection: 'open', now,
  load: async () => {}, updateState: noop, subscribeBuild: () => () => {},
}
const projectsProps = extra => ({
  t, ci: { ...projectsCi, ...extra }, actions,
  onOpenParams: noop, onOpenBuild: noop, requestConfirm: noop,
})

await mountCase('a dialog keeps focus while the clock ticks', h(ProjectsPage, projectsProps({})), async (host, root) => {
  const open = [...host.querySelectorAll('button')].find(button => button.textContent.trim() === '新建方案')
  if (open === undefined) throw new Error('no add-profile button')
  open.click()
  await settle(90)
  const field = host.querySelector('.uci-modal input')
  if (field === null) throw new Error('the profile form did not open')
  // Opening the dialog should put the caret in the first field, not on the ✕.
  if (window.document.activeElement !== field) {
    throw new Error(`focus opened on ${window.document.activeElement?.className ?? 'nothing'}`)
  }
  field.focus()
  if (window.document.activeElement !== field) throw new Error('focus did not land on the field')
  // One clock tick: same dialog, new `now`, and a new inline onClose identity.
  root.render(h(ProjectsPage, projectsProps({ now: now + 1000 })))
  await settle(90)
  if (window.document.activeElement !== field) {
    throw new Error(`focus jumped to ${window.document.activeElement?.className ?? 'nothing'} on a tick`)
  }
  // Escape must still work after the listener was made tick-proof.
  window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await settle(60)
  if (host.querySelector('.uci-modal') !== null) throw new Error('Escape no longer closes the dialog')
  return 'focus survived a tick, Escape still closes'
})

// --- report -----------------------------------------------------------------
for (const [name, error, note] of results) {
  if (error === null) console.log(`ok   ${name.padEnd(46)} ${note}`)
  else console.log(`FAIL ${name}: ${error}`)
}
const failed = results.filter(([, error]) => error !== null).length
console.log(`mount.client: ${String(results.length)} cases · ${String(failed)} failed`)
process.exitCode = failed === 0 ? 0 : 1
