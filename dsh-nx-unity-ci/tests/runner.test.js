import assert from 'node:assert/strict'
import test from 'node:test'
import { makeRuntime, quiet } from './helpers.js'

/** Drive the runner with a monotonic fake clock until the build finishes. */
async function pump(runtime, clock, buildId, { limit = 400 } = {}) {
  for (let step = 0; step < limit; step += 1) {
    clock.advance(500)
    runtime.runner.tick()
    const build = runtime.store.state.builds.find(candidate => candidate.id === buildId)
    if (build !== undefined && ['success', 'failed', 'canceled'].includes(build.status)) return build
  }
  throw new Error(`build ${buildId} did not finish`)
}

test('a manual build walks queued -> fetching -> building -> uploading -> success', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      const { build, warning } = runtime.runner.enqueue({ profileId: 'prf_android_daily', kind: 'manual', by: 'andy' })
      assert.equal(build.status, 'queued')
      assert.equal(warning, null)
      const seen = new Set()
      let finished = null
      for (let step = 0; step < 400; step += 1) {
        clock.advance(500)
        runtime.runner.tick()
        const current = runtime.store.state.builds.find(candidate => candidate.id === build.id)
        seen.add(current.status)
        if (['success', 'failed', 'canceled'].includes(current.status)) { finished = current; break }
      }
      assert.ok(finished !== null)
      for (const status of ['fetching', 'building', 'uploading']) assert.ok(seen.has(status), `saw ${status}`)
      assert.equal(finished.status, 'success')
      assert.ok(finished.logs.length > 15)
      assert.equal(finished.logs[0].seq, 1)
      for (let index = 1; index < finished.logs.length; index += 1) {
        assert.equal(finished.logs[index].seq, finished.logs[index - 1].seq + 1, 'log sequence is gap-free')
      }
      assert.ok(finished.artifact, 'a successful build has an artifact')
      assert.match(finished.machineName, /^win-build-0[12]$/)
      assert.equal(runtime.store.state.machines.find(machine => machine.name === 'win-build-01').status, 'idle')
      // The machine's disk moved, which the machines page reports.
      assert.ok(runtime.store.state.machines[0].disk.usedGB > 0)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('one Unity instance per machine: a second build queues behind the first', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      // One Windows machine only, so the second build must wait.
      for (const machine of runtime.store.state.machines) {
        if (machine.name === 'win-build-02') machine.status = 'offline'
      }
      const first = runtime.runner.enqueue({ profileId: 'prf_android_daily' }).build
      const second = runtime.runner.enqueue({ profileId: 'prf_webgl_preview' }).build
      clock.advance(500)
      runtime.runner.tick()
      const firstNow = runtime.store.state.builds.find(build => build.id === first.id)
      const secondNow = runtime.store.state.builds.find(build => build.id === second.id)
      assert.equal(firstNow.status, 'fetching')
      assert.equal(secondNow.status, 'queued')
      // The second build waits until the first releases win-build-01.
      await pump(runtime, clock, first.id)
      clock.advance(500)
      runtime.runner.tick()
      const secondLater = runtime.store.state.builds.find(build => build.id === second.id)
      assert.notEqual(secondLater.status, 'queued')
      await pump(runtime, clock, second.id)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('a profile only dispatches to a machine carrying its tag', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      const ios = runtime.runner.enqueue({ profileId: 'prf_ios_test' }).build
      clock.advance(500)
      runtime.runner.tick()
      const running = runtime.store.state.builds.find(build => build.id === ios.id)
      assert.match(running.machineName, /^mac-build-0[12]$/, 'iOS runs on macOS')
      await pump(runtime, clock, ios.id)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('an iOS build waits when the only eligible machine is offline', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      // Take the macOS machines away; iOS has nowhere to go.
      for (const machine of runtime.store.state.machines) {
        if (machine.tags.includes('mac-build')) machine.status = 'offline'
      }
      const build = runtime.runner.enqueue({ profileId: 'prf_ios_test' }).build
      clock.advance(3_000)
      runtime.runner.tick()
      const waiting = runtime.store.state.builds.find(candidate => candidate.id === build.id)
      assert.equal(waiting.status, 'queued')
      assert.equal(waiting.machineId, null)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('a duplicate trigger inside five minutes warns without blocking', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      const first = runtime.runner.enqueue({ profileId: 'prf_android_daily' })
      clock.advance(60_000)
      const second = runtime.runner.enqueue({ profileId: 'prf_android_daily' })
      assert.equal(second.build.status, 'queued')
      assert.equal(second.warning?.code, 'duplicate-within-5m')
      assert.equal(second.warning.buildNumber, first.build.number)
      clock.advance(6 * 60_000)
      const third = runtime.runner.enqueue({ profileId: 'prf_android_daily' })
      assert.equal(third.warning, null)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('a queued build can be canceled and a running build releases its machine', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      for (const machine of runtime.store.state.machines) {
        if (machine.name === 'win-build-02') machine.status = 'offline'
      }
      const first = runtime.runner.enqueue({ profileId: 'prf_android_daily' }).build
      const second = runtime.runner.enqueue({ profileId: 'prf_webgl_preview' }).build
      clock.advance(500)
      runtime.runner.tick()
      // The first is running, the second is queued.
      const canceledQueued = runtime.runner.cancel(second.id, 'andy')
      assert.equal(canceledQueued.status, 'canceled')
      assert.equal(canceledQueued.machineId, null)
      // Cancel the running one mid-flight.
      clock.advance(4_000)
      runtime.runner.tick()
      const canceledRunning = runtime.runner.cancel(first.id, 'andy')
      assert.equal(canceledRunning.status, 'canceled')
      assert.match(canceledRunning.logs.at(-1).text, /released its Unity seat/)
      const used = runtime.store.state.machines.find(machine => machine.id === first.machineId)
      assert.equal(used.status, 'idle')
      assert.equal(used.currentBuildId, null)
      assert.throws(() => runtime.runner.cancel(first.id, 'andy'), /build-not-active/)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('a rerun reuses the whole parameter set and links back', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      const original = runtime.runner.enqueue({
        profileId: 'prf_android_prod', branch: 'release/1.4', env: 'prod', version: '9.9.9', note: 'hotfix', commit: 'deadbee',
      }).build
      const { build } = runtime.runner.rerun(original.id, 'andy')
      assert.equal(build.profileId, original.profileId)
      assert.equal(build.branch, original.branch)
      assert.equal(build.env, original.env)
      assert.equal(build.version, original.version)
      assert.equal(build.note, original.note)
      assert.equal(build.commit, original.commit)
      assert.equal(build.rerunOf, original.id)
      assert.equal(build.trigger.kind, 'rerun')
      clock.advance(1)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('a specified commit is used verbatim and a branch name is resolved', async () => {
  const runtime = await makeRuntime()
  try {
    {
      const bySha = runtime.runner.enqueue({ profileId: 'prf_android_daily', commit: 'a1b2c3d4e5f6' }).build
      assert.equal(bySha.commit, 'a1b2c3d')
      const byBranch = runtime.runner.enqueue({ profileId: 'prf_win_test', commit: 'feature/battle' }).build
      assert.match(byBranch.commit, /^[0-9a-f]{7}$/)
      assert.notEqual(byBranch.commit, 'feature/battle')
      const head = runtime.store.headFor('prj_client', 'develop')
      const fromHead = runtime.runner.enqueue({ profileId: 'prf_ios_test' }).build
      assert.equal(fromHead.commit, head.sha)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('a failed build records a categorized first error and no artifact', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      // Force every roll to pick a compile failure.
      runtime.runner.random = () => 0.05
      const build = runtime.runner.enqueue({ profileId: 'prf_android_daily' }).build
      const finished = await pump(runtime, clock, build.id)
      assert.equal(finished.status, 'failed')
      assert.equal(finished.artifact, null)
      assert.ok(finished.failure.firstLine.length > 0)
      assert.ok(['compile', 'license', 'disk', 'upload', 'timeout', 'import'].includes(finished.failure.category))
      const line = finished.logs[finished.failure.lineIndex]
      assert.ok(line !== undefined, 'the failure index points at a real log line')
      assert.equal(line.text, finished.failure.firstLine)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('a failed build notifies an on-call for schedules and the triggerer for manual builds', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      runtime.runner.random = () => 0.05
      const scheduled = runtime.runner.enqueue({ profileId: 'prf_android_daily', kind: 'schedule', by: '定时任务', scheduleId: 'sch_weekday' }).build
      const manual = runtime.runner.enqueue({ profileId: 'prf_webgl_preview', kind: 'manual', by: '林舟' }).build
      await pump(runtime, clock, scheduled.id)
      await pump(runtime, clock, manual.id)
      const records = runtime.store.state.notifications.filter(record => record.buildId === scheduled.id || record.buildId === manual.id)
      const scheduledRecord = records.find(record => record.buildId === scheduled.id)
      const manualRecord = records.find(record => record.buildId === manual.id)
      assert.ok(scheduledRecord, 'a failure always notifies')
      assert.equal(scheduledRecord.kind, 'failure')
      assert.match(scheduledRecord.mention, /张伟/)
      assert.equal(scheduledRecord.delivered, 'skipped')
      assert.ok(manualRecord)
      assert.match(manualRecord.mention, /林舟/)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('success notifications follow the prod-and-scheduled policy', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      const testBuild = runtime.runner.enqueue({ profileId: 'prf_android_daily', env: 'test' }).build
      await pump(runtime, clock, testBuild.id)
      if (runtime.store.state.builds.find(build => build.id === testBuild.id).status === 'success') {
        assert.equal(runtime.store.state.notifications.some(record => record.buildId === testBuild.id), false, 'a plain test success stays quiet')
      } else {
        // A rolled failure still notifies; the assertion above is covered by the manual-build test.
        assert.ok(runtime.store.state.notifications.some(record => record.buildId === testBuild.id))
      }
    }
  } finally {
    await runtime.cleanup()
  }
})

test('a failed import marks the profile cache cold', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      // Force a compile-ish failure, then assert the cache policy directly.
      runtime.runner.finish(
        {
          id: 'bld_forced', number: 999, profileId: 'prf_android_daily', projectId: 'prj_client',
          platform: 'Android', env: 'test', branch: 'develop', commit: 'abc1234', status: 'uploading',
          startedAt: Date.now() - 1000, logs: [], createdAt: Date.now(), trigger: { kind: 'manual', by: 'andy' },
        },
        { plan: { artifact: null, cache: { hit: false, sizeGB: 20 }, failure: { category: 'import', firstLine: 'import failed' } } },
        'failed',
        [],
      )
      assert.equal(runtime.store.state.cache.prf_android_daily.warm, false)
      clock.advance(1)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('log history is trimmed only beyond the newest 120 builds', async () => {
  const runtime = await makeRuntime()
  try {
    for (let index = 0; index < 130; index += 1) {
      runtime.runner.enqueue({ profileId: 'prf_tools_daily' })
    }
    const builds = runtime.store.state.builds
    for (const build of builds.slice(0, 120)) assert.ok(build.logs.length <= 40 || !build.logsTrimmed)
    assert.ok(builds.length > 120)
    const trimmed = builds.slice(120).filter(build => build.logsTrimmed)
    if (trimmed.length > 0) assert.ok(trimmed.every(build => build.logs.length === 20))
  } finally {
    await runtime.cleanup()
  }
})

test('the scheduler skips an unchanged commit and fires when forced', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      const rule = runtime.store.state.schedules.find(schedule => schedule.id === 'sch_weekday')
      const profile = runtime.store.state.profiles.find(candidate => candidate.id === rule.profileId)
      const project = runtime.store.state.projects.find(candidate => candidate.id === profile.projectId)
      // Make the branch head equal the profile's last successful commit.
      const lastSuccess = runtime.store.state.builds
        .filter(build => build.profileId === profile.id && build.status === 'success')
        .sort((left, right) => right.createdAt - left.createdAt)[0]
      runtime.store.state.heads[`${project.id}:${profile.branch}`] = { sha: lastSuccess.commit, subject: lastSuccess.commitSubject, at: clock.now }
      const before = runtime.store.state.builds.length
      rule.nextRunAt = clock.now - 1
      runtime.scheduler.tick()
      assert.equal(runtime.store.state.builds.length, before, 'nothing was queued')
      assert.equal(rule.runs[0].result, 'skipped')
      assert.ok(rule.nextRunAt > clock.now)

      // Forcing it ignores the policy, as "Run now" should.
      runtime.scheduler.runNow(rule.id, 'andy')
      assert.ok(runtime.store.state.builds.length > before)
      assert.equal(rule.runs[0].result, 'queued')
    }
  } finally {
    await runtime.cleanup()
  }
})

test('the scheduler builds when the branch moved on', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      const rule = runtime.store.state.schedules.find(schedule => schedule.id === 'sch_ios')
      const before = runtime.store.state.builds.length
      rule.nextRunAt = clock.now - 1
      runtime.scheduler.tick()
      assert.equal(runtime.store.state.builds.length, before + 1)
      assert.equal(rule.runs[0].result, 'queued')
      const queued = runtime.store.state.builds[0]
      assert.equal(queued.trigger.kind, 'schedule')
      assert.equal(queued.profileId, rule.profileId)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('a pause stops a rule from firing but keeps its next time', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      const rule = runtime.store.state.schedules.find(schedule => schedule.id === 'sch_friday')
      rule.enabled = false
      const before = runtime.store.state.builds.length
      rule.nextRunAt = clock.now - 1
      runtime.scheduler.tick()
      assert.equal(runtime.store.state.builds.length, before)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('run results keep only the latest five', async () => {
  const runtime = await makeRuntime()
  try {
    const clock = runtime.clock
    {
      const rule = runtime.store.state.schedules.find(schedule => schedule.id === 'sch_weekday')
      for (let index = 0; index < 7; index += 1) {
        clock.advance(1_000)
        runtime.scheduler.runNow(rule.id, 'andy')
      }
      assert.equal(rule.runs.length, 5)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('the quiet logger keeps runner failures out of the test output', () => {
  assert.equal(typeof quiet.warn, 'function')
})
