/**
 * The catalog the user builds from the market.
 *
 * It is a second file beside the state document, and the rules that matter are
 * the boring ones: an entry survives a restart, a broken file does not take the
 * market down with it, and a Git entry keeps its commit.
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { UserCatalog, emptyCatalog, parseUserCatalog, userCatalogFile } from '../lib/usercatalog.js'

const COMMIT = '0123456789abcdef0123456789abcdef01234567'

function entry(name, patch = {}) {
  return {
    name,
    title: { en: name, zh: name },
    description: { en: 'd', zh: 'd' },
    source: { type: 'local', path: '/tmp/' + name },
    ...patch,
  }
}

async function withCatalog(run) {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-usercatalog-'))
  const file = userCatalogFile(path.join(dir, 'state.json'))
  const catalog = new UserCatalog(file, { onError: () => {} })
  try {
    await run({ catalog, file, dir })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('the user catalog lives beside the state document', () => {
  assert.equal(userCatalogFile('/data/nx-worktable/state.json'), path.join('/data/nx-worktable', 'catalog.json'))
})

test('an added entry is written, and a new instance reads it back', async () => {
  await withCatalog(async ({ catalog, file }) => {
    await catalog.load()
    assert.deepEqual(catalog.catalog.plugins, [])
    await catalog.add(entry('dsh-nx-files'))
    const raw = JSON.parse(await readFile(file, 'utf8'))
    assert.equal(raw.plugins.length, 1)
    assert.equal(raw.plugins[0].name, 'dsh-nx-files')

    const reopened = new UserCatalog(file)
    await reopened.load()
    assert.deepEqual(reopened.catalog.plugins.map(item => item.name), ['dsh-nx-files'])
  })
})

test('adding one name twice replaces it instead of listing it twice', async () => {
  await withCatalog(async ({ catalog }) => {
    await catalog.add(entry('a', { version: '1.0.0' }))
    await catalog.add(entry('a', { version: '2.0.0' }))
    assert.equal(catalog.catalog.plugins.length, 1)
    assert.equal(catalog.catalog.plugins[0].version, '2.0.0')
  })
})

test('removing something absent is not an error', async () => {
  await withCatalog(async ({ catalog }) => {
    await catalog.add(entry('a'))
    const after = await catalog.remove('b')
    assert.equal(after.plugins.length, 1)
    const empty = await catalog.remove('a')
    assert.deepEqual(empty.plugins, [])
  })
})

test('a Git entry keeps its pinned commit and subdirectory', async () => {
  await withCatalog(async ({ catalog }) => {
    await catalog.add(entry('nested', {
      source: { type: 'git', url: 'https://github.com/o/r', commit: COMMIT, path: 'packages/nested' },
    }))
    const [stored] = catalog.catalog.plugins
    assert.equal(stored.source.commit, COMMIT)
    assert.equal(stored.source.path, 'packages/nested')
    // The validator runs on the whole document, so a bad row cannot slip in.
    await assert.rejects(async () => catalog.add(entry('bad', { source: { type: 'git', url: 'https://github.com/o/r', commit: 'main' } })))
  })
})

test('a broken file reports and starts empty rather than blanking the market', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-usercatalog-broken-'))
  try {
    const file = userCatalogFile(path.join(dir, 'state.json'))
    await writeFile(file, '{ not json', 'utf8')
    const messages = []
    const catalog = new UserCatalog(file, { onError: message => messages.push(message) })
    await catalog.load()
    assert.deepEqual(catalog.catalog.plugins, [])
    assert.equal(messages.length, 1)
    // The next write repairs the file.
    await catalog.add(entry('a'))
    const repaired = new UserCatalog(file)
    await repaired.load()
    assert.deepEqual(repaired.catalog.plugins.map(item => item.name), ['a'])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('a bare entry list from an older file is accepted', () => {
  const parsed = parseUserCatalog([entry('x')])
  assert.deepEqual(parsed.plugins.map(item => item.name), ['x'])
  assert.deepEqual(emptyCatalog().plugins, [])
})
