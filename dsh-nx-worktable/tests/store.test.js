/**
 * Store behaviour: validation, lifecycle, persistence and recovery.
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  WorktableStore, WorktableError, emptyState, normalizeState, stateFileFor, STATE_VERSION,
} from '../lib/store.js'

async function withStore(run) {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-worktable-store-'))
  const store = await WorktableStore.open({ dataDir: dir, delayMs: 0 })
  try {
    await run({ store, dir })
  } finally {
    await store.close()
    await rm(dir, { recursive: true, force: true })
  }
}

test('an empty store starts with no worktables and no selection', async () => {
  await withStore(async ({ store, dir }) => {
    assert.deepEqual(store.state.worktables, [])
    assert.equal(store.state.settings.selectedWorktableId, null)
    assert.equal(store.state.version, STATE_VERSION)
    assert.equal(store.file, path.join(dir, 'state.json'))
  })
})

test('a created worktable becomes the selected one and records its activity', async () => {
  await withStore(async ({ store }) => {
    const snapshot = store.createWorktable({ title: '  客户项目  ', description: '  本季度交付  ', icon: 'folder', color: 2 })
    assert.equal(snapshot.worktables.length, 1)
    const [worktable] = snapshot.worktables
    assert.equal(worktable.title, '客户项目')
    assert.equal(worktable.description, '本季度交付')
    assert.equal(worktable.icon, 'folder')
    assert.equal(worktable.color, 2)
    assert.equal(worktable.pinned, false)
    assert.equal(snapshot.settings.selectedWorktableId, worktable.id)
    assert.equal(snapshot.activities[0].kind, 'worktable-created')
    assert.equal(snapshot.activities[0].params.title, '客户项目')
  })
})

test('invalid input is refused with a stable code and no write', async () => {
  await withStore(async ({ store }) => {
    assert.throws(() => store.createWorktable({}), error =>
      error instanceof WorktableError && error.code === 'invalid-field')
    assert.throws(() => store.createWorktable({ title: '   ' }), error => error.code === 'invalid-field')
    assert.throws(() => store.createWorktable({ title: 'x'.repeat(61) }), error => error.code === 'invalid-field')
    assert.throws(() => store.createWorktable({ title: 'ok', icon: 'nope' }), error => error.code === 'invalid-field')
    assert.throws(() => store.updateWorktable('missing', { title: 'x' }), error =>
      error instanceof WorktableError && error.status === 404)
    assert.deepEqual(store.state.worktables, [])
  })
})

test('projects belong to one worktable and survive a title edit', async () => {
  await withStore(async ({ store }) => {
    const created = store.createWorktable({ title: 'Alpha' })
    const id = created.worktables[0].id
    const withProject = store.createProject(id, { name: '官网改版', note: '先做首页', status: 'paused' })
    const project = withProject.projects[0]
    assert.equal(project.worktableId, id)
    assert.equal(project.status, 'paused')

    const renamed = store.updateProject(project.id, { name: '官网 2.0', status: 'active' })
    assert.equal(renamed.projects[0].name, '官网 2.0')
    assert.equal(renamed.projects[0].note, '先做首页')
    assert.ok(renamed.activities.some(row => row.kind === 'project-renamed'))
    assert.ok(renamed.activities.some(row => row.kind === 'project-status'))

    const removed = store.deleteProject(project.id)
    assert.deepEqual(removed.projects, [])
    assert.ok(removed.activities.some(row => row.kind === 'project-removed'))
  })
})

test('a project cannot be added to an unknown worktable', async () => {
  await withStore(async ({ store }) => {
    assert.throws(() => store.createProject('nope', { name: 'x' }), error => error.status === 404)
    assert.deepEqual(store.state.projects, [])
  })
})

test('binding is idempotent, movable and reversible without touching the conversation', async () => {
  await withStore(async ({ store }) => {
    const first = store.createWorktable({ title: 'One' }).worktables[0]
    const second = store.createWorktable({ title: 'Two' }).worktables.at(-1)
    const bound = store.bindSession({ sessionId: 'sess-abc', worktableId: first.id, title: '规划会' })
    assert.equal(bound.sessions.length, 1)
    assert.equal(bound.sessions[0].title, '规划会')
    assert.equal(bound.activities[0].kind, 'session-bound')

    const again = store.bindSession({ sessionId: 'sess-abc', worktableId: first.id, title: '规划会 2' })
    assert.equal(again.sessions.length, 1)
    assert.equal(again.sessions[0].title, '规划会 2')

    const moved = store.bindSession({ sessionId: 'sess-abc', worktableId: second.id })
    assert.equal(moved.sessions.length, 1)
    assert.equal(moved.sessions[0].worktableId, second.id)
    assert.equal(moved.sessions[0].title, '规划会 2')
    assert.ok(moved.activities.some(row => row.kind === 'session-moved'))

    const unbound = store.unbindSession('sess-abc')
    assert.deepEqual(unbound.sessions, [])
    assert.ok(unbound.activities.some(row => row.kind === 'session-unbound'))
  })
})

test('a malformed session id is refused', async () => {
  await withStore(async ({ store }) => {
    const profile = store.createWorktable({ title: 'One' }).worktables[0]
    for (const sessionId of ['', ' has space', '../etc', 'a'.repeat(201), 'x\n']) {
      assert.throws(() => store.bindSession({ sessionId, worktableId: profile.id }), error =>
        error instanceof WorktableError && error.code === 'invalid-field', `accepted ${JSON.stringify(sessionId)}`)
    }
  })
})

test('deleting a worktable drops its projects and activity but keeps other worktables', async () => {
  await withStore(async ({ store }) => {
    const keep = store.createWorktable({ title: 'Keep' }).worktables[0]
    const drop = store.createWorktable({ title: 'Drop' }).worktables.at(-1)
    store.createProject(drop.id, { name: 'P' })
    store.bindSession({ sessionId: 'sess-1', worktableId: drop.id, title: 'C' })
    const after = store.deleteWorktable(drop.id)
    assert.deepEqual(after.worktables.map(item => item.id), [keep.id])
    assert.deepEqual(after.projects, [])
    assert.deepEqual(after.sessions, [])
    assert.ok(after.activities.every(row => row.worktableId === keep.id))
    assert.equal(after.settings.selectedWorktableId, keep.id)
  })
})

test('the selection is remembered and falls back when it is dropped', async () => {
  await withStore(async ({ store }) => {
    const first = store.createWorktable({ title: 'A' }).worktables[0]
    const second = store.createWorktable({ title: 'B' }).worktables.at(-1)
    assert.equal(store.state.settings.selectedWorktableId, second.id)
    assert.equal(store.selectWorktable(first.id).settings.selectedWorktableId, first.id)
    assert.equal(store.selectWorktable(null).settings.selectedWorktableId, null)
    store.selectWorktable(second.id)
    assert.equal(store.deleteWorktable(second.id).settings.selectedWorktableId, first.id)
  })
})

test('a flushed document reloads with the same content', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-worktable-reload-'))
  try {
    const first = await WorktableStore.open({ dataDir: dir, delayMs: 0 })
    const worktable = first.createWorktable({ title: 'Persisted', icon: 'book', color: 4 }).worktables[0]
    first.createProject(worktable.id, { name: 'Task', note: 'note' })
    first.bindSession({ sessionId: 'sess-keep', worktableId: worktable.id, title: 'Talk' })
    await first.close()

    const raw = JSON.parse(await readFile(path.join(dir, 'state.json'), 'utf8'))
    assert.equal(raw.version, STATE_VERSION)
    assert.equal(raw.worktables[0].title, 'Persisted')

    const second = await WorktableStore.open({ dataDir: dir, delayMs: 0 })
    try {
      assert.equal(second.state.worktables[0].title, 'Persisted')
      assert.equal(second.state.worktables[0].icon, 'book')
      assert.equal(second.state.projects[0].name, 'Task')
      assert.equal(second.state.sessions[0].sessionId, 'sess-keep')
      assert.equal(second.state.settings.selectedWorktableId, worktable.id)
    } finally {
      await second.close()
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('a broken document is set aside instead of silently replaced', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-worktable-broken-'))
  try {
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, 'state.json'), '{ not json', 'utf8')
    const messages = []
    const store = await WorktableStore.open({ dataDir: dir, delayMs: 0, onError: message => messages.push(message) })
    try {
      assert.equal(messages.length, 1)
      assert.match(messages[0], /could not read/u)
      assert.deepEqual(store.state.worktables, [])
      const { readdir } = await import('node:fs/promises')
      const names = await readdir(dir)
      assert.ok(names.some(name => name.startsWith('state.json.corrupt-')), `kept: ${names.join(', ')}`)
    } finally {
      await store.close()
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('normalization drops rows that cannot be trusted and keeps valid ones', () => {
  const now = 1_700_000_000_000
  const state = normalizeState({
    version: 99,
    worktables: [
      { id: 'wt_ok', title: 'Good', icon: 'spark', color: 3 },
      { id: 'wt_ok', title: 'Duplicate' },
      { id: 'wt_bad', title: '' },
      { title: 'No id' },
      null,
    ],
    projects: [
      { id: 'prj_ok', worktableId: 'wt_ok', name: 'P' },
      { id: 'prj_orphan', worktableId: 'missing', name: 'P' },
    ],
    sessions: [
      { sessionId: 'sess-ok', worktableId: 'wt_ok', title: 'T' },
      { sessionId: 'bad id', worktableId: 'wt_ok', title: 'T' },
      { sessionId: 'sess-orphan', worktableId: 'gone' },
    ],
    activities: [
      { worktableId: 'wt_ok', kind: 'session-bound', at: now },
      { worktableId: 'gone', kind: 'session-bound' },
    ],
    settings: { selectedWorktableId: 'gone' },
  }, now)

  assert.equal(state.version, STATE_VERSION)
  assert.deepEqual(state.worktables.map(item => item.title), ['Good'])
  assert.equal(state.worktables[0].icon, 'spark')
  assert.deepEqual(state.projects.map(item => item.id), ['prj_ok'])
  assert.deepEqual(state.sessions.map(item => item.sessionId), ['sess-ok'])
  assert.equal(state.activities.length, 1)
  assert.equal(state.settings.selectedWorktableId, null)
})

test('emptyState is a plain JSON value', () => {
  const state = emptyState(1234)
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state)
  assert.equal(state.meta.createdAt, 1234)
})

test('the state file follows DSH_HOME when no directory is configured', () => {
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = '/tmp/nx-home'
  try {
    assert.equal(stateFileFor(undefined), path.join('/tmp/nx-home', 'data', 'nx-worktable', 'state.json'))
    assert.equal(stateFileFor('  '), path.join('/tmp/nx-home', 'data', 'nx-worktable', 'state.json'))
    assert.equal(stateFileFor('/custom/dir'), path.join('/custom/dir', 'state.json'))
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
})
