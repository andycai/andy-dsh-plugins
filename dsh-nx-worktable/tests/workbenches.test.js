/**
 * The workbenches this repository ships.
 *
 * A first-party workbench is only worth shipping if it follows the contract in
 * `docs/AUTHORING.md` exactly as a third party would: a bundle whose module id
 * is its package name, one registration, one panel that renders with the props
 * the frame passes, and a package the frame's own doctor passes. Anything less
 * would be a workbench that works because of a private arrangement.
 */

import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { ReactStub } from './load-client.mjs'
import { checkWorkbench } from '../lib/doctor.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(here, '..')
const FILES_DIR = path.join(ROOT, 'workbenches', 'dsh-nx-files')
const LAYOUT_DIR = path.join(ROOT, 'workbenches', 'dsh-nx-layout')

/** A minimal `localStorage`, so a panel that persists a preference can be rendered. */
function fakeStorage(initial = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: key => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => { values.set(key, String(value)) },
    removeItem: key => { values.delete(key) },
  }
}

/** Load one package's browser half the way the module loader does. */
async function loadPackageClient(dir) {
  const source = await readFile(path.join(dir, 'client.js'), 'utf8')
  const manifest = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'))
  globalThis.document = { baseURI: 'http://127.0.0.1:3080/' }
  let entry = null
  new Function('window', source)({ __ModuleLoader__: { load: value => { entry = value } } })
  assert.ok(entry !== null, `${manifest.name}: client.js registered a module`)
  assert.equal(entry.id, manifest.name, `${manifest.name}: module id is the package name`)
  const moduleExports = entry.factory(name => {
    if (name === 'react') return ReactStub
    throw new Error(`${manifest.name}: unexpected require ${name}`)
  })
  const registered = []
  const dictionaries = {}
  const services = { workbenches: { register: (descriptor, Panel) => { registered.push({ descriptor, Panel }); return () => {} } } }
  moduleExports.apply({
    effect: factory => factory(),
    locale: {
      register: (namespace, values) => { dictionaries[namespace] = values; return () => {} },
      bind: namespace => key => dictionaries[namespace]?.en?.[key] ?? key,
    },
    workbenches: services.workbenches,
  })
  return { manifest, moduleExports, registered, dictionaries }
}

for (const [label, dir] of [['files', FILES_DIR], ['layout', LAYOUT_DIR]]) {
  test(`the ${label} workbench is a well-formed bundle`, async () => {
    const manifest = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'))
    assert.equal(typeof manifest.name, 'string')
    assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
    assert.equal(manifest.dsh.client.platform, 'web')
    assert.ok(manifest.files.includes('client.js'), 'the browser half ships')
    assert.ok(manifest.files.includes('cordis.patch.yml'), 'the Host row ships')
    assert.ok(manifest.files.some(file => file.startsWith('locale/')), 'the locales ship')
    for (const relative of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/en.json', 'locale/zh.json', 'icon.svg']) {
      await readFile(path.join(dir, relative), 'utf8')
    }
  })

  test(`the ${label} workbench passes the frame's own doctor`, async () => {
    const report = await checkWorkbench(dir, { knownWorkbenchIds: [] })
    const errors = report.findings.filter(entry => entry.level === 'error')
    assert.deepEqual(errors, [], `errors: ${JSON.stringify(errors)}`)
    assert.equal(report.ok, true)
  })

  test(`the ${label} workbench registers exactly one panel under its package name`, async () => {
    const loaded = await loadPackageClient(dir)
    assert.deepEqual(loaded.moduleExports.inject, ['workbenches', 'locale'])
    assert.equal(loaded.registered.length, 1)
    assert.equal(loaded.registered[0].descriptor.id, loaded.manifest.name)
    assert.equal(typeof loaded.registered[0].Panel, 'function')
    // A plug-in dictionary, not the frame's: a workbench must not depend on
    // another bundle's copy.
    const dictionary = Object.values(loaded.dictionaries)[0]
    assert.ok(dictionary.en.panelTitle !== undefined)
    assert.deepEqual(Object.keys(dictionary.zh).sort(), Object.keys(dictionary.en).sort())
  })
}

test('the files panel opens on the project folder and marks it as such', async () => {
  globalThis.localStorage = fakeStorage()
  const loaded = await loadPackageClient(FILES_DIR)
  const { Panel } = loaded.registered[0]
  const tree = Panel({
    workbench: { id: 'dsh-nx-files', panelTitle: 'Files' },
    sessionId: undefined,
    actions: {
      folder: '/tmp/project',
      setFolder: async () => {},
      pickFolder: async () => '/tmp/other',
      sessions: [],
      startSession: async () => 'sess-1',
    },
    t: key => key,
  })
  const markup = JSON.stringify(tree)
  assert.equal(tree.type, 'div')
  // A workbench with a folder opens there. It is *the* project folder, so the
  // "adopt" button is replaced by the fact — adopting what is already adopted
  // is not an action worth offering.
  assert.match(markup, /\/tmp\/project/u)
  assert.match(markup, /This is the project folder/u)
  assert.ok(!markup.includes('Make this the project folder'))
})

test('with no folder the files panel asks where to start, and browsing is not adopting', async () => {
  globalThis.localStorage = fakeStorage()
  const loaded = await loadPackageClient(FILES_DIR)
  const { Panel } = loaded.registered[0]
  const tree = Panel({
    workbench: { id: 'dsh-nx-files', panelTitle: 'Files' },
    sessionId: undefined,
    actions: { folder: '', setFolder: async () => {}, pickFolder: async () => '/tmp/other' },
    t: key => key,
  })
  const markup = JSON.stringify(tree)
  // Both routes in: an absolute path, and the Host's own picker.
  assert.match(markup, /Choose a directory to start/u)
  assert.match(markup, /\/absolute\/path/u)
  assert.match(markup, /Choose a directory…/u)
})

test('the layout panel embeds registered workbenches and separates the panes', async () => {
  globalThis.localStorage = fakeStorage({
    'dsh.nx-layout.v1': JSON.stringify({
      cols: 2,
      rows: 1,
      colWidths: [0.6, 0.4],
      rowHeights: [1],
      cells: [
        { tabs: [{ id: 't1', workbenchId: 'demo.wb' }, { id: 't2', workbenchId: 'gone.wb' }], active: 0 },
        { tabs: [], active: 0 },
      ],
    }),
  })
  const loaded = await loadPackageClient(LAYOUT_DIR)
  const { Panel } = loaded.registered[0]
  const embedded = []
  const tree = Panel({
    workbench: { id: 'dsh-nx-layout', panelTitle: 'Workspace' },
    sessionId: 'sess-9',
    actions: {
      sessionId: 'sess-9',
      embed: (id, options) => {
        embedded.push({ id, options })
        return { type: 'div', props: { 'data-embedded': id }, children: [] }
      },
    },
    service: {
      providers: [{ id: 'demo.wb', panelTitle: 'Demo' }],
      provider: id => (id === 'demo.wb' ? { id, panelTitle: 'Demo' } : undefined),
    },
    t: key => key,
  })
  assert.deepEqual(embedded, [{ id: 'demo.wb', options: { sessionId: 'sess-9' } }])
  const markup = JSON.stringify(tree)
  assert.match(markup, /"role":"separator"/u)
  // The saved second tab points at a workbench that is not loaded; it is shown
  // as unavailable rather than silently dropped.
  assert.match(markup, /gone\.wb/u)
})

test('shrinking the grid carries the disappearing panes into the ones that remain', async () => {
  // Changing the layout is the one action that can destroy a user's work, so the
  // arithmetic is checked directly rather than inferred from a render.
  globalThis.localStorage = fakeStorage()
  const loaded = await loadPackageClient(LAYOUT_DIR)
  const { reflow, normalizeLayout, PRESETS, defaultLayout } = loaded.moduleExports.__test

  const four = normalizeLayout({
    cols: 2,
    rows: 2,
    colWidths: [0.5, 0.5],
    rowHeights: [0.5, 0.5],
    cells: [
      { tabs: [{ id: 't1', workbenchId: 'a.wb' }], active: 0 },
      { tabs: [{ id: 't2', workbenchId: 'b.wb' }], active: 0 },
      { tabs: [{ id: 't3', workbenchId: 'c.wb' }], active: 0 },
      { tabs: [{ id: 't4', workbenchId: 'd.wb' }], active: 0 },
    ],
  })
  const single = PRESETS.find(preset => preset.id === 'single')
  const shrunk = reflow(four, single)
  assert.equal(shrunk.cells.length, 1)
  assert.deepEqual(shrunk.cells[0].tabs.map(tab => tab.id), ['t1', 't2', 't3', 't4'])

  // Growing again gives the empty panes back; nothing is invented.
  const grown = reflow(shrunk, PRESETS.find(preset => preset.id === 'grid4'))
  assert.equal(grown.cells.length, 4)
  assert.deepEqual(grown.cells[0].tabs.map(tab => tab.id), ['t1', 't2', 't3', 't4'])
  assert.deepEqual(grown.cells.slice(1).map(cell => cell.tabs.length), [0, 0, 0])

  // Ratios always sum to one, whatever the saved document claimed.
  for (const preset of PRESETS) {
    const layout = reflow(defaultLayout(), preset)
    const sum = list => list.reduce((total, value) => total + value, 0)
    assert.ok(Math.abs(sum(layout.colWidths) - 1) < 1e-9, preset.id + ' columns')
    assert.ok(Math.abs(sum(layout.rowHeights) - 1) < 1e-9, preset.id + ' rows')
  }
})

test('a corrupt saved layout resets instead of rendering nothing', async () => {
  globalThis.localStorage = fakeStorage({ 'dsh.nx-layout.v1': '{"cols":"nonsense","cells":null}' })
  const loaded = await loadPackageClient(LAYOUT_DIR)
  const { Panel } = loaded.registered[0]
  const tree = Panel({
    workbench: { id: 'dsh-nx-layout' },
    sessionId: undefined,
    actions: { embed: () => null },
    service: { providers: [], provider: () => undefined },
    t: key => key,
  })
  assert.equal(tree.type, 'div')
  assert.match(JSON.stringify(tree), /This pane is empty/u)
})

/* ------------------------------------------------------------------ */
/* The files workbench's Host half: real routes over a real directory.  */
/* ------------------------------------------------------------------ */

/** A response that records what a route wrote. */
function fakeResponse() {
  const state = { status: 0, headers: null, body: '' }
  return {
    writeHead(status, headers) {
      state.status = status
      state.headers = headers
    },
    end(body) {
      state.body = body === undefined ? '' : String(body)
    },
    get answer() {
      return { status: state.status, headers: state.headers, json: state.body === '' ? null : JSON.parse(state.body) }
    },
  }
}

/** Register the files Host half against a captured web server. */
async function filesHost(config) {
  const routes = new Map()
  const moduleExports = await import(path.join(FILES_DIR, 'index.js'))
  moduleExports.apply({
    effect: factory => factory(),
    logger: { info() {}, warn() {} },
    webServer: {
      register(route) {
        routes.set(route.path, route)
        return () => { routes.delete(route.path) }
      },
    },
  }, config)
  return async (pathname, query = '') => {
    const route = routes.get(pathname)
    assert.ok(route !== undefined, `route ${pathname} is registered`)
    assert.equal(route.auth, 'required', `${pathname} requires the Host's admission`)
    const response = fakeResponse()
    await route.handler({ method: 'GET', url: `${pathname}${query}` }, response)
    return response.answer
  }
}

test('the files Host half lists a directory, reads text, and refuses everything else', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-files-'))
  try {
    await mkdir(path.join(dir, 'sub'))
    await writeFile(path.join(dir, 'notes.txt'), 'hello worktable', 'utf8')
    await writeFile(path.join(dir, 'blob.bin'), Buffer.from([0, 1, 2, 3]))
    const call = await filesHost(undefined)

    const listed = await call('/api/nx-files/list', `?path=${encodeURIComponent(dir)}`)
    assert.equal(listed.status, 200)
    assert.deepEqual(listed.json.entries.map(entry => entry.name), ['sub', 'blob.bin', 'notes.txt'])
    assert.equal(listed.json.entries[0].isDir, true)
    assert.equal(listed.json.parent, path.dirname(dir))

    const read = await call('/api/nx-files/read', `?path=${encodeURIComponent(path.join(dir, 'notes.txt'))}`)
    assert.equal(read.status, 200)
    assert.equal(read.json.text, 'hello worktable')

    const binary = await call('/api/nx-files/read', `?path=${encodeURIComponent(path.join(dir, 'blob.bin'))}`)
    assert.equal(binary.status, 400)
    assert.equal(binary.json.error.code, 'binary')

    const relative = await call('/api/nx-files/list', '?path=relative/dir')
    assert.equal(relative.status, 400)
    assert.equal(relative.json.error.code, 'invalid-field')

    const missing = await call('/api/nx-files/list', `?path=${encodeURIComponent(path.join(dir, 'nope'))}`)
    assert.equal(missing.status, 404)
    assert.equal(missing.json.error.code, 'ENOENT')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('the files Host half honours an optional roots allow-list', async () => {
  const outer = await mkdtemp(path.join(tmpdir(), 'nx-files-roots-'))
  try {
    const inside = path.join(outer, 'project')
    await mkdir(inside)
    await writeFile(path.join(inside, 'a.txt'), 'a', 'utf8')
    const call = await filesHost({ roots: [inside] })

    const allowed = await call('/api/nx-files/list', `?path=${encodeURIComponent(inside)}`)
    assert.equal(allowed.status, 200)

    const refused = await call('/api/nx-files/list', `?path=${encodeURIComponent(outer)}`)
    assert.equal(refused.status, 403)
    assert.equal(refused.json.error.code, 'outside-root')
  } finally {
    await rm(outer, { recursive: true, force: true })
  }
})
