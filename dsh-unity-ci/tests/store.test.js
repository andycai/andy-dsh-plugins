import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Store, stateFileFor } from '../lib/store.js'
import { createSeedState } from '../lib/seed.js'
import { quiet } from './helpers.js'

async function tempDir() {
  return await mkdtemp(path.join(tmpdir(), 'unity-ci-store-'))
}

test('a fresh directory seeds the demo team and persists it', async () => {
  const dir = await tempDir()
  try {
    const store = await Store.open({ dataDir: dir, seedDemo: true })
    assert.equal(store.state.projects.length, 2)
    assert.equal(store.state.profiles.length, 6)
    await store.flush()
    const text = await readFile(stateFileFor(dir), 'utf8')
    const parsed = JSON.parse(text)
    assert.equal(parsed.version, 1)
    assert.equal(parsed.builds.length, store.state.builds.length)
    await store.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('seedDemo false produces an empty but valid deployment', async () => {
  const dir = await tempDir()
  try {
    const store = await Store.open({ dataDir: dir, seedDemo: false })
    assert.deepEqual(store.state.projects, [])
    assert.deepEqual(store.state.builds, [])
    assert.equal(store.state.settings.user.role, 'admin')
    await store.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('an unreadable state file is preserved and replaced', async () => {
  const dir = await tempDir()
  const warnings = []
  try {
    const file = stateFileFor(dir)
    await writeFile(file, '{ not json', 'utf8')
    const store = await Store.open({ dataDir: dir, seedDemo: true, onError: error => warnings.push(error.message) })
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /starting from a fresh state/)
    assert.equal(store.state.projects.length, 2)
    await store.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('a build left mid-flight by a restart is failed, not left as a phantom', async () => {
  const dir = await tempDir()
  try {
    const now = Date.now()
    const state = createSeedState(now)
    state.builds.unshift({
      id: 'bld_running', number: 900, profileId: 'prf_android_daily', projectId: 'prj_client',
      profileName: 'Android-日构建-测试环境', projectName: 'game-client', platform: 'Android', env: 'test',
      branch: 'develop', commit: 'abc1234', version: '1.4.0.900', status: 'building', progress: 40,
      createdAt: now - 60_000, startedAt: now - 50_000, machineId: 'mch_win01', machineName: 'win-build-01',
      trigger: { kind: 'manual', by: 'andy' }, logs: [{ seq: 1, at: now - 50_000, level: 'info', text: 'started' }],
      artifact: null, failure: null, cache: null,
    })
    state.machines[0].status = 'busy'
    state.machines[0].currentBuildId = 'bld_running'
    await writeFile(stateFileFor(dir), JSON.stringify(state), 'utf8')

    const store = await Store.open({ dataDir: dir, seedDemo: false })
    const recovered = store.state.builds.find(build => build.id === 'bld_running')
    assert.equal(recovered.status, 'failed')
    assert.equal(recovered.failure.category, 'unknown')
    assert.match(recovered.logs.at(-1).text, /restarted while this build was running/)
    assert.equal(store.state.machines[0].status, 'idle')
    assert.equal(store.state.machines[0].currentBuildId, null)
    await store.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('the next build number continues from the highest for the profile', async () => {
  const dir = await tempDir()
  try {
    const store = await Store.open({ dataDir: dir, seedDemo: true })
    const highest = Math.max(...store.state.builds.filter(build => build.profileId === 'prf_android_daily').map(build => build.number))
    assert.equal(store.nextBuildNumber('prf_android_daily'), highest + 1)
    assert.equal(store.nextBuildNumber('prf_unknown'), 1)
    await store.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('retention prunes only artifacts past the limit and keeps their logs', async () => {
  const dir = await tempDir()
  try {
    const store = await Store.open({ dataDir: dir, seedDemo: true })
    const profileId = 'prf_android_daily'
    const before = store.state.builds.filter(build => build.profileId === profileId && build.status === 'success')
    assert.ok(before.length >= 2)
    const pruned = store.pruneArtifacts(profileId, 1)
    const after = store.state.builds.filter(build => build.profileId === profileId && build.status === 'success')
    for (const build of after.slice(1)) assert.equal(build.artifact.pruned, true)
    assert.equal(pruned.length, after.length - 1)
    assert.equal(after[0].artifact.pruned, undefined)
    // The log of a pruned build survives.
    assert.ok(after[1].logs.length > 0)
    await store.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('head advances and remembers the previous commit', async () => {
  const dir = await tempDir()
  try {
    const store = await Store.open({ dataDir: dir, seedDemo: true })
    const first = store.headFor('prj_client', 'develop')
    assert.ok(first?.sha)
    const next = store.advanceHead('prj_client', 'develop')
    assert.match(next.sha, /^[0-9a-f]{7}$/)
    assert.notEqual(next.sha, first.sha)
    assert.equal(next.previous, first.sha)
    assert.equal(store.headFor('prj_client', 'develop').sha, next.sha)
    await store.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('writes are debounced but flush is durable', async () => {
  const dir = await tempDir()
  try {
    const store = await Store.open({ dataDir: dir, seedDemo: false })
    store.state.settings.defaultRetention = 7
    store.saveSoon()
    store.saveSoon()
    await store.flush()
    const parsed = JSON.parse(await readFile(stateFileFor(dir), 'utf8'))
    assert.equal(parsed.settings.defaultRetention, 7)
    await store.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('the store reports a write failure instead of throwing into a timer', async () => {
  const dir = await tempDir()
  const errors = []
  try {
    const store = await Store.open({ dataDir: dir, seedDemo: false, onError: error => errors.push(error) })
    store.state.settings.defaultRetention = 9
    // Point at a directory that does not exist so the atomic replace fails.
    store.file = path.join(dir, 'missing-directory', 'state.json')
    await store.flush()
    assert.equal(errors.length, 1)
    // A failed flush must not poison later writes: restore the path and retry.
    store.file = path.join(dir, 'state.json')
    await store.flush()
    assert.equal(JSON.parse(await readFile(path.join(dir, 'state.json'), 'utf8')).settings.defaultRetention, 9)
    await store.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('the logger seam stays quiet in tests', () => {
  for (const method of ['info', 'warn', 'error', 'debug']) assert.equal(typeof quiet[method], 'function')
})
