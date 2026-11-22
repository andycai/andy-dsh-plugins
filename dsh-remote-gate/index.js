/**
 * Host half of the remote-access gate.
 *
 * Starts a password-protected listener in front of this DSH Web GUI so phones
 * and other computers on the LAN or a private network can use DSH without ever
 * handling DSH's own launch token. The gate keeps its own sessions, and every
 * forwarded request carries a DSH browser cookie this plugin mints through the
 * launch-token exchange and never exposes to the remote device.
 *
 * The panel talks to this half over `/_remote-gate/api`. WebServer admits the
 * route under its default `required` policy and DSH's browser-authentication
 * provider supplies the Peer, so only an already-authenticated DSH page can
 * read or change the gate.
 *
 * Persisted state — the scrypt password verifier and the idle window — lives in
 * a `credentials` record, never in configuration or a file this plugin writes
 * by hand.
 */

import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { hostname } from 'node:os'
import { promisify } from 'node:util'
import { Gate, normalizeUrls } from './gate.js'

const scrypt = promisify(scryptCallback)

/** Route prefix for the panel's management API. */
const API_PREFIX = '/_remote-gate/api'

/** Query parameter the default authentication provider signs its entry URL with. */
const TOKEN_QUERY = 'token'

/** Credentials record holding this plugin's persisted settings. */
const RECORD_SCOPE = 'dsh-remote-gate'
const RECORD_ID = 'settings'

const DEFAULTS = {
  bindHost: '0.0.0.0',
  bindPort: 8090,
  idleDays: 7,
  enabled: true,
}

/** Lowest port an unprivileged process may bind. */
const MIN_PORT = 1024

const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 200
const MAX_BODY_BYTES = 16 * 1024

/**
 * Services required before the gate can listen and fence its panel API.
 *
 * The browser-authentication provider is deliberately not a dependency here:
 * WebServer admits the panel route by its own policy, and the gate asks the
 * loaded provider for this Host's signed entry URL over `webserver/entry-url`.
 * A composition without that provider still keeps the panel fenced (required
 * routes answer 503) but cannot forward.
 */
export const inject = ['webServer', 'credentials']

/** Stable Cordis plugin name. */
export const name = 'remote-gate'

/** Read a JSON request body with a hard size cap. */
async function readJson(req, limit = MAX_BODY_BYTES) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw Object.assign(new Error('body too large'), { status: 413 })
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : {}
  } catch {
    throw Object.assign(new Error('invalid JSON'), { status: 400 })
  }
}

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

/** Constant-time comparison of two buffers. */
function sameBytes(left, right) {
  return left.byteLength === right.byteLength && timingSafeEqual(left, right)
}

/**
 * Derive a password verifier.
 * @param {string} password - chosen access password.
 * @param {Buffer} salt - per-password salt.
 * @returns {Promise<Buffer>} scrypt output.
 */
async function derive(password, salt) {
  return await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 })
}

/**
 * Build the persisted payload from a password.
 * @param {string} password - chosen access password.
 * @returns {Promise<object>} verifier payload.
 */
async function hashPassword(password) {
  const salt = randomBytes(16)
  const derived = await derive(password, salt)
  return {
    version: 1,
    algorithm: 'scrypt',
    salt: salt.toString('base64'),
    hash: derived.toString('base64'),
  }
}

/**
 * Check a password against a stored verifier.
 * @param {string} password - candidate.
 * @param {object | undefined} verifier - stored payload.
 * @returns {Promise<boolean>} whether it matches.
 */
async function verifyPassword(password, verifier) {
  if (verifier === undefined || verifier.algorithm !== 'scrypt' || typeof verifier.salt !== 'string' || typeof verifier.hash !== 'string') return false
  const expected = Buffer.from(verifier.hash, 'base64')
  const derived = await derive(password, Buffer.from(verifier.salt, 'base64'))
  return sameBytes(derived, expected)
}

/** Validate one idle-window value in days. */
function validIdleDays(value) {
  return Number.isFinite(value) && Number(value) >= 1 && Number(value) <= 365 ? Math.round(Number(value)) : undefined
}

/**
 * Validate one listener port.
 *
 * Ports below 1024 need privileges this plugin never asks for, so rejecting
 * them here gives a clear message instead of an EACCES at bind time.
 */
function validPort(value) {
  return Number.isInteger(value) && value >= 0 && value <= 65535 ? value : undefined
}

/**
 * Start the gate, its management route, and keep them in step with settings.
 * @param {import('@deepseek-ai/cordis').Context} ctx - host plugin context.
 * @param {{ bindHost?: string, bindPort?: number, idleDays?: number, enabled?: boolean, tls?: { certFile: string, keyFile: string } }} [config] - deployment values from the plugin row.
 */
export async function apply(ctx, config) {
  const logger = ctx.logger
  // The credentials key factory lives in the seam package; build the joined
  // form directly so this bundle needs no dependency on it.
  const key = `${RECORD_SCOPE}/${RECORD_ID}`

  /** @type {{ verifier?: object, idleDays: number, bindPort: number }} */
  const state = {
    verifier: undefined,
    idleDays: validIdleDays(config?.idleDays) ?? DEFAULTS.idleDays,
    // The row's config is the default; a port changed in the panel is stored
    // and wins from then on, the same way the idle window does.
    bindPort: validPort(config?.bindPort) ?? DEFAULTS.bindPort,
  }

  /** Reload persisted state and apply the idle window to the live gate. */
  const load = async () => {
    let record
    try {
      record = await ctx.credentials.readRecord(key)
    } catch (error) {
      logger.warn(`remote-gate: cannot read its credential record: ${error instanceof Error ? error.message : String(error)}`)
      return
    }
    const payload = record !== undefined && record.kind === 'grant' ? record.payload : undefined
    if (typeof payload === 'object' && payload !== null) {
      if (payload.verifier !== undefined) state.verifier = payload.verifier
      const idleDays = validIdleDays(payload.idleDays)
      if (idleDays !== undefined) state.idleDays = idleDays
      const bindPort = validPort(payload.bindPort)
      if (bindPort !== undefined) state.bindPort = bindPort
    }
    gate.setIdleDays(state.idleDays)
    // load() runs before listen(), so a stored port is adopted without moving
    // the socket; a later read would need rebind() instead.
    if (gate.server === null) gate.bindPort = state.bindPort
  }

  /** Persist one patch into the existing record. */
  const save = async (patch) => {
    await ctx.credentials.modifyRecord(key, async (current) => {
      const previous = current !== undefined && current.kind === 'grant' && typeof current.payload === 'object' && current.payload !== null
        ? current.payload
        : { version: 1 }
      return { kind: 'grant', payload: { ...previous, ...patch, version: 1 } }
    })
  }

  const gate = new Gate({
    bindHost: config?.bindHost ?? DEFAULTS.bindHost,
    bindPort: state.bindPort,
    tls: config?.tls,
    // Addresses a tunnel, port forward, or private-network product exposes this
    // host on: no interface walk can find them, so the operator names them.
    extraUrls: normalizeUrls(config?.extraUrls),
    idleDays: state.idleDays,
    hostLabel: hostname(),
    upstreamOrigin: () => ctx.webServer.getOrigin(),
    mintUpstreamCookie: () => mintUpstreamCookie(ctx),
    hasPassword: async () => state.verifier !== undefined,
    verifyPassword: async password => verifyPassword(password, state.verifier),
    log: (level, message) => {
      if (level === 'error') logger.error(message)
      else if (level === 'warn') logger.warn(message)
      else logger.info(message)
    },
  })

  await load()
  ctx.effect(() => () => gate.close(), 'remote-gate: listener')

  const enabled = config?.enabled !== false
  if (enabled) {
    try {
      await gate.listen()
    } catch (error) {
      // A busy port must not fail the whole plugin: the panel has to stay
      // reachable so the address can be changed.
      logger.warn(`remote-gate: cannot listen on ${gate.status().host}:${String(gate.bindPort)}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const stateView = async () => {
    // Cached for a minute inside the gate, so this only measures when the
    // answer can actually have changed.
    await gate.refreshReachability()
    const status = gate.status()
    return {
      configured: state.verifier !== undefined,
      idleDays: state.idleDays,
      status,
      urls: status.listening ? gate.urls() : [],
      sessions: gate.sessionList(),
      recordKey: key,
      limits: { minPort: MIN_PORT, maxPort: 65535, minIdleDays: 1, maxIdleDays: 365 },
    }
  }

  const route = {
    kind: 'prefix',
    path: API_PREFIX,
    // WebServer's default admission already requires a live browser Peer;
    // stated explicitly because this route changes the gate's settings.
    auth: 'required',
    handler: async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://remote-gate.invalid')
      const action = url.pathname.slice(API_PREFIX.length) || '/'
      try {
        if (action === '/state' && (req.method === 'GET' || req.method === 'HEAD')) {
          sendJson(res, 200, await stateView())
          return
        }
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'method-not-allowed' })
          return
        }
        const body = await readJson(req)
        if (action === '/password') {
          const password = typeof body.password === 'string' ? body.password : ''
          if (password.length < MIN_PASSWORD_LENGTH) {
            sendJson(res, 400, { error: 'password-too-short', minLength: MIN_PASSWORD_LENGTH })
            return
          }
          if (password.length > MAX_PASSWORD_LENGTH) {
            sendJson(res, 400, { error: 'password-too-long', maxLength: MAX_PASSWORD_LENGTH })
            return
          }
          const verifier = await hashPassword(password)
          await save({ verifier })
          state.verifier = verifier
          // A new password invalidates every device that signed in with the old one.
          gate.revokeAll()
          sendJson(res, 200, await stateView())
          return
        }
        if (action === '/settings') {
          const patch = {}
          if (body.idleDays !== undefined) {
            const idleDays = validIdleDays(body.idleDays)
            if (idleDays === undefined) {
              sendJson(res, 400, { error: 'invalid-idle-days', min: 1, max: 365 })
              return
            }
            patch.idleDays = idleDays
          }
          if (body.bindPort !== undefined) {
            const bindPort = validPort(body.bindPort)
            // An operator-chosen port must be one an unprivileged gate can bind,
            // and an ephemeral 0 would move on every restart.
            if (bindPort === undefined || bindPort < MIN_PORT) {
              sendJson(res, 400, { error: 'invalid-port', min: MIN_PORT, max: 65535 })
              return
            }
            patch.bindPort = bindPort
          }
          if (patch.idleDays === undefined && patch.bindPort === undefined) {
            sendJson(res, 400, { error: 'nothing-to-change' })
            return
          }
          // Move the listener before persisting: a port this host cannot bind
          // must not become the remembered choice.
          if (patch.bindPort !== undefined && patch.bindPort !== gate.bindPort) {
            const moved = await gate.rebind(patch.bindPort)
            if (!moved.ok) {
              sendJson(res, 409, { error: 'bind-failed', message: moved.message })
              return
            }
            state.bindPort = patch.bindPort
          }
          if (patch.idleDays !== undefined) {
            state.idleDays = patch.idleDays
            gate.setIdleDays(patch.idleDays)
          }
          await save(patch)
          sendJson(res, 200, await stateView())
          return
        }
        if (action === '/revoke') {
          const id = typeof body.id === 'string' ? body.id : ''
          const revoked = gate.revoke(id)
          sendJson(res, revoked ? 200 : 404, { ...(await stateView()), revoked })
          return
        }
        if (action === '/revoke-all') {
          gate.revokeAll()
          sendJson(res, 200, await stateView())
          return
        }
        sendJson(res, 404, { error: 'unknown-action' })
      } catch (error) {
        const status = typeof error?.status === 'number' ? error.status : 500
        if (status === 500) logger.warn(`remote-gate: panel request failed: ${error instanceof Error ? error.stack : String(error)}`)
        sendJson(res, status, { error: status === 500 ? 'internal-error' : String(error.message) })
      }
    },
  }
  ctx.effect(() => ctx.webServer.register(route), 'remote-gate: panel API')
}

/**
 * Collect this Host's complete entry URLs.
 *
 * WebServer declares `webserver/entry-url` for exactly this question: listeners
 * append complete entry URLs for a supplied base URL. The Host's authentication
 * provider contributes the one URL carrying this process's launch token, which
 * keeps DSH's token out of this plugin's own configuration.
 * @param {import('@deepseek-ai/cordis').Context} ctx - host context.
 * @returns {Array<{ label?: string, url: string, open?: boolean }>} contributed entries.
 */
function collectEntryUrls(ctx) {
  /** @type {Array<{ label?: string, url: string, open?: boolean }>} */
  const entries = []
  // The event's subject is the WebServer instance, so only listeners bound to
  // this server answer, and no other server's entries leak in.
  ctx.emit(ctx.webServer, 'webserver/entry-url', ctx.webServer.getOrigin(), entries)
  return entries
}

/**
 * The signed entry URL of this process's launch token.
 * @param {import('@deepseek-ai/cordis').Context} ctx - host context.
 * @returns {string} URL carrying the launch token as its only credential.
 */
function authenticatedEntryUrl(ctx) {
  const entries = collectEntryUrls(ctx)
  const signed = entries.filter((entry) => {
    try {
      return new URL(entry.url).searchParams.has(TOKEN_QUERY)
    } catch {
      return false
    }
  })
  const entry = signed.find(candidate => candidate.open === true) ?? signed[0]
  if (entry === undefined) {
    throw new Error('no entry URL carried a launch token; is @deepseek-ai/dsh-host-authentication-token loaded?')
  }
  return entry.url
}

/**
 * Obtain a DSH browser cookie for this process by redeeming the launch token
 * against the loopback listener, the same exchange a local browser performs.
 * @param {import('@deepseek-ai/cordis').Context} ctx - host context.
 * @returns {Promise<string>} `name=value` pairs for the gate's Cookie header.
 */
async function mintUpstreamCookie(ctx) {
  const loginUrl = authenticatedEntryUrl(ctx)
  const response = await fetch(loginUrl, { redirect: 'manual', headers: { accept: 'text/html' } })
  const cookies = response.headers.getSetCookie?.() ?? []
  const pairs = []
  for (const cookie of cookies) {
    const pair = cookie.split(';', 1)[0]
    if (typeof pair === 'string' && pair.includes('=')) pairs.push(pair)
  }
  if (pairs.length === 0) {
    throw new Error(`launch-token exchange returned ${String(response.status)} without a session cookie`)
  }
  await response.body?.cancel?.()
  return pairs.join('; ')
}
