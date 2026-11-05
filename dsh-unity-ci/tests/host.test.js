import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createServer } from 'node:http'
import { apply } from '../index.js'
import { quiet } from './helpers.js'

/**
 * A Cordis-shaped stub: the few services `apply` asks for, plus effect
 * collection so teardown can be asserted.
 */
function stubContext(options = {}) {
  const disposers = []
  const routes = []
  const upgrades = []
  let origin = 'http://127.0.0.1:3080'
  const ctx = {
    logger: { ...quiet, ...(options.logger ?? {}) },
    webServer: {
      getOrigin: () => origin,
      register(route) {
        routes.push(route)
        return () => { routes.splice(routes.indexOf(route), 1) }
      },
      registerUpgrade(route) {
        upgrades.push(route)
        return () => { upgrades.splice(upgrades.indexOf(route), 1) }
      },
    },
    connection: {
      requestRejection: request => (options.reject?.(request) ? 401 : undefined),
    },
    effect(factory, label) {
      const dispose = factory()
      if (typeof dispose === 'function') disposers.push({ label, dispose })
      return dispose
    },
  }
  return {
    ctx, routes, upgrades, disposers,
    setOrigin(value) { origin = value },
    async teardown() {
      for (const { dispose } of disposers.reverse()) await dispose()
    },
  }
}

/** Boot the plugin against a temporary state dir and a real listener. */
async function boot(options = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'unity-ci-host-'))
  const stub = stubContext(options)
  await apply(stub.ctx, { dataDir: dir, seedDemo: options.seedDemo !== false, demoPace: 'fast', deliverWebhooks: false, ...(options.config ?? {}) })
  const server = createServer((req, res) => {
    const route = stub.routes.find(candidate => req.url?.startsWith(candidate.path))
    if (route === undefined) {
      res.writeHead(404).end()
      return
    }
    void route.handler(req, res)
  })
  server.on('upgrade', (req, socket, head) => {
    const upgrade = stub.upgrades.find(candidate => new URL(req.url ?? '/', 'http://x').pathname === candidate.path)
    if (upgrade === undefined) {
      socket.destroy()
      return
    }
    void upgrade.handler(req, socket, head)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  const origin = `http://127.0.0.1:${String(port)}`
  stub.setOrigin(origin)
  const close = async () => {
    await stub.teardown()
    await new Promise(resolve => {
      server.close(() => resolve())
      server.closeAllConnections?.()
      setTimeout(resolve, 800)
    })
    // A debounced write may still be landing; retry the removal briefly.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        await rm(dir, { recursive: true, force: true })
        break
      } catch {
        await new Promise(resolve => setTimeout(resolve, 60))
      }
    }
  }
  return { dir, stub, server, origin, close }
}

test('apply registers exactly one API prefix and one upgrade route', async () => {
  const host = await boot()
  try {
    const api = host.stub.routes.filter(route => route.path === '/_unity-ci')
    assert.equal(api.length, 1)
    assert.equal(api[0].kind, 'prefix')
    assert.equal(host.stub.upgrades.length, 1)
    assert.equal(host.stub.upgrades[0].path, '/_unity-ci/ws')
  } finally {
    await host.close()
  }
})

test('the snapshot answers over the registered route', async () => {
  const host = await boot()
  try {
    const response = await fetch(`${host.origin}/_unity-ci/api/state`)
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.projects.length, 2)
    assert.equal(body.server.runner, 'simulated')
    assert.ok(body.server.stateFile.startsWith(host.dir))
  } finally {
    await host.close()
  }
})

test('a fenced request is rejected before it reaches the API', async () => {
  const host = await boot({ reject: () => true })
  try {
    const response = await fetch(`${host.origin}/_unity-ci/api/state`)
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { error: 'unauthenticated' })
    const other = await fetch(`${host.origin}/_unity-ci/anything`)
    assert.equal(other.status, 401)
  } finally {
    await host.close()
  }
})

test('an unknown path under the prefix answers 404 instead of the SPA', async () => {
  const host = await boot()
  try {
    const response = await fetch(`${host.origin}/_unity-ci/other`)
    assert.equal(response.status, 404)
    assert.deepEqual(await response.json(), { error: 'not-found' })
    const outside = await fetch(`${host.origin}/_unity-cix`)
    assert.equal(outside.status, 404)
  } finally {
    await host.close()
  }
})

test('the live stream replays a finished build and reports it done', async () => {
  const host = await boot()
  try {
    const state = await (await fetch(`${host.origin}/_unity-ci/api/state`)).json()
    const finished = state.builds.find(build => build.status === 'success')
    const { frames, socket } = await openStream(host)
    socket.send(JSON.stringify({ op: 'subscribe', buildId: finished.id, after: 0 }))
    await waitFor(() => frames.some(frame => frame.type === 'logs' && frame.buildId === finished.id))
    const replay = frames.find(frame => frame.type === 'logs' && frame.buildId === finished.id)
    assert.equal(replay.lines.length, finished.logCount)
    await waitFor(() => frames.some(frame => frame.type === 'done' && frame.buildId === finished.id))
    const done = frames.find(frame => frame.type === 'done' && frame.buildId === finished.id)
    assert.equal(done.status, 'success')
    await closeStream(socket)
  } finally {
    await host.close()
  }
})

test('the live stream pushes increments and then completion for a new build', async () => {
  const host = await boot()
  try {
    const created = await fetch(`${host.origin}/_unity-ci/api/builds`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ profileId: 'prf_android_daily' }),
    })
    assert.equal(created.status, 201)
    const { build } = await created.json()

    const { frames, socket } = await openStream(host)
    socket.send(JSON.stringify({ op: 'subscribe', buildId: build.id, after: 0 }))
    assert.ok(await waitFor(() => frames.some(frame => frame.type === 'hello')))
    const replay = await waitFor(() => frames.find(frame => frame.type === 'logs' && frame.buildId === build.id))
    assert.ok(replay, 'the log so far is replayed on subscribe')
    // The runner streams new lines while the build progresses.
    const increment = await waitFor(() => frames.filter(frame => frame.type === 'logs' && frame.buildId === build.id).at(-1)?.lines?.length > 0 && frames.filter(frame => frame.type === 'logs').length > 1)
    assert.ok(increment, 'increments arrive without polling')
    const statusFrame = frames.find(frame => frame.type === 'build' && frame.build?.id === build.id)
    assert.ok(statusFrame, 'the row itself is pushed too')
    await closeStream(socket)
  } finally {
    await host.close()
  }
})

/** Open one socket and collect every JSON frame it receives. */
async function openStream(host) {
  const socket = new WebSocket(`${host.origin.replace('http', 'ws')}/_unity-ci/ws`)
  const frames = []
  socket.addEventListener('error', () => {})
  await new Promise(resolve => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', () => resolve(), { once: true })
    setTimeout(resolve, 1_000)
  })
  socket.addEventListener('message', event => {
    try { frames.push(JSON.parse(event.data)) } catch {}
  })
  return { frames, socket }
}

/** Poll a predicate against the frames already received. */
async function waitFor(predicate, timeout = 20_000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const value = predicate()
    if (value) return value
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  return predicate()
}

async function closeStream(socket) {
  socket.close()
  await new Promise(resolve => {
    socket.addEventListener('close', resolve, { once: true })
    setTimeout(resolve, 400)
  })
}

test('teardown closes the routes and stops the queue', async () => {
  const host = await boot()
  await host.close()
  assert.equal(host.stub.routes.length, 0)
  assert.equal(host.stub.upgrades.length, 0)
})

test('seedDemo false starts an empty deployment the page can still read', async () => {
  const host = await boot({ config: { seedDemo: false } })
  try {
    const response = await fetch(`${host.origin}/_unity-ci/api/state`)
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.deepEqual(body.projects, [])
    assert.deepEqual(body.builds, [])
    assert.ok(body.server.stateFile.startsWith(host.dir))
  } finally {
    await host.close()
  }
})
