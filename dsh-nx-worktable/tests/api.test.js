/**
 * HTTP surface: routes, status codes, method guards and payload validation.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { call, makeRuntime } from './helpers.js'

const WS = 'demo.workbench'

test('GET /state returns the empty reference document', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const { status, value } = await call(runtime.base, '/state')
  assert.equal(status, 200)
  assert.equal(value.ok, true)
  assert.deepEqual(value.state, {
    version: 1,
    added: [],
    pinned: [],
    favorites: [],
    active: null,
    sessionBindings: {},
    recentSessions: {},
    notes: {},
    hiddenWorkspaces: {},
  })
})

test('GET /health summarises the document', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const { status, value } = await call(runtime.base, '/health')
  assert.equal(status, 200)
  assert.equal(value.added, 0)
  assert.equal(value.boundSessions, 0)
  assert.equal(value.active, null)
})

test('a workbench can be added, pinned, favorited, activated and removed', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)

  const added = await call(runtime.base, `/workbenches/${WS}`, { method: 'POST', body: { pinned: true } })
  assert.equal(added.status, 200)
  assert.deepEqual(added.value.state.added, [WS])
  assert.deepEqual(added.value.state.pinned, [WS])
  assert.equal(added.value.state.active, WS)

  const favorite = await call(runtime.base, `/workbenches/${WS}/favorite`, { method: 'POST', body: { favorite: true } })
  assert.deepEqual(favorite.value.state.favorites, [WS])

  const cleared = await call(runtime.base, '/active', { method: 'POST', body: {} })
  assert.equal(cleared.value.state.active, null)

  const activated = await call(runtime.base, `/workbenches/${WS}/activate`, { method: 'POST', body: {} })
  assert.equal(activated.value.state.active, WS)

  const removed = await call(runtime.base, `/workbenches/${WS}/remove`, { method: 'POST', body: {} })
  assert.deepEqual(removed.value.state.added, [])
  assert.deepEqual(removed.value.state.pinned, [])
})

test('notes and workspace visibility are per workbench and survive removal', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)

  await call(runtime.base, `/workbenches/${WS}`, { method: 'POST', body: {} })
  const noted = await call(runtime.base, `/workbenches/${WS}/note`, { method: 'POST', body: { note: '记住这件事' } })
  assert.equal(noted.value.state.notes[WS], '记住这件事')

  const hidden = await call(runtime.base, `/workbenches/${WS}/workspaces`, { method: 'POST', body: { workspaceId: 'ws-1', hidden: true } })
  assert.deepEqual(hidden.value.state.hiddenWorkspaces[WS], ['ws-1'])
  const shown = await call(runtime.base, `/workbenches/${WS}/workspaces`, { method: 'POST', body: { workspaceId: 'ws-1', hidden: false } })
  assert.deepEqual(shown.value.state.hiddenWorkspaces[WS], [])

  await call(runtime.base, `/workbenches/${WS}/remove`, { method: 'POST', body: {} })
  const state = await call(runtime.base, '/state')
  assert.equal(state.value.state.notes[WS], '记住这件事')
})

test('a session claim is one-time over HTTP, too', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)

  await call(runtime.base, '/workbenches/alpha', { method: 'POST', body: {} })
  await call(runtime.base, '/workbenches/beta', { method: 'POST', body: {} })

  const bound = await call(runtime.base, '/sessions/bind', { method: 'POST', body: { sessionId: 'sess-1', workbenchId: 'alpha' } })
  assert.equal(bound.status, 200)
  assert.equal(bound.value.state.sessionBindings['sess-1'], 'alpha')
  assert.equal(bound.value.state.recentSessions.alpha, 'sess-1')

  const refused = await call(runtime.base, '/sessions/bind', { method: 'POST', body: { sessionId: 'sess-1', workbenchId: 'beta' } })
  assert.equal(refused.status, 409)
  assert.equal(refused.value.error.code, 'ownership-immutable')

  const unchanged = await call(runtime.base, '/state')
  assert.equal(unchanged.value.state.sessionBindings['sess-1'], 'alpha')

  const recent = await call(runtime.base, `/workbenches/alpha/recent`, { method: 'POST', body: { sessionId: 'sess-1' } })
  assert.equal(recent.status, 200)
  const wrongOwner = await call(runtime.base, `/workbenches/beta/recent`, { method: 'POST', body: { sessionId: 'sess-1' } })
  assert.equal(wrongOwner.status, 409)
  assert.equal(wrongOwner.value.error.code, 'not-owner')
})

test('unknown paths, wrong methods and bad identities answer with stable codes', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)

  const missing = await call(runtime.base, '/nope')
  assert.equal(missing.status, 404)
  assert.equal(missing.value.error.code, 'not-found')

  const wrong = await call(runtime.base, '/state', { method: 'POST', body: {} })
  assert.equal(wrong.status, 405)

  const unknownAction = await call(runtime.base, '/workbenches/x/nope', { method: 'POST', body: {} })
  assert.equal(unknownAction.status, 404)

  const notAdded = await call(runtime.base, '/workbenches/x/pin', { method: 'POST', body: { pinned: true } })
  assert.equal(notAdded.status, 404)
  assert.equal(notAdded.value.error.code, 'not-added')

  const badId = await call(runtime.base, '/workbenches/__proto__', { method: 'POST', body: {} })
  assert.equal(badId.status, 400)
  assert.equal(badId.value.error.code, 'invalid-field')
})

test('invalid payloads answer 400 without mutating state', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)

  for (const [path, body] of [
    ['/sessions/bind', {}],
    ['/sessions/bind', { sessionId: 'a b', workbenchId: WS }],
    ['/workbenches/x/recent', {}],
  ]) {
    const answer = await call(runtime.base, path, { method: 'POST', body })
    assert.equal(answer.status, 400, `expected 400 for ${path} ${JSON.stringify(body)}`)
    assert.equal(answer.value.error.code, 'invalid-field')
  }

  const response = await fetch(`${runtime.base}/workbenches/x`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{ oops',
  })
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error.code, 'invalid-json')

  const arrayBody = await call(runtime.base, '/workbenches/x', { method: 'POST', body: [] })
  assert.equal(arrayBody.status, 400)

  const state = await call(runtime.base, '/state')
  assert.deepEqual(state.value.state.added, [])
})

test('a badly encoded path is rejected instead of throwing', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const response = await fetch(`${runtime.base}/workbenches/%E0%A4%A`)
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error.code, 'invalid-path')
})

test('state written over HTTP survives a store reopen', async t => {
  const runtime = await makeRuntime()
  await call(runtime.base, `/workbenches/${WS}`, { method: 'POST', body: { pinned: true } })
  await call(runtime.base, '/sessions/bind', { method: 'POST', body: { sessionId: 'sess-1', workbenchId: WS } })
  await call(runtime.base, `/workbenches/${WS}/note`, { method: 'POST', body: { note: 'durable' } })
  await runtime.store.close()

  const { WorktableStore } = await import('../lib/store.js')
  const reopened = await WorktableStore.open({ dataDir: runtime.dir, delayMs: 0 })
  t.after(async () => {
    await reopened.close()
    await runtime.cleanup()
  })
  assert.deepEqual(reopened.state.added, [WS])
  assert.deepEqual(reopened.state.pinned, [WS])
  assert.equal(reopened.state.sessionBindings['sess-1'], WS)
  assert.equal(reopened.state.notes[WS], 'durable')
})

test('catalog and market routes are absent when the build has no market', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const catalog = await call(runtime.base, '/catalog')
  assert.equal(catalog.status, 503)
  assert.equal(catalog.value.error.code, 'no-market')
  const install = await call(runtime.base, '/market/install', { method: 'POST', body: { name: 'x' } })
  assert.equal(install.status, 503)
})

test('the catalog route lists entries, and install/remove reach the market', async t => {
  const installed = []
  const removed = []
  const market = {
    async list() {
      return { title: '目录', entries: [{ name: 'demo.workbench', title: '演示', installable: true }], manager: true }
    },
    async install(name, options) {
      installed.push({ name, options })
      return { name, change: { application: 'applied', stage: 'install', changed: true, target: name } }
    },
    async remove(name) {
      removed.push(name)
      return { name, change: { application: 'applied', stage: 'remove', changed: true, target: name } }
    },
  }
  const runtime = await makeRuntime({ api: { market } })
  t.after(runtime.cleanup)

  const catalog = await call(runtime.base, '/catalog')
  assert.equal(catalog.status, 200)
  assert.equal(catalog.value.catalog.entries[0].name, 'demo.workbench')

  const install = await call(runtime.base, '/market/install', {
    method: 'POST',
    body: { name: 'demo.workbench', approvedBuilds: ['esbuild', 7] },
  })
  assert.equal(install.status, 200)
  assert.equal(install.value.result.change.application, 'applied')
  assert.deepEqual(installed, [{ name: 'demo.workbench', options: { approvedBuilds: ['esbuild'] } }])

  const remove = await call(runtime.base, '/market/remove', { method: 'POST', body: { name: 'demo.workbench' } })
  assert.equal(remove.status, 200)
  assert.deepEqual(removed, ['demo.workbench'])
})

test('the market routes validate their payload and method', async t => {
  const market = {
    async list() { return { entries: [] } },
    async install() { return {} },
    async remove() { return {} },
  }
  const runtime = await makeRuntime({ api: { market } })
  t.after(runtime.cleanup)

  for (const [pathname, body] of [['/market/install', {}], ['/market/remove', {}]]) {
    const res = await call(runtime.base, pathname, { method: 'POST', body })
    assert.equal(res.status, 400, pathname)
    assert.equal(res.value.error.code, 'invalid-field')
  }
  assert.equal((await call(runtime.base, '/catalog', { method: 'POST', body: {} })).status, 405)
  assert.equal((await call(runtime.base, '/market/install')).status, 405)
})
