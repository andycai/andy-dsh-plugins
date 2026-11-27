/**
 * The catalog the user built, kept beside the frame's state file.
 *
 * The frame ships a catalog of its own, and a remote URL can add entries. This
 * is the third source, and the one that makes the market usable: what *you*
 * installed from a directory or a repository, remembered between restarts.
 *
 * It is a separate file from `state.json` on purpose. The state document is the
 * user's decisions about registered workbenches; a catalog is install sources,
 * and a corrupt one must not quarantine the other. Both are written the same
 * way — validated, then atomically — because a half-written catalog is a list
 * of things that cannot be installed.
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { CatalogError, validateCatalog } from './catalog.js'

/** Largest catalog this bundle will read or write. */
export const MAX_CATALOG_BYTES = 512 * 1024

/** An empty catalog document. */
export function emptyCatalog() {
  return {
    format: 1,
    title: { en: 'Added by you', zh: '我添加的' },
    description: {
      en: 'Install sources added from the market: a directory on this machine, a pinned Git repository, or a published package.',
      zh: '从市场添加的安装来源：本机目录、固定到某个 commit 的 Git 仓库，或已发布的软件包。',
    },
    plugins: [],
  }
}

/**
 * Build the catalog a user's entries describe.
 *
 * @param {unknown} value - parsed file contents, or undefined for a fresh one.
 * @returns {object} the validated catalog.
 */
export function parseUserCatalog(value) {
  if (value === undefined || value === null) return emptyCatalog()
  // An older file may hold only the entry list.
  const document = Array.isArray(value) ? { ...emptyCatalog(), plugins: value } : value
  return validateCatalog(document)
}

/** One user catalog file. */
export class UserCatalog {
  /**
   * @param {string} file - absolute path to the catalog JSON.
   * @param {{ onError?: (message: string) => void }} [options] - where read/write problems go.
   */
  constructor(file, options = {}) {
    this.file = file
    this.onError = options.onError
    this.document = emptyCatalog()
    this.loaded = false
  }

  /**
   * Read the file, treating an unreadable one as empty.
   *
   * Unlike the state document this is *not* quarantined: the entries are install
   * sources that can be added again in a few clicks, and renaming the file would
   * leave a user wondering where their market went. The error is reported, and
   * the next write replaces the broken file.
   *
   * @returns {Promise<object>} the catalog.
   */
  async load() {
    if (this.loaded) return this.document
    this.loaded = true
    try {
      const raw = await readFile(this.file, 'utf8')
      if (Buffer.byteLength(raw) > MAX_CATALOG_BYTES) throw new Error('the file exceeds the size limit')
      this.document = parseUserCatalog(JSON.parse(raw))
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        this.onError?.(`nx-worktable: could not read ${this.file}: ${error instanceof Error ? error.message : String(error)}`)
      }
      this.document = emptyCatalog()
    }
    return this.document
  }

  /** The catalog, read once. */
  get catalog() {
    return this.document
  }

  /** Persist atomically; a failed write leaves the previous file intact. */
  async write() {
    await mkdir(path.dirname(this.file), { recursive: true })
    const temporary = `${this.file}.tmp-${String(process.pid)}`
    await writeFile(temporary, JSON.stringify(this.document, null, 2), 'utf8')
    await rename(temporary, this.file)
  }

  /**
   * Add or replace one entry, by package name.
   * @param {object} entry - a validated catalog entry.
   * @returns {Promise<object>} the catalog after the change.
   */
  async add(entry) {
    await this.load()
    const plugins = this.document.plugins.filter(existing => existing.name !== entry.name)
    const next = { ...this.document, plugins: [...plugins, entry] }
    // Validate the whole document, not just the entry: a catalog is only useful
    // if every row in it can be read back.
    this.document = validateCatalog(next)
    await this.write()
    return this.document
  }

  /**
   * Remove one entry by name. Removing something absent is not an error — the
   * outcome the caller wants is "it is not listed".
   * @param {string} name - the package name.
   * @returns {Promise<object>} the catalog after the change.
   */
  async remove(name) {
    await this.load()
    const plugins = this.document.plugins.filter(entry => entry.name !== name)
    if (plugins.length === this.document.plugins.length) return this.document
    this.document = validateCatalog({ ...this.document, plugins })
    await this.write()
    return this.document
  }
}

/**
 * Resolve where the user catalog lives, next to the state document.
 * @param {string} stateFile - the state document's absolute path.
 * @returns {string} the catalog's absolute path.
 */
export function userCatalogFile(stateFile) {
  return path.join(path.dirname(stateFile), 'catalog.json')
}

export { CatalogError }
