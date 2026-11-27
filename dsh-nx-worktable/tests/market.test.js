/**
 * The shipped catalog, its validation, and the install/remove operations.
 */

import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  CatalogError, CATEGORIES, installSpec, localized, parseCatalog, readCatalog, validateCatalog,
} from '../lib/catalog.js'
import { createMarket } from '../lib/market.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const INDEX_FILE = path.join(here, '..', 'workbench-index.json')

/** A minimal valid document a test can bend. */
function catalogDocument(overrides = {}) {
  return {
    format: 1,
    title: { en: 'Test', zh: '测试' },
    description: { en: 'd', zh: '说' },
    plugins: [{
      name: 'demo.workbench',
      title: { en: 'Demo', zh: '演示' },
      description: { en: 'does demo things', zh: '做演示' },
      category: 'productivity',
      version: '1.0.0',
      source: { type: 'registry' },
    }],
    ...overrides,
  }
}

test('the shipped catalog is valid, sorted and points at real packages', async () => {
  const catalog = await readCatalog(INDEX_FILE)
  assert.equal(catalog.format, 1)
  // This build ships three first-party workbenches. They are ordinary bundles —
  // the catalog names them, the profile installs them, and the frame does not
  // know them by name anywhere in its own code.
  assert.deepEqual(catalog.plugins.map(entry => entry.name), ['dsh-nx-files', 'dsh-nx-layout', 'dsh-nx-unity-ci'])
  for (const entry of catalog.plugins) {
    assert.equal(entry.source.type, 'local', `${entry.name} ships in this repository`)
    assert.equal(entry.webNative, true, `${entry.name} is Web-native, not a Desktop port`)
    const dir = installSpec(entry, { baseDir: path.dirname(INDEX_FILE) })
    const manifest = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'))
    assert.equal(manifest.name, entry.name)
    assert.equal(manifest.version, entry.version)
  }
})

test('the frame names no workbench in its own source', async () => {
  // The dogfood only proves something if the frame stays generic: a first-party
  // workbench must be reachable through the catalog and the registration API,
  // not because the frame grew a special case for it.
  const source = await readFile(path.join(path.dirname(INDEX_FILE), 'client.js'), 'utf8')
  for (const name of ['dsh-nx-files', 'dsh-nx-layout', 'dsh-nx-unity-ci']) {
    assert.equal(source.includes(name), false, `client.js must not mention ${name}`)
  }
})

test('every local entry a catalog names matches the package it points at', async () => {
  // Vacuous while the shipped catalog is empty, and the guard that matters the
  // moment an entry is added back: the install pins `expected: { name, version }`,
  // so a catalog drifting from the sibling manifest would fail every install with
  // an error that says nothing about the cause.
  const catalog = await readCatalog(INDEX_FILE)
  for (const entry of catalog.plugins) {
    if (entry.source.type !== 'local') continue
    const dir = installSpec(entry, { baseDir: path.dirname(INDEX_FILE) })
    const manifest = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'))
    assert.equal(manifest.name, entry.name, entry.name)
    assert.equal(manifest.version, entry.version, entry.name)
    assert.equal(manifest.dsh?.bundle?.patch !== undefined, true, `${entry.name} declares a bundle`)
  }
})

test('a local path resolves against the catalog directory, not the process cwd', () => {
  const entry = { source: { type: 'local', path: '../sibling' } }
  assert.equal(installSpec(entry, { baseDir: '/srv/catalog' }), path.resolve('/srv/catalog/../sibling'))
  assert.equal(installSpec({ source: { type: 'local', path: '/abs/path' } }, { baseDir: '/x' }), '/abs/path')
})

test('a git spec pins the commit and keeps an optional subdirectory', () => {
  const commit = '0123456789abcdef0123456789abcdef01234567'
  const base = {
    ...catalogDocument().plugins[0],
    source: { type: 'git', url: 'https://github.com/owner/repo', commit },
  }
  const plain = validateCatalog({ ...catalogDocument(), plugins: [base] }).plugins[0]
  assert.equal(installSpec(plain, { baseDir: '/tmp' }), `https://github.com/owner/repo#${commit}`)

  // A package inside a monorepo is the same repository at a subdirectory.
  const nested = validateCatalog({
    ...catalogDocument(),
    plugins: [{ ...base, source: { ...base.source, path: 'packages/my-workbench' } }],
  }).plugins[0]
  assert.equal(installSpec(nested, { baseDir: '/tmp' }), `https://github.com/owner/repo#${commit}&path:packages/my-workbench`)
  // The commit is normalised to lower case so two entries naming one commit match.
  const upper = validateCatalog({
    ...catalogDocument(),
    plugins: [{ ...base, source: { ...base.source, commit: commit.toUpperCase() } }],
  }).plugins[0]
  assert.equal(upper.source.commit, commit)
})

test('a registry spec carries the range when the catalog names one', () => {
  assert.equal(installSpec({ name: '@scope/demo', source: { type: 'registry' } }, { baseDir: '/x' }), '@scope/demo')
  assert.equal(
    installSpec({ name: '@scope/demo', source: { type: 'registry', range: '^1.2.0' } }, { baseDir: '/x' }),
    '@scope/demo@^1.2.0',
  )
})

test('validation refuses a document the page must not trust', () => {
  assert.throws(() => validateCatalog(null), CatalogError)
  assert.throws(() => validateCatalog({ ...catalogDocument(), format: 2 }), /unsupported catalog format/u)
  assert.throws(() => validateCatalog({ ...catalogDocument(), title: { en: 'x' } }), /localized title/u)
  assert.throws(() => validateCatalog({ ...catalogDocument(), plugins: 'no' }), /no plugin list/u)

  const bad = (patch) => () => validateCatalog(catalogDocument({ plugins: [{ ...catalogDocument().plugins[0], ...patch }] }))
  assert.throws(bad({ name: 'Bad Name' }), /invalid package name/u)
  assert.throws(bad({ title: { en: 'x' } }), /localized title/u)
  assert.throws(bad({ description: { zh: 'x' } }), /localized description/u)
  assert.throws(bad({ category: 'nope' }), /unknown category/u)
  assert.throws(bad({ source: undefined }), /needs a source/u)
  // A Git source is pinned by construction: an https (or shorthand) URL and a
  // full commit. Neither rule is advisory.
  assert.throws(bad({ source: { type: 'git' } }), /https or shorthand Git URL/u)
  assert.throws(bad({ source: { type: 'git', url: 'http://github.com/o/r', commit: 'a'.repeat(40) } }), /https or shorthand/u)
  assert.throws(bad({ source: { type: 'git', url: 'git@github.com:o/r.git', commit: 'a'.repeat(40) } }), /https or shorthand/u)
  assert.throws(bad({ source: { type: 'git', url: 'https://github.com/o/r', commit: 'main' } }), /full 40-character commit/u)
  assert.throws(bad({ source: { type: 'git', url: 'https://github.com/o/r', commit: 'a'.repeat(40), path: '../escape' } }), /invalid subdirectory/u)
  assert.throws(bad({ source: { type: 'svn' } }), /"local", "git" or "registry"/u)
  assert.throws(bad({ source: { type: 'local' } }), /needs a path/u)
  assert.throws(bad({ source: { type: 'registry', range: 'latest' } }), /semver range/u)
  assert.throws(bad({ version: 'one' }), /invalid version/u)

  assert.throws(
    () => validateCatalog(catalogDocument({
      plugins: [catalogDocument().plugins[0], catalogDocument().plugins[0]],
    })),
    /repeats the package/u,
  )
})

test('validation fills defaults and keeps only the fields the page uses', () => {
  const catalog = validateCatalog(catalogDocument({
    plugins: [{
      name: 'demo.workbench',
      title: { en: 'Demo', zh: '演示' },
      description: { en: 'd', zh: '说' },
      source: { type: 'registry' },
      extra: 'ignored',
    }],
  }))
  assert.equal(catalog.description.zh, '说')
  const [entry] = catalog.plugins
  assert.equal(entry.category, undefined)
  assert.equal(entry.webNative, false)
  assert.equal(entry.extra, undefined, 'unknown fields are dropped')
  assert.deepEqual(entry.source, { type: 'registry' })
})

test('unreadable or malformed JSON is a catalog error, not a crash', async () => {
  assert.throws(() => parseCatalog('{ nope'), /not valid JSON/u)
  const dir = await mkdtemp(path.join(tmpdir(), 'nxw-catalog-'))
  try {
    await assert.rejects(readCatalog(path.join(dir, 'absent.json')), /could not be read/u)
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, 'bad.json'), '[]', 'utf8')
    await assert.rejects(readCatalog(path.join(dir, 'bad.json')), /not an object/u)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('localized() falls back to English', () => {
  assert.equal(localized({ en: 'English', zh: '中文' }, 'zh'), '中文')
  assert.equal(localized({ en: 'English', zh: '中文' }, 'fr'), 'English')
  assert.equal(localized({ en: 'English' }, 'zh'), 'English')
  assert.equal(localized(undefined, 'en'), '')
})

test('categories cover the entries the catalog uses', async () => {
  const catalog = await readCatalog(INDEX_FILE)
  for (const entry of catalog.plugins) {
    if (entry.category === undefined) continue
    assert.ok(Object.hasOwn(CATEGORIES, entry.category), entry.category)
  }
})

/* ------------------------------------------------------------------ */
/* Install and remove.                                                 */
/* ------------------------------------------------------------------ */

/** A manager double that records calls. */
function fakeManager(result = { changed: true, application: 'applied', stage: 'install', target: 'x' }) {
  const calls = { install: [], remove: [] }
  return {
    calls,
    manager: {
      async installBundle(spec, options) {
        calls.install.push({ spec, options })
        return result
      },
      async removeBundle(name) {
        calls.remove.push(name)
        return result
      },
    },
  }
}

function makeMarket(overrides = {}) {
  const catalog = overrides.catalog ?? validateCatalog(catalogDocument())
  const baseDir = overrides.baseDir ?? here
  const fake = overrides.fake ?? fakeManager()
  const extraSources = overrides.sources ?? []
  const market = createMarket({
    sources: () => [
      ...(catalog === null ? [] : [{ catalog, baseDir }]),
      ...extraSources,
    ],
    manager: () => ('manager' in overrides ? overrides.manager : fake.manager),
    bundles: overrides.bundles ?? (async () => ({ available: true, bundles: [] })),
    locale: () => overrides.locale ?? 'zh',
  })
  return { market, fake, catalog, baseDir }
}

test('list() renders entry text in the requested locale and marks installability', async () => {
  const { market } = makeMarket({ locale: 'zh' })
  const listing = await market.list()
  assert.equal(listing.title, '测试')
  assert.equal(listing.manager, true)
  const [entry] = listing.entries
  assert.equal(entry.title, '演示')
  assert.equal(entry.description, '做演示')
  assert.equal(entry.source, 'registry')
  assert.equal(entry.installable, true)
  assert.equal(entry.installed, false)
})

test('list() reconciles what the profile reports', async () => {
  const { market } = makeMarket({
    bundles: async () => ({
      available: true,
      bundles: [{ name: 'demo.workbench', version: '0.9.0', installed: true, enabled: true, removable: true }],
    }),
  })
  const [entry] = (await market.list()).entries
  assert.equal(entry.installed, true)
  assert.equal(entry.installedVersion, '0.9.0')
  assert.equal(entry.updateAvailable, true, 'the catalog is newer than the install')
})

test('a missing local package is reported and not offered', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nxw-market-'))
  try {
    const catalog = validateCatalog(catalogDocument({
      plugins: [{
        name: 'ghost.workbench',
        title: { en: 'Ghost', zh: '幽灵' },
        description: { en: 'd', zh: '说' },
        source: { type: 'local', path: './absent' },
      }],
    }))
    const { market } = makeMarket({ catalog, baseDir: dir })
    const [entry] = (await market.list()).entries
    assert.equal(entry.installable, false)
    assert.match(entry.error, /directory is missing/u)

    await assert.rejects(market.install('ghost.workbench'), error => error.code === 'missing-package')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('install() pins the catalog version and enables the bundle', async () => {
  const { market, fake } = makeMarket()
  const result = await market.install('demo.workbench')
  assert.equal(result.name, 'demo.workbench')
  assert.deepEqual(fake.calls.install, [{
    spec: 'demo.workbench',
    options: { enabled: true, expected: { name: 'demo.workbench', version: '1.0.0' } },
  }])
})

test('install() passes only the build approvals the user granted', async () => {
  const { market, fake } = makeMarket()
  await market.install('demo.workbench', { approvedBuilds: ['esbuild', 42, 'sharp'] })
  assert.deepEqual(fake.calls.install[0].options.approvedBuilds, ['esbuild', 'sharp'])
  await market.install('demo.workbench')
  assert.equal('approvedBuilds' in fake.calls.install[1].options, false)
})

test('install() refuses a package the catalog does not list', async () => {
  const { market, fake } = makeMarket()
  // This is the security property: the browser names an entry, never a spec.
  await assert.rejects(market.install('evil-package'), error => error.code === 'not-in-catalog')
  assert.deepEqual(fake.calls.install, [])
})

test('install() refuses when the profile has no plugin manager', async () => {
  const { market } = makeMarket({ manager: undefined })
  await assert.rejects(market.install('demo.workbench'), error => error.code === 'no-manager' && error.status === 503)
  const listing = await market.list()
  assert.equal(listing.manager, false)
})

test('remove() goes through the manager and refuses unknown names', async () => {
  const { market, fake } = makeMarket()
  await market.remove('demo.workbench')
  assert.deepEqual(fake.calls.remove, ['demo.workbench'])
  await assert.rejects(market.remove('not-listed'), error => error.code === 'not-in-catalog')
})

test('a manager without removeBundle says so', async () => {
  const { market } = makeMarket({ manager: { installBundle: async () => ({}) } })
  await assert.rejects(market.remove('demo.workbench'), error => error.code === 'no-manager')
})

test('an unread catalog refuses every operation instead of guessing', async () => {
  const market = createMarket({
    sources: () => [],
    manager: () => ({ installBundle: async () => ({}), removeBundle: async () => ({}) }),
    bundles: async () => ({ available: true, bundles: [] }),
    locale: () => 'en',
  })
  await assert.rejects(market.list(), error => error instanceof CatalogError)
  await assert.rejects(market.install('demo.workbench'), error => error instanceof CatalogError)
})

test('a second source contributes entries and its own base directory', async () => {
  const remote = validateCatalog(catalogDocument({
    title: { en: 'Remote', zh: '远程' },
    plugins: [{
      name: 'remote.workbench',
      title: { en: 'Remote WB', zh: '远程工作台' },
      description: { en: 'd', zh: '说' },
      version: '2.0.0',
      source: { type: 'registry' },
    }],
  }))
  const { market, fake } = makeMarket({
    sources: [{ catalog: remote, baseDir: '/elsewhere', origin: 'https://example.test/index.json' }],
  })
  const listing = await market.list()
  assert.deepEqual(listing.entries.map(entry => entry.name), ['demo.workbench', 'remote.workbench'])
  assert.equal(listing.entries[1].origin, 'https://example.test/index.json')
  assert.equal(listing.entries[0].origin, undefined)
  assert.equal(listing.sources.length, 2)
  assert.equal(listing.sources[1].url, 'https://example.test/index.json')

  await market.install('remote.workbench')
  assert.equal(fake.calls.install[0].spec, 'remote.workbench')
  assert.deepEqual(fake.calls.install[0].options.expected, { name: 'remote.workbench', version: '2.0.0' })
})

test('a source that failed is reported beside the ones that loaded', async () => {
  const { market } = makeMarket({
    sources: [{ catalog: undefined, baseDir: here, origin: 'https://down.test/index.json', error: 'timeout' }],
  })
  const listing = await market.list()
  assert.deepEqual(listing.entries.map(entry => entry.name), ['demo.workbench'])
  assert.equal(listing.sources[1].error, 'timeout')
  assert.equal(listing.sources[1].entries, 0)
})
