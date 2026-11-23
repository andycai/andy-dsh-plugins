/**
 * Installing and removing the workbenches a catalog offers.
 *
 * Two properties are deliberate and worth stating:
 *
 * 1. **Only a catalog entry can be installed.** The request names an entry, not
 *    a spec, so the browser can never ask this route to install an arbitrary
 *    package. The spec comes from the validated catalog.
 * 2. **The version is pinned when the catalog names one.** `installBundle` gets
 *    `expected: { name, version }`, which makes it undo an installation that
 *    lands on another version — the same guarantee the reference workbench market
 *    gets from its integrity checks, expressed through the manager's own option.
 *
 * Installation runs third-party code with the user's permissions, so it happens
 * only on an explicit click and never as a side effect of reading the catalog.
 */

import { existsSync } from 'node:fs'
import { CatalogError, installSpec, localized } from './catalog.js'

/**
 * Annotate one catalog entry with what this profile and this machine report.
 * @param {object} entry - a validated catalog entry.
 * @param {{ baseDir: string, bundles: readonly object[], available: boolean, locale: string }} facts - install facts.
 * @returns {object} the entry the page renders.
 */
function annotate(entry, facts) {
  const spec = installSpec(entry, { baseDir: facts.baseDir })
  const installed = facts.bundles.find(bundle => bundle.name === entry.name)
  // A local entry whose directory is gone cannot be installed; a registry entry
  // is resolved by the package manager, so it is always offered.
  const present = entry.source.type === 'local' ? existsSync(spec) : true
  const error = entry.source.type === 'local' && !present
    ? 'the package directory is missing'
    : undefined
  return {
    name: entry.name,
    title: localized(entry.title, facts.locale),
    description: localized(entry.description, facts.locale),
    category: entry.category,
    version: entry.version,
    author: entry.author,
    homepage: entry.homepage,
    license: entry.license,
    webNative: entry.webNative,
    source: entry.source.type,
    // Which catalog this came from: the shipped one, or a configured URL.
    origin: facts.origin,
    installable: error === undefined && (facts.available || entry.source.type === 'local'),
    ...(error === undefined ? {} : { error }),
    installedVersion: installed?.version,
    installed: installed?.installed === true || installed !== undefined,
    enabled: installed?.enabled === true,
    removable: installed?.removable === true,
    updateAvailable: installed?.version !== undefined && entry.version !== undefined && installed.version !== entry.version,
  }
}

/** The usable package names in an approval list. */
function approvedBuilds(value) {
  return Array.isArray(value) ? value.filter(entry => typeof entry === 'string' && entry.trim() !== '') : []
}

/**
 * Build the market's operations over its catalogs and one plugin manager.
 *
 * `sources()` returns the shipped catalog first and any configured remote ones
 * after it; each carries the directory its local paths resolve against and,
 * for a remote source, the URL it came from. Everything is resolved per call so
 * a manager or a catalog appearing later is picked up.
 *
 * @param {{
 *   sources: () => Array<{ catalog: object, baseDir: string, origin?: string, error?: string }>,
 *   manager: () => { installBundle: Function, removeBundle: Function } | undefined,
 *   bundles: () => Promise<{ available: boolean, bundles: object[] }>,
 *   locale: () => string,
 * }} deps - the market's dependencies.
 * @returns {{ list: Function, install: Function, remove: Function }} the market.
 */
export function createMarket(deps) {
  /** The readable catalogs, in order. */
  function requireSources() {
    const sources = deps.sources().filter(source => source.catalog !== undefined)
    if (sources.length === 0) throw new CatalogError('no catalog has been read')
    return sources
  }

  /** Find one entry across every source. */
  function findEntry(name) {
    for (const source of deps.sources()) {
      const entry = source.catalog?.plugins.find(candidate => candidate.name === name)
      if (entry !== undefined) return { entry, source }
    }
    return undefined
  }

  /** The plugin manager, or a refusal. */
  function requireManager() {
    const manager = deps.manager()
    if (manager === undefined || typeof manager.installBundle !== 'function') {
      throw Object.assign(new Error('this profile provides no plugin manager'), { code: 'no-manager', status: 503 })
    }
    return manager
  }

  return {
    /**
     * The catalog with install facts, safe to render.
     * @returns {Promise<object>} the listing.
     */
    async list() {
      const sources = deps.sources()
      const primary = sources[0]
      if (primary?.catalog === undefined) throw new CatalogError('the catalog has not been read')
      const facts = await deps.bundles()
      const locale = deps.locale()
      const entries = []
      for (const source of sources) {
        if (source.catalog === undefined) continue
        for (const entry of source.catalog.plugins) {
          entries.push(annotate(entry, {
            baseDir: source.baseDir,
            bundles: facts.bundles,
            available: facts.available,
            locale,
            origin: source.origin,
          }))
        }
      }
      return {
        title: localized(primary.catalog.title, locale),
        description: localized(primary.catalog.description, locale),
        manager: deps.manager() !== undefined,
        bundlesAvailable: facts.available,
        ...(facts.error === undefined ? {} : { bundlesError: facts.error }),
        // A configured source that could not be read is named, so a user is not
        // left wondering why an expected entry is missing.
        sources: sources.map(source => ({
          url: source.origin ?? null,
          entries: source.catalog?.plugins.length ?? 0,
          ...(source.error === undefined ? {} : { error: source.error }),
        })),
        entries,
      }
    },

    /**
     * Install one catalog entry.
     * @param {string} name - the catalog entry's package name.
     * @param {{ approvedBuilds?: string[] }} [options] - install scripts the user approved.
     * @returns {Promise<object>} the manager's change result plus the entry name.
     */
    async install(name, options = {}) {
      // "No catalog was read" and "the catalog does not list this" are different
      // answers, and a user needs the first one to know what to fix.
      requireSources()
      const found = findEntry(name)
      if (found === undefined) {
        throw Object.assign(new Error(`${name} is not in the catalog`), { code: 'not-in-catalog', status: 404 })
      }
      const { entry, source } = found
      const manager = requireManager()
      const spec = installSpec(entry, { baseDir: source.baseDir })
      if (entry.source.type === 'local' && !existsSync(spec)) {
        throw Object.assign(new Error(`the package directory is missing: ${spec}`), { code: 'missing-package', status: 409 })
      }
      const change = await manager.installBundle(spec, {
        enabled: true,
        // A catalog that names a version means it: the manager undoes an
        // installation that lands elsewhere.
        ...(entry.version === undefined ? {} : { expected: { name: entry.name, version: entry.version } }),
        // Approved build scripts are passed only when they are package names;
        // anything else is dropped here rather than trusted from a caller.
        ...(approvedBuilds(options.approvedBuilds).length > 0
          ? { approvedBuilds: approvedBuilds(options.approvedBuilds) }
          : {}),
      })
      return { name: entry.name, change }
    },

    /**
     * Remove one installed bundle.
     * @param {string} name - the bundle's package name.
     * @returns {Promise<object>} the manager's change result.
     */
    async remove(name) {
      requireSources()
      // Removal is allowed for anything a catalog lists, so a workbench that was
      // installed before the catalog changed can still be taken out.
      if (findEntry(name) === undefined) {
        throw Object.assign(new Error(`${name} is not in the catalog`), { code: 'not-in-catalog', status: 404 })
      }
      const manager = requireManager()
      if (typeof manager.removeBundle !== 'function') {
        throw Object.assign(new Error('this plugin manager cannot remove bundles'), { code: 'no-manager', status: 503 })
      }
      const change = await manager.removeBundle(name)
      return { name, change }
    },
  }
}
