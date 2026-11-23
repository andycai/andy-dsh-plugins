/**
 * The doctor.
 *
 * Half of these tests exist to prove it *finds* the defects that cost time while
 * building this frame: an undeclared service read (which silently removes the
 * whole client half), a package that omits its browser half from `files`, and a
 * locale that renders `undefined`. A check that cannot fail is worse than none.
 */

import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkWorkbench, declaredServices, serviceReads } from '../lib/doctor.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const BUNDLE_DIR = path.join(here, '..')
const TEMPLATE_DIR = path.join(BUNDLE_DIR, 'templates', 'workbench')

/** A valid package, bent per test. */
function files(overrides = {}) {
  return {
    'package.json': JSON.stringify({
      name: 'demo-workbench',
      version: '1.0.0',
      type: 'module',
      dsh: { bundle: { patch: './cordis.patch.yml' }, client: { platform: 'web' } },
      files: ['index.js', 'client.js', 'cordis.patch.yml'],
    }),
    'cordis.patch.yml': '- insert: []\n',
    'index.js': 'export const name = "demo"\n',
    'client.js': `
      window.__ModuleLoader__.load({
        id: 'demo-workbench',
        factory() {
          return {
            inject: ['workbenches', 'locale'],
            apply(ctx) {
              ctx.effect(() => ctx.workbenches.register({ id: 'demo-workbench', title: 'Demo' }, () => null), 'x')
            },
          }
        },
      })
    `,
    'locale/en.json': JSON.stringify({ meta: { title: 'Demo', description: 'd' } }),
    'locale/zh.json': JSON.stringify({ meta: { title: '演示', description: 's' } }),
    ...overrides,
  }
}

/** Write a package into a fresh directory and return it. */
async function packageDir(overrides) {
  const dir = await mkdtemp(path.join(tmpdir(), 'nxw-doctor-'))
  const entries = files(overrides)
  await mkdir(path.join(dir, 'locale'), { recursive: true })
  for (const [name, body] of Object.entries(entries)) {
    if (body === undefined) continue
    await writeFile(path.join(dir, name), body, 'utf8')
  }
  return dir
}

/** Run a check and hand back the codes it reported. */
async function check(overrides, options) {
  const dir = await packageDir(overrides)
  try {
    const report = await checkWorkbench(dir, options)
    return { report, codes: report.findings.map(entry => entry.code) }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('a well-formed package passes', async () => {
  const { report, codes } = await check()
  assert.deepEqual(codes, [])
  assert.equal(report.ok, true)
  assert.equal(report.name, 'demo-workbench')
})

test('the template this bundle ships passes its own check', async () => {
  // The template still has placeholders, so it is checked as-is: every rule the
  // doctor applies has to hold before a generated package is written.
  const report = await checkWorkbench(TEMPLATE_DIR)
  assert.equal(report.ok, true, JSON.stringify(report.findings))
  assert.deepEqual(report.findings, [])
})

test('the frame itself passes', async () => {
  // A real, non-trivial package rather than a fixture: it declares three
  // services, provides one of its own, and ships both locales.
  const report = await checkWorkbench(BUNDLE_DIR)
  assert.equal(report.ok, true, JSON.stringify(report.findings))
})

test('an undeclared service read is an error, because it costs the whole client half', async () => {
  const { report, codes } = await check({
    'client.js': `
      window.__ModuleLoader__.load({
        id: 'demo-workbench',
        factory() {
          return {
            inject: ['slots'],
            apply(ctx) {
              ctx.effect(() => ctx.workbenches.register({ id: 'demo-workbench' }, () => null), 'x')
              ctx.locale.bind('demo')
            },
          }
        },
      })
    `,
  })
  assert.equal(report.ok, false)
  assert.deepEqual(codes.sort(), ['undeclared-service', 'undeclared-service'])
  const messages = report.findings.map(entry => entry.message).join('\n')
  assert.match(messages, /ctx\.workbenches/u)
  assert.match(messages, /ctx\.locale/u)
  assert.match(messages, /inject/u)
})

test('a service the module provides itself is not an undeclared read', async () => {
  const { codes } = await check({
    'client.js': `
      window.__ModuleLoader__.load({
        id: 'demo-workbench',
        factory() {
          return {
            inject: ['slots'],
            apply(ctx) {
              const service = {}
              ctx.effect(() => ctx.reflect.provide('things', service), 'x')
              ctx.effect(() => ctx.things.use(), 'y')
            },
          }
        },
      })
    `,
  })
  // Only the undeclared-service rule is under test here; this fixture does not
  // register anything, which `no-register` reports separately.
  assert.ok(!codes.includes('undeclared-service'), JSON.stringify(codes))
})

test('Context members are not mistaken for services', async () => {
  const { codes } = await check()
  // The fixture calls ctx.effect; nothing was reported, which is the assertion.
  assert.ok(!codes.includes('undeclared-service'))
})

test('a package that omits its browser half from files is caught', async () => {
  const { report, codes } = await check({
    'package.json': JSON.stringify({
      name: 'demo-workbench',
      version: '1.0.0',
      dsh: { bundle: { patch: './cordis.patch.yml' }, client: { platform: 'web' } },
      files: ['index.js', 'cordis.patch.yml'],
    }),
  })
  assert.equal(report.ok, false)
  assert.ok(codes.includes('files-client'))
})

test('manifest problems are errors with specific codes', async () => {
  const cases = [
    [{ 'package.json': '{ nope' }, 'manifest'],
    [{ 'package.json': JSON.stringify({ version: '1.0.0' }) }, 'manifest-name'],
    [{ 'package.json': JSON.stringify({ name: 'd', version: 'beta' }) }, 'manifest-version'],
    [{ 'package.json': JSON.stringify({ name: 'd', version: '1.0.0' }) }, 'manifest-patch'],
    [{ 'package.json': JSON.stringify({ name: 'd', version: '1.0.0', dsh: { bundle: { patch: './c.yml' } } }) }, 'manifest-client'],
    [{
      'package.json': JSON.stringify({
        name: 'd', version: '1.0.0',
        dsh: { bundle: { patch: './c.yml' }, client: { platform: 'desktop' } },
      }),
    }, 'manifest-platform'],
    [{
      'package.json': JSON.stringify({
        name: 'd', version: '1.0.0',
        dsh: { bundle: { patch: './missing.yml' }, client: {} },
      }),
    }, 'patch-missing'],
  ]
  for (const [overrides, expected] of cases) {
    const { codes } = await check(overrides)
    assert.ok(codes.includes(expected), `${expected} not in ${JSON.stringify(codes)}`)
  }
})

test('a missing client half, and a client half that never registers', async () => {
  const missing = await check({ 'client.js': undefined })
  assert.ok(missing.codes.includes('client-missing'))
  assert.equal(missing.report.ok, false)

  const noRegister = await check({
    'client.js': `window.__ModuleLoader__.load({ id: 'demo-workbench', factory() { return { apply() {} } } })`,
  })
  assert.ok(noRegister.codes.includes('no-register'))
  assert.equal(noRegister.report.ok, false)
})

test('register() outside ctx.effect() is a warning, not a failure', async () => {
  const { report, codes } = await check({
    'client.js': `
      window.__ModuleLoader__.load({
        id: 'demo-workbench',
        factory() {
          return {
            inject: ['workbenches'],
            apply(ctx) {
              ctx.workbenches.register({ id: 'demo-workbench' }, () => null)
            },
          }
        },
      })
    `,
  })
  assert.ok(codes.includes('no-effect'))
  assert.equal(report.ok, true)
})

test('a workbench id that is not the package name is flagged', async () => {
  const { codes, report } = await check({
    'client.js': `
      window.__ModuleLoader__.load({
        id: 'demo-workbench',
        factory() {
          return {
            inject: ['workbenches'],
            apply(ctx) {
              ctx.effect(() => ctx.workbenches.register({ id: 'other-id', title: 'X' }, () => null), 'x')
            },
          }
        },
      })
    `,
  })
  assert.ok(codes.includes('id-not-package'))
  assert.match(report.findings.find(entry => entry.code === 'id-not-package').message, /other-id/u)
})

test('locale gaps are reported: missing meta and a differing key set', async () => {
  const noMeta = await check({ 'locale/zh.json': JSON.stringify({}) })
  assert.ok(noMeta.codes.includes('locale-zh'))

  const parity = await check({
    'locale/en.json': JSON.stringify({ meta: { title: 'T', description: 'D' } }),
    'locale/zh.json': JSON.stringify({ meta: { title: 'T' } }),
  })
  assert.ok(parity.codes.includes('locale-parity'))
  assert.equal(parity.report.ok, true, 'a missing translation does not block use')
})

test('the findings name what to fix, and nothing is repaired', async () => {
  const dir = await packageDir({ 'client.js': undefined })
  try {
    const before = (await import('node:fs')).readdirSync(dir).sort()
    const report = await checkWorkbench(dir)
    const after = (await import('node:fs')).readdirSync(dir).sort()
    assert.deepEqual(before, after, 'the check writes nothing')
    assert.ok(report.findings.every(entry => typeof entry.message === 'string' && entry.message !== ''))
    assert.ok(report.findings.every(entry => entry.level === 'error' || entry.level === 'warn'))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('unusable arguments answer instead of throwing', async () => {
  for (const dir of [undefined, 42, 'relative/path']) {
    const report = await checkWorkbench(dir)
    assert.equal(report.ok, false)
    assert.equal(report.findings[0].code, 'invalid-dir')
  }
  const absent = await checkWorkbench(path.join(tmpdir(), 'nxw-does-not-exist-8f3a'))
  assert.equal(absent.ok, false)
  assert.equal(absent.findings[0].code, 'unreadable')

  const empty = await mkdtemp(path.join(tmpdir(), 'nxw-empty-'))
  try {
    const report = await checkWorkbench(empty)
    assert.equal(report.findings[0].code, 'empty')
  } finally {
    await rm(empty, { recursive: true, force: true })
  }
})

test('serviceReads and declaredServices read the right names', () => {
  const source = `
    const moduleExports = {
      inject: ['workbenches', "locale"],
      apply(ctx) {
        ctx.effect(() => ctx.workbenches.register({}, () => null), 'x')
        ctx.inject(['optionalThing'], scoped => { scoped.optionalThing.use() })
        this.ctx.something.call()
      },
    }
  `
  assert.deepEqual(serviceReads(source).sort(), ['effect', 'inject', 'something', 'workbenches'])
  assert.deepEqual(declaredServices(source).sort(), ['locale', 'optionalThing', 'workbenches'])
})
