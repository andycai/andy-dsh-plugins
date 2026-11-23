/**
 * Remote catalogs.
 *
 * A remotely configured index is a convenience, not a trust boundary shift: the
 * entry it contributes still has to pass the same validation, and it may only
 * name a **registry** package. A remote index cannot point at a path on this
 * machine, so a hostile or mistaken index cannot turn "install from the market"
 * into "install whatever is at /some/local/path".
 *
 * Reading is best-effort and never blocks activation: a source that fails keeps
 * its previous successful result (when there was one) and reports why, so a
 * flaky network does not empty the market.
 */

import { CatalogError, validateCatalog } from './catalog.js'

/** Largest catalog body accepted, in bytes. */
export const MAX_CATALOG_BYTES = 2 * 1024 * 1024

/** How long one source gets before it is treated as unreachable. */
export const FETCH_TIMEOUT_MS = 15_000

/** A configured source must be an absolute http(s) URL. */
const SOURCE_URL = /^https?:\/\/[^\s]+$/u

/**
 * Check the configured source list.
 * @param {unknown} value - the row's `indexes` value.
 * @returns {string[]} the URLs that may be read.
 */
export function readSources(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  const urls = []
  for (const entry of value) {
    if (typeof entry !== 'string') continue
    const trimmed = entry.trim()
    if (!SOURCE_URL.test(trimmed) || seen.has(trimmed)) continue
    seen.add(trimmed)
    urls.push(trimmed)
  }
  return urls
}

/**
 * Refuse a remote catalog that names a local source.
 * @param {object} catalog - a validated catalog.
 * @param {string} url - where it came from.
 * @returns {object} the catalog with local entries removed.
 */
export function remoteOnly(catalog, url) {
  const remote = catalog.plugins.filter(entry => entry.source.type === 'registry')
  if (remote.length !== catalog.plugins.length) {
    throw new CatalogError(`${url} names a local source; a remote index may only name registry packages`)
  }
  return { ...catalog, plugins: remote }
}

/**
 * One remote catalog, with the result of its last read.
 */
export class RemoteCatalog {
  /**
   * @param {string} url - the index URL.
   * @param {{ fetch?: typeof fetch, timeoutMs?: number, onWarning?: (message: string) => void }} [options] - overrides.
   */
  constructor(url, options = {}) {
    this.url = url
    this.fetch = options.fetch ?? globalThis.fetch
    this.timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS
    this.onWarning = options.onWarning
    this.catalog = undefined
    this.error = undefined
    this.readAt = undefined
  }

  /**
   * Read the source. Never throws: the outcome lands on `catalog`/`error`.
   * @returns {Promise<boolean>} whether this read succeeded.
   */
  async refresh() {
    try {
      if (this.url.startsWith('http://')) {
        // Plain HTTP is refused: a catalog decides what gets installed, so it
        // must not be modifiable in transit.
        throw new CatalogError('the catalog URL must use https')
      }
      const response = await this.fetch(this.url, {
        headers: { accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(this.timeoutMs),
      })
      if (!response.ok) throw new CatalogError(`the catalog answered HTTP ${String(response.status)}`)
      const text = await response.text()
      if (Buffer.byteLength(text) > MAX_CATALOG_BYTES) throw new CatalogError('the catalog exceeds the size limit')
      let parsed
      try {
        parsed = JSON.parse(text)
      } catch {
        throw new CatalogError('the catalog is not valid JSON')
      }
      this.catalog = remoteOnly(validateCatalog(parsed), this.url)
      this.error = undefined
      this.readAt = Date.now()
      return true
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error)
      // The previously read catalog stays, so a transient failure does not empty
      // the market; the error is reported beside it.
      this.onWarning?.(`nx-worktable: ${this.url}: ${this.error}`)
      return false
    }
  }
}

/**
 * Read every configured source, keeping whatever succeeded.
 * @param {string[]} urls - the sources.
 * @param {{ fetch?: typeof fetch, timeoutMs?: number, onWarning?: (message: string) => void }} [options] - overrides.
 * @returns {Promise<RemoteCatalog[]>} one reader per source, in order.
 */
export async function readRemoteCatalogs(urls, options = {}) {
  const readers = urls.map(url => new RemoteCatalog(url, options))
  await Promise.all(readers.map(reader => reader.refresh()))
  return readers
}
