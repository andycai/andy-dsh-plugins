/**
 * Build center's own checks.
 *
 * Ported from `@local/dsh-unity-ci`, where the browser half occupied the Host's
 * `main` slot and a `sidebar.panellist` entry. The port's own contract is small
 * and worth pinning, because every one of these has broken a workbench before:
 *
 * 1. the browser half registers exactly one workbench, under its package name,
 *    and that panel renders with the props the frame passes;
 * 2. the module id, the descriptor id and the package name are the same string,
 *    because the frame persists ownership by package name;
 * 3. the routes the panel calls are the routes the Host half serves;
 * 4. the Host adopts the pre-rename build center's document once, and only
 *    when it has no document of its own.
 */

import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(here, '..')
const SOURCE = await readFile(path.join(ROOT, 'client.js'), 'utf8')
const HOST = await readFile(path.join(ROOT, 'index.js'), 'utf8')
const NAME = 'dsh-nx-unity-ci'

/* ---------- loading the browser half the way the browser does ---------- */

class FakeComponent {
  constructor(props) {
    this.props = props ?? {}
    this.state = {}
  }

  setState() {}
}

/**
 * The minimal React the panel touches while rendering. Hooks are stateful
 * enough for a first render, but nothing schedules: a test asserts the tree a
 * render produces, not what an effect would do later.
 */
function makeReact() {
  return {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    Fragment: 'Fragment',
    Component: FakeComponent,
    useState: value => [typeof value === 'function' ? value() : value, () => {}],
    useEffect: () => {},
    useMemo: factory => factory(),
    useCallback: fn => fn,
    useRef: value => ({ current: value === undefined ? null : value }),
  }
}

/** Load the client module and run its apply(). */
function load(React) {
  const registered = []
  const dictionaries = {}
  let entry = null
  const windowStub = {
    location: { hash: '' },
    addEventListener() {},
    removeEventListener() {},
    __ModuleLoader__: { load: value => { entry = value } },
  }
  globalThis.document = { baseURI: 'http://127.0.0.1:3080/' }
  new Function('window', SOURCE)(windowStub)
  assert.ok(entry !== null, 'client.js registered a module')
  assert.equal(entry.id, NAME)
  const moduleExports = entry.factory(name => {
    if (name === 'react') return React
    throw new Error('unexpected require: ' + name)
  })
  moduleExports.apply({
    effect: factory => factory(),
    locale: {
      register: (namespace, values) => { dictionaries[namespace] = values; return () => {} },
      bind: namespace => key => (dictionaries[namespace]?.en?.[key] ?? key),
    },
    workbenches: { register: (descriptor, Panel) => { registered.push({ descriptor, Panel }); return () => {} } },
  })
  return { moduleExports, registered, dictionaries }
}

/** Walk a rendered tree for a class name or a text string. */
function treeText(node) {
  if (node === null || node === undefined) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(treeText).join(' ')
  if (typeof node !== 'object') return ''
  return treeText(node.children)
}

/* ---------- the registration contract ---------------------------------- */

test('the client half registers one workbench under its package name', () => {
  const { registered } = load(makeReact())
  assert.equal(registered.length, 1)
  assert.equal(registered[0].descriptor.id, NAME)
  // The build center draws its own header, tabs and settings dialog.
  assert.equal(registered[0].descriptor.frame, 'none')
  assert.equal(typeof registered[0].descriptor.icon, 'function')
  assert.equal(registered[0].descriptor.title, 'Build center')
})

test('the module id is the package name, so ownership has a key', async () => {
  const manifest = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'))
  assert.equal(manifest.name, NAME)
  assert.match(SOURCE, /id: 'dsh-nx-unity-ci'/)
})

test('both dictionaries carry the same keys', () => {
  const { dictionaries } = load(makeReact())
  const zh = Object.keys(dictionaries[NAME].zh).sort()
  const en = Object.keys(dictionaries[NAME].en).sort()
  assert.deepEqual(zh, en)
})

test('the panel renders its loading state with the props the frame passes', () => {
  const { registered } = load(makeReact())
  const tree = registered[0].Panel({
    workbench: { panelTitle: 'Build center' },
    sessionId: undefined,
    actions: {},
  })
  const text = treeText(tree)
  assert.match(text, /uci-page/u)
  assert.match(text, /Loading/u)
})

test('the browser half calls the routes the Host half serves', () => {
  assert.match(HOST, /API_PREFIX = '\/_nx-unity-ci\/api'/)
  assert.match(SOURCE, /const API = '_nx-unity-ci\/api'/)
  assert.match(HOST, /WS_PATH = '\/_nx-unity-ci\/ws'/)
  assert.match(SOURCE, /new URL\('_nx-unity-ci\/ws'/)
  // The port must not leave a second copy of the old prefix behind: a browser
  // half that fetches /_unity-ci against this Host gets a 404 with no clue why.
  assert.doesNotMatch(SOURCE, /'_unity-ci\//)
})

/* ---------- the legacy document ---------------------------------------- */

test('a fresh install adopts the pre-rename document once', async () => {
  const { Store, stateFileFor } = await import(path.join(ROOT, 'lib', 'store.js'))
  const home = await mkdtemp(path.join(tmpdir(), 'unity-ci-port-'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const legacyFile = path.join(home, 'data', 'unity-ci', 'state.json')
    await mkdir(path.dirname(legacyFile), { recursive: true })
    const legacy = {
      version: 1,
      meta: { seededAt: 1, updatedAt: 1 },
      settings: { user: { name: 'andy', role: 'admin' } },
      projects: [{ id: 'prj_legacy', name: 'game-client' }],
      builds: [],
    }
    await writeFile(legacyFile, JSON.stringify(legacy), 'utf8')

    const store = await Store.open({ seedDemo: false })
    assert.equal(store.state.projects[0].id, 'prj_legacy', 'the old document was adopted')
    assert.equal(store.file, stateFileFor(undefined))
    assert.match(store.file, /dsh-nx-unity-ci/u)
    await store.close()
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
})

test('a corrupt document of its own never resurrects the legacy one', async () => {
  const { Store, stateFileFor } = await import(path.join(ROOT, 'lib', 'store.js'))
  const home = await mkdtemp(path.join(tmpdir(), 'unity-ci-corrupt-'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const legacyFile = path.join(home, 'data', 'unity-ci', 'state.json')
    await mkdir(path.dirname(legacyFile), { recursive: true })
    await writeFile(legacyFile, JSON.stringify({ version: 1, projects: [{ id: 'prj_legacy' }] }), 'utf8')
    const own = stateFileFor(undefined)
    await mkdir(path.dirname(own), { recursive: true })
    await writeFile(own, '{ not json', 'utf8')

    const errors = []
    const store = await Store.open({ seedDemo: false, onError: error => errors.push(error.message) })
    assert.equal(store.state.projects.length, 0)
    assert.equal(errors.length, 1, 'the corrupt document was reported')
    await store.close()
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
})
