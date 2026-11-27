/**
 * HTTP surface of the Kankan workbench.
 *
 * The browser half owns the board's behaviour; this module owns only the two
 * things a browser must not be trusted with: the durable document on disk and
 * the revision check that keeps two windows from overwriting each other.
 *
 * Routes:
 *
 *   GET  /api/dsh-nx-kankan/state    the document
 *   PUT  /api/dsh-nx-kankan/state    replace it, with { baseRev, state }
 *   GET  /api/dsh-nx-kankan/health   counts and the storage location
 *
 * Every response is JSON with a stable envelope: `{ ok: true, ... }` on success
 * and `{ ok: false, error: { code, message } }` on failure. A conflict also
 * carries the current document under `state`, so the client can reload instead
 * of losing the other window's work.
 */

import { BoardError, MAX_STATE_BYTES } from './store.js'

/** The prefix this bundle's Host row owns. */
export const API_PREFIX = '/api/dsh-nx-kankan'

/** Largest request body accepted. The document cap plus JSON envelope headroom. */
export const MAX_BODY_BYTES = MAX_STATE_BYTES + 256 * 1024

const fail = (code, message, status = 400) => { throw new BoardError(code, message, status) }

/** Write one JSON answer. */
function sendJson(res, status, value, headers = {}) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(body.byteLength),
    'x-content-type-options': 'nosniff',
    ...headers,
  })
  res.end(body)
}

/** Read and parse a JSON request body, refusing one that is too large. */
async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.byteLength
    if (size > MAX_BODY_BYTES) fail('body-too-large', 'the request body is too large', 413)
    chunks.push(buffer)
  }
  if (size === 0) fail('invalid-body', 'a JSON body is required')
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    fail('invalid-json', 'the request body is not valid JSON')
  }
}

/** A one-line count summary of a document. */
function summary(state) {
  let columns = 0
  let cards = 0
  let done = 0
  for (const board of state.boards) {
    columns += board.columns.length
    for (const column of board.columns) {
      cards += column.cards.length
      if (column.done) done += column.cards.length
    }
  }
  return { boards: state.boards.length, columns, cards, done }
}

/**
 * Build the request handler.
 * @param {{ store: import('./store.js').BoardStore, logger?: { warn?: (message: string) => void } }} options - the open store and an optional logger.
 * @returns {{ handle: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void> }} the handler.
 */
export function createApi({ store, logger }) {
  return {
    async handle(req, res) {
      try {
        const url = new URL(req.url ?? '/', 'http://kankan.invalid')
        const route = url.pathname
          .slice(API_PREFIX.length)
          .replace(/^\/+|\/+$/gu, '')
        const method = req.method ?? 'GET'

        if (route === 'health') {
          if (method !== 'GET') {
            sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use GET' } }, { allow: 'GET' })
            return
          }
          const state = store.state
          sendJson(res, 200, {
            ok: true,
            plugin: 'dsh-nx-kankan',
            version: 1,
            file: store.file,
            rev: state.rev,
            updatedAt: state.updatedAt,
            ...summary(state),
          })
          return
        }

        if (route === '' || route === 'state') {
          if (method === 'GET') {
            sendJson(res, 200, { ok: true, state: store.state })
            return
          }
          if (method === 'PUT') {
            let body
            try {
              body = await readJson(req)
            } catch (error) {
              // `readJson` already made a `BoardError`; anything else is a read failure.
              if (error instanceof BoardError) throw error
              fail('invalid-body', 'the request body could not be read')
            }
            if (body === null || typeof body !== 'object' || Array.isArray(body)) {
              fail('invalid-body', 'the request body must be an object')
            }
            if (body.state === undefined || body.state === null) {
              fail('invalid-body', 'the request body must carry a state document')
            }
            const saved = await store.save(body.state, body.baseRev)
            sendJson(res, 200, { ok: true, state: saved })
            return
          }
          sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use GET or PUT' } }, { allow: 'GET, PUT' })
          return
        }

        sendJson(res, 404, { ok: false, error: { code: 'not-found', message: 'no such route' } })
      } catch (error) {
        if (error instanceof BoardError) {
          const payload = { ok: false, error: { code: error.code, message: error.message } }
          if (error.state !== undefined) payload.state = error.state
          sendJson(res, error.status, payload)
          return
        }
        logger?.warn?.(`dsh-nx-kankan: request failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
        sendJson(res, 500, { ok: false, error: { code: 'internal', message: 'the board request failed' } })
      }
    },
  }
}
