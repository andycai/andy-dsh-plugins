/**
 * The workbench catalog this bundle ships, and the install specs it yields.
 *
 * Format: DSH's own plugin-market index, format 1, so an index authored for this
 * frame is also readable by anything else that understands that format, and so
 * this file can be swapped for a remote index later without a second parser.
 * The validator here implements the subset this frame consumes, because a bundle
 * should not depend on a package outside itself and the market-index package is
 * not resolvable from a profile.
 *
 * Two kinds of entry, and the difference matters:
 *
 * - `local` — a directory on this machine. Its install spec is a path.
 * - `git` — a repository, pinned to one commit. Its install spec is
 *   `<url>#<40-hex commit>`, optionally `&path:<subdirectory>` for a package
 *   that lives inside a monorepo. The pin is not a convenience: an entry that
 *   moved with `main` would let a catalog change the code that runs.
 * - `registry` — a published package, installed by name.
 *
 * An entry the profile already installed is reported with its version so the
 * page can offer Update instead of Install.
 */

import { isAbsolute, resolve } from 'node:path'
import { readFile } from 'node:fs/promises'

/** Locales this bundle ships copy for; others fall back to English. */
export const LOCALES = Object.freeze(['en', 'zh'])

/** Categories the built-in catalog uses. */
export const CATEGORIES = Object.freeze({
  content: { en: 'Content', zh: '内容' },
  productivity: { en: 'Productivity', zh: '效率' },
  operations: { en: 'Operations', zh: '运营' },
  development: { en: 'Development', zh: '开发' },
  data: { en: 'Data', zh: '数据' },
})

/** A rejected catalog document. */
export class CatalogError extends Error {
  /**
   * @param {string} message - what is wrong, in one sentence.
   */
  constructor(message) {
    super(message)
    this.name = 'CatalogError'
    this.code = 'invalid-catalog'
    // A catalog that fails validation is a request the caller can fix (a bad
    // URL, a missing commit), so it answers 400 rather than "server broke".
    this.status = 400
  }
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = value => typeof value === 'string' && value.trim() !== ''
const hasBothLocales = value => isObject(value) && text(value.en) && text(value.zh)
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/
const VERSION = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/
/** A full SHA-1: the only Git reference a catalog may name. */
const GIT_COMMIT = /^[0-9a-f]{40}$/i
/** The hosts a shorthand stands for. */
const GIT_SHORTHAND = /^(?:github|gitlab|bitbucket|gitea):/i
/** An https repository URL. Plain http is refused: a catalog decides what runs. */
const GIT_HTTPS = /^https:\/\/[^/\s]+\/[^\s#]+$/i
/** A subdirectory inside a repository: relative, and unable to climb out of it. */
const GIT_SUBPATH = /^[A-Za-z0-9._@/-]+$/

/**
 * Whether a repository subdirectory is a plain relative path.
 *
 * `&` and `#` would end the spec's fragment, and a `..` segment would point the
 * install at a directory the entry never named. Both are refused here rather
 * than trusted from a catalog.
 *
 * @param {string} value - the declared subdirectory.
 * @returns {boolean} whether it is a relative path inside the repository.
 */
export function isRepositorySubdirectory(value) {
  if (typeof value !== 'string' || value === '' || !GIT_SUBPATH.test(value)) return false
  const segments = value.split('/')
  if (segments.some(segment => segment === '' || segment === '.' || segment === '..')) return false
  return !value.startsWith('/')
}

/**
 * Read one localized string, falling back to English.
 * @param {{ en: string, zh?: string }} value - the localized field.
 * @param {string} locale - the requested locale.
 * @returns {string} the text.
 */
export function localized(value, locale) {
  if (!isObject(value)) return ''
  if (text(value[locale])) return value[locale]
  return text(value.en) ? value.en : ''
}

/**
 * Validate a catalog document.
 *
 * Refuses rather than repairs: a catalog that cannot be trusted is the one thing
 * that must not be offered to the user as installable, because installing runs
 * third-party code.
 *
 * @param {unknown} value - parsed catalog JSON.
 * @returns {object} a detached copy with defaults filled in.
 */
export function validateCatalog(value) {
  if (!isObject(value)) throw new CatalogError('the catalog is not an object')
  if (value.format !== 1) throw new CatalogError('unsupported catalog format; expected format 1')
  if (!hasBothLocales(value.title)) throw new CatalogError('the catalog needs a localized title')
  if (!Array.isArray(value.plugins)) throw new CatalogError('the catalog has no plugin list')

  const seen = new Set()
  const plugins = value.plugins.map((entry, index) => {
    const at = `entry ${String(index + 1)}`
    if (!isObject(entry)) throw new CatalogError(`${at} is not an object`)
    if (!text(entry.name) || !PACKAGE_NAME.test(entry.name)) throw new CatalogError(`${at} has an invalid package name`)
    if (seen.has(entry.name)) throw new CatalogError(`${at} repeats the package ${entry.name}`)
    seen.add(entry.name)
    if (!hasBothLocales(entry.title)) throw new CatalogError(`${entry.name} needs a localized title`)
    if (!hasBothLocales(entry.description)) throw new CatalogError(`${entry.name} needs a localized description`)
    if (text(entry.category) && !Object.hasOwn(CATEGORIES, entry.category)) {
      throw new CatalogError(`${entry.name} names an unknown category ${entry.category}`)
    }

    const source = entry.source
    if (!isObject(source)) throw new CatalogError(`${entry.name} needs a source`)
    if (source.type === 'local') {
      if (!text(source.path)) throw new CatalogError(`${entry.name} needs a path`)
    } else if (source.type === 'git') {
      // Two rules, both about reproducibility: an https (or shorthand) URL, and
      // a full commit. Nothing that can move, and nothing that can be rewritten
      // in transit.
      if (!text(source.url) || !(GIT_HTTPS.test(source.url) || GIT_SHORTHAND.test(source.url))) {
        throw new CatalogError(`${entry.name} needs an https or shorthand Git URL`)
      }
      if (!text(source.commit) || !GIT_COMMIT.test(source.commit)) {
        throw new CatalogError(`${entry.name} must pin a full 40-character commit`)
      }
      if (source.path !== undefined && (!text(source.path) || !isRepositorySubdirectory(source.path))) {
        throw new CatalogError(`${entry.name} has an invalid subdirectory`)
      }
    } else if (source.type === 'registry') {
      if (text(source.range) && !/^[\^~><=\d]/.test(source.range)) {
        throw new CatalogError(`${entry.name} needs a semver range`)
      }
    } else {
      throw new CatalogError(`${entry.name} needs a source of type "local", "git" or "registry"`)
    }

    if (entry.version !== undefined && !VERSION.test(String(entry.version))) {
      throw new CatalogError(`${entry.name} has an invalid version`)
    }

    return {
      name: entry.name,
      title: { ...entry.title },
      description: { ...entry.description },
      category: text(entry.category) ? entry.category : undefined,
      version: entry.version,
      author: text(entry.author) ? entry.author : undefined,
      homepage: text(entry.homepage) ? entry.homepage : undefined,
      license: text(entry.license) ? entry.license : undefined,
      // Only ever set for an entry this repository publishes; it is what tells
      // the page that the workbench is Web-native rather than a Desktop port.
      webNative: entry.webNative === true,
      source: source.type === 'local'
        ? { type: 'local', path: source.path }
        : source.type === 'git'
          ? {
            type: 'git',
            url: source.url,
            commit: source.commit.toLowerCase(),
            ...(text(source.path) ? { path: source.path.replace(/^\/+|\/+$/g, '') } : {}),
          }
          : { type: 'registry', ...(text(source.range) ? { range: source.range } : {}) },
    }
  })

  return {
    format: 1,
    title: { ...value.title },
    description: hasBothLocales(value.description) ? { ...value.description } : { en: '', zh: '' },
    plugins,
  }
}

/**
 * Parse catalog JSON.
 * @param {string} raw - the file's text.
 * @returns {object} the validated catalog.
 */
export function parseCatalog(raw) {
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new CatalogError('the catalog is not valid JSON')
  }
  return validateCatalog(parsed)
}

/**
 * The install spec for one entry, resolved against a base directory.
 *
 * A local path is made absolute against the directory the catalog file lives in,
 * which is how a sibling package stays correct when the repository moves.
 *
 * @param {object} entry - one validated catalog entry.
 * @param {{ baseDir: string }} options - where the catalog file lives.
 * @returns {string} the spec `pluginManager.installBundle` accepts.
 */
export function installSpec(entry, options) {
  if (entry.source.type === 'local') {
    const target = entry.source.path
    return isAbsolute(target) ? target : resolve(options.baseDir, target)
  }
  if (entry.source.type === 'git') {
    // The form pnpm reads: URL, fragment, full commit, and an optional
    // subdirectory parameter. This is the shape the Host's own
    // `pinnedGitOrigin` recognizes, so a pinned bundle stays updatable.
    const sub = entry.source.path === undefined ? '' : `&path:${entry.source.path}`
    return `${entry.source.url}#${entry.source.commit}${sub}`
  }
  return entry.source.range === undefined ? entry.name : `${entry.name}@${entry.source.range}`
}

/**
 * Read and validate the catalog file this bundle ships.
 * @param {string} file - absolute path to the catalog JSON.
 * @returns {Promise<object>} the validated catalog.
 */
export async function readCatalog(file) {
  let raw
  try {
    raw = await readFile(file, 'utf8')
  } catch (error) {
    throw new CatalogError(`the catalog could not be read: ${error instanceof Error ? error.message : String(error)}`)
  }
  return parseCatalog(raw)
}
