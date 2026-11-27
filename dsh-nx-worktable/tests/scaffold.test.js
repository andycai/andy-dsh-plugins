/**
 * Creating a workbench package from the template, and installing one from a
 * directory the user picked.
 */

import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  ScaffoldError, createWorkbench, looksLikeWorkbench, readTemplateValues,
} from '../lib/scaffold.js'
import { createAuthoring } from '../lib/authoring.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const BUNDLE_DIR = path.join(here, '..')
const TEMPLATE_DIR = path.join(BUNDLE_DIR, 'templates', 'workbench')

/** A temporary parent directory for one test. */
async function scratch(run) {
  const dir = await mkdtemp(path.join(tmpdir(), 'nxw-scaffold-'))
  try {
    await run(dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('readTemplateValues validates and derives the row id', () => {
  const values = readTemplateValues({ name: 'my-workbench', title: 'My workbench', description: 'does things' })
  assert.deepEqual(values, {
    name: 'my-workbench',
    slug: 'my-workbench',
    title: 'My workbench',
    panelTitle: 'My workbench',
    description: 'does things',
  })

  // A scoped name cannot be a Cordis row id, so the id is the bare segment.
  assert.equal(readTemplateValues({ name: '@me/my-workbench', title: 'X' }).slug, 'my-workbench')
  // An empty description falls back to the title rather than rendering blank.
  assert.equal(readTemplateValues({ name: 'a', title: 'T' }).description, 'T')
  assert.equal(readTemplateValues({ name: 'a', title: 'T', panelTitle: 'P' }).panelTitle, 'P')

  for (const [input, pattern] of [
    [{ name: 'Bad Name', title: 'T' }, /lowercase npm package name/u],
    [{ name: 'My-Workbench', title: 'T' }, /lowercase npm package name/u],
    [{ name: 'ok', title: '' }, /title is required/u],
    [{ name: 'ok', title: 'x'.repeat(61) }, /at most 60/u],
    [{ name: 'ok', title: 'T', description: 'x'.repeat(281) }, /at most 280/u],
    [{ name: '@scope/9bad', title: 'T' }, /id like my-workbench/u],
  ]) {
    assert.throws(() => readTemplateValues(input), error => error instanceof ScaffoldError && pattern.test(error.message))
  }
})

test('the template fills every placeholder in every file', async () => {
  await scratch(async dir => {
    const target = path.join(dir, 'my-workbench')
    const result = await createWorkbench({
      templateDir: TEMPLATE_DIR,
      targetDir: target,
      values: readTemplateValues({ name: 'my-workbench', title: 'My workbench', description: 'does things' }),
    })
    assert.deepEqual(result.files.sort(), [
      'README.md', 'client.js', 'cordis.patch.yml', 'icon.svg', 'index.js',
      'locale/en.json', 'locale/zh.json', 'package.json', 'tests/workbench.test.js',
    ])

    const manifest = JSON.parse(await readFile(path.join(target, 'package.json'), 'utf8'))
    assert.equal(manifest.name, 'my-workbench')
    assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')

    const patch = await readFile(path.join(target, 'cordis.patch.yml'), 'utf8')
    assert.match(patch, /id: my-workbench/u)
    assert.doesNotMatch(patch, /__WORKBENCH/u)

    const client = await readFile(path.join(target, 'client.js'), 'utf8')
    assert.match(client, /id: 'my-workbench'/u)
    assert.doesNotMatch(client, /__WORKBENCH/u)

    const zh = JSON.parse(await readFile(path.join(target, 'locale/zh.json'), 'utf8'))
    assert.equal(zh.meta.title, 'My workbench')
  })
})

test('the generated package registers its workbench and renders its panel', async () => {
  // The template ships its own test, but `node --test` refuses to run nested
  // from inside a test file. The same two facts are checked here by loading the
  // generated module the way the browser loader does.
  await scratch(async dir => {
    const target = path.join(dir, 'generated')
    await createWorkbench({
      templateDir: TEMPLATE_DIR,
      targetDir: target,
      values: readTemplateValues({ name: 'generated-workbench', title: 'Generated', description: 'from the template' }),
    })

    const ReactStub = {
      createElement: (type, props, ...children) => ({ type, props, children }),
      Fragment: 'Fragment',
      useState: value => [value, () => {}],
      useEffect: () => {},
      useCallback: fn => fn,
      useMemo: factory => factory(),
    }
    const source = await readFile(path.join(target, 'client.js'), 'utf8')
    globalThis.document = { baseURI: 'http://127.0.0.1:3080/' }
    let entry = null
    new Function('window', source)({ __ModuleLoader__: { load: value => { entry = value } } })
    assert.equal(entry.id, 'generated-workbench')

    const registered = []
    const dictionaries = {}
    const moduleExports = entry.factory(name => {
      if (name === 'react') return ReactStub
      throw new Error(`unexpected require: ${name}`)
    })
    assert.deepEqual(moduleExports.inject, ['workbenches', 'locale'])
    moduleExports.apply({
      effect: factory => factory(),
      locale: {
        register: (namespace, values) => { dictionaries[namespace] = values; return () => {} },
        bind: namespace => key => dictionaries[namespace]?.en?.[key] ?? key,
      },
      workbenches: {
        register: (descriptor, Panel) => { registered.push({ descriptor, Panel }); return () => {} },
      },
    })

    assert.equal(registered.length, 1)
    assert.equal(registered[0].descriptor.id, 'generated-workbench')
    assert.equal(registered[0].descriptor.frame, 'body')
    const tree = registered[0].Panel({
      workbench: { panelTitle: 'Generated', description: 'from the template' },
      sessionId: undefined,
      actions: { sessions: [], openSession: () => {}, startSession: () => {} },
    })
    assert.equal(tree.type, 'div')
    assert.match(JSON.stringify(tree), /wb-root/u)
  })
})

test('an occupied destination is refused instead of merged into', async () => {
  await scratch(async dir => {
    const values = readTemplateValues({ name: 'x', title: 'X' })
    const occupied = path.join(dir, 'taken')
    await mkdir(occupied, { recursive: true })
    await writeFile(path.join(occupied, 'existing.txt'), 'mine', 'utf8')

    await assert.rejects(
      createWorkbench({ templateDir: TEMPLATE_DIR, targetDir: occupied, values }),
      error => error.code === 'target-exists' && error.status === 409,
    )
    // Nothing was overwritten.
    assert.deepEqual(await readdir(occupied), ['existing.txt'])
    assert.equal(await readFile(path.join(occupied, 'existing.txt'), 'utf8'), 'mine')
  })
})

test('a file at the destination counts as a collision', async () => {
  await scratch(async dir => {
    const target = path.join(dir, 'a-file')
    await writeFile(target, 'x', 'utf8')
    await assert.rejects(
      createWorkbench({ templateDir: TEMPLATE_DIR, targetDir: target, values: readTemplateValues({ name: 'x', title: 'X' }) }),
      error => error.code === 'target-exists',
    )
  })
})

test('a relative destination is refused', async () => {
  const values = readTemplateValues({ name: 'x', title: 'X' })
  for (const target of ['relative/dir', '', undefined]) {
    await assert.rejects(
      createWorkbench({ templateDir: TEMPLATE_DIR, targetDir: target, values }),
      error => error.code === 'invalid-field',
    )
  }
})

test('looksLikeWorkbench only accepts a bundle package', async () => {
  await scratch(async dir => {
    assert.equal(await looksLikeWorkbench(dir), false, 'an empty directory is not a package')
    assert.equal(await looksLikeWorkbench(path.join(dir, 'absent')), false)

    const plain = path.join(dir, 'plain')
    await mkdir(plain)
    await writeFile(path.join(plain, 'package.json'), JSON.stringify({ name: 'plain' }), 'utf8')
    assert.equal(await looksLikeWorkbench(plain), false, 'a package without dsh.bundle is not a workbench')

    const bundle = path.join(dir, 'bundle')
    await mkdir(bundle)
    await writeFile(path.join(bundle, 'package.json'), JSON.stringify({ name: 'b', dsh: { bundle: { patch: './cordis.tml' } } }), 'utf8')
    assert.equal(await looksLikeWorkbench(bundle), true)
  })
})

/* ------------------------------------------------------------------ */
/* The authoring surface over a manager double.                        */
/* ------------------------------------------------------------------ */

function fakeManager(result = { application: 'applied', stage: 'install', changed: true, target: 'x' }) {
  const calls = []
  return {
    calls,
    async installBundle(spec, options) {
      calls.push({ spec, options })
      return result
    },
  }
}

test('the guide is served from this bundle', async () => {
  const authoring = createAuthoring({ baseDir: BUNDLE_DIR, manager: () => fakeManager(), logger: { warn() {} } })
  const document = await authoring.document('authoring')
  assert.ok(document !== undefined)
  assert.match(document.type, /markdown/u)
  assert.match(document.body, /Authoring a workbench/u)
  assert.match(document.body, /ctx\.workbenches/u)
  assert.equal(await authoring.document('nope'), undefined)
  assert.deepEqual(authoring.documents(), ['authoring'])
})

test('authoring.create writes a package into the chosen directory', async () => {
  await scratch(async dir => {
    const authoring = createAuthoring({ baseDir: BUNDLE_DIR, manager: () => fakeManager(), logger: { warn() {} } })
    const target = path.join(dir, 'made')
    const result = await authoring.create({ targetDir: target, name: 'made', title: 'Made' })
    assert.equal(result.name, 'made')
    assert.ok(result.files.includes('client.js'))
    assert.match(await readFile(path.join(target, 'client.js'), 'utf8'), /id: 'made'/u)
  })
})

test('authoring.install goes through the manager and checks the package first', async () => {
  await scratch(async dir => {
    const fake = fakeManager()
    const authoring = createAuthoring({ baseDir: BUNDLE_DIR, manager: () => fake, logger: { warn() {} } })
    const target = path.join(dir, 'pkg')
    await authoring.create({ targetDir: target, name: 'pkg', title: 'Pkg' })

    const result = await authoring.install(target, { approvedBuilds: ['esbuild', 7] })
    assert.equal(result.dir, target)
    assert.deepEqual(fake.calls, [{ spec: target, options: { enabled: true, approvedBuilds: ['esbuild'] } }])

    // A directory that is not a workbench package is refused before the manager
    // is asked to install anything.
    const plain = path.join(dir, 'plain')
    await mkdir(plain)
    await assert.rejects(authoring.install(plain), error => error.code === 'not-a-workbench')
    assert.equal(fake.calls.length, 1)
  })
})

test('authoring.install refuses a relative path and a missing manager', async () => {
  const withManager = createAuthoring({ baseDir: BUNDLE_DIR, manager: () => fakeManager(), logger: { warn() {} } })
  await assert.rejects(withManager.install('relative/path'), error => error.code === 'invalid-field')

  const withoutManager = createAuthoring({ baseDir: BUNDLE_DIR, manager: () => undefined, logger: { warn() {} } })
  await assert.rejects(
    withoutManager.install(BUNDLE_DIR),
    error => error.code === 'no-manager',
  )
})
