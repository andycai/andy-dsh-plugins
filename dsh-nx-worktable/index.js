/**
 * Host half of the Worktable bundle.
 *
 * It owns the durable workbench document and serves it to the browser under
 * `/_nx-worktable/api`. WebServer admits that prefix with the `required`
 * policy, so the API is reachable only by an authenticated DSH page — the right
 * boundary for the record of which workbenches the user added and which
 * conversations belong to them.
 *
 * The browser half (`client.js`) renders the sidebar panel entry, the
 * full-screen surface, the workbench split and the row mark. It never writes
 * the state file itself.
 */

import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { WorktableStore } from './lib/store.js'
import { createApi } from './lib/api.js'
import { createBundleReader } from './lib/bundles.js'
import { readCatalog } from './lib/catalog.js'
import { UserCatalog, userCatalogFile } from './lib/usercatalog.js'
import { createMarket } from './lib/market.js'
import { readRemoteCatalogs, readSources } from './lib/remote.js'
import { createAuthoring } from './lib/authoring.js'
import { createDevLoop } from './lib/devloop.js'
import { stateFileFor } from './lib/store.js'

/** Stable Cordis plugin name. */
export const name = 'nx-worktable'

/**
 * The version this build was packaged as.
 *
 * It is declared rather than read from `package.json` because a linked bundle
 * has no guarantee its manifest is readable from the profile, and a diagnostic
 * surface that throws while being read is worse than one without a version.
 */
const PLUGIN_VERSION = '1.2.0'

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

  // What the user added from the market. It lives beside the state document
  // rather than inside this bundle: a package upgrade must not erase it.
  const userCatalog = new UserCatalog(userCatalogFile(store.file), { onError: message => logger.warn(message) })
  await userCatalog.load()

  /**
   * Every readable catalog: the shipped one, what the user added, then the
   * configured remote URLs. Order matters — the first catalog naming an entry
   * is the one whose install spec is used.
   */
  const sources = () => [
    { catalog, baseDir: here },
    { catalog: userCatalog.catalog, baseDir: path.dirname(userCatalog.file), origin: 'user' },
    ...remotes.filter(remote => remote.catalog !== undefined),
  ]

  // Everything the page would otherwise have to guess about this process.
  //
  // The first question after "it does not work" is always the same: is the
  // manager there, does this Host have HMR, is the profile readable, and where
  // is the state file. Answering it from the plugin costs one request and turns
  // a vague failure into a named one.
  const diagnostics = async () => {
    const facts = await createBundleReader(manager)()
    let hmr = false
    try {
      hmr = ctx.get('hmr') !== undefined
    } catch {
      hmr = false
    }
    return {
      plugin: 'dsh-nx-worktable',
      version: PLUGIN_VERSION,
      node: process.version,
      platform: `${process.platform}/${process.arch}`,
      dshHome: path.dirname(path.dirname(store.file)),
      stateFile: store.file,
      bundleDir: here,
      dataDir: stateFileFor(config?.dataDir),
      manager: manager !== undefined,
      managerMethods: manager === undefined
        ? []
        : ['installBundle', 'removeBundle', 'updateBundle', 'inspect', 'readBundleDetail', 'listBundles', 'listPlugins']
          .filter(name => typeof manager[name] === 'function'),
      hmr,
      // A bundle this plugin installed but whose client half failed to load is
      // the single most confusing failure; listBundles reports its error.
      bundlesAvailable: facts.available,
      bundles: facts.bundles.map(entry => ({
        name: entry.name,
        version: entry.version,
        enabled: entry.enabled,
        installed: entry.installed,
        availability: entry.availability,
        source: entry.source,
        error: entry.error?.code,
      })),
      catalogSources: sources().map(source => ({
        origin: source.origin ?? 'builtin',
        entries: source.catalog?.plugins.length ?? 0,
      })),
      counts: {
        added: store.state.added.length,
        folders: Object.keys(store.state.folders).length,
        boundSessions: Object.keys(store.state.sessionBindings).length,
      },
    }
  }

  const api = createApi({
    store,
    logger,
    diagnostics,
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
    userCatalog,
    // Resolved per request: the manager may appear or go away with the profile.
    manager: () => manager,
    devloop: createDevLoop({
      manager: () => manager,
      bundles: () => createBundleReader(manager)(),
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
