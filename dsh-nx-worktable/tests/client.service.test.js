/**
 * The Client-side service other plugins extend through `ctx.worktables`.
 *
 * The module is loaded the way the browser loader loads it; see
 * `load-client.mjs`. A scripted `fetch` stands in for the Host here, so these
 * tests describe the service's own contract rather than the HTTP API.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { EMPTY_STATE, loadClient } from './load-client.mjs'

const EMPTY = EMPTY_STATE

test('load() publishes the Host document and notifies subscribers', async () => {
  const loaded = await loadClient({
    responses: [{
      body: {
        ok: true,
        state: { ...EMPTY, worktables: [{ id: 'wt_1', title: 'Alpha', icon: 'grid', color: 0, description: '', pinned: false }] },
      },
    }],
  })
  try {
    let notifications = 0
    const stop = loaded.service.subscribe(() => { notifications += 1 })
    assert.equal(loaded.service.state, null)
    await loaded.service.load()
    assert.equal(loaded.service.state.worktables[0].title, 'Alpha')
    assert.ok(notifications >= 1)
    stop()
    const before = notifications
    await loaded.service.load()
    assert.equal(notifications, before, 'an unsubscribed listener is not called')
    assert.match(loaded.requests[0].url, /_nx-worktable\/api\/state$/u)
    assert.equal(loaded.requests[0].init.credentials, 'same-origin')
  } finally {
    loaded.dispose()
  }
})

test('concurrent loads share one request, and a retry after failure starts fresh', async () => {
  const loaded = await loadClient({
    responses: [
      { body: { ok: true, state: EMPTY } },
      { status: 500, body: null },
      { body: { ok: true, state: EMPTY } },
    ],
  })
  try {
    await Promise.all([loaded.service.load(), loaded.service.load(), loaded.service.load()])
    assert.equal(loaded.requests.length, 1, 'three callers shared one request')
    await assert.rejects(loaded.service.load())
    assert.equal(loaded.requests.length, 2)
    await loaded.service.load()
    assert.equal(loaded.requests.length, 3, 'the in-flight slot was released')
    assert.equal(loaded.service.failure, null, 'a later success clears the failure')
  } finally {
    loaded.dispose()
  }
})

test('mutations send JSON and adopt the returned document', async () => {
  const next = { ...EMPTY, worktables: [{ id: 'wt_2', title: 'Beta', icon: 'layers', color: 1, description: '', pinned: false }] }
  const loaded = await loadClient({ responses: [{ body: { ok: true, state: next } }] })
  try {
    await loaded.service.create({ title: 'Beta', icon: 'layers', color: 1 })
    const request = loaded.requests.at(-1)
    assert.equal(request.init.method, 'POST')
    assert.equal(request.init.headers['content-type'], 'application/json')
    assert.deepEqual(JSON.parse(request.init.body), { title: 'Beta', icon: 'layers', color: 1 })
    assert.equal(loaded.service.state.worktables[0].title, 'Beta')
  } finally {
    loaded.dispose()
  }
})

test('every action reaches its own path with its own method', async () => {
  const loaded = await loadClient({ responses: Array.from({ length: 10 }, () => ({ body: { ok: true, state: EMPTY } })) })
  try {
    const service = loaded.service
    await service.create({ title: 'x' })
    await service.update('wt 1', { title: 'y' })
    await service.remove('wt 1')
    await service.select('wt 1')
    await service.addProject('wt 1', { name: 'p' })
    await service.updateProject('prj 1', { name: 'p2' })
    await service.removeProject('prj 1')
    await service.bind({ sessionId: 'sess-1', worktableId: 'wt 1' })
    await service.unbind('sess-1')
    await service.touch('sess-1')
    const seen = loaded.requests.map(request => `${request.init.method ?? 'GET'} ${request.url.replace('http://127.0.0.1:3080/_nx-worktable/api', '')}`)
    assert.deepEqual(seen, [
      'POST /worktables',
      'PATCH /worktables/wt%201',
      'DELETE /worktables/wt%201',
      'POST /worktables/wt%201/select',
      'POST /worktables/wt%201/projects',
      'PATCH /projects/prj%201',
      'DELETE /projects/prj%201',
      'POST /sessions/bind',
      'POST /sessions/unbind',
      'POST /sessions/touch',
    ])
  } finally {
    loaded.dispose()
  }
})

test('a Host refusal is surfaced with its code and keeps the previous snapshot', async () => {
  const first = { ...EMPTY, worktables: [{ id: 'wt_1', title: 'Alpha', icon: 'grid', color: 0, description: '', pinned: false }] }
  const loaded = await loadClient({
    responses: [
      { body: { ok: true, state: first } },
      { status: 400, body: { ok: false, error: { code: 'invalid-field', message: 'title is required' } } },
    ],
  })
  try {
    await loaded.service.load()
    await assert.rejects(loaded.service.create({ title: '' }), error => {
      assert.equal(error.code, 'invalid-field')
      assert.equal(error.status, 400)
      assert.match(error.message, /title is required/u)
      return true
    })
    assert.equal(loaded.service.failure, 'title is required')
    assert.equal(loaded.service.state.worktables[0].title, 'Alpha')
    assert.equal(loaded.service.pending, false)
  } finally {
    loaded.dispose()
  }
})

test('an unreadable response body still reports the HTTP status', async () => {
  const loaded = await loadClient({ responses: [{ status: 500, body: null }] })
  try {
    await assert.rejects(loaded.service.load(), error => {
      assert.equal(error.status, 500)
      assert.match(error.message, /HTTP 500/u)
      return true
    })
    assert.equal(loaded.service.failure !== null, true)
  } finally {
    loaded.dispose()
  }
})

test('a contributed panel is listed, ordered after the built-ins, and removable', async () => {
  const loaded = await loadClient()
  try {
    const service = loaded.service
    assert.deepEqual(service.panels, [])
    let notified = 0
    const stop = service.subscribe(() => { notified += 1 })
    const disposeFirst = service.register({ title: ' Reviews ', description: 'QA' }, () => null)
    const disposeSecond = service.register({ title: 'Timeline' }, () => null)
    assert.deepEqual(service.panels.map(panel => panel.title), ['Reviews', 'Timeline'])
    assert.equal(service.panels[0].description, 'QA')
    assert.ok(notified >= 2)

    disposeFirst()
    disposeFirst()
    assert.deepEqual(service.panels.map(panel => panel.title), ['Timeline'])
    disposeSecond()
    stop()
    assert.deepEqual(service.panels, [])
  } finally {
    loaded.dispose()
  }
})

test('a malformed panel registration is refused', async () => {
  const loaded = await loadClient()
  try {
    assert.throws(() => loaded.service.register({}, () => null), /descriptor\.title/u)
    assert.throws(() => loaded.service.register({ title: '   ' }, () => null), /descriptor\.title/u)
    assert.throws(() => loaded.service.register({ title: 'X' }, null), /panel component/u)
  } finally {
    loaded.dispose()
  }
})

test('disposing the plugin removes the provided service and dictionaries', async () => {
  const loaded = await loadClient()
  assert.ok(loaded.service !== undefined)
  assert.ok(loaded.dictionaries.nxWorktable !== undefined)
  assert.ok(loaded.dictionaries.nxWorktable.en.panel !== undefined)
  loaded.dispose()
  assert.equal(loaded.provided.worktables, undefined)
})

test('the locale dictionaries cover both languages with the same keys', async () => {
  const loaded = await loadClient()
  try {
    const { zh, en } = loaded.dictionaries.nxWorktable
    assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
    for (const [key, value] of Object.entries(zh)) {
      assert.equal(typeof value, 'string', `zh.${key}`)
      assert.notEqual(value.trim(), '', `zh.${key} is empty`)
    }
    for (const value of Object.values(en)) assert.notEqual(value.trim(), '', 'an English value is empty')
  } finally {
    loaded.dispose()
  }
})
