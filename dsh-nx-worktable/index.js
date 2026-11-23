/**
 * Host half of the Worktable bundle.
 *
 * It owns the durable workbench document and serves it to the browser under
 * `/_nx-worktable/api`. WebServer admits that prefix with the `required`
 * policy, so the API is reachable only by an authenticated DSH page — the right
 * boundary for the record of which workbenches the user added and which
 * conversations belong to them.
 *
 * The browser half (`client.js`) renders the sidebar entry, the page, the
 * docked seat and the row mark. It never writes the state file itself.
 */

import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { WorktableStore } from './lib/store.js'
import { createApi } from './lib/api.js'
import { createBundleReader } from './lib/bundles.js'
import { readCatalog } from './lib/catalog.js'
import { createMarket } from './lib/market.js'
import { readRemoteCatalogs, readSources } from './lib/remote.js'
import { createAuthoring } from './lib/authoring.js'

/** Stable Cordis plugin name. */
export const name = 'nx-worktable'

/*
 * Row configuration, read from the bundle row without a schema:
 *
 *   dataDir   moves the state file
 *   indexes   adds remote catalogs beside the one this bundle ships
 *
 * A schema would mean importing `@deepseek-ai/schemastery`, which is not
 * resolvable from a linked bundle in a profile, and a bundle that cannot
 * resolve its imports does not load at all. The values are therefore read
 * defensively here: an unexpected type is ignored rather than fatal, and remote
 * sources are filtered and validated before use.
 */

/** Services the Host half needs: HTTP routes. */
export const inject = ['webServer']

const API_PREFIX = '/_nx-worktable'

/** The directory this bundle was installed from: the catalog's local paths resolve against it. */
const here = path.dirname(fileURLToPath(import.meta.url))

/** Catalog copy locale. The page localizes its own labels; this picks the entry text it shows. */
const LOCALE = 'zh'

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
  // The plugin manager is optional: a profile-less composition has none, and the
  // page then says the installation cannot be listed instead of failing.
  let manager
  ctx.inject(['pluginManager'], (scoped) => {
    manager = scoped.pluginManager
    scoped.effect(() => () => { manager = undefined }, 'nx-worktable: plugin manager presence')
  })
  // The catalog ships with the bundle and is read once, at activation: a broken
  // catalog should fail where an operator sees it, not on the first click.
  let catalog
  try {
    catalog = await readCatalog(path.join(here, 'workbench-index.json'))
  } catch (error) {
    logger.warn(`nx-worktable: ${error instanceof Error ? error.message : String(error)}`)
  }

  // Remote sources are read in the background: a slow or unreachable index must
  // not delay the frame, and its entries appear when it answers.
  const remotes = []
  for (const url of readSources(config?.indexes)) {
    const reader = { url, catalog: undefined, baseDir: here, origin: url, error: undefined }
    remotes.push(reader)
    void readRemoteCatalogs([url], { onWarning: message => logger.warn(message) }).then(([result]) => {
      reader.catalog = result.catalog
      reader.error = result.error
    })
  }

  /** Every readable catalog: the shipped one first, then configured sources. */
  const sources = () => [
    { catalog, baseDir: here },
    ...remotes.filter(remote => remote.catalog !== undefined),
  ]

  const api = createApi({
    store,
    logger,
    authoring: createAuthoring({ baseDir: here, manager: () => manager, logger }),
    // Resolved per request so the reader follows the manager appearing or going
    // away without rebuilding the route.
    bundles: () => createBundleReader(manager)(),
    market: createMarket({
      sources,
      manager: () => manager,
      bundles: () => createBundleReader(manager)(),
      locale: () => LOCALE,
    }),
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: API_PREFIX,
    // Stated rather than inherited: this prefix reads and writes which
    // conversations belong to which workbench, so anonymous admission would be
    // a bug.
    auth: 'required',
    handler: (req, res) => api.handle(req, res),
  }), 'nx-worktable: api')

  ctx.effect(() => () => store.close(), 'nx-worktable: shutdown')

  const state = store.state
  logger.info(
    `nx-worktable: ${String(state.added.length)} added · ${String(Object.keys(state.sessionBindings).length)} claimed · ${store.file}`,
  )
}
