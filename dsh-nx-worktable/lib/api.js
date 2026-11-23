/**
 * HTTP surface of the Worktable host half.
 *
 * Everything is mounted under `/_nx-worktable/api` by `index.js`; WebServer
 * admits that prefix with the `required` policy, so every handler here runs
 * only for an authenticated DSH browser peer. Mutations answer with the full
 * next state, which keeps the client's snapshot and the file on disk in step
 * without a second round-trip.
 */

import { WorktableError } from './store.js'

/** Request bodies are tiny; anything larger is a bug or an abuse attempt. */
const MAX_BODY_BYTES = 64 * 1024

/** Strip the public prefix to the API's own action path. */
const PREFIX = '/_nx-worktable/api'

/** Write one JSON response. */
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

/** Read a JSON object body with a hard size cap. */
async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new WorktableError('body-too-large', 'request body is too large', 413)
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  let parsed
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new WorktableError('invalid-json', 'request body is not valid JSON', 400)
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new WorktableError('invalid-json', 'request body must be a JSON object', 400)
  }
  return parsed
}

/** Split one action path into decoded segments, rejecting bad escapes. */
function segmentsOf(pathname) {
  const rest = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : pathname
  const trimmed = rest.replace(/^\/+|\/+$/g, '')
  if (trimmed === '') return []
  try {
    return trimmed.split('/').map(segment => decodeURIComponent(segment))
  } catch {
    throw new WorktableError('invalid-path', 'path is not valid URL encoding', 400)
  }
}

/** A 405 that names the allowed methods. */
function methodNotAllowed(allowed) {
  return new WorktableError('method-not-allowed', `use ${allowed} for this path`, 405)
}

/**
 * Build the API against one store.
 * @param {{ store: import('./store.js').WorktableStore, logger?: { warn: (message: string) => void, error?: (message: string) => void } }} options - dependencies.
 * @returns {{ handle: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void> }} the API.
 */
export function createApi({ store, logger }) {
  async function dispatch(req, res) {
    const method = req.method ?? 'GET'
    const url = new URL(req.url ?? '/', 'http://nx-worktable.invalid')
    const segments = segmentsOf(url.pathname)

    // GET /state
    if (segments.length === 1 && segments[0] === 'state') {
      if (method !== 'GET') throw methodNotAllowed('GET')
      sendJson(res, 200, { ok: true, state: store.snapshot() })
      return
    }

    // GET /health
    if (segments.length === 1 && segments[0] === 'health') {
      if (method !== 'GET') throw methodNotAllowed('GET')
      const state = store.state
      sendJson(res, 200, {
        ok: true,
        version: state.version,
        worktables: state.worktables.length,
        projects: state.projects.length,
        sessions: state.sessions.length,
      })
      return
    }

    // POST /worktables
    if (segments.length === 1 && segments[0] === 'worktables') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      sendJson(res, 200, { ok: true, state: store.createWorktable(await readJson(req)) })
      return
    }

    if (segments.length >= 2 && segments[0] === 'worktables') {
      const id = segments[1]
      if (segments.length === 2) {
        if (method === 'PATCH') {
          sendJson(res, 200, { ok: true, state: store.updateWorktable(id, await readJson(req)) })
          return
        }
        if (method === 'DELETE') {
          sendJson(res, 200, { ok: true, state: store.deleteWorktable(id) })
          return
        }
        throw methodNotAllowed('PATCH, DELETE')
      }
      if (segments.length === 3 && segments[2] === 'select') {
        if (method !== 'POST') throw methodNotAllowed('POST')
        sendJson(res, 200, { ok: true, state: store.selectWorktable(id) })
        return
      }
      if (segments.length === 3 && segments[2] === 'projects') {
        if (method !== 'POST') throw methodNotAllowed('POST')
        sendJson(res, 200, { ok: true, state: store.createProject(id, await readJson(req)) })
        return
      }
      throw new WorktableError('not-found', 'unknown worktable action', 404)
    }

    // PATCH|DELETE /projects/:id
    if (segments.length === 2 && segments[0] === 'projects') {
      if (method === 'PATCH') {
        sendJson(res, 200, { ok: true, state: store.updateProject(segments[1], await readJson(req)) })
        return
      }
      if (method === 'DELETE') {
        sendJson(res, 200, { ok: true, state: store.deleteProject(segments[1]) })
        return
      }
      throw methodNotAllowed('PATCH, DELETE')
    }

    // POST /sessions/(bind|unbind|touch)
    if (segments.length === 2 && segments[0] === 'sessions') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      const body = await readJson(req)
      if (segments[1] === 'bind') {
        sendJson(res, 200, { ok: true, state: store.bindSession(body) })
        return
      }
      if (segments[1] === 'unbind') {
        if (typeof body.sessionId !== 'string') throw new WorktableError('invalid-field', 'sessionId is required', 400)
        sendJson(res, 200, { ok: true, state: store.unbindSession(body.sessionId) })
        return
      }
      if (segments[1] === 'touch') {
        if (typeof body.sessionId !== 'string') throw new WorktableError('invalid-field', 'sessionId is required', 400)
        sendJson(res, 200, { ok: true, state: store.touchSession(body.sessionId) })
        return
      }
      throw new WorktableError('not-found', 'unknown session action', 404)
    }

    throw new WorktableError('not-found', 'unknown worktable API path', 404)
  }

  return {
    async handle(req, res) {
      try {
        await dispatch(req, res)
      } catch (error) {
        const known = error instanceof WorktableError
        const status = known ? error.status : 500
        if (!known) logger?.error?.(`nx-worktable: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
        if (!res.headersSent) {
          sendJson(res, status, {
            ok: false,
            error: {
              code: known ? error.code : 'internal',
              message: known ? error.message : 'the worktable request failed',
            },
          })
        }
      }
    },
  }
}
