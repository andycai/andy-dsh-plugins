/**
 * Host half of Kankan, a Kanban workbench.
 *
 * The board document is this package's own data. It is written under
 * `<DSH_HOME>/data/dsh-nx-kankan/boards.json` by default, or under the row's
 * optional `dataDir`, and it is served to the browser under
 * `/api/dsh-nx-kankan` with WebServer's `required` admission. The frame's own
 * state file is never touched.
 *
 * The route is registered inside `ctx.effect`, so unloading or reloading the
 * bundle removes it; the store is closed by a second effect, after the route is
 * gone.
 */

import { BoardStore, stateFileFor } from './lib/store.js'
import { API_PREFIX, createApi } from './lib/api.js'

/** Stable Cordis plugin name. Declared, not read from package.json. */
export const name = 'dsh-nx-kankan'

/** The version this build was packaged as. */
const PLUGIN_VERSION = '1.0.0'

/** Services the Host half needs: HTTP routes. */
export const inject = ['webServer']

/**
 * Start the Host half.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host plugin context.
 * @param {{ dataDir?: string }} [config] - optional directory override from the bundle row.
 */
export async function apply(ctx, config) {
  const logger = ctx.logger
  const webServer = ctx.webServer
  if (webServer === undefined || webServer === null) {
    logger?.warn?.('dsh-nx-kankan: no webServer service, the board route is not registered')
    return
  }

  const dataDir = typeof config?.dataDir === 'string' ? config.dataDir : undefined
  let store
  try {
    store = await BoardStore.open({
      dataDir,
      onError: message => logger?.warn?.(message),
    })
  } catch (error) {
    // A directory that cannot be created is worth saying out loud, but it must
    // not take the whole workbench with it: the panel can still show the empty
    // board and report the failed save.
    logger?.warn?.(`dsh-nx-kankan: could not open the board document: ${error instanceof Error ? error.message : String(error)}`)
    store = new BoardStore(stateFileFor(dataDir), { onError: message => logger?.warn?.(message) })
  }

  const api = createApi({ store, logger })
  ctx.effect(() => webServer.register({
    kind: 'prefix',
    path: API_PREFIX,
    // Stated rather than inherited: a route this bundle registers is not
    // covered by the Host's own API admission.
    auth: 'required',
    handler: (req, res) => api.handle(req, res),
  }), 'dsh-nx-kankan: board api')

  ctx.effect(() => () => store.close(), 'dsh-nx-kankan: board store')

  const state = store.state
  const cards = state.boards.reduce((total, board) => total + board.columns.reduce((sum, column) => sum + column.cards.length, 0), 0)
  logger?.info?.(`dsh-nx-kankan v${PLUGIN_VERSION}: ${String(state.boards.length)} board(s), ${String(cards)} card(s) · ${API_PREFIX}`)
}
