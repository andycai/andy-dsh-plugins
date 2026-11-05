import assert from 'node:assert/strict'
import test from 'node:test'
import {
  artifactName, classifyFailure, commitSubject, findErrorLine, planBuild, PLATFORMS, rollFailure,
} from '../lib/simulate.js'
import { createSeedState } from '../lib/seed.js'

const profile = {
  id: 'prf_test',
  projectId: 'prj_test',
  name: 'Android-日构建-测试环境',
  branch: 'develop',
  platform: 'Android',
  unityVersion: '2022.3.62f1',
  executeMethod: 'BuildScript.BuildAndroid',
  development: true,
  machineTag: 'windows-build-01',
  artifactTemplate: '{project}_{platform}_{env}_{buildNo}_{sha7}',
  uploadTarget: { kind: 'local' },
  env: 'test',
  timeoutMinutes: 90,
  keepArtifacts: 10,
}
const project = { id: 'prj_test', name: 'game-client' }
const build = { id: 'bld_test_1', number: 42, commit: 'a1b2c3d', env: 'test', version: '1.4.0.42', createdAt: Date.now() }

test('a successful plan walks the five phases and yields an artifact', () => {
  const plan = planBuild({ build, profile, project, previousSizeBytes: 80 * 1024 * 1024 })
  const phases = [...new Set(plan.events.filter(event => event.text !== '').map(event => event.phase))]
  assert.deepEqual(phases, ['fetching', 'building', 'uploading'])
  assert.equal(plan.failure, null)
  assert.equal(plan.artifact.platform, 'Android')
  assert.match(plan.artifact.name, /^game-client_Android_test_42_a1b2c3d\.apk$/)
  assert.equal(plan.artifact.previousSizeBytes, 80 * 1024 * 1024)
  assert.equal(plan.artifact.deltaBytes, plan.artifact.sizeBytes - 80 * 1024 * 1024)
  // Progress never goes backwards and ends near 100.
  let last = -1
  for (const event of plan.events) {
    if (typeof event.progress !== 'number') continue
    assert.ok(event.progress >= last, `progress ${String(event.progress)} after ${String(last)}`)
    last = event.progress
  }
  const final = plan.events.at(-1)
  assert.equal(final.final, 'success')
  // A live demo build streams for under a minute in fast mode...
  assert.ok(plan.durationMs > 25_000 && plan.durationMs < 70_000, `fast live build took ${String(plan.durationMs)}ms`)
  // ...while a seeded or normal-pace build records real Unity build minutes.
  const seeded = planBuild({ build, profile, project, live: false })
  assert.ok(seeded.durationMs > 180_000, `seeded build took ${String(seeded.durationMs)}ms`)
  const normal = planBuild({ build, profile, project, live: true, pace: 'normal' })
  assert.ok(normal.durationMs > 180_000, `normal live build took ${String(normal.durationMs)}ms`)
})

test('cache misses import everything; hits restore in milliseconds', () => {
  const cold = planBuild({ build, profile, project, cacheHit: false })
  const warm = planBuild({ build, profile, project, cacheHit: true })
  const coldText = cold.events.map(event => event.text).join('\n')
  const warmText = warm.events.map(event => event.text).join('\n')
  assert.match(coldText, /cache miss/)
  assert.match(coldText, /Refresh completed in 184\.362 seconds/)
  assert.match(warmText, /cache restored in/)
  assert.match(warmText, /Refresh completed in 1\.084 seconds/)
  assert.equal(cold.cache.hit, false)
  assert.equal(warm.cache.hit, true)
})

test('every failure category is detected from its own log text', () => {
  for (const category of ['compile', 'import', 'signing', 'license', 'disk', 'upload', 'timeout']) {
    // Upload failures need a real upload target; the other categories do not.
    const target = category === 'upload' ? { ...profile, uploadTarget: { kind: 'pgyer', appKey: 'pk_test' } } : profile
    const plan = planBuild({ build, profile: target, project, failCategory: category })
    assert.equal(plan.failure.category, category, category)
    const error = plan.events.find(event => event.text === plan.failure.firstLine)
    assert.ok(error !== undefined, `${category}: first line is in the log`)
    assert.match(error.text, /error CS|BuildFailedException|ERROR:|Error:/i, category)
    assert.equal(plan.artifact, null, category)
  }
})

test('the first error line is the one the log panel jumps to', () => {
  const plan = planBuild({ build, profile, project, failCategory: 'compile' })
  const visible = plan.events.filter(event => event.text !== '')
  const text = visible[plan.failure.lineIndex].text
  assert.match(text, /error CS/)
})

test('findErrorLine prefers compiler errors over generic ones', () => {
  const lines = [
    'Unity 2022.3.62f1',
    'Some warning',
    'BuildFailedException: Player build failed',
    'Assets/X.cs(1,1): error CS1002: ; expected',
  ]
  const found = findErrorLine(lines)
  assert.equal(found.index, 3)
})

test('classifyFailure distinguishes license, disk, signing and upload', () => {
  assert.equal(classifyFailure(["'Serial' license is currently not available"]), 'license')
  assert.equal(classifyFailure(['IOException: No space left on device']), 'disk')
  assert.equal(classifyFailure(['xcodebuild: error: No signing certificate "iOS Development" found']), 'signing')
  assert.equal(classifyFailure(['ERROR: pgyer upload failed: 401 invalid app key']), 'upload')
  assert.equal(classifyFailure(['Assets/A.cs(2,2): error CS1061: nope']), 'compile')
  assert.equal(classifyFailure(['[ScriptCompilation] Compilation finished in 31.2s with 0 errors, 2 warnings']), 'unknown')
  assert.equal(classifyFailure(['something odd happened']), 'unknown')
})

test('artifact names honour the template, sanitize, and keep one extension', () => {
  const name = artifactName('{project}_{platform}_{env}_{buildNo}_{sha7}', {
    project: 'game client', platform: 'iOS', env: 'prod', buildNo: 12, sha7: 'abc1234', at: Date.now(),
  })
  assert.equal(name, 'game-client_iOS_prod_12_abc1234.ipa')
  assert.equal(artifactName('{project}', { project: 'x', platform: 'Android', at: Date.now() }), 'x.apk')
  assert.equal(artifactName('build-{date}', { project: 'x', platform: 'WebGL', at: new Date(2026, 0, 2).getTime() }), 'build-20260102.zip')
})

test('the parser accepts every target platform in the PRD', () => {
  for (const key of ['Android', 'iOS', 'StandaloneWindows64', 'WebGL']) {
    assert.ok(PLATFORMS[key], key)
  }
  assert.equal(PLATFORMS.iOS.timeout, 120)
  assert.equal(PLATFORMS.Android.timeout, 90)
})

test('rollFailure can produce a failure and can produce none', () => {
  const never = rollFailure(() => 0.99, 'Android')
  assert.equal(never, null)
  const values = [0.1, 0.1, 0.95, 0.9, 0.9]
  let index = 0
  const random = () => values[Math.min(index++, values.length - 1)]
  const always = rollFailure(random, 'Android')
  assert.ok(['compile', 'license', 'disk', 'upload', 'timeout', 'signing'].includes(always))
})

test('the demo seed is coherent and stable for one clock', () => {
  const now = new Date(2026, 10, 5, 17, 0).getTime()
  const first = createSeedState(now)
  const second = createSeedState(now)
  assert.deepEqual(
    first.builds.map(item => [item.id, item.status, item.failure?.category ?? null]),
    second.builds.map(item => [item.id, item.status, item.failure?.category ?? null]),
  )
  assert.equal(first.projects.length, 2)
  assert.equal(first.profiles.length, 6)
  assert.equal(first.machines.length, 4)
  assert.equal(first.machines.filter(machine => machine.status === 'offline').length, 1)
  assert.equal(first.builds[0].status, 'queued')
  for (const item of first.builds.slice(1)) {
    if (item.status === 'success') {
      assert.ok(item.artifact, `${item.id} has an artifact`)
      assert.ok(item.artifact.sizeBytes > 0)
      assert.ok(item.artifact.name.endsWith(`.${PLATFORMS[item.platform].ext}`))
      assert.equal(item.failure, null)
    }
    if (item.status === 'failed') {
      assert.equal(item.artifact, null)
      assert.ok(item.failure?.firstLine)
      assert.ok(item.failure.lineIndex >= 0 && item.failure.lineIndex < item.logs.length)
    }
  }
  assert.equal(new Set(first.builds.map(item => item.id)).size, first.builds.length)
  assert.ok(first.schedules.every(schedule => schedule.nextRunAt !== null))
})

test('commit subjects and shas are stable per seed text', () => {
  assert.equal(commitSubject('x'), commitSubject('x'))
  assert.notEqual(commitSubject('x'), commitSubject('y'))
})
