/**
 * Behaviour tests for the remote gate: sign-in, cookie sessions, idle expiry,
 * password setup, lockout, and forwarding to an upstream that requires its own
 * credential. Runs against plain node:http servers; run with
 * `node --test tests/`.
 */

import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import { Gate, safeNext } from '../gate.js'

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
  const started = await startGate(upstream.origin, { idleDays: 1, idleMs: 120 })
  const login = await call(started.base, '/_gate/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: PASSWORD }).toString(),
  })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  for (let round = 0; round < 3; round += 1) {
    await new Promise(resolve => setTimeout(resolve, 60))
    const response = await call(started.base, '/', { ...htmlNavigation, headers: { ...htmlNavigation.headers, cookie } })
    assert.equal(response.status, 200, 'a request inside the idle window keeps the session')
  }
  await new Promise(resolve => setTimeout(resolve, 180))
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
