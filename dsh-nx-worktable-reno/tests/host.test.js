/**
 * The Host route that serves the vendored business page.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { apply, name, inject } from '../index.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const PAGE_FILE = path.join(here, '..', 'workbench.html')

/** A Host context that records the routes the plugin registers. */
function makeContext() {
  const routes = []
  const effects = []
  const logs = []
  return {
    routes,
    logs,
    ctx: {
      logger: { info: message => logs.push(message), warn: message => logs.push(message) },
      effect(factory) {
        const dispose = factory()
        effects.push(dispose)
        return dispose
      },
      webServer: {
        register(route) {
          routes.push(route)
          return () => {}
        },
      },
    },
  }
}

/** A response recorder with the members a Node handler touches. */
function makeResponse() {
  return {
    status: 0,
    headers: {},
    body: '',
    headersSent: false,
    writeHead(status, headers) {
      this.status = status
      this.headers = headers
      this.headersSent = true
    },
    end(body) {
      this.body = body === undefined ? '' : String(body)
    },
  }
}

async function serve(pathname, method = 'GET') {
  const { ctx, routes } = makeContext()
  await apply(ctx)
  const [route] = routes
  const res = makeResponse()
  await route.handler({ method, url: pathname }, res)
  return { route, res }
}

test('the plugin declares the services and name the profile needs', () => {
  assert.equal(name, 'nx-worktable-reno')
  assert.deepEqual(inject, ['webServer'])
})

test('it registers one authenticated route, not a broad surface', async () => {
  const { ctx, routes } = makeContext()
  await apply(ctx)
  assert.equal(routes.length, 1)
  const [route] = routes
  assert.equal(route.kind, 'prefix')
  assert.equal(route.path, '/_nx-worktable-reno')
  assert.equal(route.auth, 'required', 'the page reads and writes the user\'s own data')
})

test('it serves the vendored page as UTF-8 HTML, uncached', async () => {
  const { res } = await serve('/_nx-worktable-reno/workbench.html')
  assert.equal(res.status, 200)
  assert.equal(res.headers['content-type'], 'text/html; charset=utf-8')
  assert.equal(res.headers['cache-control'], 'no-cache', 'an upgrade must not keep serving the old page')
  assert.equal(res.headers['x-content-type-options'], 'nosniff')
  assert.equal(res.body, readFileSync(PAGE_FILE, 'utf8'), 'the route serves the file byte for byte')
})

test('another path under the prefix is not served', async () => {
  const { res } = await serve('/_nx-worktable-reno/../../etc/passwd')
  assert.equal(res.status, 404)
  assert.equal(JSON.parse(res.body).error, 'not-found')

  const index = await serve('/_nx-worktable-reno/')
  assert.equal(index.res.status, 404)
})

test('a non-GET method is refused', async () => {
  for (const method of ['POST', 'PUT', 'DELETE', 'HEAD']) {
    const { res } = await serve('/_nx-worktable-reno/workbench.html', method)
    assert.equal(res.status, 405, method)
    assert.equal(JSON.parse(res.body).error, 'method-not-allowed')
  }
})

test('the served page is the vendored renovation app, unchanged', () => {
  const html = readFileSync(PAGE_FILE, 'utf8')
  assert.match(html, /<title>装修工作台<\/title>/u)
  // The five screens the upstream package ships.
  for (const page of ['p-home', 'p-progress', 'p-todo', 'p-budget', 'p-insp']) {
    assert.ok(html.includes(`id="${page}"`), `missing screen ${page}`)
  }
  // Its own storage namespace, so it cannot collide with the frame's keys.
  assert.match(html, /dsh_zx_profile_v3/u)
  // It must stay self-contained: no remote script, stylesheet or font.
  assert.doesNotMatch(html, /<script[^>]+src=/u)
  assert.doesNotMatch(html, /<link[^>]+href=/u)
  const external = [...html.matchAll(/https?:\/\/[^\s"')]+/gu)].map(match => match[0])
  assert.deepEqual([...new Set(external)], ['http://www.w3.org/2000/svg'], 'only the SVG namespace, no network fetch')
})

test('the licence travels with the vendored page', () => {
  const licence = readFileSync(path.join(here, '..', 'LICENSE'), 'utf8')
  assert.match(licence, /MIT License/u)
  assert.match(licence, /cinderzhan/u)
  const notice = readFileSync(path.join(here, '..', 'NOTICE.md'), 'utf8')
  assert.match(notice, /dsh-zhuangxiu-workbench/u)
  assert.match(notice, /79cf6ace1abbd8d98e6eccc25e35caa174b016202974224d8f78b901dce2d330/u)
})
