/**
 * Password gate and reverse proxy in front of the DSH web GUI.
 *
 * A device on the LAN or a private network (Tailscale, WireGuard, ZeroTier…)
 * opens the gate's address instead of DSH's own listener. The gate serves a
 * sign-in page, mints a signed same-site cookie, and only then forwards the
 * request to DSH's loopback listener. Each forwarded request carries the
 * process's own DSH browser credential, which this module obtains from DSH's
 * launch-token exchange; the remote device never sees that credential.
 *
 * Sessions are server-side records with a sliding idle window: any request
 * counts as activity, and a device that has not been seen for `idleDays` must
 * sign in again. Nothing here reads DSH internals, so the module is plain
 * node:http and can be unit-tested against any upstream.
 */

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer as createHttpServer, request as httpRequest } from 'node:http'
import { createServer as createHttpsServer, request as httpsRequest } from 'node:https'
import { networkInterfaces } from 'node:os'

const DAY_MS = 24 * 60 * 60 * 1000
const COOKIE_NAME = 'dsh_gate'
const GATE_BASE = '/_gate'
const LOGIN_PATH = `${GATE_BASE}/login`
const LOGOUT_PATH = `${GATE_BASE}/logout`
const HEALTH_PATH = `${GATE_BASE}/health`
const MAX_FORM_BYTES = 8 * 1024
const MAX_ATTEMPTS = 8
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000
const TOUCH_INTERVAL_MS = 15 * 1000
const UPSTREAM_COOKIE_TTL_MS = 6 * 60 * 60 * 1000
const MAX_SESSIONS = 200
// Generous: the probe runs on this process's own event loop, which a busy turn
// can starve for longer than a loopback round trip takes.
const PROBE_TIMEOUT_MS = 1500
const PROBE_TTL_MS = 60 * 1000

/** Headers a proxy must not forward verbatim. */
const HOP_BY_HOP = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade',
])

const STATUS_TEXT = {
  400: 'Bad Request',
  401: 'Unauthorized',
  404: 'Not Found',
  405: 'Method Not Allowed',
  413: 'Payload Too Large',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
}

/** Copy shown on the standalone sign-in page. */
const COPY = {
  zh: {
    htmlLang: 'zh-Hans',
    title: '远程访问验证',
    subtitle: '此设备需要验证后才能访问 DSH，请输入访问密码。',
    label: '访问密码',
    placeholder: '输入访问密码',
    submit: '验证并进入',
    invalid: '密码不正确，请重试。',
    locked: '尝试次数过多，请 {minutes} 分钟后再试。',
    setup: '还没有设置访问密码。请先在 DSH 本机的“远程访问”面板里设置密码。',
    footerIdle: '验证后 {days} 天内在此设备上无需再次验证；连续 {days} 天未访问时需重新验证。',
    footerNote: '密码与登录记录只保存在这台电脑上。',
    server: 'DSH · {host}',
  },
  en: {
    htmlLang: 'en',
    title: 'Remote access verification',
    subtitle: 'This device must verify before it can open DSH. Enter the access password.',
    label: 'Access password',
    placeholder: 'Enter the access password',
    submit: 'Verify and continue',
    invalid: 'That password is not correct. Try again.',
    locked: 'Too many attempts. Try again in {minutes} minute(s).',
    setup: 'No access password is set yet. Set one from the Remote access panel on the DSH host.',
    footerIdle: 'This device stays verified for {days} days without another sign-in; {days} idle days require verification again.',
    footerNote: 'The password and sign-in records stay on this computer.',
    server: 'DSH · {host}',
  },
}

const MARK = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 2.8 19 5.8v5.1c0 4.5-3 8.5-7 9.8-4-1.3-7-5.3-7-9.8V5.8l7-3Z"/>
  <circle cx="12" cy="9.7" r="1.5"/>
  <path d="M12 11.2v2.6"/>
</svg>`

/**
 * Addresses a bind literal advertises.
 *
 * The two wildcards do not bind the same sockets: `0.0.0.0` binds IPv4 only,
 * while `::` takes Node's dual-stack wildcard and serves both families. An
 * advertised address that the socket does not serve is worse than no address at
 * all, so the family follow the bind. Link-local IPv6 is never advertised: it
 * carries an interface zone no remote device can name.
 * @param {string} host - configured bind address.
 * @returns {string[]} URL hosts, IPv6 bracketed.
 */
export function bindAddresses(host) {
  if (host !== '0.0.0.0' && host !== '::') {
    return [host.includes(':') && !host.startsWith('[') ? `[${host}]` : host]
  }
  const dualStack = host === '::'
  const addresses = dualStack ? ['127.0.0.1', '::1'] : ['127.0.0.1']
  for (const list of Object.values(networkInterfaces())) {
    for (const info of list ?? []) {
      if (info.internal === true) continue
      if (info.family === 'IPv4') addresses.push(info.address)
      else if (dualStack && info.family === 'IPv6' && !info.address.toLowerCase().startsWith('fe80')) addresses.push(`[${info.address}]`)
    }
  }
  return [...new Set(addresses)]
}

/**
 * Keep only well-formed http(s) base URLs, normalized to a trailing slash.
 *
 * A tunnelling or port-forwarding product can expose this host under an address
 * no local interface carries, so no interface walk can discover it. Those
 * addresses are configuration, and a bad one must not be advertised.
 * @param {unknown} value - candidate list, or a single string.
 * @returns {string[]} usable base URLs, deduplicated.
 */
export function normalizeUrls(value) {
  if (value === undefined || value === null) return []
  const list = typeof value === 'string' ? [value] : Array.isArray(value) ? value : []
  const urls = []
  for (const item of list) {
    if (typeof item !== 'string') continue
    const text = item.trim()
    if (text === '') continue
    let url
    try { url = new URL(text) } catch { continue }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue
    // A query or fragment cannot be a base URL; the origin plus path is the base.
    url.search = ''
    url.hash = ''
    if (!url.pathname.endsWith('/')) url.pathname = `${url.pathname}/`
    urls.push(url.href)
  }
  return [...new Set(urls)]
}

/**
 * Apply the listener port to an address that does not name one.
 *
 * A configured tunnel address without a port means "whatever port the gate is
 * listening on", so it keeps working after the operator moves the gate instead
 * of silently pointing at the old port.
 * @param {string} url - configured base URL.
 * @param {number} port - port the gate currently listens on.
 * @returns {string} the base URL with that port.
 */
export function withPort(url, port) {
  const parsed = new URL(url)
  if (parsed.port !== '') return parsed.href
  parsed.port = String(port)
  return parsed.href
}

/**
 * Whether an advertised URL names this host's own loopback interface.
 * @param {string} url - candidate base URL.
 * @returns {boolean} true for `127.0.0.0/8` and `::1`.
 */
export function isLoopbackUrl(url) {
  try {
    const host = new URL(url).hostname
    if (host === '[::1]' || host === '::1') return true
    return /^127\./u.test(host)
  } catch {
    return false
  }
}

/**
 * Order advertised addresses by probe outcome, answered first.
 *
 * Nothing is dropped: a host packet filter can refuse this process's own probe
 * while a remote device still reaches it, and an address nobody tried is not
 * evidence of anything. The panel marks the unanswered ones instead.
 * @param {string[]} candidates - advertised base URLs.
 * @param {Array<{ url: string, reachable: boolean }> | undefined} measured - probe results.
 * @returns {string[]} every candidate, answered ones first.
 */
export function orderByReachability(candidates, measured) {
  if (measured === undefined) return candidates
  const answered = new Set(measured.filter(entry => entry.reachable).map(entry => entry.url))
  return [
    ...candidates.filter(url => answered.has(url)),
    ...candidates.filter(url => !answered.has(url)),
  ]
}

/**
 * Escape text for an HTML text node or quoted attribute.
 * @param {unknown} value - text to escape.
 * @returns {string} escaped text.
 */
function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Accept only a same-site path as a post-sign-in destination.
 * @param {unknown} value - candidate from the query string.
 * @returns {string} a path beginning with `/`.
 */
function safeNext(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048) return '/'
  if (!value.startsWith('/') || value.startsWith('//')) return '/'
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return '/'
  if (value === GATE_BASE || value.startsWith(`${GATE_BASE}/`) || value.startsWith(`${GATE_BASE}?`)) return '/'
  return value
}

/**
 * Read one cookie from a Cookie header.
 * @param {string | undefined} header - raw header.
 * @param {string} name - cookie name.
 * @returns {string | undefined} value.
 */
function readCookie(header, name) {
  if (typeof header !== 'string') return undefined
  for (const part of header.split(';')) {
    const at = part.indexOf('=')
    if (at === -1) continue
    if (part.slice(0, at).trim() !== name) continue
    return part.slice(at + 1).trim()
  }
  return undefined
}

/**
 * Compare two strings without leaking length-independent timing.
 * @param {string} left - first value.
 * @param {string} right - second value.
 * @returns {boolean} whether they are equal.
 */
function sameToken(left, right) {
  const a = Buffer.from(left, 'utf8')
  const b = Buffer.from(right, 'utf8')
  return a.byteLength === b.byteLength && timingSafeEqual(a, b)
}

/**
 * Collect a bounded request body.
 * @param {import('node:http').IncomingMessage} req - request.
 * @param {number} limit - maximum bytes.
 * @returns {Promise<string>} decoded text.
 */
async function readBody(req, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw Object.assign(new Error('body too large'), { code: 'body-too-large' })
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/**
 * Render the standalone sign-in page.
 * @param {object} options - page state.
 * @param {'zh'|'en'} options.language - copy language.
 * @param {string | undefined} options.error - `invalid`, `locked`, or `setup`.
 * @param {number} options.retryAfterSeconds - wait time for `locked`.
 * @param {string} options.next - destination after sign-in.
 * @param {number} options.idleDays - idle window in days.
 * @param {string} options.hostLabel - machine name shown in the footer.
 * @returns {string} complete HTML document.
 */
function renderLoginPage({ language, error, retryAfterSeconds, next, idleDays, hostLabel }) {
  const copy = COPY[language]
  const format = (template, values) => template.replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key]) : match))
  const footerIdle = format(copy.footerIdle, { days: idleDays })
  let notice = ''
  if (error === 'invalid') notice = `<div class="notice" role="alert">${escapeHtml(copy.invalid)}</div>`
  else if (error === 'locked') {
    const minutes = Math.max(1, Math.ceil((retryAfterSeconds ?? 60) / 60))
    notice = `<div class="notice" role="alert">${escapeHtml(format(copy.locked, { minutes }))}</div>`
  } else if (error === 'setup') notice = `<div class="notice notice-info" role="status">${escapeHtml(copy.setup)}</div>`
  const form = error === 'setup' || error === 'locked'
    ? ''
    : `<form method="post" action="${escapeHtml(`${LOGIN_PATH}?next=${encodeURIComponent(next)}`)}" autocomplete="on">
        <label for="gate-password">${escapeHtml(copy.label)}</label>
        <input id="gate-password" name="password" type="password" required autofocus
          autocomplete="current-password" placeholder="${escapeHtml(copy.placeholder)}" />
        <button type="submit">${escapeHtml(copy.submit)}</button>
      </form>`
  return `<!doctype html>
<html lang="${copy.htmlLang}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="color-scheme" content="light dark" />
<meta name="robots" content="noindex" />
<title>${escapeHtml(copy.title)}</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body {
    margin: 0;
    display: grid;
    place-items: center;
    padding: 24px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    font-size: 15px;
    line-height: 1.55;
    color: #1a1f29;
    background:
      radial-gradient(900px 460px at 50% -8%, rgba(86, 132, 255, .20), transparent 62%),
      radial-gradient(700px 420px at 92% 108%, rgba(126, 96, 255, .14), transparent 60%),
      #f4f6fb;
    -webkit-font-smoothing: antialiased;
  }
  .card {
    width: min(400px, 100%);
    padding: 34px 32px 26px;
    border-radius: 22px;
    border: 1px solid rgba(20, 32, 60, .08);
    background: rgba(255, 255, 255, .88);
    box-shadow: 0 24px 60px -28px rgba(20, 32, 60, .35), 0 2px 10px -4px rgba(20, 32, 60, .12);
    backdrop-filter: blur(12px);
  }
  .mark {
    width: 46px; height: 46px;
    display: grid; place-items: center;
    margin-bottom: 18px;
    border-radius: 14px;
    color: #fff;
    background: linear-gradient(140deg, #5b8cff, #7b5bff);
    box-shadow: 0 10px 22px -10px rgba(86, 108, 255, .8);
  }
  .eyebrow { margin: 0 0 6px; font-size: 11px; letter-spacing: .16em; text-transform: uppercase; color: #6b7488; }
  h1 { margin: 0 0 8px; font-size: 22px; line-height: 1.3; font-weight: 650; letter-spacing: -.01em; }
  .sub { margin: 0 0 22px; color: #5b6478; }
  form { display: grid; gap: 10px; margin: 0; }
  label { font-size: 13px; font-weight: 600; color: #3b4252; }
  input {
    width: 100%;
    height: 42px;
    padding: 0 13px;
    border-radius: 11px;
    border: 1px solid rgba(20, 32, 60, .16);
    background: rgba(255, 255, 255, .9);
    color: inherit;
    font: inherit;
    font-size: 16px;
    outline: none;
    transition: border-color .15s ease, box-shadow .15s ease;
  }
  input:focus-visible { border-color: #5b8cff; box-shadow: 0 0 0 3px rgba(91, 140, 255, .22); }
  button {
    height: 42px;
    margin-top: 4px;
    border: 0;
    border-radius: 11px;
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
    background: linear-gradient(140deg, #4f7dff, #6f5bff);
    box-shadow: 0 10px 20px -12px rgba(79, 125, 255, .9);
    transition: transform .12s ease, filter .15s ease;
  }
  button:hover { filter: brightness(1.05); }
  button:active { transform: translateY(1px); }
  button:focus-visible { outline: 2px solid #7b5bff; outline-offset: 2px; }
  .notice {
    margin: 14px 0 0;
    padding: 10px 12px;
    border-radius: 10px;
    font-size: 13.5px;
    color: #a3271f;
    background: rgba(219, 68, 55, .10);
    border: 1px solid rgba(219, 68, 55, .22);
  }
  .notice-info { color: #20558f; background: rgba(56, 132, 219, .10); border-color: rgba(56, 132, 219, .22); }
  .meta { margin-top: 22px; padding-top: 16px; border-top: 1px solid rgba(20, 32, 60, .08); display: grid; gap: 6px; font-size: 12.5px; color: #6b7488; }
  .meta .server { color: #4b5567; font-weight: 600; }
  @media (prefers-color-scheme: dark) {
    body {
      color: #e8ecf5;
      background:
        radial-gradient(900px 460px at 50% -8%, rgba(80, 120, 255, .22), transparent 62%),
        radial-gradient(700px 420px at 92% 108%, rgba(126, 96, 255, .16), transparent 60%),
        #0b0e14;
    }
    .card { background: rgba(21, 25, 34, .86); border-color: rgba(255, 255, 255, .09); box-shadow: 0 26px 60px -26px rgba(0, 0, 0, .8); }
    .eyebrow, .meta { color: #8b95a8; }
    .sub { color: #9aa4b8; }
    label { color: #c3cbdb; }
    input { background: rgba(12, 15, 22, .7); border-color: rgba(255, 255, 255, .14); }
    .meta { border-top-color: rgba(255, 255, 255, .09); }
    .meta .server { color: #c3cbdb; }
    .notice { color: #ffb4ab; background: rgba(219, 68, 55, .14); border-color: rgba(219, 68, 55, .3); }
    .notice-info { color: #a8ccff; background: rgba(56, 132, 219, .14); border-color: rgba(56, 132, 219, .3); }
  }
</style>
</head>
<body>
  <main class="card">
    <div class="mark">${MARK}</div>
    <p class="eyebrow">DSH</p>
    <h1>${escapeHtml(copy.title)}</h1>
    <p class="sub">${escapeHtml(copy.subtitle)}</p>
    ${form}
    ${notice}
    <div class="meta">
      <span>${escapeHtml(footerIdle)}</span>
      <span>${escapeHtml(copy.footerNote)}</span>
      <span class="server">${escapeHtml(format(copy.server, { host: hostLabel }))}</span>
    </div>
  </main>
</body>
</html>`
}

/**
 * One gated listener with its sessions and upstream proxy.
 */
export class Gate {
  /**
   * @param {object} options - listener and upstream wiring.
   * @param {string} options.bindHost - interface to bind.
   * @param {number} options.bindPort - port to bind (0 for an ephemeral port).
   * @param {{ certFile: string, keyFile: string } | undefined} options.tls - optional TLS material.
   * @param {number} options.idleDays - idle window in days.
   * @param {() => string} options.upstreamOrigin - DSH's own listener origin.
   * @param {() => Promise<string>} options.mintUpstreamCookie - obtains the DSH browser cookie value.
   * @param {() => Promise<boolean>} options.hasPassword - whether an access password exists.
   * @param {(password: string) => Promise<boolean>} options.verifyPassword - password check.
   * @param {string} options.hostLabel - machine name for the sign-in page.
   * @param {(level: 'info'|'warn'|'error', message: string) => void} [options.log] - logger.
   * @param {number} [options.idleMs] - idle window override for tests.
   */
  constructor(options) {
    this.options = options
    /** Operator-supplied addresses no local interface carries (tunnel, proxy). */
    this.extraUrls = normalizeUrls(options.extraUrls)
    /** Port this gate binds (or will bind); the panel may change it. */
    this.bindPort = options.bindPort
    this.secret = randomBytes(32)
    /** @type {Map<string, object>} */
    this.sessions = new Map()
    /** @type {Map<string, { count: number, resetAt: number, blockedUntil: number }>} */
    this.attempts = new Map()
    this.idleMs = options.idleMs ?? (options.idleDays ?? 7) * DAY_MS
    this.server = null
    this.listening = undefined
    this.lastError = undefined
    this.startedAt = undefined
    this.upstreamCookie = undefined
    this.upstreamCookieAt = 0
    this.failures = []
    this.log = options.log ?? (() => {})
    /** Identity this process serves on its health route; a probe from another gate differs. */
    this.instance = randomBytes(9).toString('base64url')
    /** @type {Array<{ url: string, reachable: boolean, reason?: string }> | undefined} */
    this.reachability = undefined
    this.reachabilityAt = 0
    /** @type {Promise<void> | undefined} */
    this.probing = undefined
    /** @type {Promise<{ ok: boolean, message?: string }> | undefined} */
    this.rebinding = undefined
  }

  /**
   * Bind the listener to another port, keeping verified devices.
   *
   * A port change is the fix for a port another program already holds, so a
   * failed move must never leave the gate offline: the previous port is
   * restored and the failure is returned to the caller.
   * @param {number} port - new port.
   * @returns {Promise<{ ok: true } | { ok: false, message: string }>} outcome.
   */
  async rebind(port) {
    // Compare against the port actually held, not the configured value: an
    // ephemeral bind stores 0 while listening on a concrete assigned port.
    const held = this.server === null ? undefined : this.listening?.port ?? this.bindPort
    if (held !== undefined && port === held) return { ok: true }
    // One move at a time: two interleaved rebinds would fight over the socket.
    if (this.rebinding !== undefined) await this.rebinding
    const move = (async () => {
      const previous = this.server === null ? undefined : this.listening?.port ?? this.bindPort
      await this.stopListening()
      this.bindPort = port
      try {
        await this.listen()
        return { ok: true }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        this.log('warn', `remote gate: cannot listen on port ${String(port)}: ${message}`)
        // Put the gate back where it was rather than leaving the panel and every
        // remote device with nothing to reach.
        if (previous !== undefined) {
          this.bindPort = previous
          try {
            await this.listen()
            return { ok: false, message: `${message}; still listening on ${String(previous)}` }
          } catch (restoreError) {
            this.log('error', `remote gate: restoring port ${String(previous)} failed: ${restoreError instanceof Error ? restoreError.message : String(restoreError)}`)
          }
        }
        return { ok: false, message }
      }
    })()
    this.rebinding = move
    try { return await move } finally { if (this.rebinding === move) this.rebinding = undefined }
  }

  /** Days in the sliding idle window. */
  get idleDays() {
    return this.idleMs / DAY_MS
  }

  /**
   * Replace the idle window for every current and future session.
   * @param {number} days - positive day count.
   */
  setIdleDays(days) {
    this.idleMs = days * DAY_MS
  }

  /**
   * Bind the gate listener. Idempotent.
   * @returns {Promise<object>} current status.
   */
  async listen() {
    if (this.server !== null) return this.status()
    const tls = this.options.tls
    let server
    if (tls !== undefined) {
      const [cert, key] = await Promise.all([readFile(tls.certFile, 'utf8'), readFile(tls.keyFile, 'utf8')])
      server = createHttpsServer({ cert, key }, (req, res) => { void this.dispatch(req, res) })
    } else {
      server = createHttpServer((req, res) => { void this.dispatch(req, res) })
    }
    server.keepAliveTimeout = 65_000
    server.headersTimeout = 66_000
    server.requestTimeout = 0
    server.on('upgrade', (req, socket, head) => { void this.handleUpgrade(req, socket, head) })
    server.on('clientError', (error, socket) => {
      this.log('warn', `gate client error: ${error.message}`)
      if (socket.writable) socket.end(`HTTP/1.1 400 ${STATUS_TEXT[400]}\r\nconnection: close\r\n\r\n`)
      socket.destroy()
    })
    try {
      await new Promise((resolve, reject) => {
        const onError = (error) => { reject(error) }
        server.once('error', onError)
        server.listen(this.bindPort, this.options.bindHost, () => {
          server.off('error', onError)
          resolve()
        })
      })
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error)
      try { server.close() } catch { /* not listening */ }
      throw error
    }
    server.on('error', (error) => { this.log('warn', `gate listener error: ${error.message}`) })
    this.server = server
    this.startedAt = Date.now()
    this.lastError = undefined
    const address = server.address()
    this.listening = {
      host: this.options.bindHost,
      port: typeof address === 'object' && address !== null ? address.port : this.bindPort,
      protocol: tls === undefined ? 'http' : 'https',
    }
    // Measure once before the panel can ask, so the first render already names
    // any address this process does not actually own.
    await this.refreshReachability(true)
    // Log the advertised URLs, not the bind wildcard: "0.0.0.0:8090" is not an
    // address anyone can type into a browser.
    const urls = this.urls()
    this.log('info', `remote gate listening on ${urls.length > 0 ? urls.join(', ') : `${this.listening.protocol}://${this.listening.host}:${this.listening.port}`}`)
    return this.status()
  }

  /**
   * Close the listener and drop every live gate session.
   * @returns {Promise<void>} completion.
   */
  async close() {
    this.sessions.clear()
    await this.stopListening()
  }

  /**
   * Close the listener but keep the verified devices.
   *
   * Rebinding moves the gate to another port without signing anyone out: a gate
   * cookie is scoped to the host, not the port, so the same browser keeps its
   * session on the new address.
   * @returns {Promise<void>} completion.
   */
  async stopListening() {
    const server = this.server
    this.server = null
    this.listening = undefined
    this.startedAt = undefined
    this.reachability = undefined
    this.reachabilityAt = 0
    if (server === null) return
    await new Promise((resolve) => {
      server.close(() => { resolve() })
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections()
    })
  }

  /** Listener facts for the panel. */
  status() {
    const listening = this.server !== null && this.listening !== undefined
    const measured = this.reachability ?? []
    return {
      listening,
      host: this.listening?.host ?? this.options.bindHost,
      port: this.listening?.port ?? this.bindPort,
      protocol: this.listening?.protocol ?? (this.options.tls === undefined ? 'http' : 'https'),
      startedAt: this.startedAt,
      error: this.lastError,
      // Per-address verdicts, so the panel can name the address another
      // program holds instead of offering a URL that answers with something
      // else entirely.
      addresses: {
        measured: listening && this.reachability !== undefined,
        reachable: listening
          ? this.candidates().filter(url => measured.some(entry => entry.url === url && entry.reachable))
          : [],
        unreachable: measured
          .filter(entry => !entry.reachable)
          .map(entry => ({ url: entry.url, reason: entry.reason ?? 'unreachable' })),
      },
    }
  }

  /**
   * Advertised base URLs before any reachability measurement.
   *
   * Loopback comes last: the panel tells the operator to open one of these on a
   * phone, where `127.0.0.1` names the phone itself, so the first entry should
   * be an address another device can actually use.
   */
  candidates() {
    if (this.server === null || this.listening === undefined) return []
    const { protocol, host, port } = this.listening
    const urls = bindAddresses(host).map(address => `${protocol}://${address}:${port}/`)
    // Configured addresses come first: an address the operator reached this
    // host on deliberately is the one to hand a phone.
    const configured = this.extraUrls
      .map(url => withPort(url, port))
      .filter(url => !urls.includes(url))
    const loopbacks = urls.filter(isLoopbackUrl)
    return [...configured, ...urls.filter(url => !isLoopbackUrl(url)), ...loopbacks]
  }

  /** Advertised base URLs, answered addresses first. */
  urls() {
    return orderByReachability(this.candidates(), this.reachability)
  }

  /**
   * Ask one advertised address whether this very gate answers there.
   *
   * Binding the wildcard can succeed while a more specific address of the same
   * port still belongs to another process — the kernel routes that address to
   * the narrower bind, so `127.0.0.1` can answer with a stranger's page. The
   * health route echoes {@link Gate.instance}, which is what separates "this
   * gate answers" from "something answers".
   * @param {string} url - candidate base URL.
   * @returns {Promise<{ reachable: boolean, reason?: string }>} probe verdict.
   */
  probe(url) {
    const target = new URL(HEALTH_PATH, url)
    const hostname = target.hostname.startsWith('[') ? target.hostname.slice(1, -1) : target.hostname
    return new Promise((resolve) => {
      let settled = false
      const finish = (value) => {
        if (settled) return
        settled = true
        resolve(value)
      }
      let request
      try {
        request = this.requestModule(target)({
          protocol: target.protocol,
          hostname,
          port: target.port,
          path: `${target.pathname}${target.search}`,
          method: 'GET',
          agent: false,
          timeout: PROBE_TIMEOUT_MS,
          // The probe speaks to this process's own listener, whose certificate
          // name no remote authority has to match.
          ...(target.protocol === 'https:' ? { rejectUnauthorized: false } : {}),
        })
      } catch {
        finish({ reachable: false, reason: 'unreachable' })
        return
      }
      request.on('timeout', () => {
        request.destroy()
        finish({ reachable: false, reason: 'timeout' })
      })
      request.on('error', (error) => {
        finish({ reachable: false, reason: error?.code === 'ECONNRESET' ? 'reset' : 'unreachable' })
      })
      request.on('response', (response) => {
        const chunks = []
        let size = 0
        response.on('data', (chunk) => {
          size += chunk.length
          if (size > 4096) {
            request.destroy()
            finish({ reachable: false, reason: 'unreachable' })
            return
          }
          chunks.push(chunk)
        })
        response.on('error', () => { finish({ reachable: false, reason: 'unreachable' }) })
        response.on('end', () => {
          let body
          try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { body = undefined }
          if (body?.ok !== true) { finish({ reachable: false, reason: 'another-program' }); return }
          finish(body.instance === this.instance
            ? { reachable: true }
            : { reachable: false, reason: 'another-gate' })
        })
      })
      request.end()
    })
  }

  /**
   * Re-measure which advertised addresses answer as this gate.
   * @param {boolean} [force] - ignore the cached age.
   * @returns {Promise<void>} completion; never rejects.
   */
  async refreshReachability(force = false) {
    if (this.server === null || this.listening === undefined) {
      this.reachability = undefined
      this.reachabilityAt = 0
      return
    }
    if (!force && this.reachability !== undefined && Date.now() - this.reachabilityAt < PROBE_TTL_MS) return
    if (this.probing !== undefined) {
      await this.probing
      return
    }
    const probing = (async () => {
      const candidates = this.candidates()
      const results = await Promise.all(candidates.map(async url => ({ url, ...(await this.probe(url)) })))
      // A close() while probing makes every verdict stale.
      if (this.server === null || this.listening === undefined) return
      this.reachability = results
      this.reachabilityAt = Date.now()
      const unreachable = results.filter(entry => !entry.reachable)
      if (unreachable.length > 0) {
        this.log('warn', `remote gate: ${unreachable.map(entry => `${entry.url} (${entry.reason ?? 'unreachable'})`).join(', ')} did not answer as this gate`)
      }
    })().catch(() => undefined)
    this.probing = probing
    try { await probing } finally { if (this.probing === probing) this.probing = undefined }
  }

  /** Live gate sessions without their secrets, newest activity first. */
  sessionList() {
    return [...this.sessions.values()]
      .map(session => ({
        id: session.token,
        ip: session.ip,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
        lastSeenAt: session.lastSeenAt,
      }))
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
  }

  /**
   * Drop one session by its public token.
   * @param {string} id - session token.
   * @returns {boolean} whether a session was removed.
   */
  revoke(id) {
    for (const [key, session] of this.sessions) {
      if (session.token !== id) continue
      this.sessions.delete(key)
      return true
    }
    return false
  }

  /** Drop every gate session. */
  revokeAll() {
    this.sessions.clear()
  }

  /**
   * Answer one HTTP request.
   * @param {import('node:http').IncomingMessage} req - request.
   * @param {import('node:http').ServerResponse} res - response.
   */
  async dispatch(req, res) {
    try {
      await this.handle(req, res)
    } catch (error) {
      this.log('warn', `gate request failed: ${error instanceof Error ? error.stack : String(error)}`)
      if (!res.headersSent) this.sendText(res, 500, 'remote gate: internal error\n')
      else res.destroy()
    }
  }

  /**
   * Route one request between the gate's own endpoints and the proxy.
   * @param {import('node:http').IncomingMessage} req - request.
   * @param {import('node:http').ServerResponse} res - response.
   */
  async handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://gate.invalid')
    if (url.pathname === HEALTH_PATH) {
      this.sendJson(res, 200, { ok: true, listening: this.server !== null, instance: this.instance })
      return
    }
    if (url.pathname === LOGIN_PATH) {
      await this.login(req, res, url)
      return
    }
    if (url.pathname === LOGOUT_PATH) {
      this.logout(req, res)
      return
    }
    const session = this.readSession(req)
    if (session === undefined) {
      this.deny(req, res, url)
      return
    }
    await this.forward(req, res, session)
  }

  /**
   * Whether a request is a browser document navigation rather than a fetch.
   * @param {import('node:http').IncomingMessage} req - request.
   * @returns {boolean} true when the answer may be a redirect.
   */
  isNavigation(req) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false
    const accept = req.headers.accept
    return typeof accept === 'string' && accept.includes('text/html')
  }

  /**
   * Refuse an unauthenticated request.
   * @param {import('node:http').IncomingMessage} req - request.
   * @param {import('node:http').ServerResponse} res - response.
   * @param {URL} url - request URL.
   */
  deny(req, res, url) {
    if (this.isNavigation(req)) {
      const next = safeNext(`${url.pathname}${url.search}`)
      res.writeHead(303, {
        location: `${LOGIN_PATH}?next=${encodeURIComponent(next)}`,
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
      })
      res.end()
      return
    }
    this.sendText(res, 401, 'DSH remote gate: authentication required\n')
  }

  /**
   * Serve or process the sign-in page.
   * @param {import('node:http').IncomingMessage} req - request.
   * @param {import('node:http').ServerResponse} res - response.
   * @param {URL} url - request URL.
   */
  async login(req, res, url) {
    const next = safeNext(url.searchParams.get('next'))
    if (req.method === 'GET') {
      if (this.readSession(req) !== undefined) {
        res.writeHead(303, { location: next, 'cache-control': 'no-store' })
        res.end()
        return
      }
      const configured = await this.hasPassword()
      this.sendLoginPage(req, res, configured ? 200 : 200, { next, error: configured ? undefined : 'setup' })
      return
    }
    if (req.method !== 'POST') {
      this.sendText(res, 405, 'method not allowed\n', { allow: 'GET, POST' })
      return
    }
    if (!(await this.hasPassword())) {
      this.sendLoginPage(req, res, 403, { next, error: 'setup' })
      return
    }
    const ip = this.clientIp(req)
    const now = Date.now()
    const lock = this.attemptLock(ip, now)
    if (lock !== undefined) {
      this.sendLoginPage(req, res, 429, { next, error: 'locked', retryAfterSeconds: lock })
      return
    }
    let body
    try {
      body = await readBody(req, MAX_FORM_BYTES)
    } catch {
      this.sendText(res, 413, 'request body too large\n')
      return
    }
    const password = new URLSearchParams(body).get('password') ?? ''
    let accepted = false
    try { accepted = password.length > 0 && await this.options.verifyPassword(password) } catch { accepted = false }
    if (!accepted) {
      const retry = this.recordFailure(ip, Date.now())
      this.sendLoginPage(req, res, retry === undefined ? 401 : 429, {
        next,
        error: retry === undefined ? 'invalid' : 'locked',
        retryAfterSeconds: retry,
      })
      return
    }
    this.attempts.delete(ip)
    const session = this.createSession(req)
    res.writeHead(303, {
      location: next,
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'set-cookie': this.cookieValue(session),
    })
    res.end()
  }

  /**
   * Clear the gate cookie and return to the sign-in page.
   * @param {import('node:http').IncomingMessage} req - request.
   * @param {import('node:http').ServerResponse} res - response.
   */
  logout(req, res) {
    const session = this.readSession(req)
    if (session !== undefined) this.sessions.delete(session.id)
    res.writeHead(303, {
      location: LOGIN_PATH,
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'set-cookie': `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${this.secureCookie() ? '; Secure' : ''}`,
    })
    res.end()
  }

  /** Serve the sign-in page with its security headers. */
  sendLoginPage(req, res, status, { next, error, retryAfterSeconds }) {
    const language = this.pickLanguage(req)
    const html = renderLoginPage({
      language,
      error,
      retryAfterSeconds,
      next,
      idleDays: Math.max(1, Math.round(this.idleDays)),
      hostLabel: this.options.hostLabel,
    })
    res.writeHead(status, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'x-frame-options': 'DENY',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      vary: 'accept-language',
      ...(error === 'locked' && retryAfterSeconds !== undefined ? { 'retry-after': String(retryAfterSeconds) } : {}),
    })
    res.end(html)
  }

  /**
   * Language copy for a request, from Accept-Language.
   * @param {import('node:http').IncomingMessage} req - request.
   * @returns {'zh'|'en'} selected language.
   */
  pickLanguage(req) {
    const header = req.headers['accept-language']
    const value = Array.isArray(header) ? header.join(',') : header ?? ''
    return /^\s*(zh|yue)(-|,|;|$)/i.test(value) || /\bzh(-|,|;|$)/i.test(value) ? 'zh' : 'en'
  }

  /** Whether the listener serves TLS (and so mints Secure cookies). */
  secureCookie() {
    return this.listening?.protocol === 'https' || (this.server === null && this.options.tls !== undefined)
  }

  /** Current cookie string for one session; issuing it also starts its idle window. */
  cookieValue(session) {
    const value = `v1.${session.id}.${this.signSession(session.id)}`
    const maxAge = Math.max(1, Math.ceil(this.idleMs / 1000))
    session.cookieAt = Date.now()
    return `${COOKIE_NAME}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${this.secureCookie() ? '; Secure' : ''}`
  }

  /** Sign one session id. */
  signSession(id) {
    return createHmac('sha256', this.secret).update(`v1.${id}`).digest('base64url')
  }

  /**
   * Read the valid session a request carries.
   * @param {import('node:http').IncomingMessage} req - request.
   * @returns {object | undefined} live session.
   */
  readSession(req) {
    const raw = readCookie(req.headers.cookie, COOKIE_NAME)
    if (raw === undefined) return undefined
    const parts = raw.split('.')
    if (parts.length !== 3 || parts[0] !== 'v1') return undefined
    const [, id, signature] = parts
    if (id === undefined || signature === undefined) return undefined
    if (!sameToken(signature, this.signSession(id))) return undefined
    const session = this.sessions.get(id)
    if (session === undefined) return undefined
    if (Date.now() - session.lastSeenAt > this.idleMs) {
      this.sessions.delete(id)
      return undefined
    }
    return session
  }

  /**
   * Record activity and decide whether the browser cookie should be re-issued.
   * Every request extends the server-side idle window; re-issuing the cookie is
   * throttled, because each re-issue rewrites the browser's copy.
   * @param {object} session - live session.
   * @returns {boolean} whether to renew the cookie on this response.
   */
  touch(session) {
    const now = Date.now()
    session.lastSeenAt = now
    const issuedAt = session.cookieAt ?? session.createdAt
    return now - issuedAt >= Math.min(TOUCH_INTERVAL_MS, this.idleMs / 2)
  }

  /**
   * Create a session for a verified sign-in.
   * @param {import('node:http').IncomingMessage} req - request.
   * @returns {object} new session.
   */
  createSession(req) {
    if (this.sessions.size >= MAX_SESSIONS) {
      const oldest = [...this.sessions.values()].sort((a, b) => a.lastSeenAt - b.lastSeenAt)[0]
      if (oldest !== undefined) this.sessions.delete(oldest.id)
    }
    const id = randomBytes(24).toString('base64url')
    const now = Date.now()
    const session = {
      id,
      token: id.slice(0, 10),
      ip: this.clientIp(req),
      userAgent: String(req.headers['user-agent'] ?? '').slice(0, 200),
      createdAt: now,
      lastSeenAt: now,
      cookieAt: now,
    }
    this.sessions.set(id, session)
    return session
  }

  /** Client address with IPv4-mapped IPv6 unwrapped. */
  clientIp(req) {
    const address = req.socket?.remoteAddress ?? req.connection?.remoteAddress ?? 'unknown'
    return address.startsWith('::ffff:') ? address.slice(7) : address
  }

  /** Remaining lockout seconds, or undefined when the address may try again. */
  attemptLock(ip, now) {
    const entry = this.attempts.get(ip)
    if (entry === undefined) return undefined
    if (entry.blockedUntil > now) return Math.ceil((entry.blockedUntil - now) / 1000)
    if (entry.resetAt <= now) this.attempts.delete(ip)
    return undefined
  }

  /**
   * Record one failed attempt and return a lockout in seconds when tripped.
   * @param {string} ip - client address.
   * @param {number} now - current time.
   * @returns {number | undefined} lockout seconds.
   */
  recordFailure(ip, now) {
    let entry = this.attempts.get(ip)
    if (entry === undefined || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + ATTEMPT_WINDOW_MS, blockedUntil: 0 }
      this.attempts.set(ip, entry)
    }
    entry.count += 1
    this.failures.push(now)
    this.failures = this.failures.filter(at => now - at < ATTEMPT_WINDOW_MS)
    if (entry.count >= MAX_ATTEMPTS || this.failures.length >= 200) {
      entry.count = 0
      entry.blockedUntil = now + Math.min(ATTEMPT_WINDOW_MS, this.failures.length >= 200 ? 60_000 : ATTEMPT_WINDOW_MS)
      return Math.ceil((entry.blockedUntil - now) / 1000)
    }
    if (this.attempts.size > 4096) {
      for (const [key, value] of this.attempts) {
        if (value.resetAt <= now && value.blockedUntil <= now) this.attempts.delete(key)
      }
    }
    return undefined
  }

  /** Whether an access password exists. */
  async hasPassword() {
    try { return await this.options.hasPassword() } catch { return false }
  }

  /** Cached DSH browser cookie, refreshed when stale or rejected. */
  async upstreamCookieHeader() {
    if (this.upstreamCookie !== undefined && Date.now() - this.upstreamCookieAt < UPSTREAM_COOKIE_TTL_MS) {
      return this.upstreamCookie
    }
    return this.refreshUpstreamCookie()
  }

  /** Obtain a fresh DSH browser cookie from the launch-token exchange. */
  async refreshUpstreamCookie() {
    const value = await this.options.mintUpstreamCookie()
    this.upstreamCookie = value
    this.upstreamCookieAt = Date.now()
    return value
  }

  /**
   * Forward one authenticated request to DSH.
   * @param {import('node:http').IncomingMessage} req - request.
   * @param {import('node:http').ServerResponse} res - response.
   * @param {object} session - gate session.
   */
  async forward(req, res, session) {
    const refresh = this.touch(session)
    let cookie = ''
    let mintError
    try {
      cookie = await this.upstreamCookieHeader()
    } catch (error) {
      mintError = error
      this.log('warn', `gate could not mint the DSH credential: ${error instanceof Error ? error.message : String(error)}`)
    }
    res.on('close', () => {
      if (!res.writableEnded) req.destroy()
    })
    await this.proxyOnce(req, res, { session, cookie, refresh, retry: true, mintError })
  }

  /**
   * Send one upstream exchange, optionally retrying once with a fresh DSH cookie.
   * @param {import('node:http').IncomingMessage} req - request.
   * @param {import('node:http').ServerResponse} res - response.
   * @param {object} state - proxy attempt state.
   */
  async proxyOnce(req, res, state) {
    let upstream
    try {
      upstream = new URL(this.options.upstreamOrigin())
    } catch (error) {
      this.log('warn', `gate has no upstream origin: ${error instanceof Error ? error.message : String(error)}`)
      this.sendText(res, 502, 'DSH is not listening yet; try again in a moment.\n')
      return
    }
    const headers = this.upstreamHeaders(req, upstream, state.cookie)
    const request = {
      protocol: upstream.protocol,
      hostname: upstream.hostname,
      port: upstream.port === '' ? undefined : upstream.port,
      method: req.method,
      path: req.url,
      headers,
      agent: false,
    }
    const upstreamReq = this.requestModule(upstream)(request)
    let settled = false
    upstreamReq.on('error', (error) => {
      if (settled) {
        res.destroy()
        return
      }
      settled = true
      this.log('warn', `gate upstream request failed: ${error.message}`)
      this.sendText(res, 502, 'DSH is unreachable from the remote gate.\n')
    })
    upstreamReq.on('response', (upstreamRes) => {
      settled = true
      if (upstreamRes.statusCode === 401 && state.retry === true && (req.method === 'GET' || req.method === 'HEAD')) {
        upstreamRes.resume()
        void this.refreshUpstreamCookie()
          .then(cookie => this.proxyOnce(req, res, { ...state, cookie, retry: false }))
          .catch((error) => {
            this.log('warn', `gate could not refresh the DSH credential: ${error instanceof Error ? error.message : String(error)}`)
            this.sendText(res, 502, 'The remote gate could not authenticate to DSH.\n')
          })
        return
      }
      if (upstreamRes.statusCode === 401) {
        // The client's own gate session is valid here, so a 401 is this gate's
        // DSH credential failing. Say so instead of passing a bogus sign-in
        // challenge to a device that already signed in.
        upstreamRes.resume()
        this.sendText(res, 502, 'The remote gate could not authenticate to DSH.\n')
        return
      }
      const responseHeaders = {}
      for (const [name, value] of Object.entries(upstreamRes.headers)) {
        if (value === undefined || HOP_BY_HOP.has(name) || name === 'set-cookie') continue
        responseHeaders[name] = value
      }
      if (state.refresh === true) responseHeaders['set-cookie'] = this.cookieValue(state.session)
      res.writeHead(upstreamRes.statusCode ?? 502, responseHeaders)
      upstreamRes.pipe(res)
    })
    req.pipe(upstreamReq)
  }

  /** node:http or node:https request function for one upstream URL. */
  requestModule(upstream) {
    return upstream.protocol === 'https:' ? httpsRequest : httpRequest
  }

  /**
   * Rewrite request headers for the upstream listener.
   * @param {import('node:http').IncomingMessage} req - request.
   * @param {URL} upstream - upstream origin.
   * @param {string} cookie - DSH browser cookie.
   * @param {boolean} [upgrade] - whether this is an upgrade handshake.
   * @returns {Record<string, string>} upstream headers.
   */
  upstreamHeaders(req, upstream, cookie, upgrade = false) {
    const headers = {}
    for (const [name, value] of Object.entries(req.headers)) {
      if (value === undefined) continue
      if (name === 'host' || name === 'cookie' || name === 'origin' || name === 'referer') continue
      if (name === 'x-dsh-remote-gate' || name === 'x-forwarded-for' || name === 'x-forwarded-proto' || name === 'x-real-ip') continue
      if (HOP_BY_HOP.has(name) && name !== 'upgrade') continue
      if (name === 'upgrade' && !upgrade) continue
      headers[name] = Array.isArray(value) ? value.join(', ') : value
    }
    headers.host = upstream.host
    if (cookie !== '') headers.cookie = cookie
    headers['x-dsh-remote-gate'] = '1'
    headers['x-forwarded-for'] = this.clientIp(req)
    headers['x-forwarded-proto'] = this.secureCookie() ? 'https' : 'http'
    const origin = req.headers.origin
    if (typeof origin === 'string') headers.origin = upstream.origin
    const referer = req.headers.referer
    if (typeof referer === 'string') {
      try {
        const parsed = new URL(referer)
        headers.referer = `${upstream.origin}${parsed.pathname}${parsed.search}`
      } catch { /* drop an unparsable referer */ }
    }
    if (upgrade) {
      headers.connection = 'Upgrade'
      headers.upgrade = req.headers.upgrade ?? 'websocket'
    }
    return headers
  }

  /**
   * Gate and proxy one HTTP upgrade (WebSocket) handshake.
   * @param {import('node:http').IncomingMessage} req - request.
   * @param {import('node:stream').Duplex} socket - client socket.
   * @param {Buffer} head - bytes read after the handshake.
   */
  async handleUpgrade(req, socket, head) {
    socket.on('error', () => { socket.destroy() })
    let url
    try {
      url = new URL(req.url ?? '/', 'http://gate.invalid')
    } catch {
      this.writeRaw(socket, 400)
      return
    }
    if (url.pathname === GATE_BASE || url.pathname.startsWith(`${GATE_BASE}/`)) {
      this.writeRaw(socket, 404)
      return
    }
    const session = this.readSession(req)
    if (session === undefined) {
      this.writeRaw(socket, 401, 'authentication required')
      return
    }
    this.touch(session)
    let cookie = ''
    try { cookie = await this.upstreamCookieHeader() } catch { /* upstream answers 401 */ }
    let upstream
    try { upstream = new URL(this.options.upstreamOrigin()) } catch {
      this.writeRaw(socket, 502, 'DSH is not listening yet')
      return
    }
    const upstreamReq = this.requestModule(upstream)({
      protocol: upstream.protocol,
      hostname: upstream.hostname,
      port: upstream.port === '' ? undefined : upstream.port,
      method: req.method,
      path: req.url,
      headers: this.upstreamHeaders(req, upstream, cookie, true),
      agent: false,
    })
    upstreamReq.on('error', () => { this.writeRaw(socket, 502, 'DSH is unreachable') })
    upstreamReq.on('response', (upstreamRes) => {
      const lines = [`HTTP/1.1 ${upstreamRes.statusCode} ${upstreamRes.statusMessage ?? ''}`.trim()]
      for (let index = 0; index < upstreamRes.rawHeaders.length; index += 2) {
        lines.push(`${upstreamRes.rawHeaders[index]}: ${upstreamRes.rawHeaders[index + 1]}`)
      }
      socket.write(`${lines.join('\r\n')}\r\n\r\n`)
      upstreamRes.pipe(socket)
    })
    upstreamReq.on('upgrade', (upstreamRes, upstreamSocket, upstreamHead) => {
      const lines = [`HTTP/1.1 ${upstreamRes.statusCode} ${upstreamRes.statusMessage ?? 'Switching Protocols'}`]
      for (let index = 0; index < upstreamRes.rawHeaders.length; index += 2) {
        lines.push(`${upstreamRes.rawHeaders[index]}: ${upstreamRes.rawHeaders[index + 1]}`)
      }
      socket.write(`${lines.join('\r\n')}\r\n\r\n`)
      if (upstreamHead.length > 0) socket.write(upstreamHead)
      if (head.length > 0) upstreamSocket.write(head)
      upstreamSocket.on('error', () => { socket.destroy() })
      socket.on('error', () => { upstreamSocket.destroy() })
      socket.on('close', () => { upstreamSocket.destroy() })
      upstreamSocket.pipe(socket)
      socket.pipe(upstreamSocket)
    })
    upstreamReq.end()
  }

  /** Write one small HTTP response directly to an upgrade socket. */
  writeRaw(socket, status, message = '') {
    if (socket.destroyed) return
    const body = message === '' ? '' : `${message}\n`
    socket.write(
      `HTTP/1.1 ${status} ${STATUS_TEXT[status] ?? 'Error'}\r\n`
      + 'content-type: text/plain; charset=utf-8\r\n'
      + `content-length: ${Buffer.byteLength(body)}\r\n`
      + 'connection: close\r\n\r\n'
      + body,
    )
    socket.destroy()
  }

  /** Write a plain-text response. */
  sendText(res, status, text, extraHeaders = {}) {
    const body = Buffer.from(text, 'utf8')
    res.writeHead(status, {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'content-length': String(body.byteLength),
      ...extraHeaders,
    })
    res.end(body)
  }

  /** Write a JSON response. */
  sendJson(res, status, value) {
    const body = Buffer.from(JSON.stringify(value), 'utf8')
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'content-length': String(body.byteLength),
      'x-content-type-options': 'nosniff',
    })
    res.end(body)
  }
}

export { renderLoginPage, safeNext }
