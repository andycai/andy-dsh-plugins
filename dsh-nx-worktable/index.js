/**
 * Host half of the Worktable bundle.
 *
 * It owns the durable worktable document and serves it to the browser under
 * `/_nx-worktable/api`. WebServer admits that prefix with the `required`
 * policy, so the API is reachable only by an authenticated DSH page -- the
 * right boundary for a personal container of projects and conversation links.
 *
 * The browser half (`client.js`) renders the sidebar entry, the worktable page
 * and the session badge. It never writes the state file itself.
 */

import { WorktableStore } from './lib/store.js'
import { createApi } from './lib/api.js'

/** Stable Cordis plugin name. */
export const name = 'nx-worktable'

/** Services the Host half needs: HTTP routes. */
export const inject = ['webServer']

const API_PREFIX = '/_nx-worktable'

/**
 * Start the worktable host.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host plugin context.
 * @param {{ dataDir?: string }} [config] - optional directory override from the bundle row.
 */
export async function apply(ctx, config) {
  const logger = ctx.logger
  const store = await WorktableStore.open({
    dataDir: typeof config?.dataDir === 'string' ? config.dataDir : undefined,
    onError: message => logger.warn(message),
  })
  const api = createApi({ store, logger })

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: API_PREFIX,
    // Stated rather than inherited: this prefix reads and writes the user's
    // project and conversation links, so anonymous admission would be a bug.
    auth: 'required',
    handler: (req, res) => api.handle(req, res),
  }), 'nx-worktable: api')

  ctx.effect(() => () => store.close(), 'nx-worktable: shutdown')

  logger.info(`nx-worktable: ${String(store.state.worktables.length)} worktable(s) · ${store.file}`)
}
