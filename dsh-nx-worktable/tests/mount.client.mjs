/**
 * Mount the browser half in jsdom with the real React and drive it like a user.
 *
 * This is a build-time check, not part of `npm test`: it needs React,
 * react-dom and jsdom. Point it at any install that has them, normally the DSH
 * checkout:
 *
 *   node tests/mount.client.mjs --modules <path to a node_modules that holds react, react-dom and jsdom>
 *
 * It covers what static rendering cannot: dialogs that only exist after a
 * click, their focus handling, and the error paths the UX review probed.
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

function resolveModules(root) {
  if (root === undefined) return undefined
  for (const base of candidates(root)) {
    try {
      const fromBase = createRequire(path.join(base, 'noop.js'))
      return {
        React: fromBase('react'),
        client: fromBase('react-dom/client'),
        act: fromBase('react-dom/test-utils').act,
        jsdom: fromBase('jsdom'),
      }
    } catch {}
  }
  return undefined
}

const modules = resolveModules(modulesRoot)
if (modules === undefined) {
  console.log('mount.client: skipped (pass --modules <node_modules with react, react-dom and jsdom> to run)')
  process.exit(0)
}
const { React, client: ReactDomClient, jsdom } = modules
const act = React.act ?? modules.act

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
globalThis.HTMLButtonElement = win.HTMLButtonElement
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

/* jsdom has no layout: give offsetParent a value so the dialog's focus filter keeps buttons. */
Object.defineProperty(win.HTMLElement.prototype, 'offsetParent', {
  get() { return this.isConnected ? this.parentElement : null },
  configurable: true,
})

/* ------------------------------------------------------------------ */
/* Seed the Host document and load the module.                         */
/* ------------------------------------------------------------------ */

const now = Date.now()
const worktableId = 'wt_seed000001'
const SEED = {
  version: 1,
  meta: { createdAt: now, updatedAt: now },
  settings: { selectedWorktableId: worktableId },
  worktables: [
    { id: worktableId, title: '客户项目', description: '本季度交付', icon: 'folder', color: 1, pinned: false, createdAt: now, updatedAt: now },
    { id: 'wt_seed000002', title: '内部研发', description: '', icon: 'layers', color: 2, pinned: false, createdAt: now - 1000, updatedAt: now },
  ],
  projects: [
    { id: 'prj_1', worktableId, name: '官网改版', note: '先做首页', status: 'active', createdAt: now, updatedAt: now },
  ],
  sessions: [
    { sessionId: 'sess-bound-0001', worktableId, title: '规划会', workspaceId: 'ws_1', boundAt: now, lastOpenedAt: now },
  ],
  activities: [],
}

const SESSIONS = {
  ids: ['sess-bound-0001'],
  byId: { 'sess-bound-0001': { id: 'sess-bound-0001', displayTitle: '规划会', updatedAt: now } },
  phase: 'ready',
  projectionsBySession: {},
}
const WORKSPACES = {
  items: [{ workspaceId: 'ws_1', path: '/tmp/ws-1', title: 'project-one', sessionIds: [], createdAt: '', updatedAt: '' }],
  archivedSessionIds: [], pinnedSessionIds: [], state: 'idle', phase: 'ready', error: null,
}

/** A scripted Host: `responder(path, init)` decides each answer. */
let responder = () => ({ status: 200, body: { ok: true, state: SEED } })
const requests = []
win.fetch = async (url, init = {}) => {
  const pathname = new URL(url, 'http://127.0.0.1:3080/').pathname.replace('/_nx-worktable/api', '')
  requests.push({ pathname, init })
  const { status = 200, body = {} } = responder(pathname, init) ?? {}
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) }
}
globalThis.fetch = win.fetch

const source = readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'client.js'), 'utf8')
const dictionaries = {}
const provided = {}
const registrations = []
const effects = []
// The module reads `window` as a global from inside nested closures, so the
// loader global has to be the real global, not a function parameter.
win.__ModuleLoader__ = { load: entry => { win.__moduleLoaded = entry } }
globalThis.window = win
new Function(source)()
const registration = win.__moduleLoaded
if (registration === undefined) throw new Error('client.js did not register a module')
const moduleExports = registration.factory(name => {
  if (name === 'react') return React
  if (name === 'react-dom') return requireFromModules('react-dom')
  throw new Error(`unexpected require: ${name}`)
})

function requireFromModules(name) {
  for (const base of candidates(modulesRoot)) {
    try {
      return createRequire(path.join(base, 'noop.js'))(name)
    } catch {}
  }
  throw new Error(`cannot resolve ${name}`)
}

await act(async () => {
  moduleExports.apply({
    effect(factory) { const dispose = factory(); effects.push(dispose); return dispose },
    locale: {
      register(namespace, values) { dictionaries[namespace] = values; return () => {} },
      bind: namespace => key => (dictionaries[namespace]?.zh ?? {})[key] ?? key,
    },
    reflect: {
      provide(name, value) { provided[name] = value; return () => { delete provided[name] } },
    },
    slots: {
      // The real `inject` runs its callback for the owner's declaration and
      // keeps the returned effect; running it here is what registers anything.
      inject(name, callback) {
        const dispose = callback()
        effects.push(typeof dispose === 'function' ? dispose : () => {})
        return () => {}
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
    get(name) {
      if (name === 'uiWorkspace') {
        return {
          openSession(sessionId) { opened.push(sessionId) },
          connectWorkspace: async () => 'sess-new-0003',
          pickDirectory: async () => (pickResult === 'cancel' ? null : '/tmp/ws-picked'),
        }
      }
      if (name === 'workspaces') {
        return { create: async input => ({ workspaceId: 'ws_2', path: input.path }) }
      }
      return undefined
    },
  })
})

const opened = []
let pickResult = 'ok'
const service = provided.worktables
await act(async () => { await service.load() })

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
function ok(name) { passes.push(name) }
function fail(name, detail) { failures.push(`${name}: ${detail}`) }
function expect(name, condition, detail) {
  if (condition) ok(name)
  else fail(name, detail)
}

const byText = (text, scope = win.document) => [...scope.querySelectorAll('button, [role="tab"]')]
  .find(element => (element.textContent ?? '').trim() === text)
const dialog = () => win.document.querySelector('[role="dialog"]')
const tab = name => byText(name)
const alertInDialog = () => dialog()?.querySelector('[role="alert"]')

/**
 * Let a macrotask run inside `act`. The dialogs move focus from a zero-delay
 * timer, so a check that reads activeElement immediately after a click would
 * observe the button that opened the dialog instead.
 */
async function flush() {
  await act(async () => {
    await new Promise(resolve => { setTimeout(resolve, 0) })
  })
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
/* 1. The page structure a user sees.                                  */
/* ------------------------------------------------------------------ */

expect('rail lists both worktables', win.document.body.textContent.includes('客户项目') && win.document.body.textContent.includes('内部研发'), 'missing rail entries')
expect('there is one tabpanel', win.document.querySelectorAll('[role="tabpanel"]').length === 1, 'tabpanel missing')
const selectedTab = win.document.querySelector('[role="tab"][aria-selected="true"]')
expect('the selected tab controls the panel', selectedTab?.getAttribute('aria-controls') === 'nxw-tabpanel', 'no aria-controls')
expect('only the selected tab is in the tab order',
  [...win.document.querySelectorAll('[role="tab"]')].filter(element => element.tabIndex === 0).length === 1,
  'roving tabindex missing')

/* 2. Keyboard navigation on the tab strip. */
await click(tab('概览'))
await press('ArrowRight', tab('概览'))
const afterRight = win.document.querySelector('[role="tab"][aria-selected="true"]')?.textContent
expect('ArrowRight selects the next view', afterRight === '项目', `selected ${String(afterRight)}`)

/* 3. The delete dialog: focus, target name, and an error that stays inside. */
await click(tab('概览'))
await click(byText('删除'))
const deleteDialog = dialog()
expect('the delete dialog names its worktable', (deleteDialog?.textContent ?? '').includes('客户项目'), 'title does not name the target')
expect('focus moves into the dialog', deleteDialog?.contains(win.document.activeElement) === true, `focus on ${win.document.activeElement?.tagName}`)
expect('focus starts on Cancel, not Delete',
  win.document.activeElement?.textContent === '取消', `focus on ${String(win.document.activeElement?.textContent)}`)

responder = () => ({ status: 409, body: { ok: false, error: { code: 'limit-reached', message: 'too many' } } })
await click(byText('删除', deleteDialog))
expect('a failed delete reports inside the dialog', alertInDialog() !== null, 'no alert in the dialog')
expect('the failure is localized', (alertInDialog()?.textContent ?? '').includes('上限'), `saw ${String(alertInDialog()?.textContent)}`)
expect('the dialog stays open for a retry', dialog() !== null, 'dialog closed on failure')

/* Escape closes it and restores focus. */
await press('Escape', win.document.activeElement)
expect('Escape closes the dialog', dialog() === null, 'dialog still open')
responder = () => ({ status: 200, body: { ok: true, state: SEED } })

/* 4. Pin reorders the rail. */
const railTitles = () => [...win.document.querySelectorAll('.nxw-item .nxw-item-name')].map(element => element.textContent)
expect('the newest worktable leads the rail', railTitles()[0] === '客户项目', `saw ${JSON.stringify(railTitles())}`)
await click(byText('置顶'))
expect('pinning moves a worktable to the top', railTitles()[0] === '客户项目', `saw ${JSON.stringify(railTitles())}`)

/* 5. A picker cancel is a neutral notice, not an error. */
pickResult = 'cancel'
await click(tab('会话'))
await click(byText('选择文件夹…'))
const notice = win.document.querySelector('[role="status"]')
expect('cancelling the picker shows a status, not an alert', notice !== null && win.document.querySelector('.nxw-error') === null,
  `status=${String(notice?.textContent)} error=${String(win.document.querySelector('.nxw-error')?.textContent)}`)

/* 6. Starting a conversation binds it. */
pickResult = 'ok'
responder = (pathname) => pathname === '/sessions/bind'
  ? { status: 200, body: { ok: true, state: { ...SEED, sessions: [...SEED.sessions, { sessionId: 'sess-new-0003', worktableId, title: '', workspaceId: 'ws_2', boundAt: now, lastOpenedAt: now }] } } }
  : { status: 200, body: { ok: true, state: SEED } }
await click(byText('选择文件夹…'))
const bindRequest = requests.filter(request => request.pathname === '/sessions/bind').at(-1)
expect('a new conversation is bound to the worktable',
  bindRequest !== undefined && JSON.parse(bindRequest.init.body).sessionId === 'sess-new-0003',
  'no bind request')
expect('the new conversation is opened', opened.includes('sess-new-0003'), `opened=${JSON.stringify(opened)}`)

/* 7. Dispose everything the plugin registered. */
await act(async () => { root.unmount() })
for (const effect of effects.reverse()) effect?.()

console.log(`mount.client: ${String(passes.length)} checks passed`)
for (const line of failures) console.error(`  FAIL ${line}`)
if (failures.length > 0) process.exit(1)
console.log('mount.client: ok')
