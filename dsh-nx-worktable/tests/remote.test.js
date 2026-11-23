/**
 * Remote catalogs: what may be read, what must be refused, and what happens
 * when a source is unavailable.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { CatalogError, validateCatalog } from '../lib/catalog.js'
import { MAX_CATALOG_BYTES, RemoteCatalog, readRemoteCatalogs, readSources, remoteOnly } from '../lib/remote.js'

function document(overrides = {}) {
  return {
    format: 1,
    title: { en: 'Remote', zh: '远程' },
    description: { en: 'd', zh: '说' },
    plugins: [{
      name: 'remote.workbench',
      title: { en: 'Remote WB', zh: '远程工作台' },
      description: { en: 'd', zh: '说' },
      version: '1.0.0',
      source: { type: 'registry' },
    }],
    ...overrides,
  }
}

/** A fetch double. */
function fakeFetch(handler) {
  const calls = []
  return {
    calls,
    async fetch(url, init) {
      calls.push({ url, init })
      return handler(url, init)
    },
  }
}

const okBody = value => ({ ok: true, status: 200, text: async () => JSON.stringify(value) })

test('readSources keeps only absolute http(s) URLs, once each', () => {
  const urls = readSources([
    'https://a.test/index.json',
    '  https://a.test/index.json  ',
    'https://b.test/i.json',
    'http://insecure.test/i.json',
    'ftp://nope.test/i.json',
    '/local/path.json',
    'not a url',
    42,
    null,
  ])
  assert.deepEqual(urls, ['https://a.test/index.json', 'https://b.test/i.json', 'http://insecure.test/i.json'])
  assert.deepEqual(readSources(undefined), [])
  assert.deepEqual(readSources('https://a.test'), [])
})

test('remoteOnly refuses a catalog that names a local source', () => {
  const withLocal = validateCatalog(document({
    plugins: [{
      name: 'local.workbench',
      title: { en: 'L', zh: 'L' },
      description: { en: 'd', zh: '说' },
      source: { type: 'local', path: '../somewhere' },
    }],
  }))
  assert.throws(() => remoteOnly(withLocal, 'https://a.test/i.json'), /may only name registry packages/u)
})

test('a valid remote catalog is read and its entries are kept', async () => {
  const fake = fakeFetch(() => okBody(document()))
  const reader = new RemoteCatalog('https://a.test/index.json', { fetch: fake.fetch })
  assert.equal(await reader.refresh(), true)
  assert.equal(reader.error, undefined)
  assert.equal(reader.catalog.plugins[0].name, 'remote.workbench')
  assert.equal(fake.calls[0].url, 'https://a.test/index.json')
  assert.equal(fake.calls[0].init.headers.accept, 'application/json')
})

test('plain HTTP is refused: a catalog decides what gets installed', async () => {
  const fake = fakeFetch(() => okBody(document()))
  const reader = new RemoteCatalog('http://insecure.test/i.json', { fetch: fake.fetch })
  assert.equal(await reader.refresh(), false)
  assert.match(reader.error, /must use https/u)
  assert.equal(fake.calls.length, 0, 'the insecure URL is never fetched')
})

test('an unreachable or invalid source records a reason instead of throwing', async () => {
  for (const [label, handler, pattern] of [
    ['http error', () => ({ ok: false, status: 503, text: async () => '' }), /HTTP 503/u],
    ['not json', () => ({ ok: true, status: 200, text: async () => '<html>' }), /not valid JSON/u],
    ['wrong shape', () => okBody({ format: 9 }), /unsupported catalog format/u],
    ['network', () => { throw new Error('getaddrinfo ENOTFOUND') }, /ENOTFOUND/u],
  ]) {
    const reader = new RemoteCatalog('https://a.test/i.json', { fetch: fakeFetch(handler).fetch })
    assert.equal(await reader.refresh(), false, label)
    assert.match(reader.error, pattern, label)
  }
})

test('an oversized body is refused before parsing', async () => {
  const huge = 'x'.repeat(MAX_CATALOG_BYTES + 10)
  const reader = new RemoteCatalog('https://a.test/i.json', {
    fetch: fakeFetch(() => ({ ok: true, status: 200, text: async () => huge })).fetch,
  })
  assert.equal(await reader.refresh(), false)
  assert.match(reader.error, /size limit/u)
})

test('a failed refresh keeps the catalog it read before', async () => {
  let answer = okBody(document())
  const fake = fakeFetch(() => answer)
  const reader = new RemoteCatalog('https://a.test/index.json', { fetch: fake.fetch })
  await reader.refresh()
  assert.equal(reader.catalog.plugins.length, 1)

  answer = { ok: false, status: 500, text: async () => '' }
  assert.equal(await reader.refresh(), false)
  assert.equal(reader.catalog.plugins.length, 1, 'the previous catalog survives')
  assert.match(reader.error, /HTTP 500/u)
})

test('readRemoteCatalogs reads every source and warns about failures', async () => {
  const warnings = []
  const fake = fakeFetch(url => (url.includes('good') ? okBody(document()) : { ok: false, status: 500, text: async () => '' }))
  const readers = await readRemoteCatalogs(
    ['https://good.test/i.json', 'https://bad.test/i.json'],
    { fetch: fake.fetch, onWarning: message => warnings.push(message) },
  )
  assert.equal(readers.length, 2)
  assert.equal(readers[0].catalog.plugins.length, 1)
  assert.equal(readers[0].error, undefined)
  assert.equal(readers[1].catalog, undefined)
  assert.match(readers[1].error, /HTTP 500/u)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /bad\.test/u)
})

test('a remote catalog may not smuggle in a local path', async () => {
  const smuggled = document({
    plugins: [{
      name: 'sneaky.workbench',
      title: { en: 'S', zh: 'S' },
      description: { en: 'd', zh: '说' },
      source: { type: 'local', path: '/etc' },
    }],
  })
  const reader = new RemoteCatalog('https://a.test/i.json', { fetch: fakeFetch(() => okBody(smuggled)).fetch })
  assert.equal(await reader.refresh(), false)
  assert.ok(reader.error instanceof Error ? true : /local source/u.test(reader.error))
  assert.equal(reader.catalog, undefined)
})

test('CatalogError is the single refusal type', () => {
  const error = new CatalogError('nope')
  assert.equal(error.name, 'CatalogError')
  assert.equal(error.code, 'invalid-catalog')
})
