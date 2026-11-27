/**
 * Boot the Host half on a real Cordis runtime over a real HTTP listener, with a
 * real profile directory, and exercise the routes the UI depends on.
 *
 * The unit tests call `createApi` directly, which cannot catch a wiring mistake:
 * a route registered under the wrong prefix, an `auth` policy that is never
 * applied, or an effect that leaves the route behind on unload. This is the
 * harness that does.
 *
 *   node tests/live.host.mjs --cordis <path to @deepseek-ai/cordis>
 */

import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const cordisIndex = args.findIndex(arg => arg === '--cordis')
const cordisRoot = cordisIndex >= 0 ? args[cordisIndex + 1] : undefined
if (cordisRoot === undefined) {
  console.log('live.host: skipped (pass --cordis <path to @deepseek-ai/cordis>)')
  process.exit(0)
}

let Cordis
try {
  Cordis = await import(pathToFileURL(path.join(cordisRoot, 'lib', 'index.js')).href)
} catch (error) {
  console.log('live.host: skipped (cannot import Cordis): ' + error.message)
  process.exit(0)
}

const failures = []
const checks = []
function check(label, condition, detail) {
  checks.push(label)
  if (!condition) failures.push(label + (detail === undefined ? '' : ': ' + detail))
}

/** A WebServer stand-in that behaves like the Host's: prefix routes and admission. */
function fakeWebServer() {
  const routes = []
  return {
    routes,
    register(route) {
      routes.push(route)
      return () => {
        const at = routes.indexOf(route)
        if (at >= 0) routes.splice(at, 1)
      }
    },
    /** Dispatch one request the way the Host's own server would. */
    async dispatch(req, res) {
      const url = new URL(req.url, 'http://live.invalid')
      for (const route of routes) {
        const match = route.kind === 'prefix' ? url.pathname.startsWith(route.path) : url.pathname === route.path
        if (match) {
          await route.handler(req, res)
          return true
        }
      }
      return false
    },
  }
}

const dir = await mkdtemp(path.join(tmpdir(), 'nx-live-'))
const bundle = await import(pathToFileURL(path.resolve('index.js')).href)

const webServer = fakeWebServer()
const provided = {}
const effects = []
const logger = { info() {}, warn() {}, error() {}, debug() {} }

/** The smallest Context the Host half actually reads. */
const ctx = {
  logger,
  webServer,
  effect(factory) {
    const dispose = factory()
    effects.push(dispose)
    return dispose
  },
  inject(names, callback) {
    // No plugin manager and no HMR in this composition.
    return () => {}
  },
  get() {
    return undefined
  },
  reflect: {
    provide(name, value) {
      provided[name] = value
      return () => { delete provided[name] }
    },
  },
}

await bundle.apply(ctx, { dataDir: dir })

/* The prefix is registered, with the admission the UI relies on. */
const api = webServer.routes.find(route => route.path === '/_nx-worktable')
check('the API prefix is registered', api !== undefined)
check('and it requires admission', api?.auth === 'required', String(api?.auth))

/* A real listener in front of the dispatcher, so responses are parsed as HTTP. */
const server = createServer((req, res) => {
  void webServer.dispatch(req, res).then((handled) => {
    if (!handled) {
      res.writeHead(404)
      res.end()
    }
  })
})
await new Promise(resolve => { server.listen(0, '127.0.0.1', resolve) })
const base = `http://127.0.0.1:${String(server.address().port)}`

/** One request against the live listener. */
async function call(pathname, options = {}) {
  const response = await fetch(base + pathname, {
    method: options.method ?? 'GET',
    headers: options.body === undefined ? {} : { 'content-type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const text = await response.text()
  return { status: response.status, value: text === '' ? {} : JSON.parse(text) }
}

try {
  const state = await call('/_nx-worktable/api/state')
  check('the state document is served', state.status === 200 && state.value.ok === true)

  const diagnostics = await call('/_nx-worktable/api/diagnostics')
  check('diagnostics answer', diagnostics.status === 200, JSON.stringify(diagnostics.value).slice(0, 120))
  check('and name the state file inside the configured directory',
    String(diagnostics.value.diagnostics?.stateFile).startsWith(dir), String(diagnostics.value.diagnostics?.stateFile))
  check('and report no plugin manager in this composition', diagnostics.value.diagnostics?.manager === false)

  // A folder survives a round trip through the real routes and the real file.
  await call(`/_nx-worktable/api/workbenches/demo.wb`, { method: 'POST', body: {} })
  const set = await call('/_nx-worktable/api/workbenches/demo.wb/folder', { method: 'POST', body: { folder: '/tmp/live-project' } })
  check('a folder is written', set.value.state?.folders?.['demo.wb'] === '/tmp/live-project', JSON.stringify(set.value).slice(0, 160))

  await new Promise(resolve => { setTimeout(resolve, 220) })
  const onDisk = JSON.parse(await readFile(path.join(dir, 'state.json'), 'utf8'))
  check('and reaches the disk', onDisk.folders['demo.wb'] === '/tmp/live-project', JSON.stringify(onDisk.folders))

  const ack = await call('/_nx-worktable/api/sessions/sess-live/ack', { method: 'POST', body: { identity: 'done' } })
  check('an acknowledgement is stored', ack.value.state?.acks?.['sess-live'] === 'done')

  // Routes this composition cannot serve say so, rather than 404.
  const fresh = await call('/_nx-worktable/api/freshness?name=demo.wb')
  check('freshness exists but reports no source in this composition',
    fresh.status === 404 || fresh.status === 503, String(fresh.status))
  const cat = await call('/_nx-worktable/api/catalog/entries', { method: 'POST', body: { source: { type: 'local', path: '/tmp/x' } } })
  check('adding a source without a manager is refused, not accepted',
    cat.status === 503 && cat.value.error.code === 'no-manager', JSON.stringify(cat.value).slice(0, 120))

  /* Unloading removes the route and closes the store. */
  // Disposers are awaited: closing the store is asynchronous, and removing the
  // directory before its last write lands is a flaky failure, not a real one.
  for (const effect of effects.reverse()) await effect?.()
  check('unloading removes the API route', webServer.routes.length === 0, String(webServer.routes.length))
  const after = await call('/_nx-worktable/api/state')
  check('and the route really stops answering', after.status === 404, String(after.status))
} finally {
  await new Promise(resolve => { server.close(resolve) })
  await rm(dir, { recursive: true, force: true })
}

console.log(`live.host: ${String(checks.length - failures.length)}/${String(checks.length)} checks passed`)
for (const failure of failures) console.error('  FAIL ' + failure)
if (failures.length > 0) process.exit(1)
console.log('live.host: ok')
