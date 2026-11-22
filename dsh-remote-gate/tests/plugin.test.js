/**
 * Host-half behaviour tests for the remote-access gate.
 *
 * The fake context mirrors only the Cordis surface this plugin uses, so a call
 * to a removed Host API fails here instead of in a running GUI: the panel API
 * must answer under WebServer's own route admission, and forwarding must mint
 * the DSH cookie from the entry URL the authentication provider contributes over
 * `webserver/entry-url`.
 */

import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import { apply } from '../index.js'

const PASSWORD = 'correct horse battery staple'
const SIGNED_COOKIE = 'dsh-auth-test=signed-session'
const LAUNCH_TOKEN = 'test-launch-token'

/** Stand-in DSH listener: redeems the launch token, then requires the cookie. */
async function startUpstream() {
  const seen = []
  const exchanges = { minted: 0 }
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://upstream.invalid')
    seen.push({ url: req.url, host: req.headers.host, cookie: req.headers.cookie })
    if (url.pathname === '/' && url.searchParams.get('token') === LAUNCH_TOKEN) {
      exchanges.minted += 1
      res.writeHead(303, {
        location: './',
        'set-cookie': `${SIGNED_COOKIE}; Path=/; Max-Age=86400; HttpOnly; SameSite=Strict`,
      })
      res.end()
      return
    }
    if (!String(req.headers.cookie ?? '').includes(SIGNED_COOKIE)) {
      res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('dsh web authentication required\n')
      return
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<html><body>dsh app</body></html>')
  })
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve) })
  const { port } = server.address()
  return { server, seen, exchanges, origin: `http://127.0.0.1:${port}` }
}

/** The Cordis surface this plugin uses, plus the route it registers. */
function fakeContext(upstreamOrigin) {
  const disposers = []
  const logs = []
  const records = new Map()
  let route
  const ctx = {
    disposers,
    logs,
    logger: {
      info: (message) => { logs.push(['info', message]) },
      warn: (message) => { logs.push(['warn', message]) },
      error: (message) => { logs.push(['error', message]) },
    },
    webServer: {
      getOrigin: () => upstreamOrigin,
      register(candidate) {
        route = candidate
        return () => { route = undefined }
      },
    },
    credentials: {
      readRecord: async (key) => records.get(key),
      modifyRecord: async (key, mutate) => {
        const next = await mutate(records.get(key))
        if (next !== undefined) records.set(key, next)
        return next
      },
    },
    effect(factory) {
      disposers.push(factory())
    },
    emit(subject, event, baseUrl, entries) {
      if (subject !== ctx.webServer || event !== 'webserver/entry-url') return
      entries.push({ label: 'dsh web', url: `${baseUrl}/?token=${LAUNCH_TOKEN}`, open: true })
    },
  }
  return { ctx, route: () => route }
}

let upstream
let ctx
let gateBase

before(async () => {
  upstream = await startUpstream()
  const built = fakeContext(upstream.origin)
  ctx = built.ctx
  const plugin = await apply(ctx, { bindHost: '127.0.0.1', bindPort: 0, idleDays: 7, enabled: true })
  assert.equal(plugin, undefined)
  const route = built.route()
  assert.equal(route.kind, 'prefix')
  assert.equal(route.path, '/_remote-gate/api')
  // Anonymous would publish the gate's settings and password form.
  assert.equal(route.auth, 'required')
  const panel = createServer((req, res) => {
    void Promise.resolve(route.handler(req, res)).catch((error) => {
      if (res.headersSent) { res.destroy(); return }
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
      res.end(error instanceof Error ? error.message : String(error))
    })
  })
  await new Promise((resolve) => { panel.listen(0, '127.0.0.1', resolve) })
  ctx.panel = `http://127.0.0.1:${panel.address().port}`
  ctx.panelServer = panel
  const saved = await fetch(`${ctx.panel}/_remote-gate/api/password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: PASSWORD }),
  })
  assert.equal(saved.status, 200)
  const state = await saved.json()
  assert.equal(state.configured, true)
  assert.equal(state.status.listening, true)
  gateBase = `http://127.0.0.1:${state.status.port}`
})

after(async () => {
  for (const dispose of ctx.disposers.reverse()) await dispose?.()
  await new Promise((resolve) => { ctx.panelServer.close(resolve) })
  await new Promise((resolve) => { upstream.server.close(resolve) })
})

test('the panel API answers without a connection service', async () => {
  const response = await fetch(`${ctx.panel}/_remote-gate/api/state`, { headers: { accept: 'application/json' } })
  assert.equal(response.status, 200)
  const state = await response.json()
  assert.equal(state.configured, true)
  assert.equal(state.recordKey, 'dsh-remote-gate/settings')
  assert.equal(state.status.protocol, 'http')
  // Address probing is timing-dependent and covered by gate.test.js; only a
  // real failure (an error, or a warning about anything else) fails this test.
  const unexpected = ctx.logs.filter(([level, message]) =>
    level === 'error' || (level === 'warn' && !message.includes('did not answer as this gate')))
  assert.deepEqual(unexpected, [])
})

test('the panel changes the listening port and remembers the choice', async () => {
  const before = await fetch(`${ctx.panel}/_remote-gate/api/state`)
  const started = await before.json()
  const firstPort = started.status.port

  // Out-of-range values are refused and change nothing.
  for (const bad of [80, 70000, 'abc']) {
    const refused = await fetch(`${ctx.panel}/_remote-gate/api/settings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ bindPort: bad }),
    })
    assert.equal(refused.status, 400)
    assert.equal((await refused.json()).error, 'invalid-port')
  }

  const moved = await fetch(`${ctx.panel}/_remote-gate/api/settings`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ bindPort: 18090 }),
  })
  assert.equal(moved.status, 200)
  const state = await moved.json()
  assert.equal(state.status.port, 18090)
  assert.notEqual(state.status.port, firstPort)
  assert.ok(state.urls.every(url => url.includes(':18090/')))

  // The choice is in the credential record, not only in memory.
  const record = await ctx.credentials.readRecord('dsh-remote-gate/settings')
  assert.equal(record.payload.bindPort, 18090)

  // A port another listener holds is refused, and the gate keeps its own.
  const squatter = createServer((_req, res) => { res.end() })
  await new Promise((resolve) => { squatter.listen(0, '127.0.0.1', resolve) })
  const taken = squatter.address().port
  const refused = await fetch(`${ctx.panel}/_remote-gate/api/settings`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ bindPort: taken }),
  })
  assert.equal(refused.status, 409)
  assert.equal((await refused.json()).error, 'bind-failed')
  const after = await (await fetch(`${ctx.panel}/_remote-gate/api/state`)).json()
  assert.equal(after.status.port, 18090)
  await new Promise((resolve) => { squatter.closeAllConnections?.(); squatter.close(resolve) })

  // Leave the fixture on its original port for the forwarding test.
  await fetch(`${ctx.panel}/_remote-gate/api/settings`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ bindPort: Number(firstPort) }),
  })
  gateBase = `http://127.0.0.1:${String(firstPort)}`
})
test('forwarding mints the DSH cookie from the contributed entry URL', async () => {
  const login = await fetch(`${gateBase}/_gate/login?next=/`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: PASSWORD }),
    redirect: 'manual',
  })
  assert.equal(login.status, 303)
  const gateCookie = login.headers.getSetCookie().map(cookie => cookie.split(';', 1)[0]).join('; ')
  assert.match(gateCookie, /^dsh_gate=/)
  const page = await fetch(`${gateBase}/some/page`, {
    headers: { accept: 'text/html,application/xhtml+xml', cookie: gateCookie },
  })
  assert.equal(page.status, 200)
  assert.match(await page.text(), /dsh app/)
  assert.equal(upstream.exchanges.minted, 1)
  const forwarded = upstream.seen.at(-1)
  assert.equal(forwarded.host, new URL(upstream.origin).host)
  assert.match(String(forwarded.cookie), /dsh-auth-test=signed-session/)
  // The cookie is cached: a second visit must not redeem the token again.
  const again = await fetch(`${gateBase}/another`, {
    headers: { accept: 'text/html,application/xhtml+xml', cookie: gateCookie },
  })
  assert.equal(again.status, 200)
  assert.equal(upstream.exchanges.minted, 1)
})
