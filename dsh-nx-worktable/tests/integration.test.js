/**
 * End to end without a browser: the real workbench service, over real HTTP, to
 * the real API and store. A scripted fetch would hide URL, header and payload
 * mismatches; this test would catch them.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { makeRuntime } from './helpers.js'
import { loadClient, samplePanel } from './load-client.mjs'

// The loader installs its own `globalThis.fetch`; keep Node's real one here.
const nodeFetch = globalThis.fetch

const WS = 'demo.workbench'

/**
 * Load the client half pointed at one running runtime.
 * @param {{ base: string }} runtime - harness runtime with a listener.
 * @returns {Promise<object>} the loaded module.
 */
async function loadAgainst(runtime) {
  const origin = new URL(runtime.base).origin
  return await loadClient({
    baseUri: `${origin}/`,
    fetchImpl: (url, init) => nodeFetch(url, init),
  })
}

test('the full workbench lifecycle works through the browser service', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const loaded = await loadAgainst(runtime)
  t.after(() => loaded.dispose())
  const service = loaded.service

  await service.load()
  assert.deepEqual(service.state.added, [])

  // A plugin registers its business panel; the frame can then show it.
  const dispose = service.register({ id: WS, title: '演示工作台', icon: 'book' }, samplePanel())
  t.after(dispose)

  await service.add(WS, { pinned: true })
  assert.deepEqual(service.state.added, [WS])
  assert.deepEqual(service.state.pinned, [WS])
  assert.equal(service.active.id, WS)
  assert.equal(service.addedWorkbenches()[0].panelTitle, '演示工作台')

  await service.bindSession('sess-e2e-1', WS)
  assert.equal(service.state.sessionBindings['sess-e2e-1'], WS)
  assert.equal(service.state.recentSessions[WS], 'sess-e2e-1')
  assert.deepEqual(service.sessionsOf(WS), ['sess-e2e-1'])

  // Ownership cannot be moved, even to another added workbench.
  await service.add('other.workbench')
  service.register({ id: 'other.workbench', title: 'Other' }, samplePanel())
  await assert.rejects(service.bindSession('sess-e2e-1', 'other.workbench'), error => {
    assert.equal(error.code, 'ownership-immutable')
    assert.equal(error.status, 409)
    return true
  })
  assert.equal(service.state.sessionBindings['sess-e2e-1'], WS, 'the owner did not move')

  await service.setNote(WS, '端到端笔记')
  await service.setWorkspaceHidden(WS, 'ws-1', true)

  // The store on disk saw every one of those writes.
  await runtime.store.close()
  const { WorktableStore } = await import('../lib/store.js')
  const reopened = await WorktableStore.open({ dataDir: runtime.dir, delayMs: 0 })
  try {
    assert.deepEqual(reopened.state.added, [WS, 'other.workbench'])
    assert.deepEqual(reopened.state.pinned, [WS])
    assert.equal(reopened.state.sessionBindings['sess-e2e-1'], WS)
    assert.equal(reopened.state.notes[WS], '端到端笔记')
    assert.deepEqual(reopened.state.hiddenWorkspaces[WS], ['ws-1'])
  } finally {
    await reopened.close()
  }

  await service.remove(WS)
  assert.deepEqual(service.state.added, ['other.workbench'])
  // Removing keeps the claim, the note and the hidden workspace.
  assert.equal(service.state.sessionBindings['sess-e2e-1'], WS)
  assert.equal(service.state.notes[WS], '端到端笔记')
  assert.equal(service.workbenchOf('sess-e2e-1').id, WS, 'the provider is still registered')
})

test('a refused mutation leaves the visible document untouched', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const loaded = await loadAgainst(runtime)
  t.after(() => loaded.dispose())
  const service = loaded.service

  await service.add(WS)
  await service.bindSession('sess-1', WS)
  const before = JSON.stringify(service.state)
  await assert.rejects(service.add('__proto__'), error => error.code === 'invalid-field')
  assert.equal(JSON.stringify(service.state), before)
  assert.equal(service.pending, false)
})

test('the same document is visible to a second client of the same Host', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const first = await loadAgainst(runtime)
  const second = await loadAgainst(runtime)
  t.after(() => {
    first.dispose()
    second.dispose()
  })

  await first.service.load()
  await first.service.add(WS, { pinned: true })
  await first.service.bindSession('sess-1', WS)

  await second.service.load()
  assert.deepEqual(second.service.state.added, [WS])
  assert.deepEqual(second.service.state.pinned, [WS])
  assert.equal(second.service.state.sessionBindings['sess-1'], WS)
})
