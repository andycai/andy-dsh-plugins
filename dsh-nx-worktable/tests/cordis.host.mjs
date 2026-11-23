/**
 * Activation against the real Cordis runtime.
 *
 * The unit tests load the plugin with a hand-written context, which proves the
 * handler works but not that the *wiring* does: that `ctx.effect` unregisters
 * the route on unload, that `ctx.inject` resolves an optional manager, and that
 * a missing manager degrades instead of failing activation.
 *
 * This is a build-time check, not part of `npm test`: Cordis belongs to the DSH
 * installation, not to this package.
 *
 *   node tests/cordis.host.mjs --cordis <path to @deepseek-ai/cordis>
 */

import { mkdtemp, rm } from 'node:fs/promises'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as plugin from '../index.js'

/** The workbench template, the one package this build ships as a package. */
const TEMPLATE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'workbench')

const args = process.argv.slice(2)
const index = args.findIndex(arg => arg === '--cordis')
const cordisRoot = index >= 0 ? args[index + 1] : undefined

if (cordisRoot === undefined) {
  console.log('cordis.host: skipped (pass --cordis <path to @deepseek-ai/cordis>)')
  process.exit(0)
}

let Context
let Service
try {
  const module = await import(pathToFileURL(path.join(cordisRoot, 'lib', 'index.js')).href)
  Context = module.Context
  Service = module.Service
} catch (error) {
  console.log(`cordis.host: skipped (cannot import Cordis from ${cordisRoot}): ${error.message}`)
  process.exit(0)
}

let failures = 0
let checks = 0
function expect(label, condition, detail) {
  checks += 1
  if (condition) {
    console.log(`  ok  ${label}`)
    return
  }
  failures += 1
  console.log(`  FAIL ${label}${detail === undefined ? '' : `: ${detail}`}`)
}

/** The Host services this plugin declares, as real Cordis services. */
const routes = []
class WebServer extends Service {
  constructor(ctx) { super(ctx, 'webServer') }
  register(route) {
    routes.push(route)
    return () => { routes.splice(routes.indexOf(route), 1) }
  }
}

class PluginManager extends Service {
  constructor(ctx) { super(ctx, 'pluginManager') }
  async listBundles() {
    return [{
      name: 'demo.workbench', version: '1.0.0', availability: 'profile', official: false,
      enabled: true, installed: true, removable: true, rows: [], overrides: [],
    }]
  }
  async installBundle(spec) { return { application: 'restart-required', stage: 'install', changed: true, target: spec } }
  async removeBundle(name) { return { application: 'applied', stage: 'remove', changed: true, target: name } }
}

/** Boot one Host-shaped composition and return its route and teardown. */
async function boot({ withManager }) {
  routes.length = 0
  const dataDir = await mkdtemp(path.join(tmpdir(), 'nxw-cordis-'))
  const root = new Context()
  root.plugin(WebServer)
  if (withManager) root.plugin(PluginManager)
  const fiber = root.plugin(plugin, { dataDir })
  await fiber
  // `await fiber` settles at activation; an async apply may still be finishing.
  for (let attempt = 0; attempt < 100 && routes.length === 0; attempt += 1) {
    await new Promise(resolve => { setTimeout(resolve, 5) })
  }
  return {
    route: routes[0],
    routes,
    fiber,
    async stop() {
      await fiber.dispose()
      await rm(dataDir, { recursive: true, force: true })
    },
  }
}

/** Ask one route over a real socket. */
async function serve(route) {
  const server = http.createServer((req, res) => { void route.handler(req, res) })
  await new Promise(resolve => { server.listen(0, '127.0.0.1', resolve) })
  const base = `http://127.0.0.1:${server.address().port}${route.path}/api`
  return {
    async json(pathname, init) {
      const response = await fetch(base + pathname, init)
      return { status: response.status, body: await response.json() }
    },
    close() { server.close() },
  }
}

console.log('cordis.host: with a plugin manager')
{
  const composition = await boot({ withManager: true })
  expect('the route is registered with its prefix', composition.route?.path === '/_nx-worktable', String(composition.route?.path))
  expect('the route requires authentication', composition.route?.auth === 'required', String(composition.route?.auth))

  const http_ = await serve(composition.route)
  const state = await http_.json('/state')
  expect('the document is served', state.status === 200 && state.body.ok === true, JSON.stringify(state.body).slice(0, 80))

  const bundles = await http_.json('/bundles')
  expect('the manager is reached through ctx.inject',
    bundles.body.available === true && bundles.body.bundles[0].name === 'demo.workbench',
    JSON.stringify(bundles.body).slice(0, 120))

  const catalog = await http_.json('/catalog')
  expect('the shipped catalog is served', catalog.status === 200 && Array.isArray(catalog.body.catalog?.entries),
    JSON.stringify(catalog.body).slice(0, 120))
  expect('it reports the manager, so the page can offer installs',
    catalog.body.catalog.manager === true, JSON.stringify(catalog.body.catalog?.manager))

  // The shipped catalog names no entries, so installation is asked for
  // something it cannot know: the route must refuse by name rather than pass an
  // arbitrary spec to the manager.
  const refused = await http_.json('/market/install', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'nope' }),
  })
  expect('an entry the catalog does not list is refused as 404', refused.status === 404, String(refused.status))
  expect('and the refusal names the code', refused.body.error?.code === 'not-in-catalog', JSON.stringify(refused.body))

  // A package the user points at is a different route, and the one that still
  // reaches the manager with the shipped catalog empty.
  const authored = await http_.json('/author/install', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dir: TEMPLATE_DIR }),
  })
  expect('a directory the user picks can be installed', authored.status === 200, JSON.stringify(authored.body).slice(0, 140))
  expect('and its outcome is reported', authored.body.result?.change?.application === 'restart-required',
    JSON.stringify(authored.body).slice(0, 140))

  const checked = await http_.json('/author/check', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dir: TEMPLATE_DIR }),
  })
  expect('the template this build ships passes its own check', checked.body.result?.ok === true,
    JSON.stringify(checked.body).slice(0, 200))

  http_.close()
  await composition.stop()
  expect('unloading removes the route', composition.routes.length === 0, String(composition.routes.length))
}

console.log('cordis.host: without a plugin manager')
{
  const composition = await boot({ withManager: false })
  expect('activation still succeeds', composition.route !== undefined)
  const http_ = await serve(composition.route)
  const bundles = await http_.json('/bundles')
  expect('the absence of a manager is reported, not thrown',
    bundles.status === 200 && bundles.body.available === false, JSON.stringify(bundles.body).slice(0, 120))
  const catalog = await http_.json('/catalog')
  expect('the catalog says there is no manager', catalog.body.catalog.manager === false)
  http_.close()
  await composition.stop()
}

console.log(`\ncordis.host: ${String(checks - failures)}/${String(checks)} checks passed`)
if (failures > 0) process.exit(1)
console.log('cordis.host: ok')
