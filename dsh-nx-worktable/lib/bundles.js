/**
 * What the profile actually installed, told to the page.
 *
 * The browser cannot ask `pluginManager` anything — it is a Host service. Without
 * its answer the page can only see the workbenches that registered, so "the
 * package is installed and enabled but its workbench never appeared" is
 * indistinguishable from "the package is not installed". That difference is the
 * one that matters: a DSH Desktop workbench installs cleanly on the Web and then
 * renders nothing, and the user needs to be told which of the two happened.
 *
 * Only the fields the page uses are copied, and a failure is reported as a
 * reason rather than thrown: a broken plugin manager must not take the page down.
 */

/**
 * Read the profile's bundles.
 * @param {{ listBundles: () => Promise<readonly object[]> } | undefined} manager - the plugin manager, when mounted.
 * @returns {() => Promise<{ available: boolean, bundles: object[], error?: string }>} the reader.
 */
export function createBundleReader(manager) {
  return async () => {
    if (manager === undefined || typeof manager.listBundles !== 'function') {
      return { available: false, bundles: [] }
    }
    try {
      const list = await manager.listBundles()
      return {
        available: true,
        bundles: list.map(entry => ({
          name: entry.name,
          version: entry.version,
          availability: entry.availability,
          official: entry.official === true,
          enabled: entry.enabled === true,
          installed: entry.installed === true,
          removable: entry.removable === true,
          update: entry.update,
          source: entry.source,
          // The load failure a skipped bundle layer carries: the reason its rows
          // never reached the plugin tree.
          error: entry.error === undefined
            ? undefined
            : { code: entry.error.code, message: entry.error.message ?? entry.error.code },
        })),
      }
    } catch (error) {
      return {
        available: false,
        bundles: [],
        error: error instanceof Error ? error.message : String(error),
      }
    }
  }
}
