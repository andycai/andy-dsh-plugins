/**
 * Host half of the files workbench.
 *
 * A workbench is a bundle, so the file routes live here rather than in the
 * frame: the frame deliberately has no file access of its own, and adding one
 * would hand every other workbench the disk. Two routes, both read-only:
 *
 *   GET /api/nx-files/list?path=<absolute dir>
 *   GET /api/nx-files/read?path=<absolute file>
 *
 * Both are registered with WebServer's `required` admission, so only an
 * authenticated DSH page can call them. Nothing here writes, creates, deletes or
 * executes; a browser that needs to edit files needs a different bundle, with
 * its own review.
 *
 * An optional `roots` list narrows what may be listed. When it is set, a path
 * outside it is refused — a defence in depth for a deployment that only wants a
 * project tree reachable, not the whole home directory.
 */

import { readdir, readFile, stat } from 'node:fs/promises'
import { dirname, isAbsolute, resolve, sep } from 'node:path'

/** Stable Cordis plugin name. */
export const name = 'dsh-nx-files'

/** This half needs HTTP routes. */
export const inject = ['webServer']

/** Largest file this route will return as text. */
const MAX_TEXT_BYTES = 512 * 1024

/** Largest directory listing returned. */
const MAX_ENTRIES = 1000

/** The API prefix this bundle owns. */
const PREFIX = '/api/nx-files'

/** A refusal the browser can act on. */
class FilesError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'FilesError'
    this.code = code
    this.status = status
  }
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/**
 * Read the optional `roots` allow-list from the bundle row.
 * @param {unknown} config - the row's config.
 * @returns {string[]} absolute roots, or an empty list when unset.
 */
function readRoots(config) {
  const roots = isObject(config) && Array.isArray(config.roots) ? config.roots : []
  return roots
    .filter(entry => typeof entry === 'string' && entry.trim() !== '' && isAbsolute(entry.trim()))
    .map(entry => resolve(entry.trim()))
}

/** Whether a path is inside (or equal to) one of the allowed roots. */
function insideRoots(path, roots) {
  if (roots.length === 0) return true
  return roots.some(root => path === root || path.startsWith(root.endsWith(sep) ? root : root + sep))
}

/**
 * Resolve a requested path, refusing anything relative or outside the roots.
 * @param {string | null} requested - the query value.
 * @param {string[]} roots - the allow-list.
 * @returns {string} the absolute path.
 */
function requirePath(requested, roots) {
  if (typeof requested !== 'string' || requested.trim() === '') throw new FilesError('invalid-field', 'path is required')
  if (requested.includes('\0')) throw new FilesError('invalid-field', 'path must not contain a null byte')
  if (!isAbsolute(requested)) throw new FilesError('invalid-field', 'path must be absolute')
  const path = resolve(requested)
  if (!insideRoots(path, roots)) throw new FilesError('outside-root', 'that path is outside the allowed roots', 403)
  return path
}

/** Write one JSON answer. */
function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(body.byteLength),
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

/**
 * One directory level: folders first, then files, case-insensitively sorted.
 * @param {string} path - absolute directory.
 * @param {string[]} roots - the allow-list.
 * @returns {Promise<object>} the listing.
 */
async function listDirectory(path, roots) {
  const info = await stat(path)
  if (!info.isDirectory()) throw new FilesError('not-a-directory', 'that path is not a directory')
  const dirents = await readdir(path, { withFileTypes: true })
  const entries = dirents.map(entry => ({
    name: entry.name,
    path: resolve(path, entry.name),
    isDir: entry.isDirectory(),
    hidden: entry.name.startsWith('.'),
  }))
  entries.sort((left, right) => {
    if (left.isDir !== right.isDir) return left.isDir ? -1 : 1
    return left.name.localeCompare(right.name, undefined, { sensitivity: 'base' })
  })
  const allowed = roots.length === 0 ? entries : entries.filter(entry => insideRoots(entry.path, roots))
  const truncated = allowed.length > MAX_ENTRIES
  return {
    path,
    parent: dirname(path) === path ? null : dirname(path),
    entries: truncated ? allowed.slice(0, MAX_ENTRIES) : allowed,
    truncated,
  }
}

/**
 * Read one file as text.
 *
 * Binary files are refused rather than mangled: a NUL byte in the first 8 KiB
 * is the cheapest reliable test, and a preview is not a file viewer.
 *
 * @param {string} path - absolute file.
 * @returns {Promise<object>} the text and its facts.
 */
async function readText(path) {
  const info = await stat(path)
  if (!info.isFile()) throw new FilesError('not-a-file', 'that path is not a file')
  if (info.size > MAX_TEXT_BYTES) throw new FilesError('too-large', 'that file is too large to preview', 413)
  const data = await readFile(path)
  if (data.subarray(0, 8192).includes(0)) throw new FilesError('binary', 'that file is not text')
  return { path, text: data.toString('utf8'), size: info.size, truncated: false }
}

/**
 * Start the Host half.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host plugin context.
 * @param {{ roots?: string[] }} [config] - optional allow-list from the row.
 */
export function apply(ctx, config) {
  const roots = readRoots(config)
  const webServer = ctx.webServer
  if (webServer === undefined || webServer === null) {
    ctx.logger?.warn?.('dsh-nx-files: no webServer service (headless profile?), routes not registered')
    return
  }

  const route = (path, handler) => ctx.effect(() => webServer.register({
    kind: 'exact',
    path: `${PREFIX}/${path}`,
    // Stated, not inherited: a route this bundle adds is not covered by the
    // Host's own /api admission, so it must ask for it explicitly.
    auth: 'required',
    handler: async (req, res) => {
      try {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use GET' } })
          return
        }
        const url = new URL(req.url ?? '/', 'http://nx-files.invalid')
        const value = await handler(url.searchParams.get('path'))
        sendJson(res, 200, { ok: true, ...value })
      } catch (error) {
        // `fs` errors carry their own codes; mapping them here means the panel
        // can say "that path is gone" instead of "the request failed".
        const status = Number.isInteger(error?.status)
          ? error.status
          : error?.code === 'ENOENT'
            ? 404
            : error?.code === 'EACCES' || error?.code === 'EPERM'
              ? 403
              : 500
        sendJson(res, status, {
          ok: false,
          error: {
            code: typeof error?.code === 'string' ? error.code : 'internal',
            message: status === 500 ? 'the file request failed' : String(error?.message ?? error),
          },
        })
      }
    },
  }), `dsh-nx-files: ${path}`)

  route('list', async path => listDirectory(requirePath(path, roots), roots))
  route('read', async path => readText(requirePath(path, roots)))

  ctx.logger?.info?.(`dsh-nx-files: routes ready${roots.length === 0 ? '' : ` (roots: ${String(roots.length)})`}`)
}

export { FilesError, MAX_ENTRIES, MAX_TEXT_BYTES, insideRoots, listDirectory, readText }
