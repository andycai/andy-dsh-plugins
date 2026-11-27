/**
 * Host-half tests: the vault API against a real temporary directory.
 *
 * These are the rules that matter — confinement, atomic writes, conflict
 * detection, trash instead of deletion — so they are asserted against the file
 * system rather than a mock of it.
 */

import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  apply,
  createVaultApi,
  inside,
  isMarkdownName,
  readRoots,
  VaultError,
} from '../index.js'

/** A temporary vault, canonicalised the way the API reports it. */
async function makeVault() {
  const given = await mkdtemp(join(tmpdir(), 'mengzi-test-'))
  const api = createVaultApi()
  const info = await api.vault({ root: given })
  return { api, root: info.root, given }
}

/** Write a note and return its absolute path. */
async function note(root, rel, text) {
  const path = join(root, rel)
  await mkdir(join(path, '..'), { recursive: true })
  await writeFile(path, text, 'utf8')
  return path
}

test('a vault opens, canonicalises, and reports its name', async () => {
  const { api, root } = await makeVault()
  const info = await api.vault({ root })
  assert.equal(info.root, root)
  assert.equal(info.name, root.split('/').pop())
  await rm(root, { recursive: true, force: true })
})

test('a relative, empty or missing vault is refused', async () => {
  const api = createVaultApi()
  await assert.rejects(() => api.vault({ root: 'relative/path' }), error => error.code === 'invalid-root')
  await assert.rejects(() => api.vault({ root: '' }), error => error.code === 'invalid-root')
  await assert.rejects(() => api.vault({ root: '/definitely/not/here/mengzi' }), error => error.code === 'vault-missing')
})

test('the tree lists markdown notes only, folders first, skipping dot files and links', async () => {
  const { api, root } = await makeVault()
  await note(root, 'b.md', '# B')
  await note(root, 'a.md', '# A')
  await note(root, 'notes/c.md', '# C')
  await writeFile(join(root, 'notes/ignore.txt'), 'x')
  await writeFile(join(root, '.hidden.md'), '# hidden')
  await symlink('/etc', join(root, 'escape'))

  const tree = await api.tree({ root })
  assert.deepEqual(tree.entries.map(entry => entry.name), ['notes', 'a.md', 'b.md'])
  assert.deepEqual(tree.entries[0].children.map(entry => entry.name), ['c.md'])
  assert.equal(tree.counts.notes, 3)
  assert.equal(tree.counts.folders, 1)
  assert.equal(tree.entries[1].rel, 'a.md')
  await rm(root, { recursive: true, force: true })
})

test('reading returns text and the facts a conflict check needs', async () => {
  const { api, root } = await makeVault()
  const path = await note(root, 'note.md', '# Title\n\nBody\n')
  const value = await api.read({ root, path })
  assert.equal(value.text, '# Title\n\nBody\n')
  assert.equal(value.name, 'note.md')
  assert.equal(value.markdown, true)
  assert.ok(value.mtime > 0)
  assert.equal(value.size, Buffer.byteLength(value.text))
  await rm(root, { recursive: true, force: true })
})

test('binary files are refused rather than mangled', async () => {
  const { api, root } = await makeVault()
  const path = join(root, 'blob.md')
  await writeFile(path, Buffer.from([0x23, 0x00, 0x41]))
  await assert.rejects(() => api.read({ root, path }), error => error.code === 'binary')
  await rm(root, { recursive: true, force: true })
})

test('writing is atomic and detects a change made since the note was read', async () => {
  const { api, root } = await makeVault()
  const path = await note(root, 'n.md', 'one')
  const first = await api.read({ root, path })

  const written = await api.write({ root, path, text: 'two', baseMtime: first.mtime })
  assert.equal(await readFile(path, 'utf8'), 'two')
  assert.ok(written.mtime >= first.mtime)
  assert.equal(written.size, 3)

  await assert.rejects(
    () => api.write({ root, path, text: 'stale', baseMtime: first.mtime - 5000 }),
    error => error.code === 'conflict' && typeof error.details?.mtime === 'number',
  )
  // Without a baseline the write is a plain overwrite, which is what a caller
  // that never read the note asked for.
  await api.write({ root, path, text: 'three' })
  assert.equal(await readFile(path, 'utf8'), 'three')
  await rm(root, { recursive: true, force: true })
})

test('only markdown notes can be written, and oversized text is refused', async () => {
  const { api, root } = await makeVault()
  const textFile = join(root, 'notes.txt')
  await writeFile(textFile, 'hello')
  await assert.rejects(() => api.write({ root, path: textFile, text: 'x' }), error => error.code === 'not-markdown')
  const path = await note(root, 'n.md', 'x')
  await assert.rejects(
    () => api.write({ root, path, text: 'a'.repeat(3 * 1024 * 1024) }),
    error => error.code === 'too-large',
  )
  await rm(root, { recursive: true, force: true })
})

test('creating notes and folders refuses collisions and missing parents', async () => {
  const { api, root } = await makeVault()
  const created = await api.create({ root, path: join(root, 'a.md'), kind: 'note', text: '# A' })
  assert.equal(created.name, 'a.md')
  assert.equal(await readFile(join(root, 'a.md'), 'utf8'), '# A')

  await assert.rejects(() => api.create({ root, path: join(root, 'a.md'), kind: 'note' }), error => error.code === 'exists')
  await assert.rejects(() => api.create({ root, path: join(root, 'x', 'y.md'), kind: 'note' }), error => error.code === 'parent-missing')
  await assert.rejects(() => api.create({ root, path: join(root, 'no-ext'), kind: 'note' }), error => error.code === 'not-markdown')

  const folder = await api.create({ root, path: join(root, 'deep'), kind: 'folder' })
  assert.equal(folder.isDir, true)
  await assert.rejects(() => api.create({ root, path: join(root, 'deep'), kind: 'folder' }), error => error.code === 'exists')
  await rm(root, { recursive: true, force: true })
})

test('renaming moves notes and folders, and refuses to bury a folder in itself', async () => {
  const { api, root } = await makeVault()
  await note(root, 'dir/one.md', 'one')
  const renamed = await api.rename({ root, from: join(root, 'dir/one.md'), to: join(root, 'dir/two.md') })
  assert.equal(renamed.to, join(root, 'dir/two.md'))
  assert.equal(await readFile(join(root, 'dir/two.md'), 'utf8'), 'one')

  await assert.rejects(
    () => api.rename({ root, from: join(root, 'dir'), to: join(root, 'dir/inner') }),
    error => error.code === 'invalid-target',
  )
  await assert.rejects(
    () => api.rename({ root, from: join(root, 'dir/two.md'), to: join(root, 'dir/two.txt') }),
    error => error.code === 'not-markdown',
  )
  await note(root, 'other.md', 'x')
  await assert.rejects(
    () => api.rename({ root, from: join(root, 'other.md'), to: join(root, 'dir/two.md') }),
    error => error.code === 'exists',
  )
  await rm(root, { recursive: true, force: true })
})

test('deleting moves to .trash instead of unlinking, and never collides', async () => {
  const { api, root } = await makeVault()
  await note(root, 'sub/keep.md', 'first')
  const removed = await api.remove({ root, path: join(root, 'sub/keep.md') })
  assert.equal(removed.rel, '.trash/sub/keep.md')
  assert.equal(await readFile(removed.path, 'utf8'), 'first')
  await assert.rejects(() => api.read({ root, path: join(root, 'sub/keep.md') }), error => error.code === 'path-missing')

  await note(root, 'sub/keep.md', 'second')
  const again = await api.remove({ root, path: join(root, 'sub/keep.md') })
  assert.equal(again.rel, '.trash/sub/keep 2.md')
  assert.equal(await readFile(again.path, 'utf8'), 'second')
  await rm(root, { recursive: true, force: true })
})

test('search matches names and contents, with options, and reports the line', async () => {
  const { api, root } = await makeVault()
  await note(root, 'alpha.md', '# Alpha\n\nnothing here\n')
  await note(root, 'beta.md', '---\ntitle: Beta Note\n---\n\nneedle in a haystack\nsecond needle\n')
  await note(root, 'other.md', 'Needle with capital N\n')

  const insensitive = await api.search({ root, q: 'needle' })
  assert.deepEqual(insensitive.results.map(hit => hit.name).sort(), ['beta.md', 'other.md'])
  const beta = insensitive.results.find(hit => hit.name === 'beta.md')
  assert.equal(beta.line, 5)
  assert.equal(beta.title, 'Beta Note')
  assert.equal(beta.matches, 2)

  const sensitive = await api.search({ root, q: 'needle', case: '1' })
  assert.deepEqual(sensitive.results.map(hit => hit.name), ['beta.md'])

  const byName = await api.search({ root, q: 'alpha' })
  assert.equal(byName.results[0].name, 'alpha.md')
  assert.equal(byName.results[0].nameMatch, true)

  const regex = await api.search({ root, q: 'ne+dle', regex: '1' })
  assert.ok(regex.results.length >= 2)
  await assert.rejects(() => api.search({ root, q: '[unclosed', regex: '1' }), error => error.code === 'invalid-regex')
  await assert.rejects(() => api.search({ root, q: '   ' }), error => error.code === 'invalid-query')
  await rm(root, { recursive: true, force: true })
})

test('the link index resolves wiki-links, markdown links, aliases, headings and tags', async () => {
  const { api, root } = await makeVault()
  await note(root, 'home.md', [
    '# Home',
    '',
    'See [[notes/alpha]], [[beta|the beta note]], [[missing]],',
    '[[alpha#Details]] and [gamma](notes/gamma.md).',
    '',
    '#project #area/work',
    '',
  ].join('\n'))
  await note(root, 'notes/alpha.md', '# Alpha\n\n## Details\n\nBack to [[home]].\n')
  await note(root, 'notes/beta.md', 'Beta\n')
  await note(root, 'notes/gamma.md', 'Gamma\n')

  const index = await api.links({ root })
  const home = index.files.find(file => file.name === 'home.md')
  const paths = home.links.map(link => link.path).sort()
  // alpha is linked twice: once plainly and once with a heading, which are
  // two distinct edges.
  assert.deepEqual(paths, [
    join(root, 'notes/alpha.md'),
    join(root, 'notes/alpha.md'),
    join(root, 'notes/beta.md'),
    join(root, 'notes/gamma.md'),
    null,
  ].sort((left, right) => String(left).localeCompare(String(right))))
  assert.ok(home.links.some(link => link.heading === 'Details'))
  assert.ok(home.tags.includes('project'))
  assert.ok(home.tags.includes('area/work'))

  const alpha = index.files.find(file => file.name === 'alpha.md')
  assert.equal(alpha.links[0].path, join(root, 'home.md'))
  // Backlinks are the inverse of this table, so the pair must be symmetric.
  assert.ok(index.files.find(file => file.name === 'home.md').links.some(link => link.path === alpha.path))
  assert.ok(index.tags.some(tag => tag.tag === 'project' && tag.count === 1))
  await rm(root, { recursive: true, force: true })
})

test('paths outside the vault are refused, including through a symlink', async () => {
  const { api, root } = await makeVault()
  await assert.rejects(() => api.read({ root, path: '/etc/passwd' }), error => error.code === 'outside-vault')
  await assert.rejects(() => api.read({ root, path: '../escape.md' }), error => error.code === 'invalid-path')

  const outside = await mkdtemp(join(tmpdir(), 'mengzi-outside-'))
  await writeFile(join(outside, 'secret.md'), 'secret')
  await symlink(join(outside, 'secret.md'), join(root, 'link.md'))
  await assert.rejects(() => api.read({ root, path: join(root, 'link.md') }), error => error.code === 'outside-vault')
  await rm(root, { recursive: true, force: true })
  await rm(outside, { recursive: true, force: true })
})

test('an optional roots allow-list narrows which vaults may open', async () => {
  const { api, root } = await makeVault()
  const parent = root.split('/').slice(0, -1).join('/')
  const nested = root + '/inner'
  await mkdir(nested)
  const scoped = createVaultApi({ roots: [nested] })
  await assert.rejects(() => scoped.vault({ root }), error => error.code === 'outside-root')
  await assert.rejects(() => scoped.vault({ root: parent }), error => error.code === 'outside-root')
  const ok = await scoped.vault({ root: nested })
  assert.equal(ok.root, nested)
  assert.deepEqual(readRoots({ roots: [nested, 'relative', 42] }), [nested])
  assert.deepEqual(readRoots(undefined), [])
  await rm(root, { recursive: true, force: true })
  void api
})

test('the asset route only serves images', async () => {
  const { api, root } = await makeVault()
  await writeFile(join(root, 'pixel.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  const asset = await api.asset({ root, path: join(root, 'pixel.png') })
  assert.equal(asset.contentType, 'image/png')
  await note(root, 'n.md', 'x')
  await assert.rejects(() => api.asset({ root, path: join(root, 'n.md') }), error => error.code === 'unsupported')
  await rm(root, { recursive: true, force: true })
})

test('helpers behave: extension test, containment, and error shape', () => {
  assert.equal(isMarkdownName('a.md'), true)
  assert.equal(isMarkdownName('a.MARKDOWN'), true)
  assert.equal(isMarkdownName('a.mdx'), true)
  assert.equal(isMarkdownName('a.txt'), false)
  assert.equal(inside('/a', '/a/b'), true)
  assert.equal(inside('/a', '/a'), true)
  assert.equal(inside('/a', '/ab'), false)
  const error = new VaultError('x', 'y')
  assert.equal(error.status, 400)
  assert.equal(error.code, 'x')
})

test('the host half registers routes inside an effect and needs no webServer', () => {
  const registered = []
  const effect = factory => {
    const dispose = factory()
    registered.push(dispose)
    return dispose
  }
  const ctx = {
    effect,
    logger: { info: () => {}, warn: () => {} },
    webServer: {
      register: descriptor => {
        assert.equal(descriptor.auth, 'required')
        assert.ok(descriptor.path.startsWith('/api/mengzi/'))
        return () => {}
      },
    },
  }
  apply(ctx, {})
  // nine JSON routes plus the image route.
  assert.equal(registered.length, 10)

  // A headless profile has no webServer; apply must not throw.
  apply({ effect: () => () => {}, logger: { warn: () => {} } }, {})
})
