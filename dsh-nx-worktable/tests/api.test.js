/**
 * HTTP surface: routes, status codes, method guards and payload validation.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { call, makeRuntime } from './helpers.js'

test('GET /state returns an empty document', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const { status, value } = await call(runtime.base, '/state')
  assert.equal(status, 200)
  assert.equal(value.ok, true)
  assert.deepEqual(value.state.worktables, [])
  assert.equal(value.state.settings.selectedWorktableId, null)
})

test('GET /health summarises the document', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const { status, value } = await call(runtime.base, '/health')
  assert.equal(status, 200)
  assert.deepEqual(
    { worktables: value.worktables, projects: value.projects, sessions: value.sessions },
    { worktables: 0, projects: 0, sessions: 0 },
  )
})

test('a worktable can be created, edited, selected and deleted over HTTP', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)

  const created = await call(runtime.base, '/worktables', { method: 'POST', body: { title: 'Alpha', icon: 'layers', color: 1 } })
  assert.equal(created.status, 200)
  const id = created.value.state.worktables[0].id
  assert.equal(created.value.state.settings.selectedWorktableId, id)

  const edited = await call(runtime.base, `/worktables/${id}`, { method: 'PATCH', body: { title: 'Alpha 2', pinned: true } })
  assert.equal(edited.status, 200)
  assert.equal(edited.value.state.worktables[0].title, 'Alpha 2')
  assert.equal(edited.value.state.worktables[0].pinned, true)

  const selected = await call(runtime.base, `/worktables/${id}/select`, { method: 'POST', body: {} })
  assert.equal(selected.value.state.settings.selectedWorktableId, id)

  const deleted = await call(runtime.base, `/worktables/${id}`, { method: 'DELETE' })
  assert.equal(deleted.status, 200)
  assert.deepEqual(deleted.value.state.worktables, [])
})

test('projects and sessions have their own routes', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)

  const created = await call(runtime.base, '/worktables', { method: 'POST', body: { title: 'Beta' } })
  const id = created.value.state.worktables[0].id

  const project = await call(runtime.base, `/worktables/${id}/projects`, { method: 'POST', body: { name: 'Docs', status: 'paused' } })
  assert.equal(project.status, 200)
  const projectId = project.value.state.projects[0].id
  assert.equal(project.value.state.projects[0].worktableId, id)

  const patched = await call(runtime.base, `/projects/${projectId}`, { method: 'PATCH', body: { status: 'done' } })
  assert.equal(patched.value.state.projects[0].status, 'done')

  const bound = await call(runtime.base, '/sessions/bind', {
    method: 'POST',
    body: { sessionId: 'sess-http', worktableId: id, title: 'Chat' },
  })
  assert.equal(bound.status, 200)
  assert.equal(bound.value.state.sessions[0].sessionId, 'sess-http')

  const touched = await call(runtime.base, '/sessions/touch', { method: 'POST', body: { sessionId: 'sess-http' } })
  assert.equal(touched.status, 200)
  assert.equal(touched.value.state.sessions[0].sessionId, 'sess-http')

  const unbound = await call(runtime.base, '/sessions/unbind', { method: 'POST', body: { sessionId: 'sess-http' } })
  assert.equal(unbound.value.state.sessions.length, 0)

  const removed = await call(runtime.base, `/projects/${projectId}`, { method: 'DELETE' })
  assert.equal(removed.value.state.projects.length, 0)
})

test('unknown paths and wrong methods answer with stable codes', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)

  const missing = await call(runtime.base, '/nope')
  assert.equal(missing.status, 404)
  assert.equal(missing.value.error.code, 'not-found')

  const wrong = await call(runtime.base, '/state', { method: 'POST', body: {} })
  assert.equal(wrong.status, 405)
  assert.equal(wrong.value.error.code, 'method-not-allowed')

  const wrongWorktable = await call(runtime.base, '/worktables', { method: 'DELETE' })
  assert.equal(wrongWorktable.status, 405)

  const unknownWorktable = await call(runtime.base, '/worktables/wt_missing', { method: 'PATCH', body: { title: 'x' } })
  assert.equal(unknownWorktable.status, 404)
  assert.equal(unknownWorktable.value.error.code, 'not-found')
})

test('invalid payloads and JSON answer 400 without mutating state', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)

  const noTitle = await call(runtime.base, '/worktables', { method: 'POST', body: { title: '' } })
  assert.equal(noTitle.status, 400)
  assert.equal(noTitle.value.error.code, 'invalid-field')

  const badIcon = await call(runtime.base, '/worktables', { method: 'POST', body: { title: 'ok', icon: 'x' } })
  assert.equal(badIcon.status, 400)

  const response = await fetch(`${runtime.base}/worktables`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{ oops',
  })
  const invalid = { status: response.status, value: await response.json() }
  assert.equal(invalid.status, 400)
  assert.equal(invalid.value.error.code, 'invalid-json')

  const arrayBody = await call(runtime.base, '/worktables', { method: 'POST', body: [] })
  assert.equal(arrayBody.status, 400)

  const missingSession = await call(runtime.base, '/sessions/unbind', { method: 'POST', body: {} })
  assert.equal(missingSession.status, 400)

  const badSession = await call(runtime.base, '/sessions/bind', { method: 'POST', body: { sessionId: 'a b', worktableId: 'x' } })
  assert.equal(badSession.status, 400)

  const state = await call(runtime.base, '/state')
  assert.deepEqual(state.value.state.worktables, [])
})

test('the API rejects a badly encoded path instead of throwing', async t => {
  const runtime = await makeRuntime()
  t.after(runtime.cleanup)
  const response = await fetch(`${runtime.base}/worktables/%E0%A4%A`)
  assert.equal(response.status, 400)
  const value = await response.json()
  assert.equal(value.error.code, 'invalid-path')
})

test('state written over HTTP survives a store reopen', async t => {
  const runtime = await makeRuntime()
  const created = await call(runtime.base, '/worktables', { method: 'POST', body: { title: 'Durable', icon: 'compass' } })
  const id = created.value.state.worktables[0].id
  await call(runtime.base, `/worktables/${id}/projects`, { method: 'POST', body: { name: 'One' } })
  await runtime.store.close()

  const { WorktableStore } = await import('../lib/store.js')
  const reopened = await WorktableStore.open({ dataDir: runtime.dir, delayMs: 0 })
  t.after(async () => {
    await reopened.close()
    await runtime.cleanup()
  })
  assert.equal(reopened.state.worktables[0].title, 'Durable')
  assert.equal(reopened.state.worktables[0].icon, 'compass')
  assert.equal(reopened.state.projects[0].name, 'One')
})
