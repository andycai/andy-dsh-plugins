/**
 * The read-only session mirror, the project folder and the artifact hand-off.
 *
 * These are the three things the frame gained from its own control room: a
 * folded view of the Host's session runtime, a Host-held folder per workbench,
 * and a guarded path for a panel to hand a produced result back to the frame.
 *
 * Nothing here renders: the fold and the gates are data contracts, and the
 * control room's markup is checked by the React harness instead.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { EMPTY_STATE, loadClient, samplePanel } from './load-client.mjs'

const WS = 'demo.workbench'

/** A stand-in for a Cordis snapshot store: `getSnapshot` + `subscribe`. */
function fakeStore(initial) {
  let snapshot = initial
  const listeners = new Set()
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    set(next) {
      snapshot = next
      for (const listener of [...listeners]) listener()
    },
  }
}

/** One Host session row. */
function row(id, patch = {}) {
  return { id, displayTitle: id, updatedAt: 1, running: false, ...patch }
}

/** Load the client with a session runtime the console can read. */
async function withRuntime(rows, options = {}) {
  const list = fakeStore({ byId: Object.fromEntries(rows.map(entry => [entry.id, entry])), phase: 'ready', ...options.extra })
  const status = options.statuses === undefined ? undefined : fakeStore(options.statuses)
  const loaded = await loadClient({
    responses: options.responses ?? [{ body: { ok: true, state: options.state ?? EMPTY_STATE } }],
    services: {
      sessions: { list },
      ...(status === undefined ? {} : { uiSession: { sessionStatus: status } }),
    },
  })
  return { ...loaded, list, status }
}

test('the mirror folds running, pending and completed rows without writing', async () => {
  const loaded = await withRuntime([
    row('sess-running', { running: true }),
    row('sess-needing', { pendingInteraction: { key: 'k1', kind: 'approval' } }),
    row('sess-done', { completed: true }),
  ])
  try {
    const byId = loaded.service.runtime.snapshot.byId
    assert.equal(byId['sess-running'].running, true)
    assert.equal(byId['sess-running'].completed, false)
    assert.deepEqual(byId['sess-needing'].pending, { key: 'k1', kind: 'approval' })
    assert.equal(byId['sess-done'].completed, true)
    assert.equal(byId['sess-done'].running, false)
    // The mirror is a read: no request is made to build it.
    assert.equal(loaded.requests.length, 0)
  } finally {
    loaded.dispose()
  }
})

test('a live status store outranks the row flags', async () => {
  const loaded = await withRuntime(
    [row('sess-1', { running: false })],
    { statuses: new Map([['sess-1', { running: true, pendingInteraction: null }]]) },
  )
  try {
    const entry = loaded.service.runtime.snapshot.byId['sess-1']
    assert.equal(entry.running, true, 'the status store is the live source')
    // A later change republishes the fold without another call.
    loaded.status.set(new Map([['sess-1', { running: false, completionUnread: true }]]))
    assert.equal(loaded.service.runtime.snapshot.byId['sess-1'].running, false)
    assert.equal(loaded.service.runtime.snapshot.byId['sess-1'].completed, true)
  } finally {
    loaded.dispose()
  }
})

test('a run the frame saw stop stays completed after completionUnread clears', async () => {
  const loaded = await withRuntime(
    [row('sess-1', { running: true })],
    { statuses: new Map([['sess-1', { running: true }]]) },
  )
  try {
    assert.equal(loaded.service.runtime.snapshot.byId['sess-1'].running, true)
    loaded.status.set(new Map([['sess-1', { running: false }]]))
    assert.equal(loaded.service.runtime.snapshot.byId['sess-1'].completed, true, 'the stop was witnessed')
    // Opening the conversation clears the Host's unread flag; the witnessed
    // edge must survive, because the result handshake may not have run yet.
    loaded.status.set(new Map([['sess-1', { running: false, completionUnread: false }]]))
    assert.equal(loaded.service.runtime.snapshot.byId['sess-1'].completed, true)
    // Running again clears it: a new turn is not the old one's result.
    loaded.status.set(new Map([['sess-1', { running: true }]]))
    assert.equal(loaded.service.runtime.snapshot.byId['sess-1'].completed, false)
  } finally {
    loaded.dispose()
  }
})

test('children are attached to their parent, for the card and for ownership', async () => {
  const loaded = await withRuntime([
    row('parent'),
    row('child-a', { parentId: 'parent' }),
    row('child-b', { parentId: 'parent' }),
    row('grandchild', { parentId: 'child-a' }),
  ])
  try {
    const snapshot = loaded.service.runtime.snapshot
    assert.deepEqual(snapshot.byId.parent.children.sort(), ['child-a', 'child-b'])
    assert.deepEqual(snapshot.byId['child-a'].children, ['grandchild'])
  } finally {
    loaded.dispose()
  }
})

test('a job start is the clock the card reads, and an idle session has none', async () => {
  const loaded = await withRuntime([row('sess-1', { running: true }), row('sess-2')], {
    extra: { jobsBySession: { 'sess-1': [{ status: 'running', startedAt: 1_000 }] } },
  })
  try {
    assert.equal(loaded.service.runtime.snapshot.byId['sess-1'].jobStartedAt, 1_000)
    assert.equal(loaded.service.runtime.snapshot.byId['sess-2'].jobStartedAt, null)
  } finally {
    loaded.dispose()
  }
})

test('a deleted conversation leaves no stuck runtime row', async () => {
  const loaded = await withRuntime([row('sess-1', { running: true })])
  try {
    loaded.list.set({ byId: {}, phase: 'ready' })
    assert.equal(loaded.service.runtime.snapshot.byId['sess-1'], undefined)
    assert.equal(loaded.service.runtime.has('sess-1'), false)
  } finally {
    loaded.dispose()
  }
})

test('the project folder is read from the Host document and written through its route', async () => {
  const state = { ...EMPTY_STATE, added: [WS], active: WS, folders: { [WS]: '/tmp/project' } }
  const loaded = await loadClient({
    responses: [
      { body: { ok: true, state } },
      { body: { ok: true, state: { ...state, folders: { [WS]: '/tmp/other' } } } },
      { body: { ok: true, state: { ...state, folders: { [WS]: '' } } } },
    ],
  })
  try {
    await loaded.service.load()
    assert.equal(loaded.service.folderOf(WS), '/tmp/project')
    assert.equal(loaded.service.folderOf('nobody'), '')

    await loaded.service.setFolder(WS, '/tmp/other')
    assert.equal(loaded.service.folderOf(WS), '/tmp/other')
    assert.deepEqual(JSON.parse(loaded.requests[1].init.body), { folder: '/tmp/other' })

    await loaded.service.setFolder(WS, null)
    assert.equal(loaded.service.folderOf(WS), '')
    assert.deepEqual(JSON.parse(loaded.requests[2].init.body), { clear: true })
    assert.match(loaded.requests[1].url, new RegExp(`/_nx-worktable/api/workbenches/${WS}/folder$`, 'u'))
  } finally {
    loaded.dispose()
  }
})

test('acknowledgements travel as an opaque identity, through the session route', async () => {
  const state = { ...EMPTY_STATE, acks: { 'sess-1': 'done' } }
  const loaded = await loadClient({
    responses: [
      { body: { ok: true, state } },
      { body: { ok: true, state: { ...state, acks: { 'sess-1': 'need:["a"]' } } } },
      { body: { ok: true, state: { ...state, acks: {} } } },
    ],
  })
  try {
    await loaded.service.load()
    assert.equal(loaded.service.ackFor('sess-1'), 'done')
    assert.equal(loaded.service.ackFor('sess-2'), undefined)

    await loaded.service.setAck('sess-1', 'need:["a"]')
    assert.equal(loaded.service.ackFor('sess-1'), 'need:["a"]')
    assert.deepEqual(JSON.parse(loaded.requests[1].init.body), { identity: 'need:["a"]' })

    await loaded.service.setAck('sess-1', null)
    assert.deepEqual(JSON.parse(loaded.requests[2].init.body), { clear: true })
    assert.match(loaded.requests[1].url, /\/sessions\/sess-1\/ack$/u)
  } finally {
    loaded.dispose()
  }
})

test('an artifact may only be claimed by the workbench that owns the conversation', async () => {
  const state = {
    ...EMPTY_STATE,
    added: [WS],
    active: WS,
    sessionBindings: { 'sess-1': WS },
  }
  const loaded = await loadClient({ responses: [{ body: { ok: true, state } }] })
  try {
    await loaded.service.load()
    loaded.service.register({ id: WS, title: 'Demo' }, samplePanel())

    const item = loaded.service.claimArtifact({ workbenchId: WS, sessionId: 'sess-1', uri: 'https://example.com/report.html', paneId: 'p1', title: 'Report' })
    assert.equal(item.paneId, 'p1')
    assert.equal(loaded.service.artifactsOf(WS).length, 1)

    // Someone else's conversation is refused, not silently dropped.
    assert.throws(
      () => loaded.service.claimArtifact({ workbenchId: WS, sessionId: 'sess-other', uri: 'https://example.com/x' }),
      error => error.code === 'not-owner' && error.status === 409,
    )
    // An unregistered workbench cannot claim at all.
    assert.throws(
      () => loaded.service.claimArtifact({ workbenchId: 'nobody', sessionId: 'sess-1', uri: 'https://example.com/x' }),
      error => error.code === 'not-registered',
    )
    // A scheme that runs in this page is refused.
    for (const uri of ['javascript:alert(1)', 'data:text/html,<script>1</script>', 'vbscript:x']) {
      assert.throws(
        () => loaded.service.claimArtifact({ workbenchId: WS, sessionId: 'sess-1', uri }),
        error => error.code === 'invalid-field',
        uri,
      )
    }
    // A Windows drive path looks like a one-letter scheme and is still a path.
    assert.equal(loaded.service.claimArtifact({ workbenchId: WS, sessionId: 'sess-1', uri: 'C:\\out\\index.html' }).uri, 'C:\\out\\index.html')
  } finally {
    loaded.dispose()
  }
})

test('taking artifacts consumes them, per pane or for the whole workbench', async () => {
  const state = { ...EMPTY_STATE, added: [WS], active: WS, sessionBindings: { 'sess-1': WS } }
  const loaded = await loadClient({ responses: [{ body: { ok: true, state } }] })
  try {
    await loaded.service.load()
    loaded.service.register({ id: WS, title: 'Demo' }, samplePanel())
    loaded.service.claimArtifact({ workbenchId: WS, sessionId: 'sess-1', paneId: 'a', uri: '/tmp/a.html' })
    loaded.service.claimArtifact({ workbenchId: WS, sessionId: 'sess-1', paneId: 'b', uri: '/tmp/b.html' })

    const takenA = loaded.service.takeArtifacts(WS, 'a')
    assert.deepEqual(takenA.map(item => item.uri), ['/tmp/a.html'])
    assert.deepEqual(loaded.service.artifactsOf(WS).map(item => item.paneId), ['b'])

    const rest = loaded.service.takeArtifacts(WS)
    assert.deepEqual(rest.map(item => item.paneId), ['b'])
    assert.deepEqual(loaded.service.artifactsOf(WS), [])
  } finally {
    loaded.dispose()
  }
})

test('artifacts notify subscribers and can be dropped by id', async () => {
  const state = { ...EMPTY_STATE, added: [WS], active: WS, sessionBindings: { 'sess-1': WS } }
  const loaded = await loadClient({ responses: [{ body: { ok: true, state } }] })
  try {
    await loaded.service.load()
    loaded.service.register({ id: WS, title: 'Demo' }, samplePanel())
    let notifications = 0
    const stop = loaded.service.subscribe(() => { notifications += 1 })
    const item = loaded.service.claimArtifact({ workbenchId: WS, sessionId: 'sess-1', uri: '/tmp/a.html' })
    assert.ok(notifications >= 1)
    assert.equal(loaded.service.dropArtifact(item.id), true)
    assert.equal(loaded.service.dropArtifact(item.id), false, 'dropping twice is not an error')
    assert.deepEqual(loaded.service.artifactsOf(WS), [])
    stop()
  } finally {
    loaded.dispose()
  }
})

test('without a session service the runtime is empty rather than fatal', async () => {
  const loaded = await loadClient()
  try {
    assert.equal(loaded.service.runtime.snapshot, null)
    assert.equal(loaded.service.runtime.has('sess-1'), undefined)
  } finally {
    loaded.dispose()
  }
})
