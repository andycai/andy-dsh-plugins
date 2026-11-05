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
 * renders every page, dialog and form to static markup. Two failure modes show
 * up here that a syntax check cannot catch: a component that throws (which
 * blanks the whole panel at runtime) and a hook that assumes a React context
 * nobody renders. Pages are rendered with NO provider around them, matching the
 * real tree, so a missing-provider bug fails here instead of in the browser.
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
const dir = path.dirname(new URL(import.meta.url).pathname)
const MARKER = "    return {\n      inject: ['slots', 'locale', 'layout'],"
const raw = readFileSync(path.join(dir, '..', 'client.js'), 'utf8')
if (!raw.includes(MARKER)) {
  console.error('render.client: the bundle no longer exposes the expected factory tail')
  process.exit(1)
}
const source = raw.replace(MARKER, `    globalThis.__uciComponents = { CiApp, BuildsPage, BuildDetailPage, ProjectsPage, SchedulesPage, MachinesPage, SettingsDialog, LogPanel, ArtifactTab, CommitLink, ProjectForm, ProfileForm, ScheduleForm, BuildDrawer, ConfirmDialog, Toasts }\n${MARKER}`)

// --- load the module the way the browser module loader does -----------------
let factory = null
const dictionaries = {}
const registered = []
const windowStub = {
  __ModuleLoader__: { load({ id, factory: create }) { factory = { id, create } } },
  location: { hash: '' },
  addEventListener() {}, removeEventListener() {},
  setInterval() { return 0 }, clearInterval() {},
  setTimeout() { return 0 }, clearTimeout() {},
  requestAnimationFrame() { return 0 }, cancelAnimationFrame() {},
}
const documentStub = {
  addEventListener() {}, removeEventListener() {},
  baseURI: 'http://127.0.0.1:3080/',
  visibilityState: 'visible',
}
const socketStub = class {
  constructor() { this.readyState = 1 }
  addEventListener() {} removeEventListener() {} send() {} close() {}
}
const fetchStub = async url => ({ ok: true, status: 200, text: async () => JSON.stringify(loadedDetail(url)) })

// --- a state snapshot that exercises every branch the pages render ---------
const now = Date.now()
const build = (id, status, extra = {}) => ({
  id, number: 128, projectId: 'prj_1', profileId: 'prf_1', projectName: 'game-client',
  profileName: 'Android-日构建-测试环境', platform: 'Android', env: 'test', branch: 'develop',
  commit: 'a1b2c3d', commitSubject: 'feat: 新增关卡结算动画', unityVersion: '2022.3.62f1',
  executeMethod: 'BuildScript.BuildAndroid', development: true, machineName: 'win-build-01',
  status, progress: status === 'building' ? 46 : 100, createdAt: now - 600_000,
  startedAt: now - 590_000, finishedAt: now - 300_000, durationMs: 290_000,
  trigger: { kind: 'manual', by: 'andy' }, version: '1.4.0.128', note: '验证战斗同步',
  rerunOf: null, logCount: 6, tail: '[ci] done',
  cache: { hit: false, sizeGB: 62.1, restoreMs: 605 },
  failure: status === 'failed'
    ? { category: 'compile', firstLine: "Assets/Scripts/Battle/BattleFlow.cs(214,17): error CS1061: 'BattleState' does not contain a definition for 'Round'", lineIndex: 3 }
    : null,
  artifact: status === 'success'
    ? {
        id: 'art_1', name: 'game-client_Android_test_128_a1b2c3d.apk', sizeBytes: 98_770_015,
        previousSizeBytes: 94_000_000, deltaBytes: 4_770_015, platform: 'Android', createdAt: now - 300_000,
        downloadPath: '_unity-ci/api/artifacts/art_1/download', qrPath: '_unity-ci/api/artifacts/art_1/qr.svg',
        installUrl: `http://127.0.0.1:3080/#unity-ci/build/${id}`,
      }
    : null,
  ...extra,
})
const builds = [build('bld_1', 'success'), build('bld_2', 'failed'), build('bld_3', 'building', { artifact: null }), build('bld_4', 'queued', { artifact: null, startedAt: null, progress: 0, cache: null })]
const logs = [
  { seq: 1, at: now - 590_000, level: 'cmd', text: '$ git fetch --prune --tags origin' },
  { seq: 2, at: now - 580_000, level: 'info', text: '[ci] cache restored in 0.6s · 62.1 GB' },
  { seq: 3, at: now - 570_000, level: 'info', text: '[ScriptCompilation] Compiling 4 assemblies' },
  { seq: 4, at: now - 560_000, level: 'error', text: "Assets/Scripts/Battle/BattleFlow.cs(214,17): error CS1061: 'BattleState' does not contain a definition for 'Round'" },
  { seq: 5, at: now - 550_000, level: 'warn', text: '[ci] compiler reported 2 error(s)' },
  { seq: 6, at: now - 540_000, level: 'error', text: '[ci] ERROR: BuildFailedException: Player build failed' },
]
const state = {
  now,
  server: { runner: 'simulated', pace: 'fast', stateFile: '/tmp/state.json', startedAt: now - 3_600_000 },
  user: { name: 'andy', role: 'admin' },
  settings: { defaultRetention: 10, successPolicy: 'prod-scheduled', deliverWebhooks: false, seedDemo: true },
  projects: [{ id: 'prj_1', name: 'game-client', description: '主线客户端', repo: 'git@gitlab.example.com:game/client.git', branch: 'develop', unityVersion: '2022.3.62f1', notify: { channel: 'wecom', webhookUrl: '', onCall: ['张伟'] }, createdAt: now - 9e8 }],
  profiles: [{
    id: 'prf_1', projectId: 'prj_1', name: 'Android-日构建-测试环境', branch: 'develop', platform: 'Android',
    unityVersion: '2022.3.62f1', executeMethod: 'BuildScript.BuildAndroid', development: true,
    machineTag: 'windows-build', artifactTemplate: '{project}_{platform}_{env}_{buildNo}_{sha7}',
    uploadTarget: { kind: 'pgyer', appKey: 'pk_x' }, env: 'test', timeoutMinutes: 90, keepArtifacts: 10,
  }],
  machines: [
    { id: 'mch_1', name: 'win-build-01', os: 'Windows 11', ip: '10.20.3.11', tags: ['windows-build', 'android'], unityVersion: '2022.3.62f1', status: 'busy', currentBuildId: 'bld_3', disk: { totalGB: 1024, usedGB: 758 }, cacheGB: 46.2, lastSeenAt: now },
    { id: 'mch_2', name: 'win-build-02', os: 'Windows 11', ip: '10.20.3.12', tags: ['windows-build'], unityVersion: '2022.3.62f1', status: 'offline', currentBuildId: null, disk: { totalGB: 512, usedGB: 470 }, cacheGB: 31.8, lastSeenAt: now - 9e5 },
  ],
  schedules: [{
    id: 'sch_1', name: 'Android 每日构建', profileId: 'prf_1', cron: '0 22 * * 1-5', preset: 'weekday-2200',
    skipNoChanges: true, enabled: true, onCall: ['张伟'], createdAt: now - 9e8, nextRunAt: now + 3.6e6,
    runs: [
      { at: now - 3.6e6, result: 'queued', buildId: 'bld_1' },
      { at: now - 9e6, result: 'skipped', note: '同一 commit 已成功构建过' },
      { at: now - 1.8e7, result: 'failed', buildId: 'bld_2' },
    ],
  }],
  notifications: [
    { id: 'ntf_1', at: now - 3.6e6, buildId: 'bld_2', kind: 'failure', channel: 'wecom', title: '构建失败 · game-client', summary: 'error CS1061', mention: '@张伟', delivered: 'skipped', reason: '未配置 Webhook URL' },
    { id: 'ntf_2', at: now - 7.2e6, buildId: 'bld_1', kind: 'success', channel: 'wecom', title: '构建成功 · game-client', summary: '1.4.0 · 94.2 MB', mention: '', delivered: 'sent', reason: '已发送' },
  ],
  cache: { prf_1: { warm: true, sizeGB: 62 } },
  heads: { 'prj_1:develop': { sha: 'a1b2c3d', subject: 'feat: 新增关卡结算动画', at: now } },
  builds,
  stats: { todayBuilds: 6, successRate: 78, averageDurationMs: 340_000, activeCount: 2, queuedCount: 1, weekFinished: 18, failureTop: [{ category: 'compile', count: 3 }, { category: 'license', count: 1 }] },
  profileStats: {
    prf_1: {
      lastBuildId: 'bld_3', lastStatus: 'building', lastAt: now - 6e5, lastNumber: 128,
      lastCommit: 'a1b2c3d', lastVersion: '1.4.0.128', activeBuildId: 'bld_3',
      recent: builds.map(item => ({ id: item.id, status: item.status, number: item.number })), successCount: 12,
    },
  },
  presets: [
    { id: 'weekday-2200', cron: '0 22 * * 1-5' }, { id: 'daily-0600', cron: '0 6 * * *' },
    { id: 'every-4h', cron: '0 */4 * * *' }, { id: 'friday-1800', cron: '0 18 * * 5' }, { id: 'custom', cron: '' },
  ],
  failureCategories: ['compile', 'disk', 'import', 'license', 'signing', 'timeout', 'unknown', 'upload'],
}

/** What the detail endpoint returns for a build id. */
function loadedDetail(url) {
  const found = builds.find(item => typeof url === 'string' && url.includes(item.id))
  if (found === undefined) return state
  return {
    ...found,
    logs,
    project: state.projects[0],
    commitUrl: `https://gitlab.example.com/game/client/-/commit/${found.commit}`,
  }
}

globalThis.window = windowStub
globalThis.document = documentStub
globalThis.WebSocket = socketStub
globalThis.fetch = fetchStub
globalThis.requestAnimationFrame = () => 0
globalThis.cancelAnimationFrame = () => {}
// A plain function wrapper keeps the bundle's top-level `window` reference
// pointed at the stub instead of this script's module scope.
new Function('window', 'document', 'WebSocket', 'fetch', source)(windowStub, documentStub, socketStub, fetchStub)

if (factory === null) {
  console.error('render.client: the bundle did not register a factory')
  process.exit(1)
}
const api = factory.create(name => (name === 'react' ? React : require(name)))
const t = key => dictionaries[key] ?? key
api.apply({
  effect: run => run(),
  slots: {
    inject: (key, register) => register(),
    register: (options, component) => { registered.push({ options, component }); return () => {} },
  },
  locale: {
    register: (ns, dicts) => { Object.assign(dictionaries, dicts.zh); return () => {} },
    bind: () => key => dictionaries[key] ?? key,
  },
  layout: { selectPanel() {} },
})

const page = registered.find(entry => entry.options.name === 'main')
if (page === undefined) {
  console.error('render.client: no main panel registered')
  process.exit(1)
}

// --- render -----------------------------------------------------------------
const components = globalThis.__uciComponents
if (components === undefined) {
  console.error('render.client: the component seam was not injected')
  process.exit(1)
}
const ci = {
  state, failure: null, connection: 'open', now,
  load: async () => {}, updateState: () => {}, subscribeBuild: () => () => {},
}
const actions = new Proxy({}, { get: () => async () => ({ ok: true }) })
const noop = () => {}
const h = React.createElement

const cases = [
  // The whole application exactly as the slot renders it: no provider.
  ['app (loading state)', h(page.component, { t })],
  ['builds page', h(components.BuildsPage, { t, ci, actions, onOpen: noop, onOpenParams: noop, onCancel: noop, onRerun: noop })],
  // The detail page in its first render, before its fetch resolves: this is
  // the click path the user reported as blank.
  ['build detail (first render)', h(components.BuildDetailPage, { t, ci, buildId: 'bld_1', actions, onBack: noop, onOpenBuild: noop })],
  ['build detail (unknown id)', h(components.BuildDetailPage, { t, ci, buildId: 'bld_missing', actions, onBack: noop, onOpenBuild: noop })],
  ['projects page', h(components.ProjectsPage, { t, ci, actions, onOpenParams: noop, onOpenBuild: noop, requestConfirm: noop })],
  ['schedules page', h(components.SchedulesPage, { t, ci, actions, onOpenBuild: noop, requestConfirm: noop })],
  ['machines page', h(components.MachinesPage, { t, ci, actions, onOpenBuild: noop, requestConfirm: noop })],
  ['settings dialog', h(components.SettingsDialog, { t, ci, actions, onClose: noop })],
  ['log panel (failed, with jump)', h(components.LogPanel, { t, lines: logs, status: 'failed', failure: builds[1].failure, jumpToken: { seq: 4 }, onJumpHandled: noop })],
  ['log panel (empty)', h(components.LogPanel, { t, lines: [], status: 'queued', failure: null, jumpToken: null, onJumpHandled: noop })],
  ['artifact tab', h(components.ArtifactTab, { t, build: builds[0], detail: loadedDetail(builds[0].id) })],
  ['artifact tab (none)', h(components.ArtifactTab, { t, build: builds[2], detail: loadedDetail(builds[2].id) })],
  ['project form', h(components.ProjectForm, { t, initial: {}, onClose: noop, onSave: async () => null })],
  ['profile form', h(components.ProfileForm, { t, initial: state.profiles[0], projects: state.projects, onClose: noop, onSave: async () => null })],
  ['schedule form', h(components.ScheduleForm, { t, ci, initial: state.schedules[0], onClose: noop, onSave: async () => null })],
  ['build drawer (prod confirm)', h(components.BuildDrawer, { t, ci, profile: { ...state.profiles[0], env: 'prod' }, project: state.projects[0], onClose: noop, actions })],
  ['confirm dialog', h(components.ConfirmDialog, { t, state: { title: 'x', message: 'y', action: noop }, onClose: noop })],
  ['toasts', h(components.Toasts, { toasts: [{ id: '1', text: '构建已入队。', tone: 'success' }, { id: '2', text: 'x', tone: 'error' }] })],
  ['commit link', h(components.CommitLink, { detail: { commitUrl: 'https://gitlab.example.com/game/client/-/commit/abc1234' }, build: builds[0], className: 'uci-mono' })],
]

const failures = []
const leaks = []
let warnings = 0
const realError = console.error
console.error = (...args) => { warnings += 1; realError(...args) }
for (const [name, element] of cases) {
  try {
    const html = render(element)
    const leaked = (html.match(/>undefined</g) ?? []).length
    if (leaked > 0) leaks.push(`${name}: ${String(leaked)} literal "undefined"`)
  } catch (error) {
    failures.push([name, error instanceof Error ? error.message : String(error)])
  }
}
console.error = realError

for (const note of leaks) console.log(`WARN ${note}`)
for (const [name, message] of failures) console.log(`FAIL ${name}: ${message}`)
console.log(`render.client: ${String(cases.length)} cases · ${String(failures.length)} failed · ${String(leaks.length)} leaks · ${String(warnings)} React warnings`)
process.exitCode = failures.length === 0 && leaks.length === 0 && warnings === 0 ? 0 : 1
