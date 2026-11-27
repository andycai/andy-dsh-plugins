/**
 * The development loop: notice a changed build, and reload a bundle in place.
 *
 * The two facts it depends on are the Host's, so this test plays both: a fake
 * profile that reports a `source` directory, and a real directory whose files
 * are rewritten between calls.
 */

import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createDevLoop, packageSignature } from '../lib/devloop.js'

/** A profile that reports one linked bundle at `dir`. */
function fakeProfile(dir, patch = {}) {
  const entry = {
    name: 'demo.workbench',
    version: '1.0.0',
    enabled: true,
    installed: true,
    availability: 'profile',
    source: `link:${dir}`,
    ...patch,
  }
  const calls = []
  return {
    entry,
    calls,
    deps: {
      manager: () => ({
        listBundles: async () => [],
        async setBundleEnabled(name, enabled) {
          calls.push([name, enabled])
          return { application: 'applied', changed: true }
        },
      }),
      bundles: async () => ({ available: true, bundles: [entry] }),
    },
  }
}

async function withPackage(run) {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-devloop-'))
  try {
    await writeFile(path.join(dir, 'package.json'), JSON.stringify({ name: 'demo.workbench', version: '1.0.0' }), 'utf8')
    await writeFile(path.join(dir, 'client.js'), 'export default 1\n', 'utf8')
    await writeFile(path.join(dir, 'index.js'), 'export function apply() {}\n', 'utf8')
    await run(dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('the signature changes when a built file changes, and not before', async () => {
  await withPackage(async dir => {
    const first = await packageSignature(dir)
    assert.equal(await packageSignature(dir).then(value => value.signature), first.signature, 'stable when nothing moved')
    // A new size is a new build even if the timestamp granularity hides it.
    await writeFile(path.join(dir, 'client.js'), 'export default 22222\n', 'utf8')
    const second = await packageSignature(dir)
    assert.notEqual(second.signature, first.signature)
    assert.deepEqual(second.missing, [])
  })
})

test('a missing file is reported rather than treated as unchanged', async () => {
  await withPackage(async dir => {
    await rm(path.join(dir, 'client.js'))
    const facts = await packageSignature(dir)
    assert.deepEqual(facts.missing, ['client.js'])
  })
})

test('freshness names the directory and the version behind a linked bundle', async () => {
  await withPackage(async dir => {
    const loop = createDevLoop(fakeProfile(dir).deps)
    const facts = await loop.freshness('demo.workbench')
    assert.equal(facts.dir, dir)
    assert.equal(facts.version, '1.0.0')
    assert.equal(facts.name, 'demo.workbench')
    assert.ok(facts.signature !== '')
  })
})

test('a bundle with no source directory cannot be watched', async () => {
  const loop = createDevLoop({
    manager: () => undefined,
    bundles: async () => ({ available: true, bundles: [{ name: 'registry.workbench', version: '1.0.0' }] }),
  })
  await assert.rejects(loop.freshness('registry.workbench'), error => error.code === 'no-source')
  await assert.rejects(loop.freshness('absent.workbench'), error => error.code === 'no-source')
})

test('reloading disables then enables, so a half-applied change cannot survive', async () => {
  await withPackage(async dir => {
    const profile = fakeProfile(dir)
    const loop = createDevLoop(profile.deps)
    const result = await loop.reload('demo.workbench')
    assert.deepEqual(profile.calls, [['demo.workbench', false], ['demo.workbench', true]])
    assert.equal(result.applied, true)
    assert.equal(result.restartRequired, false)
  })
})

test('reloading reports a Host that cannot reload in place', async () => {
  await withPackage(async dir => {
    const profile = fakeProfile(dir)
    profile.deps.manager = () => ({ setBundleEnabled: async () => ({ application: 'restart-required', changed: false }) })
    const result = await createDevLoop(profile.deps).reload('demo.workbench')
    assert.equal(result.restartRequired, true)
    assert.equal(result.applied, false)
  })
})

test('a profile without setBundleEnabled says so', async () => {
  await withPackage(async dir => {
    const profile = fakeProfile(dir)
    profile.deps.manager = () => ({ listBundles: async () => [] })
    await assert.rejects(createDevLoop(profile.deps).reload('demo.workbench'), error => error.code === 'no-manager')
  })
})
