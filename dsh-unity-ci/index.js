/**
 * Host half of the Unity build center.
 *
 * It owns the durable state, the build queue and simulated runner, the cron
 * scheduler, the artifact store, notifications, and the WebSocket log stream.
 * The browser half (client.js) only reads `/state` and calls this API.
 *
 * The whole surface is fenced by DSH's browser authentication through
 * `ctx.connection.requestRejection`, exactly as the build center's own
 * management API should be: an internal tool, reachable by anyone using this
 * DSH, not by an unauthenticated network peer.
 */

import { Store } from './lib/store.js'
import { WebSocketHub } from './lib/ws.js'
import { Notifier } from './lib/notify.js'
import { BuildRunner } from './lib/runner.js'
import { Scheduler } from './lib/scheduler.js'
import { createApi } from './lib/api.js'
import { attachLogStream } from './lib/stream.js'

/** Services the build center needs: HTTP routes and browser authentication. */
export const inject = ['webServer', 'connection']

/** Stable Cordis plugin name. */
export const name = 'unity-ci'

const API_PREFIX = '/_unity-ci/api'
const WS_PATH = '/_unity-ci/ws'

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(body.byteLength),
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

/**
 * Start the build center.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host plugin context.
 * @param {{ dataDir?: string, seedDemo?: boolean, demoPace?: 'fast' | 'normal', deliverWebhooks?: boolean }} [config] - row values from the bundle patch.
 */
export async function apply(ctx, config) {
  const logger = ctx.logger
  const store = await Store.open({
    dataDir: config?.dataDir,
    seedDemo: config?.seedDemo !== false,
    onError: error => logger.warn(error.message),
  })
  await store.flush()

  const hub = new WebSocketHub({ logger })

  const notifier = new Notifier({
    store,
    config: config ?? {},
    logger,
    origin: () => ctx.webServer.getOrigin(),
    onChanged: () => hub.broadcast({ type: 'invalidate', scope: 'notifications' }),
  })

  const runner = new BuildRunner({ store, hub, notifier, config: config ?? {}, logger })
  const scheduler = new Scheduler({ store, runner, hub, logger })
  const api = createApi({
    store,
    runner,
    scheduler,
    notifier,
    hub,
    logger,
    config: config ?? {},
    origin: () => ctx.webServer.getOrigin(),
  })

  /** Reject a request that DSH's browser authentication would not accept. */
  const reject = req => ctx.connection.requestRejection(req)

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/_unity-ci',
    handler: async (req, res) => {
      const rejection = reject(req)
      if (rejection !== undefined) {
        sendJson(res, rejection, { error: rejection === 401 ? 'unauthenticated' : 'forbidden' })
        return
      }
      const url = new URL(req.url ?? '/', 'http://unity-ci.invalid')
      if (url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`)) {
        const action = url.pathname.slice(API_PREFIX.length) || '/'
        await api.handle(req, res, action)
        return
      }
      sendJson(res, 404, { error: 'not-found' })
    },
  }), 'unity-ci: api')

  ctx.effect(() => ctx.webServer.registerUpgrade({
    path: WS_PATH,
    handler: (req, socket, head) => {
      const rejection = reject(req)
      if (rejection !== undefined) {
        socket.write(`HTTP/1.1 ${String(rejection)} Unauthorized\r\nConnection: close\r\n\r\n`)
        socket.destroy()
        return
      }
      if (new URL(req.url ?? '/', 'http://unity-ci.invalid').pathname !== WS_PATH) {
        socket.destroy()
        return
      }
      hub.handleUpgrade(req, socket, head)
    },
  }), 'unity-ci: log stream')

  hub.onMessage = attachLogStream({ store, hub })

  ctx.effect(() => {
    runner.start()
    scheduler.start()
    return () => {
      runner.stop()
      scheduler.stop()
    }
  }, 'unity-ci: queue and scheduler')

  // `close()` clears the debounced write and flushes once, so no timer can
  // write into a profile that is being torn down.
  ctx.effect(() => () => {
    hub.closeAll()
    // Returning the promise lets an awaiting teardown finish the last write.
    return store.close()
  }, 'unity-ci: shutdown')

  // The seeded demo build starts on the first tick; say so in the Host log so
  // an operator can tell the queue is alive without opening the page.
  logger.info(`unity-ci: ${String(store.state.projects.length)} project(s), ${String(store.state.profiles.length)} profile(s), ${String(store.state.machines.length)} machine(s) · ${store.file}`)
}
