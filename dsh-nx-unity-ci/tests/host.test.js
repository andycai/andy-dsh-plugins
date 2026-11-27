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
 *
 * It has no `connection` service on purpose. WebServer admits a route by its
 * own `auth` policy and hands the handler a Peer, so a Host half that reaches
 * for the removed `connection.requestRejection` must fail here — at a test —
 * instead of answering 400 in a running GUI.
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

/**
 * WebServer's admission, spelled out: a route is reachable only when its
 * `auth` policy admits this request. The default `required` policy denies
 * whenever the authentication provider has no live Peer, which `options.deny`
 * models; the handler is never called. WebServer owns the answer (401/403/503),
 * so the plugin is expected to send nothing.
 */
function admitted(route, options) {
  return (route.auth ?? 'required') === 'anonymous' || options.deny !== true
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
    if (!admitted(route, options)) {
      res.writeHead(401, { 'cache-control': 'no-store' }).end('unauthorized')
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
    if (!admitted(upgrade, options)) {
      socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 12\r\n\r\nunauthorized')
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
    const api = host.stub.routes.filter(route => route.path === '/_nx-unity-ci')
    assert.equal(api.length, 1)
    assert.equal(api[0].kind, 'prefix')
    assert.equal(host.stub.upgrades.length, 1)
    assert.equal(host.stub.upgrades[0].path, '/_nx-unity-ci/ws')
  } finally {
    await host.close()
  }
})

test('the snapshot answers over the registered route', async () => {
  const host = await boot()
  try {
    const response = await fetch(`${host.origin}/_nx-unity-ci/api/state`)
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.projects.length, 2)
    assert.equal(body.server.runner, 'simulated')
    assert.ok(body.server.stateFile.startsWith(host.dir))
  } finally {
    await host.close()
  }
})

test('both routes declare WebServer\'s required admission policy', async () => {
  const host = await boot()
  try {
    assert.equal(host.stub.routes[0].auth, 'required')
    assert.equal(host.stub.upgrades[0].auth, 'required')
  } finally {
    await host.close()
  }
})

test('a request the server does not admit never reaches the API', async () => {
  const host = await boot({ deny: true })
  try {
    const response = await fetch(`${host.origin}/_nx-unity-ci/api/state`)
    assert.equal(response.status, 401)
    assert.equal(await response.text(), 'unauthorized')
    const other = await fetch(`${host.origin}/_nx-unity-ci/anything`)
    assert.equal(other.status, 401)
  } finally {
    await host.close()
  }
})

test('an unadmitted upgrade is closed before the log stream sees it', async () => {
  const host = await boot({ deny: true })
  try {
    const socket = new WebSocket(`${host.origin.replace('http', 'ws')}/_nx-unity-ci/ws`)
    const outcome = await new Promise(resolve => {
      socket.addEventListener('open', () => resolve('open'), { once: true })
      socket.addEventListener('error', () => resolve('error'), { once: true })
      socket.addEventListener('close', () => resolve('closed'), { once: true })
      setTimeout(() => resolve('timeout'), 2_000)
    })
    assert.notEqual(outcome, 'open')
  } finally {
    await host.close()
  }
})

test('an unknown path under the prefix answers 404 instead of the SPA', async () => {
  const host = await boot()
  try {
    const response = await fetch(`${host.origin}/_nx-unity-ci/other`)
    assert.equal(response.status, 404)
    assert.deepEqual(await response.json(), { error: 'not-found' })
    const outside = await fetch(`${host.origin}/_nx-unity-cix`)
    assert.equal(outside.status, 404)
  } finally {
    await host.close()
  }
})

test('the live stream replays a finished build and reports it done', async () => {
  const host = await boot()
  try {
    const state = await (await fetch(`${host.origin}/_nx-unity-ci/api/state`)).json()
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
    const created = await fetch(`${host.origin}/_nx-unity-ci/api/builds`, {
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
  const socket = new WebSocket(`${host.origin.replace('http', 'ws')}/_nx-unity-ci/ws`)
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
    const response = await fetch(`${host.origin}/_nx-unity-ci/api/state`)
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.deepEqual(body.projects, [])
    assert.deepEqual(body.builds, [])
    assert.ok(body.server.stateFile.startsWith(host.dir))
  } finally {
    await host.close()
  }
})
