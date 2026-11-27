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
import { isAbsolute } from 'node:path'
import { installSpec, validateCatalog } from './catalog.js'
import { emptyCatalog } from './usercatalog.js'

/** Request bodies are tiny; anything larger is a bug or an abuse attempt. */
const MAX_BODY_BYTES = 64 * 1024

/** Prefix the Host mounted this API under. */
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

/** Require one string field. */
function requiredString(body, field) {
  const value = body[field]
  if (typeof value !== 'string' || value === '') throw new WorktableError('invalid-field', `${field} is required`)
  return value
}

/**
 * Build the API against one store.
 * @param {{ store: import('./store.js').WorktableStore, logger?: { warn: (message: string) => void, error?: (message: string) => void } }} options - dependencies.
 * @returns {{ handle: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void> }} the API.
 */
export function createApi({ store, logger, bundles, market, authoring, diagnostics, userCatalog, manager, devloop }) {
  const ok = (res, state) => sendJson(res, 200, { ok: true, state })

  async function dispatch(req, res) {
    const method = req.method ?? 'GET'
    const url = new URL(req.url ?? '/', 'http://nx-worktable.invalid')
    const segments = segmentsOf(url.pathname)

    if (segments.length === 1 && segments[0] === 'state') {
      if (method !== 'GET') throw methodNotAllowed('GET')
      ok(res, store.snapshot())
      return
    }

    if (segments.length === 1 && segments[0] === 'health') {
      if (method !== 'GET') throw methodNotAllowed('GET')
      const state = store.state
      sendJson(res, 200, {
        ok: true,
        version: state.version,
        added: state.added.length,
        boundSessions: Object.keys(state.sessionBindings).length,
        active: state.active,
      })
      return
    }

    // GET /diagnostics — everything the page would otherwise have to guess.
    //
    // "It does not work" is almost never one fact: it is the manager missing, or
    // HMR missing, or a bundle whose client half never loaded, or a state file
    // in a directory nobody expected. This route answers all of them at once so
    // the fix can be named instead of guessed.
    if (segments.length === 1 && segments[0] === 'diagnostics') {
      if (method !== 'GET') throw methodNotAllowed('GET')
      if (diagnostics === undefined) throw new WorktableError('no-diagnostics', 'this build has no diagnostics surface', 503)
      sendJson(res, 200, { ok: true, diagnostics: await diagnostics() })
      return
    }

    // GET /bundles — what the profile actually installed, so the page can tell
    // "this package is here but its workbench never registered" from "not
    // installed at all". Absent a plugin manager the answer says so instead of
    // failing.
    if (segments.length === 1 && segments[0] === 'bundles') {
      if (method !== 'GET') throw methodNotAllowed('GET')
      const facts = bundles === undefined ? { available: false, bundles: [] } : await bundles()
      sendJson(res, 200, { ok: true, ...facts })
      return
    }

    // GET /catalog — the workbenches this bundle ships, with install facts.
    if (segments.length === 1 && segments[0] === 'catalog') {
      if (method !== 'GET') throw methodNotAllowed('GET')
      if (market === undefined) throw new WorktableError('no-market', 'this build has no catalog', 503)
      sendJson(res, 200, { ok: true, catalog: await market.list() })
      return
    }

    // GET /freshness?name=… — has this workbench's build changed on disk?
    //
    // The page asks this only while the workbench is on screen. Answering it is
    // a stat of three files, so a poll is cheap and a watcher is unnecessary.
    if (segments.length === 1 && segments[0] === 'freshness') {
      if (method !== 'GET') throw methodNotAllowed('GET')
      if (devloop === undefined) throw new WorktableError('no-devloop', 'this build has no development surface', 503)
      const name = new URL(req.url ?? '/', 'http://nx-worktable.invalid').searchParams.get('name') ?? ''
      sendJson(res, 200, { ok: true, result: await devloop.freshness(name) })
      return
    }

    // POST /reload { name } — dispose and re-evaluate one bundle from disk.
    if (segments.length === 1 && segments[0] === 'reload') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      if (devloop === undefined) throw new WorktableError('no-devloop', 'this build has no development surface', 503)
      const body = await readJson(req)
      sendJson(res, 200, { ok: true, result: await devloop.reload(requiredString(body, 'name')) })
      return
    }

    // POST /catalog/inspect { spec } — what would this spec install?
    //
    // Adding a source runs code, so the market asks first: the Host's own
    // inspection resolves the spec, and the answer names the package, its
    // version, and whether it is even a bundle.
    if (segments.length === 2 && segments[0] === 'catalog' && segments[1] === 'inspect') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      const body = await readJson(req)
      const spec = requiredString(body, 'spec').trim()
      const pluginManager = typeof manager === 'function' ? manager() : undefined
      if (pluginManager === undefined || typeof pluginManager.inspect !== 'function') {
        throw new WorktableError('no-manager', 'this profile provides no plugin manager', 503)
      }
      sendJson(res, 200, { ok: true, result: await pluginManager.inspect(spec) })
      return
    }

    // POST /catalog/entries { source: {type, ...}, title?, description? }
    //
    // The user's own catalog. The entry is not trusted because the browser
    // named it: the Host inspects the spec, takes the real package name and
    // version from that answer, and refuses anything that is not a bundle.
    if (segments.length === 2 && segments[0] === 'catalog' && segments[1] === 'entries') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      if (userCatalog === undefined) throw new WorktableError('no-catalog', 'this build has no user catalog', 503)
      const body = await readJson(req)
      const raw = body.source
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new WorktableError('invalid-field', 'source is required')
      }
      // A shipped catalog may resolve a relative path against itself; a path
      // typed into a browser has no such base, so it must be absolute here.
      if (raw.type === 'local' && !(typeof raw.path === 'string' && isAbsolute(raw.path.trim()))) {
        throw new WorktableError('invalid-field', 'a local source needs an absolute path')
      }
      // Build the entry the catalog would hold, then let the catalog validate
      // it. One validator, so a source added at runtime obeys the same rules as
      // one shipped in a file.
      const provisional = {
        name: typeof raw.name === 'string' ? raw.name : 'pending',
        title: { en: 'pending', zh: 'pending' },
        description: { en: 'pending', zh: 'pending' },
        source: raw,
      }
      const draft = validateCatalog({ ...emptyCatalog(), plugins: [provisional] }).plugins[0]
      const spec = installSpec(draft, { baseDir: process.cwd() })
      const pluginManager = typeof manager === 'function' ? manager() : undefined
      if (pluginManager === undefined || typeof pluginManager.inspect !== 'function') {
        throw new WorktableError('no-manager', 'this profile provides no plugin manager', 503)
      }
      const inspection = await pluginManager.inspect(spec)
      if (inspection.status !== 'accepted') {
        throw new WorktableError('refused-source', String(inspection.reason ?? 'the source was refused'), 409)
      }
      if (inspection.bundle !== true) {
        throw new WorktableError('not-a-bundle', 'that package does not declare a bundle patch, so it cannot host a workbench', 409)
      }
      const name = typeof inspection.name === 'string' && inspection.name !== '' ? inspection.name : draft.name
      if (name === 'pending') throw new WorktableError('refused-source', 'the package name could not be read', 409)
      const text = (value, fallback) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback)
      const entry = validateCatalog({
        ...emptyCatalog(),
        plugins: [{
          name,
          title: {
            en: text(body.title?.en, name),
            zh: text(body.title?.zh, text(body.title?.en, name)),
          },
          description: {
            en: text(body.description?.en, text(inspection.description, name)),
            zh: text(body.description?.zh, text(inspection.description, name)),
          },
          ...(typeof body.category === 'string' && body.category !== '' ? { category: body.category } : {}),
          ...(typeof inspection.version === 'string' ? { version: inspection.version } : {}),
          source: raw,
        }],
      }).plugins[0]
      const next = await userCatalog.add(entry)
      // Same envelope as every other action route: the page reads `result`.
      sendJson(res, 200, { ok: true, result: { entry, catalog: next } })
      return
    }

    // DELETE /catalog/entries/:name — forget one entry the user added.
    if (segments.length === 3 && segments[0] === 'catalog' && segments[1] === 'entries' && method === 'DELETE') {
      if (userCatalog === undefined) throw new WorktableError('no-catalog', 'this build has no user catalog', 503)
      const next = await userCatalog.remove(segments[2])
      sendJson(res, 200, { ok: true, result: { catalog: next } })
      return
    }

    // POST /market/install { name, approvedBuilds? } — install one catalog entry.
    // The body names an entry, never a spec: the browser cannot ask for an
    // arbitrary package to be installed.
    if (segments.length === 2 && segments[0] === 'market' && segments[1] === 'install') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      if (market === undefined) throw new WorktableError('no-market', 'this build has no catalog', 503)
      const body = await readJson(req)
      const name = requiredString(body, 'name')
      const approved = Array.isArray(body.approvedBuilds)
        ? body.approvedBuilds.filter(entry => typeof entry === 'string')
        : undefined
      sendJson(res, 200, { ok: true, result: await market.install(name, { approvedBuilds: approved }) })
      return
    }

    // POST /market/remove { name }
    if (segments.length === 2 && segments[0] === 'market' && segments[1] === 'remove') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      if (market === undefined) throw new WorktableError('no-market', 'this build has no catalog', 503)
      const body = await readJson(req)
      sendJson(res, 200, { ok: true, result: await market.remove(requiredString(body, 'name')) })
      return
    }

    // GET /docs/:name — the authoring guide, served from this bundle so it
    // matches the installed version and survives without a network.
    if (segments.length === 2 && segments[0] === 'docs') {
      if (method !== 'GET') throw methodNotAllowed('GET')
      if (authoring === undefined) throw new WorktableError('no-authoring', 'this build has no authoring surface', 503)
      const document = await authoring.document(segments[1])
      if (document === undefined) throw new WorktableError('not-found', 'unknown document', 404)
      const body = Buffer.from(document.body, 'utf8')
      res.writeHead(200, {
        'content-type': document.type,
        'cache-control': 'no-cache',
        'content-length': String(body.byteLength),
        'x-content-type-options': 'nosniff',
      })
      res.end(body)
      return
    }

    // POST /author/create { targetDir, name, title, panelTitle?, description? }
    // Creates a workbench package; the directory comes from the Host's picker.
    if (segments.length === 2 && segments[0] === 'author' && segments[1] === 'create') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      if (authoring === undefined) throw new WorktableError('no-authoring', 'this build has no authoring surface', 503)
      sendJson(res, 200, { ok: true, result: await authoring.create(await readJson(req)) })
      return
    }

    // POST /author/check { dir, knownWorkbenchIds? } — inspect a package without
    // installing it. Read-only: the doctor writes nothing.
    if (segments.length === 2 && segments[0] === 'author' && segments[1] === 'check') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      if (authoring === undefined) throw new WorktableError('no-authoring', 'this build has no authoring surface', 503)
      const body = await readJson(req)
      const known = Array.isArray(body.knownWorkbenchIds)
        ? body.knownWorkbenchIds.filter(entry => typeof entry === 'string')
        : []
      sendJson(res, 200, {
        ok: true,
        result: await authoring.check(requiredString(body, 'dir'), { knownWorkbenchIds: known }),
      })
      return
    }

    // POST /author/install { dir, approvedBuilds? } — install a package the user
    // chose, through the same manager path a published install uses.
    if (segments.length === 2 && segments[0] === 'author' && segments[1] === 'install') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      if (authoring === undefined) throw new WorktableError('no-authoring', 'this build has no authoring surface', 503)
      const body = await readJson(req)
      const approved = Array.isArray(body.approvedBuilds)
        ? body.approvedBuilds.filter(entry => typeof entry === 'string')
        : undefined
      sendJson(res, 200, {
        ok: true,
        result: await authoring.install(requiredString(body, 'dir'), { approvedBuilds: approved }),
      })
      return
    }

    // POST /workbenches/:id  { pinned?, favorite? }  -> add (and activate)
    if (segments.length === 2 && segments[0] === 'workbenches') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      const body = await readJson(req)
      ok(res, store.addWorkbench(segments[1], body))
      return
    }

    // POST /workbenches/:id/(remove|pin|favorite|activate|recent|note|workspaces|folder)
    if (segments.length === 3 && segments[0] === 'workbenches') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      const id = segments[1]
      const action = segments[2]
      const body = await readJson(req)
      if (action === 'remove') {
        ok(res, store.removeWorkbench(id))
        return
      }
      if (action === 'pin') {
        ok(res, store.setPinned(id, body.pinned === true))
        return
      }
      if (action === 'favorite') {
        ok(res, store.setFavorite(id, body.favorite === true))
        return
      }
      if (action === 'activate') {
        ok(res, store.activate(id))
        return
      }
      if (action === 'recent') {
        ok(res, store.setRecentSession(id, requiredString(body, 'sessionId')))
        return
      }
      if (action === 'note') {
        ok(res, store.setNote(id, typeof body.note === 'string' ? body.note : ''))
        return
      }
      if (action === 'workspaces') {
        ok(res, store.setWorkspaceHidden(id, requiredString(body, 'workspaceId'), body.hidden === true))
        return
      }
      // The project folder is a path, so "clear it" is its own request instead
      // of an empty string the Host would have to distinguish from a typo.
      if (action === 'folder') {
        ok(res, store.setFolder(id, body.clear === true ? null : requiredString(body, 'folder')))
        return
      }
      throw new WorktableError('not-found', 'unknown workbench action', 404)
    }

    // POST /active  {} -> no active workbench
    if (segments.length === 1 && segments[0] === 'active') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      ok(res, store.activate(null))
      return
    }

    // POST /sessions/bind { sessionId, workbenchId }  -> one-time claim
    if (segments.length === 2 && segments[0] === 'sessions' && segments[1] === 'bind') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      const body = await readJson(req)
      ok(res, store.bindSession(requiredString(body, 'sessionId'), requiredString(body, 'workbenchId')))
      return
    }

    // POST /sessions/:id/ack { identity | clear: true } — what the user has seen.
    //
    // The identity is opaque: the browser computes it from the state it
    // observed and the Host only stores it. Nothing about the question, the
    // answer or the conversation is accepted here, which is what keeps this
    // route from becoming a second copy of a conversation.
    if (segments.length === 3 && segments[0] === 'sessions' && segments[2] === 'ack') {
      if (method !== 'POST') throw methodNotAllowed('POST')
      const body = await readJson(req)
      ok(res, store.setAck(segments[1], body.clear === true ? null : requiredString(body, 'identity')))
      return
    }

    throw new WorktableError('not-found', 'unknown worktable API path', 404)
  }

  return {
    async handle(req, res) {
      try {
        await dispatch(req, res)
      } catch (error) {
        // Refusals travel as their own error classes: the catalog, the market,
        // the scaffold and the doctor each carry a `code` and, where it matters,
        // a `status`. Recognising only WorktableError would flatten every one of
        // them into an opaque 500 and hide the reason the browser needs.
        const typed = error !== null && typeof error === 'object'
          && typeof error.code === 'string' && error.code !== ''
        const known = error instanceof WorktableError || typed
        const status = error instanceof WorktableError
          ? error.status
          : Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599
            ? error.status
            : 500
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
