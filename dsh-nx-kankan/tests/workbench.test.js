/**
 * Kankan's own checks.
 *
 * Three things are worth testing in this package, and they are the three that
 * have actually gone wrong while building it:
 *
 * 1. the browser half registers exactly one workbench under its package name,
 *    and its panel renders with the props the frame passes;
 * 2. the pure board model does what a board must do — move a card across
 *    columns, reorder within one, undo a delete, filter, and count progress;
 * 3. the Host half stores a document, refuses a stale write, and refuses a
 *    malformed one, instead of silently overwriting either.
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(here, '..')
const SOURCE = await readFile(path.join(ROOT, 'client.js'), 'utf8')
const NAME = 'dsh-nx-kankan'

/* ---------- loading the browser half the way the browser does ---------- */

/**
 * The minimal React the panel touches while rendering. Hooks are stateful so a
 * panel can be mounted more than once in a test, but nothing schedules: a test
 * asserts the tree a render produces, not what an effect would do later.
 */
function makeReact() {
  const React = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    Fragment: 'Fragment',
    useState: value => [typeof value === 'function' ? value() : value, () => {}],
    useEffect: () => {},
    useMemo: factory => factory(),
    useCallback: fn => fn,
    useRef: value => ({ current: value === undefined ? null : value }),
  }
  return React
}

/** Load the client module and run its apply(). */
function load(React) {
  const registered = []
  const dictionaries = {}
  let entry = null
  globalThis.document = { baseURI: 'http://127.0.0.1:3080/' }
  new Function('window', SOURCE)({ __ModuleLoader__: { load: value => { entry = value } } })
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
  assert.equal(registered[0].descriptor.frame, 'body')
  assert.equal(typeof registered[0].descriptor.icon, 'function')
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
    workbench: { panelTitle: 'Kankan' },
    sessionId: undefined,
    actions: { sessions: [], openSession: () => {}, startSession: () => {} },
  })
  const text = treeText(tree)
  assert.match(text, /kb-root/u)
  assert.match(text, /Opening the board/u)
})

/* ---------- the board model -------------------------------------------- */

test('the board model moves, reorders and counts cards', () => {
  const { moduleExports } = load(makeReact())
  const model = moduleExports.model
  const board = model.createBoard('Board', [
    { name: 'Todo', color: 'slate' },
    { name: 'Doing', color: 'blue' },
    { name: 'Done', color: 'green', done: true },
  ])
  const todo = board.columns[0]
  const doing = board.columns[1]
  let next = model.addCard(board, todo.id, '  first   card  ')
  next = model.addCard(next, todo.id, 'second card')
  next = model.addCard(next, todo.id, 'third card')
  assert.equal(next.columns[0].cards.length, 3)
  assert.equal(next.columns[0].cards[0].title, 'first card')

  const moved = model.moveCard(next, next.columns[0].cards[0].id, doing.id, 0)
  assert.equal(moved.columns[0].cards.length, 2)
  assert.equal(moved.columns[1].cards.length, 1)
  assert.equal(moved.columns[1].cards[0].title, 'first card')

  const reordered = model.moveCard(moved, moved.columns[0].cards[1].id, moved.columns[0].id, 0)
  assert.equal(reordered.columns[0].cards[0].title, 'third card')

  const statsBefore = model.boardStats(reordered)
  assert.equal(statsBefore.total, 3)
  assert.equal(statsBefore.done, 0)

  const doneColumn = reordered.columns[2]
  const finished = model.moveCard(reordered, reordered.columns[1].cards[0].id, doneColumn.id, 0)
  assert.equal(model.boardStats(finished).done, 1)
  assert.equal(model.boardStats(finished).progress, 33)
})

test('deleting a card can be undone from the snapshot the caller kept', () => {
  const { moduleExports } = load(makeReact())
  const model = moduleExports.model
  const board = model.createBoard('Board', [{ name: 'Todo' }])
  const withCard = model.addCard(board, board.columns[0].id, 'keep me')
  const card = withCard.columns[0].cards[0]
  const removed = model.deleteCard(withCard, card.id)
  assert.ok(removed !== undefined)
  assert.equal(removed.board.columns[0].cards.length, 0)
  assert.equal(removed.card.title, 'keep me')
  // The snapshot is the previous value, so an undo is just putting it back.
  assert.equal(withCard.columns[0].cards.length, 1)
})

test('a card filters by text and priority, and due dates are honest', () => {
  const { moduleExports } = load(makeReact())
  const model = moduleExports.model
  const board = model.createBoard('Board', [{ name: 'Todo' }])
  let next = model.addCard(board, board.columns[0].id, 'Write the release checklist')
  next = model.updateCard(next, next.columns[0].cards[0].id, { priority: 'high', labels: ['Release'] })
  const card = next.columns[0].cards[0]
  assert.equal(model.matchesCard(card, 'release', 'all'), true)
  assert.equal(model.matchesCard(card, 'release', 'high'), true)
  assert.equal(model.matchesCard(card, 'release', 'low'), false)
  assert.equal(model.matchesCard(card, 'nothing', 'all'), false)

  const today = model.localDay()
  assert.equal(model.dayDiff(today), 0)
  assert.equal(model.dayDiff(model.shiftDay(today, -2)), -2)
  assert.equal(model.shiftDay(today, 1), model.localDay(new Date(Date.now() + 86_400_000)))
})

test('columns can be added, reordered and deleted with their cards', () => {
  const { moduleExports } = load(makeReact())
  const model = moduleExports.model
  let board = model.createBoard('Board', [{ name: 'A' }, { name: 'B' }])
  board = model.addColumn(board, 'C', 'purple', true, 3)
  assert.equal(board.columns.length, 3)
  assert.equal(board.columns[2].wipLimit, 3)
  assert.equal(board.columns[2].done, true)

  const moved = model.moveColumn(board, board.columns[2].id, -1)
  assert.equal(moved.columns[1].name, 'C')

  const withCard = model.addCard(moved, moved.columns[1].id, 'inside C')
  const removed = model.deleteColumn(withCard, moved.columns[1].id)
  assert.ok(removed !== undefined)
  assert.equal(removed.board.columns.length, 2)
  assert.equal(removed.column.cards.length, 1)
})

/* ---------- the Host document ------------------------------------------ */

/** Import the store module that index.js uses. */
async function storeModule() {
  return import(path.join(ROOT, 'lib', 'store.js'))
}

test('the store persists a document and bumps its revision', async () => {
  const { BoardStore } = await storeModule()
  const dir = await mkdtemp(path.join(tmpdir(), 'kankan-store-'))
  const store = await BoardStore.open({ dataDir: dir })
  const empty = store.state
  assert.equal(empty.rev, 0)
  assert.deepEqual(empty.boards, [])

  const board = {
    id: 'brd_1',
    name: 'Board',
    description: '',
    color: 'blue',
    columns: [{
      id: 'col_1',
      name: 'Todo',
      color: 'slate',
      done: false,
      wipLimit: null,
      cards: [{
        id: 'crd_1',
        title: 'A card',
        description: '',
        priority: 'high',
        labels: ['Release'],
        assignee: '',
        dueDate: null,
        checklist: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
  const saved = await store.save({ version: 1, rev: 0, updatedAt: '2026-01-01T00:00:00.000Z', activeBoardId: 'brd_1', boards: [board] }, 0)
  assert.equal(saved.rev, 1)
  assert.equal(saved.boards[0].columns[0].cards[0].title, 'A card')

  // Reopening reads the same document.
  const reopened = await BoardStore.open({ dataDir: dir })
  assert.equal(reopened.state.rev, 1)
  assert.equal(reopened.state.boards[0].name, 'Board')
  await reopened.close()
  await store.close()
})

test('a stale write is refused and carries the current document', async () => {
  const { BoardStore } = await storeModule()
  const dir = await mkdtemp(path.join(tmpdir(), 'kankan-conflict-'))
  const store = await BoardStore.open({ dataDir: dir })
  const base = store.state
  await store.save({ ...base, rev: base.rev, activeBoardId: null, boards: [] }, 0)
  await assert.rejects(
    async () => store.save({ ...base, rev: base.rev }, 0),
    error => {
      assert.equal(error.code, 'conflict')
      assert.equal(error.status, 409)
      assert.equal(error.state.rev, 1)
      return true
    },
  )
  await store.close()
})

test('a malformed document is refused without writing', async () => {
  const { BoardStore, validateState } = await storeModule()
  const dir = await mkdtemp(path.join(tmpdir(), 'kankan-invalid-'))
  const store = await BoardStore.open({ dataDir: dir })
  await store.save(store.state, 0)
  const file = store.file
  const before = await readFile(file, 'utf8')

  assert.throws(() => validateState({ boards: 'nope' }), error => error.code === 'invalid-state')
  assert.throws(() => validateState({ boards: [{ id: 'x', name: 'n', columns: 'nope' }] }), error => error.code === 'invalid-field')
  await assert.rejects(
    async () => store.save({ version: 1, rev: 1, boards: [{ id: 'brd', name: 'n', columns: [{ id: 'col', name: 'c', cards: [{ id: 'dup', title: 'a' }, { id: 'dup', title: 'b' }] }] }] }, 1),
    error => error.code === 'duplicate-id',
  )
  assert.equal(await readFile(file, 'utf8'), before)
  await store.close()
})

test('an unreadable document is quarantined, not overwritten', async () => {
  const { BoardStore } = await storeModule()
  const dir = await mkdtemp(path.join(tmpdir(), 'kankan-corrupt-'))
  const file = path.join(dir, 'boards.json')
  await writeFile(file, '{ not json at all', 'utf8')
  const store = await BoardStore.open({ dataDir: dir })
  assert.deepEqual(store.state.boards, [])
  const names = await readdir(dir)
  assert.ok(names.some(name => name.startsWith('boards.json.corrupt-')), 'the broken document was moved aside')
  await store.close()
})

test('the API answers GET and PUT, and maps a conflict to 409', async () => {
  const { BoardStore } = await storeModule()
  const { createApi } = await import(path.join(ROOT, 'lib', 'api.js'))
  const dir = await mkdtemp(path.join(tmpdir(), 'kankan-api-'))
  const store = await BoardStore.open({ dataDir: dir })
  const api = createApi({ store })

  /** A tiny stand-in for an http request and response. */
  const call = async (method, route, body) => {
    const payload = body === undefined ? '' : JSON.stringify(body)
    const req = {
      method,
      url: '/api/dsh-nx-kankan' + route,
      async *[Symbol.asyncIterator]() {
        if (payload !== '') yield Buffer.from(payload, 'utf8')
      },
    }
    const chunks = []
    const res = {
      statusCode: 0,
      headers: {},
      writeHead(code, headers) { this.statusCode = code; this.headers = headers || {} },
      end(value) { if (value !== undefined) chunks.push(value) },
    }
    await api.handle(req, res)
    const text = Buffer.concat(chunks).toString('utf8')
    return { status: res.statusCode, value: text === '' ? null : JSON.parse(text) }
  }

  const empty = await call('GET', '/state')
  assert.equal(empty.status, 200)
  assert.equal(empty.value.ok, true)
  assert.equal(empty.value.state.rev, 0)

  const put = await call('PUT', '/state', { baseRev: 0, state: { version: 1, rev: 0, activeBoardId: null, boards: [] } })
  assert.equal(put.status, 200)
  assert.equal(put.value.state.rev, 1)

  const stale = await call('PUT', '/state', { baseRev: 0, state: { version: 1, rev: 0, boards: [] } })
  assert.equal(stale.status, 409)
  assert.equal(stale.value.error.code, 'conflict')
  assert.equal(stale.value.state.rev, 1)

  const bad = await call('PUT', '/state', { baseRev: 1, state: { boards: 'nope' } })
  assert.equal(bad.status, 400)
  assert.equal(bad.value.ok, false)

  const health = await call('GET', '/health')
  assert.equal(health.status, 200)
  assert.equal(health.value.plugin, 'dsh-nx-kankan')

  const missing = await call('GET', '/nope')
  assert.equal(missing.status, 404)

  await store.close()
})
