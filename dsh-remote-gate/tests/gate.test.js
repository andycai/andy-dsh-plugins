/**
 * Behaviour tests for the remote gate: sign-in, cookie sessions, idle expiry,
 * password setup, lockout, and forwarding to an upstream that requires its own
 * credential. Runs against plain node:http servers; run with
 * `node --test tests/`.
 */

import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import { Gate, bindAddresses, isLoopbackUrl, normalizeUrls, orderByReachability, safeNext } from '../gate.js'

const PASSWORD = 'correct horse battery staple'
const UPSTREAM_COOKIE = 'dsh-auth-test=upstream-secret'
const DAY = 24 * 60 * 60 * 1000

/** Start an upstream that answers only with the expected DSH cookie. */
async function startUpstream() {
  const seen = []
  const server = createServer((req, res) => {
    seen.push({ url: req.url, headers: req.headers })
    if (req.url === '/api/ping') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ cookie: req.headers.cookie === UPSTREAM_COOKIE }))
      return
    }
    if (req.headers.cookie !== UPSTREAM_COOKIE) {
      res.writeHead(401, { 'content-type': 'text/plain' })
      res.end('dsh web authentication required\n')
      return
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-upstream': 'yes' })
    res.end('<html><body>dsh app</body></html>')
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  return { server, seen, origin: `http://127.0.0.1:${port}` }
}

/** Start a gate pointed at `origin` with a fixed password. */
async function startGate(origin, overrides = {}) {
  const cookieCalls = { count: 0 }
  const gate = new Gate({
    bindHost: '127.0.0.1',
    bindPort: 0,
    idleDays: 7,
    upstreamOrigin: () => origin,
    mintUpstreamCookie: async () => {
      cookieCalls.count += 1
      return UPSTREAM_COOKIE
    },
    hasPassword: async () => overrides.configured ?? true,
    verifyPassword: async password => password === (overrides.password ?? PASSWORD),
    hostLabel: 'test-host',
    log: () => {},
    ...overrides,
  })
  await gate.listen()
  const { port } = gate.status()
  return { gate, base: `http://127.0.0.1:${port}`, cookieCalls }
}

/** One request without following redirects. */
async function call(base, path, init = {}) {
  const response = await fetch(`${base}${path}`, { redirect: 'manual', ...init })
  const body = await response.text()
  return { status: response.status, headers: response.headers, body }
}

const htmlNavigation = { headers: { accept: 'text/html,application/xhtml+xml' } }

let upstream
let gate
let base

before(async () => {
  upstream = await startUpstream()
  const started = await startGate(upstream.origin)
  gate = started.gate
  base = started.base
})

after(async () => {
  await gate.close()
  await new Promise(resolve => upstream.server.close(resolve))
})

test('navigation without a session redirects to the sign-in page', async () => {
  const response = await call(base, '/', htmlNavigation)
  assert.equal(response.status, 303)
  assert.match(response.headers.get('location'), /^\/_gate\/login\?next=%2F$/)
  assert.equal(response.headers.get('cache-control'), 'no-store')
})

test('a non-navigation request without a session is 401', async () => {
  const response = await call(base, '/api/session', { headers: { accept: 'application/json' } })
  assert.equal(response.status, 401)
})

test('the sign-in page renders and never echoes submitted markup', async () => {
  const response = await call(base, '/_gate/login?next=%2F%2Fevil.example', htmlNavigation)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /text\/html/)
  assert.match(response.headers.get('content-security-policy'), /default-src 'none'/)
  assert.match(response.body, /Remote access verification/)
  assert.doesNotMatch(response.body, /evil\.example/)
  assert.doesNotMatch(response.body, /action="[^"]*\/\//)
})

test('a wrong password is refused and shows the invalid notice', async () => {
  const response = await call(base, '/_gate/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: 'nope' }).toString(),
  })
  assert.equal(response.status, 401)
  assert.match(response.body, /not correct/)
  assert.equal(response.headers.get('set-cookie'), null)
})

test('the right password mints a cookie that then reaches the upstream', async () => {
  const login = await call(base, '/_gate/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: PASSWORD }).toString(),
  })
  assert.equal(login.status, 303)
  assert.equal(login.headers.get('location'), '/')
  const cookie = login.headers.get('set-cookie')
  assert.match(cookie, /^dsh_gate=v1\./)
  assert.match(cookie, /HttpOnly/)
  assert.match(cookie, /SameSite=Lax/)

  const page = await call(base, '/', { ...htmlNavigation, headers: { ...htmlNavigation.headers, cookie: cookie.split(';')[0] } })
  assert.equal(page.status, 200)
  assert.match(page.body, /dsh app/)
  assert.equal(page.headers.get('x-upstream'), 'yes')
  // The client never sees the upstream's own credential.
  assert.doesNotMatch(page.headers.get('set-cookie') ?? '', /upstream-secret/)

  const latest = upstream.seen.at(-1)
  assert.equal(latest.headers.cookie, UPSTREAM_COOKIE)
  assert.equal(latest.headers['x-dsh-remote-gate'], '1')
  assert.equal(latest.headers.host, upstream.origin.replace('http://', ''))

  const api = await call(base, '/api/ping', { headers: { cookie: cookie.split(';')[0] } })
  assert.deepEqual(JSON.parse(api.body), { cookie: true })
})

test('a tampered cookie is refused', async () => {
  const response = await call(base, '/', {
    ...htmlNavigation,
    headers: { ...htmlNavigation.headers, cookie: 'dsh_gate=v1.abcdef.0123456789' },
  })
  assert.equal(response.status, 303)
  assert.match(response.headers.get('location'), /_gate\/login|_gate%2Flogin/)
})

test('signing out revokes the cookie', async () => {
  const login = await call(base, '/_gate/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: PASSWORD }).toString(),
  })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  assert.equal((await call(base, '/', { ...htmlNavigation, headers: { ...htmlNavigation.headers, cookie } })).status, 200)
  const out = await call(base, '/_gate/logout', { headers: { cookie } })
  assert.equal(out.status, 303)
  assert.equal((await call(base, '/', { ...htmlNavigation, headers: { ...htmlNavigation.headers, cookie } })).status, 303)
})

test('an idle session expires while an active one keeps sliding', async () => {
  // Generous margins: test files run in parallel processes, so a 120ms window
  // made this pass or fail on scheduler noise.
  const started = await startGate(upstream.origin, { idleDays: 1, idleMs: 600 })
  const login = await call(started.base, '/_gate/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: PASSWORD }).toString(),
  })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  for (let round = 0; round < 3; round += 1) {
    await new Promise(resolve => setTimeout(resolve, 200))
    const response = await call(started.base, '/', { ...htmlNavigation, headers: { ...htmlNavigation.headers, cookie } })
    assert.equal(response.status, 200, 'a request inside the idle window keeps the session')
  }
  await new Promise(resolve => setTimeout(resolve, 800))
  const expired = await call(started.base, '/', { ...htmlNavigation, headers: { ...htmlNavigation.headers, cookie } })
  assert.equal(expired.status, 303)
  await started.gate.close()
})

test('repeated failures lock the client address out', async () => {
  const started = await startGate(upstream.origin)
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const response = await call(started.base, '/_gate/login', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ password: `wrong-${attempt}` }).toString(),
    })
    assert.ok(response.status === 401 || response.status === 429)
  }
  const locked = await call(started.base, '/_gate/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: PASSWORD }).toString(),
  })
  assert.equal(locked.status, 429)
  assert.ok(Number(locked.headers.get('retry-after')) > 0)
  await started.gate.close()
})

test('without a configured password only the setup notice appears', async () => {
  const started = await startGate(upstream.origin, { configured: false })
  const page = await call(started.base, '/_gate/login?next=%2Fsomewhere', htmlNavigation)
  assert.equal(page.status, 200)
  assert.match(page.body, /No access password is set yet/)
  assert.doesNotMatch(page.body, /<form/)
  const attempt = await call(started.base, '/_gate/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: 'anything' }).toString(),
  })
  assert.equal(attempt.status, 403)
  await started.gate.close()
})

test('an upstream that rejects the gate credential is reported, not looped', async () => {
  const started = await startGate(upstream.origin, { mintUpstreamCookie: async () => 'wrong-cookie' })
  const login = await call(started.base, '/_gate/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: PASSWORD }).toString(),
  })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  const response = await call(started.base, '/', { ...htmlNavigation, headers: { ...htmlNavigation.headers, cookie } })
  assert.equal(response.status, 502)
  assert.match(response.body, /could not authenticate to DSH/)
  await started.gate.close()
})

test('session listing and revocation drive the panel', async () => {
  const started = await startGate(upstream.origin)
  const login = await call(started.base, '/_gate/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: PASSWORD }).toString(),
  })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  const sessions = started.gate.sessionList()
  assert.equal(sessions.length, 1)
  assert.equal(typeof sessions[0].userAgent, 'string')
  const status = started.gate.status()
  assert.equal(status.listening, true)
  assert.ok(status.port > 0)
  assert.ok(started.gate.urls().every(url => url.startsWith('http://')))
  assert.equal(started.gate.revoke('does-not-exist'), false)
  assert.equal(started.gate.revoke(sessions[0].id), true)
  assert.equal((await call(started.base, '/', { ...htmlNavigation, headers: { ...htmlNavigation.headers, cookie } })).status, 303)
  await started.gate.close()
})

test('the Chinese sign-in page follows Accept-Language', async () => {
  const response = await call(base, '/_gate/login', { headers: { accept: 'text/html', 'accept-language': 'zh-CN,zh;q=0.9' } })
  assert.match(response.body, /远程访问验证/)
  assert.match(response.body, /lang="zh-Hans"/)
})

test('safeNext accepts only same-site paths', () => {
  assert.equal(safeNext('/a/b?c=1'), '/a/b?c=1')
  assert.equal(safeNext('//evil.example'), '/')
  assert.equal(safeNext('https://evil.example'), '/')
  assert.equal(safeNext('/_gate/login'), '/')
  assert.equal(safeNext(undefined), '/')
  assert.equal(safeNext('/a\\b'), '/')
})

test('a very large sign-in body is rejected', async () => {
  const response = await fetch(`${base}/_gate/login`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `password=${'x'.repeat(64 * 1024)}`,
  }).catch(error => ({ status: 'rejected', error }))
  assert.ok(response.status === 413 || response.status === 'rejected')
})

test('the gate cookie is refreshed as its remaining half-life runs out', async () => {
  const started = await startGate(upstream.origin, { idleMs: 1500 })
  const login = await call(started.base, '/_gate/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: PASSWORD }).toString(),
  })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  await new Promise(resolve => setTimeout(resolve, 1000))
  const response = await call(started.base, '/', { ...htmlNavigation, headers: { ...htmlNavigation.headers, cookie } })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('set-cookie') ?? '', /^dsh_gate=v1\./)
  void DAY
  await started.gate.close()
})

test('address enumeration follows the bound address family', () => {
  // 0.0.0.0 is the IPv4 wildcard: an IPv6 URL there would never answer.
  const v4 = bindAddresses('0.0.0.0')
  assert.ok(v4.includes('127.0.0.1'))
  assert.ok(v4.every(address => !address.startsWith('[')))
  // :: is Node's dual-stack wildcard.
  const both = bindAddresses('::')
  assert.ok(both.includes('::1'))
  assert.equal(bindAddresses('192.168.1.20').length, 1)
  assert.deepEqual(bindAddresses('fd00::1'), ['[fd00::1]'])
})

test('reachability order keeps every address and puts answered ones first', () => {
  const candidates = ['http://a/', 'http://b/', 'http://c/']
  assert.deepEqual(orderByReachability(candidates, undefined), candidates)
  assert.deepEqual(
    orderByReachability(candidates, [
      { url: 'http://a/', reachable: false },
      { url: 'http://b/', reachable: true },
      { url: 'http://c/', reachable: false },
    ]),
    ['http://b/', 'http://a/', 'http://c/'],
  )
  // An address nobody measured is not evidence of a problem.
  assert.deepEqual(orderByReachability(['http://x/'], []), ['http://x/'])
})

test('a probe separates this gate from another program on the same address', async () => {
  const started = await startGate(upstream.origin)
  const own = `http://127.0.0.1:${String(started.gate.status().port)}/`
  assert.deepEqual(await started.gate.probe(own), { reachable: true })

  // A stranger answering 200 with some other JSON body.
  const stranger = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, instance: 'not-this-gate' }))
  })
  await new Promise(resolve => stranger.listen(0, '127.0.0.1', resolve))
  const strangerUrl = `http://127.0.0.1:${String(stranger.address().port)}/`
  assert.deepEqual(await started.gate.probe(strangerUrl), { reachable: false, reason: 'another-gate' })

  // A plain static server (this is what a stray `python -m http.server` looks like).
  const plain = createServer((_req, res) => {
    res.writeHead(404, { 'content-type': 'text/html' })
    res.end('<h1>Error response</h1>')
  })
  await new Promise(resolve => plain.listen(0, '127.0.0.1', resolve))
  const plainUrl = `http://127.0.0.1:${String(plain.address().port)}/`
  assert.deepEqual(await started.gate.probe(plainUrl), { reachable: false, reason: 'another-program' })

  // A probed server may still hold a keep-alive socket, which would keep
  // close() from ever calling back.
  const stop = server => new Promise((resolve) => {
    server.closeAllConnections?.()
    server.close(resolve)
  })
  await stop(stranger)
  await stop(plain)
  await started.gate.close()

  // A closed listener refuses the connection outright.
  assert.deepEqual(await started.gate.probe(own), { reachable: false, reason: 'unreachable' })
})

test('the status view reports which advertised addresses answered', async () => {
  const started = await startGate(upstream.origin)
  const status = started.gate.status()
  assert.equal(status.addresses.measured, true)
  assert.deepEqual(status.addresses.reachable, started.gate.candidates())
  assert.deepEqual(status.addresses.unreachable, [])
  assert.deepEqual(started.gate.urls(), started.gate.candidates())
  await started.gate.close()
  // After close there is nothing advertised and nothing to report.
  assert.deepEqual(started.gate.urls(), [])
  assert.deepEqual(started.gate.status().addresses.reachable, [])
})

test('a loopback-only listener advertises exactly its loopback address', async () => {
  const started = await startGate(upstream.origin)
  const urls = started.gate.urls()
  assert.deepEqual(urls, [`http://127.0.0.1:${String(started.gate.status().port)}/`])
  assert.equal(isLoopbackUrl(urls[0]), true)
  await started.gate.close()
})

test('a wildcard listener puts reachable non-loopback addresses first', async () => {
  const started = await startGate(upstream.origin, { bindHost: '0.0.0.0' })
  const urls = started.gate.urls()
  const status = started.gate.status()
  assert.equal(status.host, '0.0.0.0')
  // The advertisement orders loopback last, so a phone opening the first
  // address reaches this host rather than itself. (Probe verdicts may reorder
  // the list further; every address stays present either way.)
  const candidates = started.gate.candidates()
  assert.equal(isLoopbackUrl(candidates.at(-1)), true)
  assert.equal(isLoopbackUrl(candidates[0]), false)
  assert.ok(candidates.length > 1, 'this host has at least one non-loopback interface')
  assert.deepEqual([...urls].sort(), [...candidates].sort())
  await started.gate.close()
})

test('startup logs the addresses a person can type, not the bind wildcard', async () => {
  const logs = []
  const gate = new Gate({
    bindHost: '0.0.0.0', bindPort: 0, idleDays: 7,
    upstreamOrigin: () => upstream.origin,
    mintUpstreamCookie: async () => UPSTREAM_COOKIE,
    hasPassword: async () => true,
    verifyPassword: async () => true,
    hostLabel: 'test-host',
    log: (_level, message) => { logs.push(message) },
  })
  await gate.listen()
  const announcement = logs.find(line => line.includes('listening on'))
  assert.ok(announcement !== undefined, 'the listener announces its URLs')
  // "0.0.0.0:8090" is a bind target, never something to open in a browser.
  assert.ok(!announcement.includes('0.0.0.0'), announcement)
  assert.ok(announcement.includes('127.0.0.1'), announcement)
  for (const url of gate.urls()) assert.ok(announcement.includes(url), `missing ${url}`)
  await gate.close()
})

test('configured tunnel addresses are advertised, probed, and never malformed', async () => {
  const started = await startGate(upstream.origin, {
    bindHost: '127.0.0.1',
    extraUrls: ['http://100.99.1.1:8090', ' http://100.99.1.2:8090/ ', 'not-a-url', 'ftp://x/'],
  })
  const gate = started.gate
  // Configuration order holds before any probe reorders by reachability.
  const candidates = gate.candidates()
  assert.deepEqual(candidates.slice(0, 2), ['http://100.99.1.1:8090/', 'http://100.99.1.2:8090/'])
  const urls = gate.urls()
  // Every configured address survives the probe reorder; junk never appears.
  assert.deepEqual([...urls].sort(), [...candidates].sort())
  assert.ok(urls.every(url => !url.includes('not-a-url') && !url.startsWith('ftp:')))
  // A configured address this host does not answer is reported, not hidden.
  const measured = gate.status().addresses.unreachable
  assert.ok(measured.some(entry => entry.url === 'http://100.99.1.1:8090/'))
  await gate.close()
})

test('normalizeUrls accepts a bare string and rejects anything unusable', () => {
  assert.deepEqual(normalizeUrls('http://100.66.1.1:8090'), ['http://100.66.1.1:8090/'])
  assert.deepEqual(normalizeUrls('https://host/gate'), ['https://host/gate/'])
  assert.deepEqual(normalizeUrls('http://h:1/a?b=1#c'), ['http://h:1/a/'])
  assert.deepEqual(normalizeUrls(['http://a:1/', 'http://a:1/']), ['http://a:1/'])
  assert.deepEqual(normalizeUrls([undefined, null, 42, '', '  ', 'mailto:x@y']), [])
  assert.deepEqual(normalizeUrls(undefined), [])
})

test('rebinding moves the listener and keeps verified devices', async () => {
  const started = await startGate(upstream.origin)
  const login = await call(started.base, '/_gate/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: PASSWORD }).toString(),
  })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  assert.equal(started.gate.sessionList().length, 1)

  const moved = await started.gate.rebind(0)
  assert.deepEqual(moved, { ok: true })
  const port = started.gate.status().port
  assert.notEqual(port, new URL(started.base).port)
  // A gate cookie is host-scoped, not port-scoped, so the device stays in.
  assert.equal(started.gate.sessionList().length, 1)
  const page = await call(`http://127.0.0.1:${String(port)}`, '/', {
    headers: { accept: 'text/html,application/xhtml+xml', cookie },
  })
  assert.equal(page.status, 200)
  await started.gate.close()
})

test('a failed rebind restores the previous port instead of going dark', async () => {
  const started = await startGate(upstream.origin)
  // Hold a port, then ask the gate to move onto it.
  const squatter = createServer((_req, res) => { res.end('not the gate') })
  await new Promise(resolve => squatter.listen(0, '127.0.0.1', resolve))
  const taken = squatter.address().port
  const previous = started.gate.status().port

  const moved = await started.gate.rebind(taken)
  assert.equal(moved.ok, false)
  assert.match(moved.message, /EADDRINUSE|address already in use/iu)
  assert.match(moved.message, new RegExp(`still listening on ${String(previous)}`, 'u'))
  // The gate is still where it was, and still serves.
  assert.equal(started.gate.status().port, previous)
  assert.equal((await call(started.base, '/_gate/health')).status, 200)
  await new Promise((resolve) => { squatter.closeAllConnections?.(); squatter.close(resolve) })
  await started.gate.close()
})

test('port-less configured addresses follow the listening port', async () => {
  const started = await startGate(upstream.origin, { extraUrls: ['http://100.99.1.1/'] })
  const port = started.gate.status().port
  assert.ok(started.gate.candidates().includes(`http://100.99.1.1:${String(port)}/`))
  const moved = await started.gate.rebind(0)
  assert.deepEqual(moved, { ok: true })
  const next = started.gate.status().port
  assert.notEqual(next, port)
  assert.ok(started.gate.candidates().includes(`http://100.99.1.1:${String(next)}/`))
  assert.ok(!started.gate.candidates().includes(`http://100.99.1.1:${String(port)}/`))
  await started.gate.close()
})
