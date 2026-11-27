/**
 * Host half of Mengzi Knowledge.
 *
 * A local markdown knowledge base needs exactly one privileged capability: file
 * access to the vault the user chose. The Worktable frame deliberately has no
 * file access of its own, so this half owns it, behind its own authenticated
 * routes. Every request names the vault root and a path, and every path is
 * resolved and checked to stay inside that root -- including through symlinks.
 *
 *   GET  /api/mengzi/vault   ?root=<absolute dir>
 *   GET  /api/mengzi/tree    ?root=<absolute dir>
 *   GET  /api/mengzi/read    ?root=<absolute dir>&path=<absolute file>
 *   GET  /api/mengzi/search  ?root=<absolute dir>&q=<text>&regex=1&case=1
 *   GET  /api/mengzi/links   ?root=<absolute dir>
 *   GET  /api/mengzi/asset   ?root=<absolute dir>&path=<absolute image>
 *   POST /api/mengzi/write   { root, path, text, baseMtime? }
 *   POST /api/mengzi/create  { root, path, kind: 'note' | 'folder', text? }
 *   POST /api/mengzi/rename  { root, from, to }
 *   POST /api/mengzi/remove  { root, path }
 *
 * Writes are atomic, conflicts are detected with a modification time, and
 * deletion moves to <vault>/.trash rather than unlinking: a knowledge base is a
 * place people keep things they cannot re-derive.
 *
 * roots in the bundle row narrows which directories may ever be opened. It is
 * unset by default, because the user picks the vault from this machine.
 */

import { createReadStream } from 'node:fs'
import {
  access,
  mkdir,
  readdir,
  readFile,
  realpath,
  rename,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path'

/** Stable Cordis plugin name. */
export const name = 'dsh-nx-mengzi'

/** This half needs HTTP routes. */
export const inject = ['webServer']

/** The API prefix this bundle owns. */
const PREFIX = '/api/mengzi'

/** Limits: generous for a personal vault, bounded so one request cannot hang the Host. */
const MAX_READ_BYTES = 2 * 1024 * 1024
const MAX_WRITE_BYTES = 2 * 1024 * 1024
const MAX_ASSET_BYTES = 8 * 1024 * 1024
const MAX_BODY_BYTES = 4 * 1024 * 1024
const MAX_TREE_FILES = 3000
const MAX_TREE_DIRS = 800
const MAX_TREE_DEPTH = 16
const MAX_SEARCH_FILES = 3000
const MAX_SEARCH_RESULTS = 200
const MAX_SEARCH_FILE_BYTES = 1024 * 1024
const MAX_INDEX_FILES = 2000
const MAX_INDEX_TOTAL_BYTES = 64 * 1024 * 1024

/** Files this workbench treats as notes. */
const MARKDOWN_EXTENSIONS = new Set(['.md', '.markdown', '.mdx'])

/** Image types the preview may show, and the type they are served as. */
const IMAGE_TYPES = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.gif', 'image/gif'],
  ['.webp', 'image/webp'],
  ['.avif', 'image/avif'],
  ['.bmp', 'image/bmp'],
  ['.svg', 'image/svg+xml'],
])

/** A refusal the browser can understand. */
export class VaultError extends Error {
  /**
   * @param {string} code - stable machine-readable code.
   * @param {string} message - human-readable explanation.
   * @param {number} [status] - HTTP status.
   * @param {Record<string, unknown>} [details] - extra fields for the answer.
   */
  constructor(code, message, status = 400, details = undefined) {
    super(message)
    this.name = 'VaultError'
    this.code = code
    this.status = status
    this.details = details
  }
}

/** Whether a name is a markdown note. */
export function isMarkdownName(name) {
  return MARKDOWN_EXTENSIONS.has(extname(String(name)).toLowerCase())
}

/** Whether path is inside (or equal to) base. */
export function inside(base, path) {
  return path === base || path.startsWith(base.endsWith(sep) ? base : base + sep)
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/** Read the optional allow-list from the bundle row. */
export function readRoots(config) {
  const roots = isObject(config) && Array.isArray(config.roots) ? config.roots : []
  return roots
    .filter(entry => typeof entry === 'string' && entry.trim() !== '' && isAbsolute(entry.trim()))
    .map(entry => resolve(entry.trim()))
}

/** Read a query/body boolean. */
function truthy(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value === 'boolean') return value
  return value === '1' || value === 'true' || value === 'yes' || value === 'on'
}

/** A vault-relative path with forward slashes, for display and matching. */
function posixRelative(root, path) {
  return relative(root, path).split(sep).join('/')
}

/** A note's display title: frontmatter title, first H1, or its file name. */
function titleOf(text, name) {
  const front = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/)
  if (front !== null) {
    const line = front[1].match(/^\s*title\s*:\s*(.+)$/m)
    if (line !== null) {
      const value = line[1].trim().replace(/^['"]|['"]$/g, '').trim()
      if (value !== '') return value
    }
  }
  const heading = text.match(/^\uFEFF?#{1,6}\s+(.+?)\s*#*\s*$/m)
  if (heading !== null) return heading[1].trim()
  return name.replace(/\.(md|markdown|mdx)$/i, '')
}

/** A short, plain-text match preview. */
function snippetOf(line, at, width = 200) {
  const trimmed = line.trim()
  if (trimmed.length <= width) return trimmed
  const start = Math.max(0, Math.min(at - 60, trimmed.length - width))
  const cut = trimmed.slice(start, start + width)
  return (start > 0 ? '...' : '') + cut + (start + width < trimmed.length ? '...' : '')
}

/** Add one frontmatter tag after normalising its punctuation. */
function addTag(tags, raw) {
  const tag = String(raw).trim().replace(/^['"]|['"]$/g, '').trim().replace(/^#/, '')
  if (tag !== '') tags.add(tag)
}

/** Extract frontmatter and inline tags from one note. */
function tagsOf(text) {
  const tags = new Set()
  let body = text
  const front = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/)
  if (front !== null) {
    body = text.slice(front[0].length)
    const lines = front[1].split(/\r?\n/)
    let collecting = false
    for (const line of lines) {
      const inline = line.match(/^\s*tags?\s*:\s*(.*)$/i)
      if (inline !== null) {
        collecting = true
        const value = inline[1].trim()
        if (value.startsWith('[')) {
          for (const item of value.replace(/^\[|\]$/g, '').split(',')) addTag(tags, item)
        } else if (value !== '') {
          for (const item of value.split(',')) addTag(tags, item)
        }
        continue
      }
      if (collecting) {
        const item = line.match(/^\s*-\s+(.+)$/)
        if (item !== null) {
          addTag(tags, item[1])
          continue
        }
        collecting = false
      }
    }
  }
  let fence = false
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      fence = !fence
      continue
    }
    if (fence) continue
    for (const match of line.matchAll(/(^|[\s(>])#([\p{L}\p{N}_/-]+)/gu)) {
      const tag = match[2].replace(/[.,;:!?]+$/, '')
      if (tag !== '') tags.add(tag)
    }
  }
  return [...tags]
}

/** Every markdown note in a vault, capped so one huge tree cannot stall a request. */
async function collectNotes(vault) {
  const notes = []
  let truncated = false
  const visit = async (dir, rel, depth) => {
    if (notes.length >= MAX_INDEX_FILES) {
      truncated = true
      return
    }
    let dirents
    try {
      dirents = await readdir(dir, { withFileTypes: true })
    } catch (error) {
      if (depth === 0) throw error
      return
    }
    dirents.sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }))
    for (const dirent of dirents) {
      if (dirent.name.startsWith('.') || dirent.isSymbolicLink()) continue
      const abs = resolve(dir, dirent.name)
      const relPath = rel === '' ? dirent.name : rel + '/' + dirent.name
      if (dirent.isDirectory()) {
        if (depth + 1 < MAX_TREE_DEPTH) await visit(abs, relPath, depth + 1)
        continue
      }
      if (!dirent.isFile() || !isMarkdownName(dirent.name)) continue
      if (notes.length >= MAX_INDEX_FILES) {
        truncated = true
        return
      }
      const info = await stat(abs).catch(() => null)
      if (info === null) continue
      notes.push({ path: abs, rel: relPath, name: dirent.name, mtime: info.mtimeMs, size: info.size })
    }
  }
  await visit(vault.root, '', 0)
  return { notes, truncated }
}

/** Build the two lookup tables wiki-links resolve against. */
function linkIndexes(notes) {
  const byRel = new Map()
  const byName = new Map()
  for (const note of notes) {
    const rel = note.rel.toLowerCase()
    byRel.set(rel, note)
    const withoutExt = rel.replace(/\.(md|markdown|mdx)$/i, '')
    if (!byRel.has(withoutExt)) byRel.set(withoutExt, note)
    const name = note.name.toLowerCase().replace(/\.(md|markdown|mdx)$/i, '')
    if (!byName.has(name)) byName.set(name, note)
  }
  return { byRel, byName }
}

/** Resolve one wiki-link or markdown link target to a note, or null. */
function resolveLink(raw, indexes) {
  let target = String(raw).trim()
  if (target === '') return { note: null, heading: null }
  let heading = null
  const hash = target.indexOf('#')
  if (hash >= 0) {
    heading = target.slice(hash + 1).trim() || null
    target = target.slice(0, hash)
  }
  target = target.replace(/\\/g, '/').replace(/^\.?\//, '').trim()
  if (target === '') return { note: null, heading }
  try {
    target = decodeURIComponent(target)
  } catch {
    // A literal percent sign is fine; keep the raw target.
  }
  const lower = target.toLowerCase()
  const withoutExt = lower.replace(/\.(md|markdown|mdx)$/i, '')
  const note = indexes.byRel.get(lower)
    ?? indexes.byRel.get(withoutExt)
    ?? indexes.byName.get(withoutExt)
    ?? indexes.byName.get(lower)
    ?? null
  return { note, heading }
}

/**
 * Build the vault API bound to one allow-list.
 * @param {{ roots?: string[] }} [options]
 */
export function createVaultApi(options = {}) {
  const roots = Array.isArray(options.roots) ? options.roots : []

  /** Refuse a root outside the allow-list. */
  function checkRoots(path) {
    if (roots.length === 0) return
    if (!roots.some(root => inside(root, path))) {
      throw new VaultError('outside-root', 'that directory is outside the allowed roots', 403)
    }
  }

  /** Validate, canonicalise and stat a vault root. */
  async function openVault(requested) {
    if (typeof requested !== 'string' || requested.trim() === '') {
      throw new VaultError('invalid-root', 'a vault directory is required')
    }
    if (requested.includes('\0')) {
      throw new VaultError('invalid-root', 'the vault path must not contain a null byte')
    }
    if (!isAbsolute(requested)) {
      throw new VaultError('invalid-root', 'the vault path must be absolute')
    }
    const given = resolve(requested)
    checkRoots(given)
    let real
    try {
      real = await realpath(given)
    } catch (error) {
      if (error?.code === 'ENOENT') {
        throw new VaultError('vault-missing', 'that directory does not exist', 404)
      }
      throw error
    }
    checkRoots(real)
    const info = await stat(real)
    if (!info.isDirectory()) {
      throw new VaultError('vault-not-directory', 'that path is not a directory')
    }
    return { root: real, name: basename(real) }
  }

  /**
   * Resolve a path and prove it is inside the vault.
   *
   * mustExist re-resolves the target through symlinks, so a link that points
   * outside the vault is refused rather than followed. Creation resolves the
   * parent instead, and the final component is used as-is.
   */
  async function resolveInside(vault, requested, { mustExist = false } = {}) {
    if (typeof requested !== 'string' || requested.trim() === '') {
      throw new VaultError('invalid-path', 'a path is required')
    }
    if (requested.includes('\0')) {
      throw new VaultError('invalid-path', 'the path must not contain a null byte')
    }
    if (!isAbsolute(requested)) {
      throw new VaultError('invalid-path', 'the path must be absolute')
    }
    const given = resolve(requested)
    if (!inside(vault.root, given)) {
      throw new VaultError('outside-vault', 'that path is outside the vault', 403)
    }
    if (mustExist) {
      let real
      try {
        real = await realpath(given)
      } catch (error) {
        if (error?.code === 'ENOENT') {
          throw new VaultError('path-missing', 'that path does not exist', 404)
        }
        throw error
      }
      if (!inside(vault.root, real)) {
        throw new VaultError('outside-vault', 'that path resolves outside the vault', 403)
      }
      return real
    }
    const parent = dirname(given)
    let realParent
    try {
      realParent = await realpath(parent)
    } catch (error) {
      if (error?.code === 'ENOENT') {
        throw new VaultError('parent-missing', 'the parent folder does not exist', 404)
      }
      throw error
    }
    if (!inside(vault.root, realParent)) {
      throw new VaultError('outside-vault', 'the parent folder resolves outside the vault', 403)
    }
    return resolve(realParent, basename(given))
  }

  /** Refuse an existing target. */
  async function requireAbsent(target) {
    try {
      await access(target)
      throw new VaultError('exists', 'something with that name already exists', 409)
    } catch (error) {
      if (error instanceof VaultError) throw error
      if (error?.code !== 'ENOENT') throw error
    }
  }

  /** A free trash path: note 2.md, note 3.md, and so on. */
  async function uniqueTrashPath(desired) {
    const ext = extname(desired)
    const stem = ext === '' ? desired : desired.slice(0, -ext.length)
    for (let index = 1; index <= 99; index += 1) {
      const candidate = index === 1 ? desired : stem + ' ' + index + ext
      try {
        await access(candidate)
      } catch (error) {
        if (error?.code === 'ENOENT') return candidate
        throw error
      }
    }
    return stem + ' ' + Date.now() + ext
  }

  /** Read one note (or text file) with the shared limits. */
  async function readFileAt(vault, path) {
    const target = await resolveInside(vault, path, { mustExist: true })
    const info = await stat(target)
    if (!info.isFile()) throw new VaultError('not-a-file', 'that path is not a file')
    if (info.size > MAX_READ_BYTES) {
      throw new VaultError('too-large', 'that file is too large to open', 413)
    }
    const data = await readFile(target)
    if (data.subarray(0, 8192).includes(0)) {
      throw new VaultError('binary', 'that file is not text', 415)
    }
    return {
      path: target,
      name: basename(target),
      text: data.toString('utf8'),
      size: info.size,
      mtime: info.mtimeMs,
      markdown: isMarkdownName(target),
    }
  }

  /** Walk one vault into the tree the sidebar renders. */
  async function walkTree(vault) {
    const state = { files: 0, dirs: 0, truncated: false }
    const visit = async (dir, rel, depth) => {
      let dirents
      try {
        dirents = await readdir(dir, { withFileTypes: true })
      } catch (error) {
        if (depth === 0) throw error
        return []
      }
      dirents.sort((left, right) => {
        if (left.isDirectory() !== right.isDirectory()) return left.isDirectory() ? -1 : 1
        return left.name.localeCompare(right.name, undefined, { sensitivity: 'base' })
      })
      const nodes = []
      for (const dirent of dirents) {
        if (dirent.name.startsWith('.') || dirent.isSymbolicLink()) continue
        const abs = resolve(dir, dirent.name)
        const relPath = rel === '' ? dirent.name : rel + '/' + dirent.name
        if (dirent.isDirectory()) {
          if (state.dirs >= MAX_TREE_DIRS) {
            state.truncated = true
            continue
          }
          state.dirs += 1
          const node = { name: dirent.name, path: abs, rel: relPath, isDir: true, children: [] }
          if (depth + 1 < MAX_TREE_DEPTH) {
            node.children = await visit(abs, relPath, depth + 1)
          } else {
            node.truncated = true
            state.truncated = true
          }
          nodes.push(node)
          continue
        }
        if (!dirent.isFile() || !isMarkdownName(dirent.name)) continue
        if (state.files >= MAX_TREE_FILES) {
          state.truncated = true
          continue
        }
        state.files += 1
        const info = await stat(abs).catch(() => null)
        nodes.push({
          name: dirent.name,
          path: abs,
          rel: relPath,
          isDir: false,
          markdown: true,
          size: info?.size ?? 0,
          mtime: info?.mtimeMs ?? 0,
        })
      }
      return nodes
    }
    const entries = await visit(vault.root, '', 0)
    return { entries, truncated: state.truncated, counts: { notes: state.files, folders: state.dirs } }
  }

  return {
    async vault(params = {}) {
      const vault = await openVault(params.root)
      return { root: vault.root, name: vault.name }
    },

    async tree(params = {}) {
      const vault = await openVault(params.root)
      const { entries, truncated, counts } = await walkTree(vault)
      return { root: vault.root, name: vault.name, entries, truncated, counts }
    },

    async read(params = {}) {
      const vault = await openVault(params.root)
      return readFileAt(vault, params.path)
    },

    async write(params = {}) {
      const vault = await openVault(params.root)
      const target = await resolveInside(vault, params.path, { mustExist: true })
      if (!isMarkdownName(target)) {
        throw new VaultError('not-markdown', 'only markdown notes can be edited', 415)
      }
      if (typeof params.text !== 'string') {
        throw new VaultError('invalid-text', 'the note text must be a string')
      }
      if (Buffer.byteLength(params.text, 'utf8') > MAX_WRITE_BYTES) {
        throw new VaultError('too-large', 'that note is too large to save', 413)
      }
      const before = await stat(target)
      if (!before.isFile()) throw new VaultError('not-a-file', 'that path is not a file')
      const baseMtime = Number(params.baseMtime)
      if (Number.isFinite(baseMtime) && Math.abs(before.mtimeMs - baseMtime) > 1) {
        throw new VaultError('conflict', 'the note changed on disk since it was opened', 409, {
          mtime: before.mtimeMs,
        })
      }
      const temp = resolve(dirname(target), '.' + basename(target) + '.' + randomBytes(6).toString('hex') + '.tmp')
      try {
        await writeFile(temp, params.text, 'utf8')
        await rename(temp, target)
      } catch (error) {
        await unlink(temp).catch(() => {})
        throw error
      }
      const after = await stat(target)
      return { path: target, mtime: after.mtimeMs, size: after.size }
    },

    async create(params = {}) {
      const vault = await openVault(params.root)
      const target = await resolveInside(vault, params.path)
      const kind = params.kind === 'folder' ? 'folder' : 'note'
      if (kind === 'folder') {
        try {
          await mkdir(target)
        } catch (error) {
          if (error?.code === 'EEXIST') {
            throw new VaultError('exists', 'something with that name already exists', 409)
          }
          throw error
        }
        const info = await stat(target)
        return { path: target, name: basename(target), isDir: true, mtime: info.mtimeMs }
      }
      if (!isMarkdownName(target)) {
        throw new VaultError('not-markdown', 'a note must end in .md', 415)
      }
      const text = typeof params.text === 'string' ? params.text : ''
      if (Buffer.byteLength(text, 'utf8') > MAX_WRITE_BYTES) {
        throw new VaultError('too-large', 'that note is too large to create', 413)
      }
      try {
        await writeFile(target, text, { encoding: 'utf8', flag: 'wx' })
      } catch (error) {
        if (error?.code === 'EEXIST') {
          throw new VaultError('exists', 'a note with that name already exists', 409)
        }
        throw error
      }
      const info = await stat(target)
      return { path: target, name: basename(target), isDir: false, mtime: info.mtimeMs, size: info.size }
    },

    async rename(params = {}) {
      const vault = await openVault(params.root)
      const source = await resolveInside(vault, params.from, { mustExist: true })
      const sourceInfo = await stat(source)
      if (!sourceInfo.isDirectory() && !isMarkdownName(source)) {
        throw new VaultError('unsupported', 'only notes and folders can be renamed', 415)
      }
      const target = await resolveInside(vault, params.to)
      if (source === target) {
        return { from: source, to: target, isDir: sourceInfo.isDirectory(), mtime: sourceInfo.mtimeMs }
      }
      if (!sourceInfo.isDirectory() && !isMarkdownName(target)) {
        throw new VaultError('not-markdown', 'a note must keep a markdown extension', 415)
      }
      if (sourceInfo.isDirectory() && inside(source, target)) {
        throw new VaultError('invalid-target', 'a folder cannot be moved inside itself')
      }
      await requireAbsent(target)
      await rename(source, target)
      const info = await stat(target)
      return { from: source, to: target, isDir: sourceInfo.isDirectory(), mtime: info.mtimeMs }
    },

    async remove(params = {}) {
      const vault = await openVault(params.root)
      const target = await resolveInside(vault, params.path, { mustExist: true })
      if (target === vault.root) {
        throw new VaultError('invalid-target', 'the vault itself cannot be removed')
      }
      const info = await stat(target)
      if (!info.isDirectory() && !isMarkdownName(target)) {
        throw new VaultError('unsupported', 'only notes and folders can be removed', 415)
      }
      const trashRoot = resolve(vault.root, '.trash')
      const desired = resolve(trashRoot, posixRelative(vault.root, target))
      const destination = await uniqueTrashPath(desired)
      await mkdir(dirname(destination), { recursive: true })
      await rename(target, destination)
      return {
        path: destination,
        rel: posixRelative(vault.root, destination),
        name: basename(target),
      }
    },

    async search(params = {}) {
      const vault = await openVault(params.root)
      const query = typeof params.q === 'string' ? params.q : ''
      if (query.trim() === '') {
        throw new VaultError('invalid-query', 'a search query is required')
      }
      const caseSensitive = truthy(params.case, false)
      const useRegex = truthy(params.regex, false)
      const searchContent = truthy(params.content, true)
      const needle = caseSensitive ? query : query.toLowerCase()
      let regex = null
      if (useRegex) {
        try {
          regex = new RegExp(query, caseSensitive ? '' : 'i')
        } catch {
          throw new VaultError('invalid-regex', 'that regular expression is not valid')
        }
      }
      const test = text => (regex !== null ? regex.test(text) : caseSensitive ? text.includes(needle) : text.toLowerCase().includes(needle))
      const { notes } = await collectNotes(vault)
      const results = []
      let truncated = notes.length >= MAX_INDEX_FILES
      let scanned = 0
      let bytes = 0
      for (const note of notes.slice(0, MAX_SEARCH_FILES)) {
        if (results.length >= MAX_SEARCH_RESULTS) {
          truncated = true
          break
        }
        scanned += 1
        const stem = note.name.replace(/\.(md|markdown|mdx)$/i, '')
        const nameMatch = test(stem) || test(note.name)
        let line = null
        let snippet = ''
        let matchedLines = 0
        let title = stem
        if (searchContent && note.size <= MAX_SEARCH_FILE_BYTES && bytes + note.size <= MAX_INDEX_TOTAL_BYTES) {
          bytes += note.size
          let text
          try {
            text = await readFile(note.path, 'utf8')
          } catch {
            text = null
          }
          if (text !== null) {
            title = titleOf(text, note.name)
            const lines = text.split(/\r?\n/)
            for (let index = 0; index < lines.length; index += 1) {
              const value = lines[index]
              if (!test(value)) continue
              matchedLines += 1
              if (line === null) {
                line = index + 1
                let at = value.indexOf(query)
                if (at < 0) at = 0
                snippet = snippetOf(value, at)
              }
            }
          }
        }
        if (!nameMatch && matchedLines === 0) continue
        results.push({
          path: note.path,
          rel: note.rel,
          name: note.name,
          title,
          line,
          snippet,
          nameMatch,
          matches: matchedLines,
        })
      }
      results.sort((left, right) => {
        if (left.nameMatch !== right.nameMatch) return left.nameMatch ? -1 : 1
        return left.name.localeCompare(right.name, undefined, { sensitivity: 'base' })
      })
      return { query, results, truncated, scanned }
    },

    async links(params = {}) {
      const vault = await openVault(params.root)
      const { notes, truncated: walkTruncated } = await collectNotes(vault)
      const indexes = linkIndexes(notes)
      const files = []
      const tagCounts = new Map()
      let truncated = walkTruncated
      let bytes = 0
      for (const note of notes) {
        if (bytes + note.size > MAX_INDEX_TOTAL_BYTES) {
          truncated = true
          break
        }
        let text
        try {
          text = await readFile(note.path, 'utf8')
        } catch {
          continue
        }
        bytes += note.size
        const found = []
        const seen = new Set()
        for (const match of text.matchAll(/\[\[([^\]\n]+)\]\]/g)) {
          const inner = match[1].split('|')[0].trim()
          const resolution = resolveLink(inner, indexes)
          const path = resolution.note?.path ?? null
          // Distinct targets are distinct: the same note linked plainly and
          // linked to a heading are two edges worth showing.
          const key = (path ?? '?' + inner) + '#' + (resolution.heading ?? '')
          if (seen.has(key)) continue
          seen.add(key)
          found.push({ target: inner, path, heading: resolution.heading })
        }
        for (const match of text.matchAll(/\[[^\]\n]*\]\(\s*<?([^)>\s]+?\.(?:md|markdown|mdx))(?:#[^)\s]*)?>?\s*\)/gi)) {
          const inner = match[1].trim()
          const resolution = resolveLink(inner, indexes)
          const path = resolution.note?.path ?? null
          const key = (path ?? '?') + '#' + inner
          if (seen.has(key)) continue
          seen.add(key)
          found.push({ target: inner, path, heading: resolution.heading })
        }
        const tags = tagsOf(text)
        for (const tag of tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1)
        files.push({ path: note.path, rel: note.rel, name: note.name, title: titleOf(text, note.name), links: found, tags })
      }
      const tags = [...tagCounts.entries()]
        .map(([tag, count]) => ({ tag, count }))
        .sort((left, right) => (right.count - left.count) || left.tag.localeCompare(right.tag))
      return { root: vault.root, files, tags, truncated }
    },

    async asset(params = {}) {
      const vault = await openVault(params.root)
      const target = await resolveInside(vault, params.path, { mustExist: true })
      const type = IMAGE_TYPES.get(extname(target).toLowerCase())
      if (type === undefined) {
        throw new VaultError('unsupported', 'only image attachments can be shown', 415)
      }
      const info = await stat(target)
      if (!info.isFile()) throw new VaultError('not-a-file', 'that path is not a file')
      if (info.size > MAX_ASSET_BYTES) throw new VaultError('too-large', 'that image is too large', 413)
      return { path: target, contentType: type, size: info.size }
    },
  }
}

/** Write one JSON answer. */
function sendJson(res, status, value, headOnly = false) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(body.byteLength),
    'x-content-type-options': 'nosniff',
  })
  if (headOnly) res.end()
  else res.end(body)
}

/** Map an error onto a status and a stable code. */
function errorAnswer(error) {
  if (error instanceof VaultError) {
    return {
      status: error.status,
      body: { code: error.code, message: error.message, ...(error.details ?? {}) },
    }
  }
  const status = error?.code === 'ENOENT'
    ? 404
    : error?.code === 'EACCES' || error?.code === 'EPERM'
      ? 403
      : error?.code === 'EEXIST'
        ? 409
        : error?.code === 'ENOTDIR' || error?.code === 'EISDIR'
          ? 400
          : 500
  const code = status === 500 ? 'internal' : String(error?.code ?? 'internal').toLowerCase()
  return {
    status,
    body: { code, message: status === 500 ? 'the vault request failed' : String(error?.message ?? error) },
  }
}

/** Read one JSON request body, bounded. */
function readJsonBody(req) {
  return new Promise((settle, fail) => {
    let done = false
    let size = 0
    const chunks = []
    const abort = error => {
      if (done) return
      done = true
      fail(error)
    }
    req.on('data', chunk => {
      if (done) return
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        abort(new VaultError('too-large', 'the request body is too large', 413))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (done) return
      done = true
      if (size === 0) {
        settle({})
        return
      }
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        if (value === null || typeof value !== 'object' || Array.isArray(value)) {
          throw new Error('not an object')
        }
        settle(value)
      } catch {
        fail(new VaultError('invalid-json', 'the request body must be a JSON object'))
      }
    })
    req.on('error', error => abort(error))
  })
}

/**
 * Start the Host half.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host plugin context.
 * @param {{ roots?: string[] }} [config] - optional allow-list from the row.
 */
export function apply(ctx, config) {
  const roots = readRoots(config)
  const api = createVaultApi({ roots })
  const webServer = ctx.webServer
  if (webServer === undefined || webServer === null) {
    ctx.logger?.warn?.('dsh-nx-mengzi: no webServer service (headless profile?), routes not registered')
    return
  }

  /** Register one JSON route. */
  const route = (path, methods, run) => ctx.effect(() => webServer.register({
    kind: 'exact',
    path: PREFIX + '/' + path,
    auth: 'required',
    handler: async (req, res) => {
      const method = req.method ?? 'GET'
      const headOnly = method === 'HEAD'
      if (!methods.includes(method) && !(headOnly && methods.includes('GET'))) {
        res.setHeader('allow', [...methods, ...(methods.includes('GET') ? ['HEAD'] : [])].join(', '))
        sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use ' + methods.join(' or ') } }, headOnly)
        return
      }
      try {
        const params = method === 'GET' || headOnly
          ? Object.fromEntries(new URL(req.url ?? '/', 'http://mengzi.invalid').searchParams)
          : await readJsonBody(req)
        const value = await run(params)
        sendJson(res, 200, { ok: true, ...value }, headOnly)
      } catch (error) {
        const { status, body } = errorAnswer(error)
        sendJson(res, status, { ok: false, error: body })
      }
    },
  }), 'dsh-nx-mengzi: ' + path)

  route('vault', ['GET'], params => api.vault(params))
  route('tree', ['GET'], params => api.tree(params))
  route('read', ['GET'], params => api.read(params))
  route('search', ['GET'], params => api.search(params))
  route('links', ['GET'], params => api.links(params))
  route('write', ['POST'], params => api.write(params))
  route('create', ['POST'], params => api.create(params))
  route('rename', ['POST'], params => api.rename(params))
  route('remove', ['POST'], params => api.remove(params))

  // Binary image bytes for the markdown preview. Same admission as the JSON
  // routes, and only image extensions are ever served.
  ctx.effect(() => webServer.register({
    kind: 'exact',
    path: PREFIX + '/asset',
    auth: 'required',
    handler: async (req, res) => {
      const method = req.method ?? 'GET'
      if (method !== 'GET' && method !== 'HEAD') {
        res.setHeader('allow', 'GET, HEAD')
        sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use GET' } })
        return
      }
      try {
        const params = Object.fromEntries(new URL(req.url ?? '/', 'http://mengzi.invalid').searchParams)
        const info = await api.asset(params)
        res.writeHead(200, {
          'content-type': info.contentType,
          'content-length': String(info.size),
          'cache-control': 'no-cache',
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
        })
        if (method === 'HEAD') {
          res.end()
          return
        }
        const stream = createReadStream(info.path)
        stream.on('error', () => res.destroy())
        stream.pipe(res)
      } catch (error) {
        const { status, body } = errorAnswer(error)
        sendJson(res, status, { ok: false, error: body })
      }
    },
  }), 'dsh-nx-mengzi: asset')

  ctx.logger?.info?.('dsh-nx-mengzi: vault routes ready at ' + PREFIX)
}
