/**
 * The Host entry: one authenticated route over the store, and a clean shutdown.
 *
 * This file exists because its absence let a stale field reference ship: the
 * entry read `store.state.worktables`, which the workbench model removed, and
 * nothing failed until the plugin activated in a live profile.
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { apply, name, inject } from '../index.js'

/** A Host context that records routes, logs and effect disposers. */
function makeContext() {
  const routes = []
  const logs = []
  const effects = []
  return {
    routes,
    logs,
    effects,
    ctx: {
      logger: {
        info: message => logs.push(`info: ${message}`),
        warn: message => logs.push(`warn: ${message}`),
        error: message => logs.push(`error: ${message}`),
      },
      effect(factory) {
        const dispose = factory()
        effects.push(dispose)
        return dispose
      },
      webServer: {
        register(route) {
          routes.push(route)
          return () => {}
        },
      },
    },
  }
}

/** A response recorder with the members a Node handler touches. */
function makeResponse() {
  return {
    status: 0,
    headers: {},
    body: '',
    headersSent: false,
    writeHead(status, headers) {
      this.status = status
      this.headers = headers
      this.headersSent = true
    },
    end(body) {
      this.body = body === undefined ? '' : String(body)
    },
  }
}

/** A request with a body, enough for the API's reader. */
function makeRequest(method, url, body) {
  const chunks = body === undefined ? [] : [Buffer.from(JSON.stringify(body), 'utf8')]
  return {
    method,
    url,
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk
    },
  }
}

/** Start the plugin against a temporary directory. */
async function start() {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-worktable-host-'))
  const harness = makeContext()
  await apply(harness.ctx, { dataDir: dir })
  return { dir, ...harness }
}

test('the entry declares what the profile needs', () => {
  assert.equal(name, 'nx-worktable')
  assert.deepEqual(inject, ['webServer'])
})

test('activation succeeds and reports the document it loaded', async t => {
  const started = await start()
  t.after(async () => {
    for (const effect of started.effects.reverse()) await effect?.()
    await rm(started.dir, { recursive: true, force: true })
  })

  // Activation must not throw: this is the check the shipped bug would have failed.
  assert.equal(started.routes.length, 1)
  assert.ok(started.logs.some(line => line.startsWith('info: nx-worktable: 0 added · 0 claimed')), started.logs.join('\n'))
})

test('the route is one authenticated prefix over the API', async t => {
  const started = await start()
  t.after(async () => {
    for (const effect of started.effects.reverse()) await effect?.()
    await rm(started.dir, { recursive: true, force: true })
  })

  const [route] = started.routes
  assert.equal(route.kind, 'prefix')
  assert.equal(route.path, '/_nx-worktable')
  assert.equal(route.auth, 'required')
})

test('the route answers with the workbench document', async t => {
  const started = await start()
  t.after(async () => {
    for (const effect of started.effects.reverse()) await effect?.()
    await rm(started.dir, { recursive: true, force: true })
  })

  const [route] = started.routes
  const stateRes = makeResponse()
  await route.handler(makeRequest('GET', '/_nx-worktable/api/state'), stateRes)
  assert.equal(stateRes.status, 200)
  const state = JSON.parse(stateRes.body)
  assert.equal(state.ok, true)
  assert.deepEqual(state.state.added, [])
  assert.deepEqual(state.state.sessionBindings, {})

  const addRes = makeResponse()
  await route.handler(makeRequest('POST', '/_nx-worktable/api/workbenches/demo.workbench', {}), addRes)
  assert.equal(addRes.status, 200)
  assert.deepEqual(JSON.parse(addRes.body).state.added, ['demo.workbench'])
})

test('shutdown closes the store, so the last change is on disk', async t => {
  const started = await start()
  t.after(async () => { await rm(started.dir, { recursive: true, force: true }) })

  const [route] = started.routes
  const res = makeResponse()
  await route.handler(makeRequest('POST', '/_nx-worktable/api/workbenches/demo.workbench', { pinned: true }), res)
  assert.equal(res.status, 200)

  for (const effect of started.effects.reverse()) await effect?.()
  const saved = JSON.parse(await readFile(path.join(started.dir, 'state.json'), 'utf8'))
  assert.deepEqual(saved.added, ['demo.workbench'])
  assert.deepEqual(saved.pinned, ['demo.workbench'])
})
