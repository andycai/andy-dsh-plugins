/**
 * Shared harness for the build center's tests: a temporary state directory, a
 * real HTTP listener over the API, and a way to move the clock without waiting.
 */

import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Store } from '../lib/store.js'
import { WebSocketHub } from '../lib/ws.js'
import { Notifier } from '../lib/notify.js'
import { BuildRunner } from '../lib/runner.js'
import { Scheduler } from '../lib/scheduler.js'
import { createApi } from '../lib/api.js'
import { attachLogStream } from '../lib/stream.js'

/** A logger that keeps test output readable. */
export const quiet = { info() {}, warn() {}, error() {}, debug() {} }

/**
 * Build a runtime around a fresh temporary state file.
 * @param {{ seedDemo?: boolean, config?: object, listen?: boolean }} [options] - harness knobs.
 * @returns {Promise<object>} the runtime and its cleanup.
 */
export async function makeRuntime(options = {}) {
  // Own the clock for the whole runtime: the seed, the runner's dispatch and
  // every assertion then share one timeline instead of interleaving real time
  // with a test-controlled one.
  const realNow = Date.now
  let current = options.startAt ?? realNow()
  Date.now = () => current
  const clock = {
    advance(ms) { current += ms },
    set(value) { current = value },
    get now() { return current },
  }
  const dir = await mkdtemp(path.join(tmpdir(), 'unity-ci-test-'))
  const config = { deliverWebhooks: false, ...(options.config ?? {}) }
  const store = await Store.open({ dataDir: dir, seedDemo: options.seedDemo !== false })
  // The demo seed queues one build on first install. Tests that exercise
  // dispatch need a quiet fleet, so drop it unless a test asks to keep it.
  if (options.demoBuild !== true) {
    store.state.builds = store.state.builds.filter(build => build.id !== 'bld_seed_00')
  }
  const hub = new WebSocketHub({})
  hub.onMessage = attachLogStream({ store, hub })
  const notifier = new Notifier({ store, config, logger: quiet, origin: () => origin })
  // Tests must not depend on the failure roll: default to "never fail" and let
  // a test pass its own random source.
  const runner = new BuildRunner({ store, hub, notifier, config, logger: quiet, random: options.random ?? (() => 1) })
  const scheduler = new Scheduler({ store, runner, hub, logger: quiet })
  const origin = 'http://127.0.0.1:3080'
  const api = createApi({ store, runner, scheduler, notifier, hub, logger: quiet, config, origin: () => origin })

  let server = null
  let base = null
  if (options.listen !== false) {
    server = createServer((req, res) => {
      const pathname = new URL(req.url ?? '/', 'http://x').pathname
      const action = pathname.replace(/^\/api/, '')
      void api.handle(req, res, action)
    })
    // The WebSocket log stream rides the same listener, exactly as it does on
    // DSH's web server.
    server.on('upgrade', (req, socket, head) => {
      const pathname = new URL(req.url ?? '/', 'http://x').pathname
      if (pathname !== '/ws') {
        socket.destroy()
        return
      }
      hub.handleUpgrade(req, socket, head)
    })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    base = `http://127.0.0.1:${String(address.port)}/api`
  }

  const cleanup = async () => {
    // Upgraded sockets are not closed by server.close(), so end them first and
    // then drop the listener; otherwise cleanup waits forever.
    hub.closeAll()
    if (server !== null) {
      await new Promise(resolve => {
        server.close(() => resolve())
        server.closeAllConnections?.()
        setTimeout(resolve, 1_000)
      })
    }
    runner.stop()
    scheduler.stop()
    await store.close()
    await rm(dir, { recursive: true, force: true })
    Date.now = realNow
  }

  return { dir, store, hub, notifier, runner, scheduler, api, server, base, origin, clock, cleanup }
}

/** Replace Date.now for the duration of a test body. */
export function withClock(start, body) {
  const real = Date.now
  let now = start
  Date.now = () => now
  return {
    advance(ms) { now += ms },
    async run() {
      try {
        return await body({ advance: ms => { now += ms }, set: value => { now = value } })
      } finally {
        Date.now = real
      }
    },
  }
}

/** JSON fetch against the test listener. */
export async function call(base, pathname, options = {}) {
  const response = await fetch(`${base}${pathname}`, {
    method: options.method ?? 'GET',
    headers: options.body === undefined ? {} : { 'content-type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const text = await response.text()
  let value = null
  try { value = text === '' ? null : JSON.parse(text) } catch { value = text }
  return { status: response.status, value, headers: response.headers, text }
}
