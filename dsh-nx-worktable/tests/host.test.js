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
/**
 * @param {{ services?: Record<string, unknown> }} [options] - optional Host services.
 */
function makeContext(options = {}) {
  const routes = []
  const logs = []
  const effects = []
  const services = options.services ?? {}
  const ctx = {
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
    // Mirrors Cordis: the callback runs only when every named service exists.
    inject(names, callback) {
      if (!names.every(name => services[name] !== undefined)) return () => {}
      const scope = Object.create(ctx)
      for (const name of names) Object.defineProperty(scope, name, { get: () => services[name] })
      callback(scope)
      return () => {}
    },
    webServer: {
      register(route) {
        routes.push(route)
        return () => {}
      },
    },
  }
  return { routes, logs, effects, ctx, services }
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
async function start(services) {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-worktable-host-'))
  const harness = makeContext({ services })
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

test('without a plugin manager the page is told so, instead of failing', async t => {
  const started = await start()
  t.after(async () => {
    for (const effect of started.effects.reverse()) await effect?.()
    await rm(started.dir, { recursive: true, force: true })
  })

  const [route] = started.routes
  const res = makeResponse()
  await route.handler(makeRequest('GET', '/_nx-worktable/api/bundles'), res)
  assert.equal(res.status, 200)
  const body = JSON.parse(res.body)
  assert.equal(body.ok, true)
  assert.equal(body.available, false)
  assert.deepEqual(body.bundles, [])
})

test('with a plugin manager it reports what the profile installed', async t => {
  const listed = [
    {
      name: 'demo.workbench', version: '1.2.3', availability: 'profile', official: false,
      enabled: true, installed: true, removable: true, update: 'registry', source: '@scope/demo',
      error: { code: 'bundle-load-failed', message: 'patch entry not found' },
      rows: [], overrides: [],
    },
    {
      name: 'quiet.workbench', version: '0.1.0', availability: 'profile', official: false,
      enabled: true, installed: true, removable: true, rows: [], overrides: [],
    },
  ]
  const started = await start({ pluginManager: { listBundles: async () => listed } })
  t.after(async () => {
    for (const effect of started.effects.reverse()) await effect?.()
    await rm(started.dir, { recursive: true, force: true })
  })

  const [route] = started.routes
  const res = makeResponse()
  await route.handler(makeRequest('GET', '/_nx-worktable/api/bundles'), res)
  assert.equal(res.status, 200)
  const body = JSON.parse(res.body)
  assert.equal(body.available, true)
  assert.equal(body.bundles.length, 2)
  assert.deepEqual(body.bundles[0], {
    name: 'demo.workbench',
    version: '1.2.3',
    availability: 'profile',
    official: false,
    enabled: true,
    installed: true,
    removable: true,
    update: 'registry',
    source: '@scope/demo',
    error: { code: 'bundle-load-failed', message: 'patch entry not found' },
  })
  assert.equal(body.bundles[1].error, undefined)
})

test('a failing plugin manager is reported, not thrown', async t => {
  const started = await start({
    pluginManager: { listBundles: async () => { throw new Error('pnpm is missing') } },
  })
  t.after(async () => {
    for (const effect of started.effects.reverse()) await effect?.()
    await rm(started.dir, { recursive: true, force: true })
  })

  const [route] = started.routes
  const res = makeResponse()
  await route.handler(makeRequest('GET', '/_nx-worktable/api/bundles'), res)
  assert.equal(res.status, 200)
  const body = JSON.parse(res.body)
  assert.equal(body.available, false)
  assert.equal(body.error, 'pnpm is missing')
})

test('GET /bundles only answers GET', async t => {
  const started = await start()
  t.after(async () => {
    for (const effect of started.effects.reverse()) await effect?.()
    await rm(started.dir, { recursive: true, force: true })
  })

  const [route] = started.routes
  const res = makeResponse()
  await route.handler(makeRequest('POST', '/_nx-worktable/api/bundles', {}), res)
  assert.equal(res.status, 405)
})
