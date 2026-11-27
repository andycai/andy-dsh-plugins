import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSummary, commitUrl, computeStats, profileStats } from '../lib/views.js'
import { createSeedState } from '../lib/seed.js'

test('a GitLab ssh remote becomes a /-/commit permalink', () => {
  assert.equal(commitUrl('git@gitlab.example.com:game/client.git', 'abc1234'), 'https://gitlab.example.com/game/client/-/commit/abc1234')
})

test('a GitHub https remote keeps the /commit form and drops .git', () => {
  assert.equal(commitUrl('https://github.com/game/client.git', 'abc1234'), 'https://github.com/game/client/commit/abc1234')
  assert.equal(commitUrl('https://github.com/game/client/', 'abc1234'), 'https://github.com/game/client/commit/abc1234')
})

test('a remote we cannot address yields no link', () => {
  assert.equal(commitUrl('', 'abc1234'), undefined)
  assert.equal(commitUrl(undefined, 'abc1234'), undefined)
  assert.equal(commitUrl('file:///srv/repo', 'abc1234'), undefined)
  assert.equal(commitUrl('git@host:repo.git', ''), undefined)
})

test('the list summary strips logs but keeps their size and tail', () => {
  const state = createSeedState(new Date(2026, 10, 5, 18, 0).getTime())
  const build = state.builds.find(candidate => candidate.status === 'success')
  const summary = buildSummary(build)
  assert.equal(summary.logs, undefined)
  assert.equal(summary.logCount, build.logs.length)
  assert.equal(summary.tail, build.logs.at(-1).text)
  assert.equal(summary.artifact.name, build.artifact.name)
})

test('statistics count only finished builds in the window', () => {
  const now = new Date(2026, 10, 5, 18, 0).getTime()
  const state = {
    builds: [
      { status: 'success', createdAt: now - 60_000, finishedAt: now - 30_000, durationMs: 120_000 },
      { status: 'failed', createdAt: now - 120_000, finishedAt: now - 90_000, failure: { category: 'compile' } },
      { status: 'failed', createdAt: now - 180_000, finishedAt: now - 150_000, failure: { category: 'compile' } },
      { status: 'queued', createdAt: now - 10_000 },
      { status: 'success', createdAt: now - 30 * 24 * 3_600_000, finishedAt: now - 30 * 24 * 3_600_000, durationMs: 1 },
    ],
    projects: [],
    profiles: [],
    machines: [],
  }
  const stats = computeStats(state, now)
  assert.equal(stats.activeCount, 1)
  assert.equal(stats.queuedCount, 1)
  assert.equal(stats.weekFinished, 3)
  assert.equal(stats.successRate, 33)
  assert.equal(stats.averageDurationMs, 120_000)
  assert.deepEqual(stats.failureTop[0], { category: 'compile', count: 2 })
  assert.equal(stats.todayBuilds, 4)
})

test('an empty history reports no rate instead of zero', () => {
  const stats = computeStats({ builds: [], projects: [], profiles: [], machines: [] })
  assert.equal(stats.successRate, null)
  assert.equal(stats.averageDurationMs, null)
  assert.deepEqual(stats.failureTop, [])
})

test('per-profile stats name the last build, the active one and recent history', () => {
  const now = Date.now()
  const state = {
    projects: [],
    profiles: [{ id: 'p1' }, { id: 'p2' }],
    builds: [
      { id: 'b1', profileId: 'p1', status: 'success', number: 3, commit: 'aaa1111', version: '1.0.3', createdAt: now - 1_000 },
      { id: 'b2', profileId: 'p1', status: 'building', number: 4, commit: 'bbb2222', version: '1.0.4', createdAt: now - 500 },
      { id: 'b3', profileId: 'p2', status: 'failed', number: 1, createdAt: now - 2_000 },
    ],
    machines: [],
  }
  const stats = profileStats(state)
  assert.equal(stats.p1.activeBuildId, 'b2')
  assert.equal(stats.p1.lastBuildId, 'b2')
  assert.equal(stats.p1.lastStatus, 'building')
  assert.equal(stats.p1.successCount, 1)
  assert.deepEqual(stats.p1.recent.map(item => item.id), ['b2', 'b1'])
  assert.equal(stats.p2.activeBuildId, null)
  assert.equal(stats.p2.lastStatus, 'failed')
})
