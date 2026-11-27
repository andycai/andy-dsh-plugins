/**
 * Store behaviour: the reference workbench invariants, persistence and recovery.
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  WorktableStore, WorktableError, emptyState, validateState, stateFileFor, STATE_VERSION, MAX_STATE_BYTES,
} from '../lib/store.js'

const WS = 'demo.workbench'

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

test('an empty store carries the reference state shape and nothing added', async () => {
  await withStore(async ({ store, dir }) => {
    assert.deepEqual(store.state, emptyState())
    assert.equal(store.state.version, STATE_VERSION)
    assert.equal(store.state.active, null)
    assert.equal(store.file, path.join(dir, 'state.json'))
  })
})

test('adding a workbench activates it, and pin/favorite track the added set', async () => {
  await withStore(async ({ store }) => {
    const added = store.addWorkbench(WS)
    assert.deepEqual(added.added, [WS])
    assert.equal(added.active, WS)

    const pinned = store.setPinned(WS, true)
    assert.deepEqual(pinned.pinned, [WS])
    assert.deepEqual(store.setFavorite(WS, true).favorites, [WS])
    assert.deepEqual(store.setPinned(WS, false).pinned, [])
    assert.deepEqual(store.setFavorite(WS, false).favorites, [])
  })
})

test('pin and favorite refuse a workbench that is not added', async () => {
  await withStore(async ({ store }) => {
    assert.throws(() => store.setPinned('other', true), error => error instanceof WorktableError && error.code === 'not-added')
    assert.throws(() => store.setFavorite('other', true), error => error.code === 'not-added')
    assert.throws(() => store.activate('other'), error => error.code === 'not-added')
    assert.throws(() => store.removeWorkbench('__proto__'), error => error.code === 'invalid-field')
    assert.deepEqual(store.state.added, [])
  })
})

test('a session claim is one-time: rebinding is refused instead of moving it', async () => {
  await withStore(async ({ store }) => {
    store.addWorkbench('alpha')
    store.addWorkbench('beta')
    const bound = store.bindSession('sess-1', 'alpha')
    assert.deepEqual(bound.sessionBindings, { 'sess-1': 'alpha' })
    assert.equal(bound.recentSessions.alpha, 'sess-1')

    assert.throws(() => store.bindSession('sess-1', 'beta'), error =>
      error instanceof WorktableError && error.code === 'ownership-immutable' && error.status === 409)

    const again = store.bindSession('sess-1', 'alpha')
    assert.deepEqual(again.sessionBindings, { 'sess-1': 'alpha' })
  })
})

test('a claim requires the workbench to be added, and the recent session to be owned', async () => {
  await withStore(async ({ store }) => {
    assert.throws(() => store.bindSession('sess-1', 'ghost'), error => error.code === 'not-added')
    store.addWorkbench('alpha')
    store.addWorkbench('beta')
    assert.throws(() => store.setRecentSession('beta', 'sess-1'), error => error.code === 'not-owner')
    store.bindSession('sess-1', 'alpha')
    assert.equal(store.setRecentSession('alpha', 'sess-1').recentSessions.alpha, 'sess-1')
  })
})

test('removing a workbench keeps its sessions, notes and hidden workspaces', async () => {
  await withStore(async ({ store }) => {
    store.addWorkbench(WS)
    store.bindSession('sess-1', WS)
    store.setNote(WS, '还记得这个')
    store.setWorkspaceHidden(WS, 'ws-1', true)
    const removed = store.removeWorkbench(WS)
    assert.deepEqual(removed.added, [])
    assert.equal(removed.active, null)
    assert.deepEqual(removed.sessionBindings, { 'sess-1': WS })
    assert.equal(removed.notes[WS], '还记得这个')
    assert.deepEqual(removed.hiddenWorkspaces[WS], ['ws-1'])
    assert.equal(removed.recentSessions[WS], undefined)

    // Adding it back restores the note and the workspace visibility.
    const restored = store.addWorkbench(WS)
    assert.equal(restored.notes[WS], '还记得这个')
    assert.deepEqual(restored.hiddenWorkspaces[WS], ['ws-1'])
  })
})

test('a session keeps its owner while that workbench is removed', async () => {
  await withStore(async ({ store }) => {
    store.addWorkbench(WS)
    store.bindSession('sess-1', WS)
    store.removeWorkbench(WS)
    // The owner is still recorded, so the mark on the conversation row stays
    // truthful; re-adding the workbench makes it active again.
    assert.equal(store.state.sessionBindings['sess-1'], WS)
    assert.throws(() => store.bindSession('sess-1', 'someone-else'), error => error.code === 'ownership-immutable')
  })
})

test('activation can be cleared and follows removals', async () => {
  await withStore(async ({ store }) => {
    store.addWorkbench('alpha')
    store.addWorkbench('beta')
    assert.equal(store.state.active, 'beta')
    assert.equal(store.activate(null).active, null)
    store.activate('alpha')
    assert.equal(store.removeWorkbench('alpha').active, 'beta')
    assert.equal(store.removeWorkbench('beta').active, null)
  })
})

test('validateState refuses the shapes the reference refuses', () => {
  const base = emptyState()
  assert.throws(() => validateState({ ...base, version: 2 }), error => error.code === 'invalid-state')
  assert.throws(() => validateState({ ...base, extra: 1 }), error => error.code === 'invalid-state')
  assert.throws(() => validateState({ ...base, added: ['a'], pinned: ['b'] }), error => error.code === 'invalid-state')
  assert.throws(() => validateState({ ...base, added: ['a'], favorites: ['b'] }), error => error.code === 'invalid-state')
  assert.throws(() => validateState({ ...base, active: 'a' }), error => error.code === 'invalid-state')
  assert.throws(() => validateState({ ...base, added: ['a', 'a'] }), error => error.code === 'invalid-state')
  assert.throws(() => validateState({ ...base, added: ['__proto__'] }), error => error.code === 'invalid-state')
  // A binding to a workbench that is no longer added stays legal: removing a
  // workbench must keep the ownership it recorded. Only a NEW binding against a
  // previous document has to name an added workbench.
  assert.deepEqual(
    validateState({ ...base, sessionBindings: { 's-1': 'a' } }).sessionBindings,
    { 's-1': 'a' },
  )
  assert.throws(() => validateState({ ...base, added: ['a'], recentSessions: { a: 's-1' } }), error => error.code === 'invalid-state')
  assert.throws(() => validateState(emptyState(), { ...base, notes: { a: 'x' } }), error => error.code === 'invalid-state')
  assert.throws(() => validateState(emptyState(), { ...base, hiddenWorkspaces: { a: ['w'] } }), error => error.code === 'invalid-state')
  assert.throws(() => validateState({
    ...base, added: [], sessionBindings: {}, recentSessions: {}, notes: {}, hiddenWorkspaces: {},
  }, { ...base, added: ['a'], sessionBindings: { 's-1': 'a' } }), error => error.code === 'ownership-immutable')
  const clean = { ...base, added: ['a'], pinned: ['a'], active: 'a', sessionBindings: { 's-1': 'a' }, recentSessions: { a: 's-1' } }
  assert.deepEqual(validateState(clean), clean)
})

test('a flushed document reloads with the same content', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-worktable-reload-'))
  try {
    const first = await WorktableStore.open({ dataDir: dir, delayMs: 0 })
    first.addWorkbench(WS, { pinned: true, favorite: true })
    first.bindSession('sess-keep', WS)
    first.setNote(WS, 'persisted note')
    first.setWorkspaceHidden(WS, 'ws-9', true)
    await first.close()

    const raw = JSON.parse(await readFile(path.join(dir, 'state.json'), 'utf8'))
    assert.equal(raw.version, STATE_VERSION)
    assert.deepEqual(raw.added, [WS])

    const second = await WorktableStore.open({ dataDir: dir, delayMs: 0 })
    try {
      assert.deepEqual(second.state.added, [WS])
      assert.deepEqual(second.state.pinned, [WS])
      assert.deepEqual(second.state.favorites, [WS])
      assert.equal(second.state.sessionBindings['sess-keep'], WS)
      assert.equal(second.state.notes[WS], 'persisted note')
      assert.deepEqual(second.state.hiddenWorkspaces[WS], ['ws-9'])
    } finally {
      await second.close()
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('a broken or oversized document is quarantined, never overwritten', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-worktable-broken-'))
  try {
    await writeFile(path.join(dir, 'state.json'), '{ not json', 'utf8')
    const messages = []
    const store = await WorktableStore.open({ dataDir: dir, delayMs: 0, onError: message => messages.push(message) })
    try {
      assert.equal(messages.length, 1)
      assert.match(messages[0], /could not read/u)
      assert.deepEqual(store.state, emptyState())
      const names = await readdir(dir)
      assert.ok(names.some(name => name.startsWith('state.json.corrupt-')), `kept: ${names.join(', ')}`)
    } finally {
      await store.close()
    }

    // A document that parses but fails validation is quarantined too.
    const dir2 = await mkdtemp(path.join(tmpdir(), 'nx-worktable-invalid-'))
    try {
      await writeFile(path.join(dir2, 'state.json'), JSON.stringify({ version: 99 }), 'utf8')
      const invalid = await WorktableStore.open({ dataDir: dir2, delayMs: 0, onError: () => {} })
      assert.deepEqual(invalid.state, emptyState())
      await invalid.close()
    } finally {
      await rm(dir2, { recursive: true, force: true })
    }

    // An oversized file is refused before parsing.
    const dir3 = await mkdtemp(path.join(tmpdir(), 'nx-worktable-large-'))
    try {
      await writeFile(path.join(dir3, 'state.json'), 'x'.repeat(MAX_STATE_BYTES + 10), 'utf8')
      const large = await WorktableStore.open({ dataDir: dir3, delayMs: 0, onError: () => {} })
      assert.deepEqual(large.state, emptyState())
      await large.close()
    } finally {
      await rm(dir3, { recursive: true, force: true })
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('a refused change leaves the stored document untouched', async () => {
  await withStore(async ({ store, dir }) => {
    store.addWorkbench('alpha')
    store.addWorkbench('beta')
    store.bindSession('sess-1', 'alpha')
    await store.flush()
    const before = await readFile(path.join(dir, 'state.json'), 'utf8')
    assert.throws(() => store.bindSession('sess-1', 'beta'), error => error.code === 'ownership-immutable')
    await store.flush()
    assert.equal(await readFile(path.join(dir, 'state.json'), 'utf8'), before)
  })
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

test('a document written before folders and acks existed is migrated, not quarantined', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-worktable-migrate-'))
  try {
    const legacy = {
      version: 1,
      added: [WS],
      pinned: [],
      favorites: [],
      active: WS,
      sessionBindings: { 'sess-1': WS },
      recentSessions: { [WS]: 'sess-1' },
      notes: {},
      hiddenWorkspaces: {},
    }
    await writeFile(path.join(dir, 'state.json'), JSON.stringify(legacy), 'utf8')
    const store = await WorktableStore.open({ dataDir: dir, delayMs: 0 })
    try {
      assert.deepEqual(store.state.added, [WS])
      assert.deepEqual(store.state.folders, {})
      assert.deepEqual(store.state.acks, {})
      assert.deepEqual(await readdir(dir), ['state.json'], 'nothing was quarantined')
    } finally {
      await store.close()
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('a folder must be absolute, is normalised, and survives removal', async () => {
  await withStore(async ({ store }) => {
    store.addWorkbench(WS)
    assert.throws(() => store.setFolder(WS, 'relative/dir'), error => error.code === 'invalid-field')
    assert.throws(() => store.setFolder(WS, '/tmp/../etc/\u0000x'), error => error.code === 'invalid-field')

    const set = store.setFolder(WS, '/tmp/nx-project/../nx-project')
    assert.equal(set.folders[WS], '/tmp/nx-project')
    assert.deepEqual(store.setFolder(WS, null).folders, { [WS]: '' }, 'clearing keeps the key')

    store.setFolder(WS, '/tmp/kept')
    store.removeWorkbench(WS)
    assert.equal(store.state.folders[WS], '/tmp/kept', 'removal preserves the folder')
  })
})

test('an acknowledgement is opaque, per session, and clearable', async () => {
  await withStore(async ({ store }) => {
    assert.equal(store.setAck('sess-1', 'done').acks['sess-1'], 'done')
    assert.equal(store.setAck('sess-1', 'need:["a"]').acks['sess-1'], 'need:["a"]')
    assert.throws(() => store.setAck('sess-1', 'x'.repeat(513)), error => error.code === 'invalid-field')
    assert.throws(() => store.setAck('__proto__', 'done'), error => error.code === 'invalid-field')
    assert.deepEqual(store.setAck('sess-1', null).acks, {})
  })
})
