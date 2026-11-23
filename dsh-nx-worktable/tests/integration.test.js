/**
 * End to end without a browser: the real Client service, over real HTTP, to the
 * real API and store. A scripted fetch would hide URL, header and payload
 * mismatches; this test would catch them.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { makeRuntime } from './helpers.js'
import { loadClient } from './load-client.mjs'

// The loader installs its own `globalThis.fetch`; keep Node's real one here.
const nodeFetch = globalThis.fetch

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

test('the full worktable lifecycle works through the browser service', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const loaded = await loadAgainst(runtime)
  t.after(() => loaded.dispose())
  const service = loaded.service

  await service.load()
  assert.deepEqual(service.state.worktables, [])

  await service.create({ title: '客户项目', description: '本季度交付', icon: 'folder', color: 1 })
  assert.equal(service.state.worktables[0].title, '客户项目')
  const worktableId = service.state.worktables[0].id
  assert.equal(service.state.settings.selectedWorktableId, worktableId)

  await service.addProject(worktableId, { name: '官网改版', note: '先做首页' })
  assert.equal(service.state.projects[0].name, '官网改版')
  const projectId = service.state.projects[0].id

  await service.updateProject(projectId, { status: 'done' })
  assert.equal(service.state.projects[0].status, 'done')

  await service.bind({ sessionId: 'sess-e2e-1', worktableId, title: '规划会', workspaceId: 'ws_1' })
  assert.equal(service.state.sessions[0].sessionId, 'sess-e2e-1')

  await service.touch('sess-e2e-1')
  assert.ok(service.state.sessions[0].lastOpenedAt >= service.state.sessions[0].boundAt)

  await service.unbind('sess-e2e-1')
  assert.equal(service.state.sessions.length, 0)

  await service.update(worktableId, { title: '客户项目 2', pinned: true })
  assert.equal(service.state.worktables[0].title, '客户项目 2')
  assert.equal(service.state.worktables[0].pinned, true)

  // The store on disk saw every one of those writes.
  await runtime.store.close()
  const { WorktableStore } = await import('../lib/store.js')
  const reopened = await WorktableStore.open({ dataDir: runtime.dir, delayMs: 0 })
  try {
    assert.equal(reopened.state.worktables[0].title, '客户项目 2')
    assert.equal(reopened.state.worktables[0].pinned, true)
    assert.equal(reopened.state.projects[0].status, 'done')
    assert.equal(reopened.state.sessions.length, 0)
  } finally {
    await reopened.close()
  }

  await service.remove(worktableId)
  assert.deepEqual(service.state.worktables, [])
  assert.deepEqual(service.state.projects, [])
})

test('a refused mutation leaves the visible document untouched', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const loaded = await loadAgainst(runtime)
  t.after(() => loaded.dispose())
  const service = loaded.service

  await service.create({ title: 'Alpha' })
  const before = JSON.stringify(service.state)
  await assert.rejects(service.create({ title: '' }), error => error.code === 'invalid-field')
  assert.equal(JSON.stringify(service.state).replace(/"updatedAt":\d+/gu, ''), before.replace(/"updatedAt":\d+/gu, ''))
  assert.equal(service.pending, false)
})

test('the same worktable is visible to a second client of the same Host', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const first = await loadAgainst(runtime)
  const second = await loadAgainst(runtime)
  t.after(() => {
    first.dispose()
    second.dispose()
  })

  await first.service.load()
  await first.service.create({ title: 'Shared', icon: 'book', color: 3 })
  await second.service.load()
  assert.equal(second.service.state.worktables[0].title, 'Shared')
  assert.equal(second.service.state.worktables[0].icon, 'book')
  assert.equal(second.service.state.settings.selectedWorktableId, second.service.state.worktables[0].id)
})
