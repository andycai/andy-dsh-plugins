/**
 * Host half of the Unity build center workbench.
 *
 * It owns the durable state, the build queue and simulated runner, the cron
 * scheduler, the artifact store, notifications, and the WebSocket log stream.
 * The browser half (client.js) registers the workbench with the Worktable frame
 * and only reads `/state` and calls this API.
 *
 * The whole surface is fenced by DSH's browser authentication: both routes
 * register with WebServer's `required` admission policy, so the server asks its
 * own authentication provider for a live browser Peer and answers 401/503
 * before this plugin's handlers run. That is exactly what the build center's
 * management API should be — an internal tool, reachable by anyone using this
 * DSH, not by an unauthenticated network peer — and it keeps this plugin's code
 * out of the authentication path.
 */

import { Store } from './lib/store.js'
import { WebSocketHub } from './lib/ws.js'
import { Notifier } from './lib/notify.js'
import { BuildRunner } from './lib/runner.js'
import { Scheduler } from './lib/scheduler.js'
import { createApi } from './lib/api.js'
import { attachLogStream } from './lib/stream.js'

/**
 * Services the build center needs: HTTP routes.
 *
 * Authentication is deliberately not a dependency: WebServer admits a route by
 * its own `auth` policy and supplies the Peer, so a composition whose
 * authentication provider is missing denies the route (503) instead of failing
 * this plugin's load.
 */
export const inject = ['webServer']

/** Stable Cordis plugin name. Declared, not read from package.json. */
export const name = 'dsh-nx-unity-ci'

const API_PREFIX = '/_nx-unity-ci/api'
const WS_PATH = '/_nx-unity-ci/ws'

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
 * @param {{ dataDir?: string, seedDemo?: boolean, demoPace?: 'fast' | 'normal', deliverWebhooks?: boolean }} [config] - row values from the bundle patch. `dataDir` defaults to `<DSH_HOME>/data/dsh-nx-unity-ci`.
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

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/_nx-unity-ci',
    // Stated rather than inherited from WebServer's default: this prefix reads
    // and mutates the fleet's state, so anonymous admission would be a bug.
    auth: 'required',
    handler: async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://dsh-nx-unity-ci.invalid')
      if (url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`)) {
        const action = url.pathname.slice(API_PREFIX.length) || '/'
        await api.handle(req, res, action)
        return
      }
      sendJson(res, 404, { error: 'not-found' })
    },
  }), 'dsh-nx-unity-ci: api')

  // WebServer dispatches an upgrade to the route whose pathname matches
  // exactly, and admits it under the same `required` policy before the handler
  // sees the socket — a denied upgrade gets its 401/503 answer from the server.
  ctx.effect(() => ctx.webServer.registerUpgrade({
    path: WS_PATH,
    auth: 'required',
    handler: (req, socket, head) => {
      hub.handleUpgrade(req, socket, head)
    },
  }), 'dsh-nx-unity-ci: log stream')

  hub.onMessage = attachLogStream({ store, hub })

  ctx.effect(() => {
    runner.start()
    scheduler.start()
    return () => {
      runner.stop()
      scheduler.stop()
    }
  }, 'dsh-nx-unity-ci: queue and scheduler')

  // `close()` clears the debounced write and flushes once, so no timer can
  // write into a profile that is being torn down.
  ctx.effect(() => () => {
    hub.closeAll()
    // Returning the promise lets an awaiting teardown finish the last write.
    return store.close()
  }, 'dsh-nx-unity-ci: shutdown')

  // The seeded demo build starts on the first tick; say so in the Host log so
  // an operator can tell the queue is alive without opening the page.
  logger.info(`dsh-nx-unity-ci: ${String(store.state.projects.length)} project(s), ${String(store.state.profiles.length)} profile(s), ${String(store.state.machines.length)} machine(s) · ${store.file}`)
}
