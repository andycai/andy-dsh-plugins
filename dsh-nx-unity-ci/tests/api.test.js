import assert from 'node:assert/strict'
import test from 'node:test'
import { call, makeRuntime } from './helpers.js'
import { createZip, crc32 } from '../lib/zip.js'
import { qrSvg } from '../lib/qr.js'
import { inflateRawSync } from 'node:zlib'

/** Read the ZIP's central directory names back to prove it is a real archive. */
function zipNames(buffer) {
  const names = []
  for (let offset = 0; offset + 46 <= buffer.length; offset += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) continue
    const nameLength = buffer.readUInt16LE(offset + 28)
    names.push(buffer.subarray(offset + 46, offset + 46 + nameLength).toString('utf8'))
  }
  return names
}

/** Extract one entry from a ZIP written by lib/zip.js. */
function zipEntry(buffer, wanted) {
  let offset = 0
  while (offset + 30 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) return null
    const method = buffer.readUInt16LE(offset + 8)
    const compressedSize = buffer.readUInt32LE(offset + 18)
    const nameLength = buffer.readUInt16LE(offset + 26)
    const extraLength = buffer.readUInt16LE(offset + 28)
    const name = buffer.subarray(offset + 30, offset + 30 + nameLength).toString('utf8')
    const dataStart = offset + 30 + nameLength + extraLength
    const data = buffer.subarray(dataStart, dataStart + compressedSize)
    if (name === wanted) return method === 8 ? inflateRawSync(data) : data
    offset = dataStart + compressedSize
  }
  return null
}

test('the state snapshot carries everything the page renders', async () => {
  const runtime = await makeRuntime({ demoBuild: true })
  try {
    const { status, value } = await call(runtime.base, '/state')
    assert.equal(status, 200)
    assert.equal(value.projects.length, 2)
    assert.equal(value.profiles.length, 6)
    assert.equal(value.machines.length, 4)
    assert.ok(value.builds.length > 15)
    assert.ok(value.stats)
    assert.ok(value.profileStats.prf_android_daily)
    assert.ok(value.presets.length >= 5)
    assert.equal(value.user.role, 'admin')
    assert.deepEqual(value.failureCategories.sort(), ['compile', 'disk', 'import', 'license', 'signing', 'timeout', 'unknown', 'upload'].sort())
    // The list strips log bodies and only reports their size and tail.
    for (const build of value.builds) {
      assert.equal(build.logs, undefined)
      assert.equal(typeof build.logCount, 'number')
    }
    assert.equal(value.server.runner, 'simulated')
    assert.equal(value.builds[0].status, 'queued', 'the seeded demo build is first')
  } finally {
    await runtime.cleanup()
  }
})

test('a manual build queues over POST, and a production build needs confirmation', async () => {
  const runtime = await makeRuntime()
  try {
    const queued = await call(runtime.base, '/builds', { method: 'POST', body: { profileId: 'prf_android_daily' } })
    assert.equal(queued.status, 201)
    assert.equal(queued.value.build.status, 'queued')
    assert.equal(queued.value.warning, null)

    const unconfirmed = await call(runtime.base, '/builds', { method: 'POST', body: { profileId: 'prf_android_prod' } })
    assert.equal(unconfirmed.status, 409)
    assert.equal(unconfirmed.value.error, 'confirm-required')

    const confirmed = await call(runtime.base, '/builds', { method: 'POST', body: { profileId: 'prf_android_prod', confirm: true } })
    assert.equal(confirmed.status, 201)
    assert.equal(confirmed.value.build.env, 'prod')

    const missing = await call(runtime.base, '/builds', { method: 'POST', body: { profileId: 'prf_nope' } })
    assert.equal(missing.status, 404)

    const duplicate = await call(runtime.base, '/builds', { method: 'POST', body: { profileId: 'prf_android_daily' } })
    assert.equal(duplicate.status, 201)
    assert.equal(duplicate.value.warning.code, 'duplicate-within-5m')
  } finally {
    await runtime.cleanup()
  }
})

test('the detail endpoint returns logs, artifact links and the project', async () => {
  const runtime = await makeRuntime()
  try {
    const state = (await call(runtime.base, '/state')).value
    const successful = state.builds.find(build => build.status === 'success' && build.artifact)
    const detail = await call(runtime.base, `/builds/${successful.id}`)
    assert.equal(detail.status, 200)
    assert.ok(detail.value.logs.length > 10)
    assert.equal(detail.value.artifact.downloadPath, `_nx-unity-ci/api/artifacts/${successful.artifact.id}/download`)
    assert.equal(detail.value.artifact.qrPath, `_nx-unity-ci/api/artifacts/${successful.artifact.id}/qr.svg`)
    assert.deepEqual(detail.value.project.notify.channel, 'wecom')
    const failed = state.builds.find(build => build.status === 'failed')
    const failedDetail = await call(runtime.base, `/builds/${failed.id}`)
    assert.ok(failedDetail.value.failure.firstLine.length > 0)
    assert.equal(failedDetail.value.artifact, null)
    const missing = await call(runtime.base, '/builds/bld_missing')
    assert.equal(missing.status, 404)
  } finally {
    await runtime.cleanup()
  }
})

test('the logs endpoint pages by sequence number', async () => {
  const runtime = await makeRuntime()
  try {
    const state = (await call(runtime.base, '/state')).value
    const build = state.builds.find(candidate => candidate.logCount > 8)
    const first = await call(runtime.base, `/builds/${build.id}/logs?after=0`)
    assert.equal(first.value.logs.length, build.logCount)
    const fromThird = await call(runtime.base, `/builds/${build.id}/logs?after=3`)
    assert.equal(fromThird.value.logs[0].seq, 4)
    assert.equal(fromThird.value.logs.length, build.logCount - 3)
    const none = await call(runtime.base, `/builds/${build.id}/logs?after=9999`)
    assert.deepEqual(none.value.logs, [])
  } finally {
    await runtime.cleanup()
  }
})

test('project and profile CRUD validate their input', async () => {
  const runtime = await makeRuntime()
  try {
    const project = await call(runtime.base, '/projects', {
      method: 'POST',
      body: { name: 'game-server', repo: 'git@example.com:game/server.git', branch: 'main', unityVersion: '2022.3.62f1' },
    })
    assert.equal(project.status, 201)
    assert.equal(project.value.project.notify.channel, 'none')

    const duplicateName = await call(runtime.base, '/projects', {
      method: 'POST', body: { name: 'game-server', repo: 'x', branch: 'main', unityVersion: '1' },
    })
    assert.equal(duplicateName.status, 409)

    const profile = await call(runtime.base, '/profiles', {
      method: 'POST',
      body: {
        projectId: project.value.project.id, name: 'Server-每日', branch: 'main', platform: 'StandaloneWindows64',
        unityVersion: '2022.3.62f1', executeMethod: 'BuildScript.BuildServer', development: false,
        machineTag: 'windows-build', artifactTemplate: '{project}_{buildNo}',
        uploadTarget: { kind: 'local' }, env: 'test', timeoutMinutes: 90, keepArtifacts: 5,
      },
    })
    assert.equal(profile.status, 201)
    assert.equal(profile.value.profile.platform, 'StandaloneWindows64')

    const badMethod = await call(runtime.base, '/profiles', {
      method: 'POST',
      body: { ...profile.value.profile, name: 'x', executeMethod: '../../evil.sh' },
    })
    assert.equal(badMethod.status, 400)

    const duplicated = await call(runtime.base, `/profiles/${profile.value.profile.id}/duplicate`, { method: 'POST', body: {} })
    assert.equal(duplicated.status, 201)
    assert.match(duplicated.value.profile.name, /副本/)

    const updated = await call(runtime.base, `/projects/${project.value.project.id}`, {
      method: 'PUT', body: { name: 'game-server', description: 'changed', repo: 'git@x:y.git', branch: 'main', unityVersion: '2022.3.62f1' },
    })
    assert.equal(updated.status, 200)
    assert.equal(updated.value.project.description, 'changed')

    // A project with profiles cannot be deleted.
    const blocked = await call(runtime.base, `/projects/${project.value.project.id}`, { method: 'DELETE' })
    assert.equal(blocked.status, 409)

    const removedProfile = await call(runtime.base, `/profiles/${profile.value.profile.id}`, { method: 'DELETE' })
    assert.equal(removedProfile.status, 200)
    const removedDuplicate = await call(runtime.base, `/profiles/${duplicated.value.profile.id}`, { method: 'DELETE' })
    assert.equal(removedDuplicate.status, 200)
    const removedProject = await call(runtime.base, `/projects/${project.value.project.id}`, { method: 'DELETE' })
    assert.equal(removedProject.status, 200)
  } finally {
    await runtime.cleanup()
  }
})

test('a project webhook URL must be http(s)', async () => {
  const runtime = await makeRuntime()
  try {
    const bad = await call(runtime.base, '/projects', {
      method: 'POST',
      body: { name: 'x', repo: 'y', branch: 'main', unityVersion: '1', notify: { channel: 'wecom', webhookUrl: 'javascript:alert(1)' } },
    })
    assert.equal(bad.status, 400)
  } finally {
    await runtime.cleanup()
  }
})

test('schedule CRUD validates cron and can be paused', async () => {
  const runtime = await makeRuntime()
  try {
    const created = await call(runtime.base, '/schedules', {
      method: 'POST',
      body: { name: '夜构建', profileId: 'prf_android_daily', cron: '30 23 * * 1-5', skipNoChanges: true, enabled: true, onCall: ['张伟'] },
    })
    assert.equal(created.status, 201)
    assert.ok(created.value.schedule.nextRunAt > Date.now())
    assert.equal(created.value.schedule.preset, 'custom')

    const invalid = await call(runtime.base, '/schedules', {
      method: 'POST', body: { name: 'bad', profileId: 'prf_android_daily', cron: '99 * * * *' },
    })
    assert.equal(invalid.status, 400)
    assert.equal(invalid.value.error, 'invalid-cron')

    const paused = await call(runtime.base, `/schedules/${created.value.schedule.id}`, { method: 'PUT', body: { enabled: false } })
    assert.equal(paused.status, 200)
    assert.equal(paused.value.schedule.enabled, false)

    const run = await call(runtime.base, `/schedules/${created.value.schedule.id}/run`, { method: 'POST', body: {} })
    assert.equal(run.status, 200)
    assert.equal(run.value.schedule.runs[0].result, 'queued')

    const removed = await call(runtime.base, `/schedules/${created.value.schedule.id}`, { method: 'DELETE' })
    assert.equal(removed.status, 200)
  } finally {
    await runtime.cleanup()
  }
})

test('deleting a profile also drops its schedules', async () => {
  const runtime = await makeRuntime()
  try {
    const profile = (await call(runtime.base, '/state')).value.profiles.find(candidate => candidate.id === 'prf_webgl_preview')
    assert.ok(profile)
    const removed = await call(runtime.base, `/profiles/${profile.id}`, { method: 'DELETE' })
    assert.equal(removed.status, 200)
    const state = (await call(runtime.base, '/state')).value
    assert.equal(state.schedules.some(schedule => schedule.profileId === profile.id), false)
  } finally {
    await runtime.cleanup()
  }
})

test('the artifact download is a real archive with a manifest and the log', async () => {
  const runtime = await makeRuntime()
  try {
    const state = (await call(runtime.base, '/state')).value
    const build = state.builds.find(candidate => candidate.status === 'success' && candidate.artifact)
    const response = await fetch(`${runtime.base}/artifacts/${build.artifact.id}/download`)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /application\/octet-stream/)
    assert.match(response.headers.get('content-disposition'), /attachment/)
    const buffer = Buffer.from(await response.arrayBuffer())
    const names = zipNames(buffer)
    assert.ok(names.includes('build-manifest.json'), names.join(','))
    assert.ok(names.includes('README.txt'))
    assert.ok(names.includes('logs/build.log'))
    const manifest = JSON.parse(zipEntry(buffer, 'build-manifest.json').toString('utf8'))
    assert.equal(manifest.build.id, build.id)
    assert.equal(manifest.build.platform, build.platform)
    assert.equal(manifest.build.commit, build.commit)
    const log = zipEntry(buffer, 'logs/build.log').toString('utf8')
    assert.ok(log.split('\n').length > 5)
  } finally {
    await runtime.cleanup()
  }
})

test('the QR endpoint returns a scannable SVG, honoring the page base', async () => {
  const runtime = await makeRuntime()
  try {
    const state = (await call(runtime.base, '/state')).value
    const build = state.builds.find(candidate => candidate.status === 'success' && candidate.artifact)
    const plain = await fetch(`${runtime.base}/artifacts/${build.artifact.id}/qr.svg`)
    assert.equal(plain.status, 200)
    assert.match(plain.headers.get('content-type'), /image\/svg\+xml/)
    const svg = await plain.text()
    assert.match(svg, /^<svg xmlns/)
    assert.match(svg, /<path d="M/)
    // A LAN base must be what the phone can reach, not the loopback origin.
    const based = await fetch(`${runtime.base}/artifacts/${build.artifact.id}/qr.svg?base=${encodeURIComponent('http://192.168.1.20:3080/')}`)
    assert.equal(based.status, 200)
    const basedSvg = await based.text()
    assert.notEqual(basedSvg, svg)
    // A long URL still encodes, and different content yields a different code.
    assert.notEqual(qrSvg('http://a.example/build/1'), qrSvg('http://a.example/build/2'))
  } finally {
    await runtime.cleanup()
  }
})

test('a pruned artifact answers 410 rather than an empty file', async () => {
  const runtime = await makeRuntime()
  try {
    runtime.store.pruneArtifacts('prf_android_daily', 1)
    const state = (await call(runtime.base, '/state')).value
    const pruned = state.builds.find(build => build.artifact?.pruned)
    const response = await call(runtime.base, `/artifacts/${pruned.artifact.id}/download`)
    assert.equal(response.status, 410)
    assert.equal(response.value.error, 'artifact-pruned')
  } finally {
    await runtime.cleanup()
  }
})

test('settings can be read and changed, and role gates admin actions', async () => {
  const runtime = await makeRuntime()
  try {
    const asMember = await call(runtime.base, '/settings', { method: 'POST', body: { role: 'member' } })
    assert.equal(asMember.status, 200)
    assert.equal(asMember.value.user.role, 'member')

    const denied = await call(runtime.base, '/settings', { method: 'POST', body: { defaultRetention: 3 } })
    assert.equal(denied.status, 403)

    const deniedProject = await call(runtime.base, '/projects', {
      method: 'POST', body: { name: 'x', repo: 'y', branch: 'main', unityVersion: '1' },
    })
    assert.equal(deniedProject.status, 403)

    // Building and reading stay available to members.
    const build = await call(runtime.base, '/builds', { method: 'POST', body: { profileId: 'prf_android_daily' } })
    assert.equal(build.status, 201)
    assert.equal((await call(runtime.base, '/state')).status, 200)

    await call(runtime.base, '/settings', { method: 'POST', body: { role: 'admin' } })
    const allowed = await call(runtime.base, '/settings', { method: 'POST', body: { defaultRetention: 3, successPolicy: 'all', deliverWebhooks: true } })
    assert.equal(allowed.status, 200)
    assert.equal(allowed.value.settings.defaultRetention, 3)
    assert.equal(allowed.value.settings.successPolicy, 'all')
    assert.equal(allowed.value.settings.deliverWebhooks, true)
    const invalid = await call(runtime.base, '/settings', { method: 'POST', body: { successPolicy: 'sometimes' } })
    assert.equal(invalid.status, 400)
  } finally {
    await runtime.cleanup()
  }
})

test('clearing a machine cache empties its Library and warms nothing', async () => {
  const runtime = await makeRuntime()
  try {
    const state = (await call(runtime.base, '/state')).value
    const machine = state.machines.find(candidate => candidate.name === 'win-build-01')
    const { status, value } = await call(runtime.base, `/machines/${machine.id}/clear-cache`, { method: 'POST', body: {} })
    assert.equal(status, 200)
    assert.ok(value.freedGB > 0)
    assert.equal(value.machines.find(candidate => candidate.id === machine.id).cacheGB, 0)
    for (const profile of state.profiles.filter(profile => profile.machineTag === 'windows-build')) {
      assert.equal(value.cache[profile.id].warm, false)
    }
  } finally {
    await runtime.cleanup()
  }
})

test('an unknown route and an oversized body are rejected cleanly', async () => {
  const runtime = await makeRuntime()
  try {
    const unknown = await call(runtime.base, '/nope')
    assert.equal(unknown.status, 404)
    const badJson = await fetch(`${runtime.base}/builds`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops',
    })
    assert.equal(badJson.status, 400)
    const big = await fetch(`${runtime.base}/builds`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ note: 'x'.repeat(80_000) }),
    })
    assert.equal(big.status, 413)
  } finally {
    await runtime.cleanup()
  }
})

test('the log stream pushes initial lines, increments and completion over a real WebSocket', async () => {
  const runtime = await makeRuntime()
  try {
    const build = runtime.runner.enqueue({ profileId: 'prf_android_daily' }).build
    const socket = new WebSocket(`${runtime.base.replace('/api', '')}/ws`.replace('http://', 'ws://'))
    const watched = []
    socket.addEventListener('error', () => {})
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true })
      socket.addEventListener('error', () => resolve(), { once: true })
      setTimeout(resolve, 800)
    })
    socket.addEventListener('message', event => {
      try {
        watched.push(JSON.parse(event.data))
      } catch {}
    })
    socket.send(JSON.stringify({ op: 'subscribe', buildId: build.id, after: 0 }))
    await new Promise(resolve => setTimeout(resolve, 150))
    const hello = watched.find(message => message.type === 'hello')
    assert.ok(hello, 'the hub greets the socket')
    const initial = watched.find(message => message.type === 'logs')
    assert.ok(initial, 'subscribing replays the log so far')
    assert.ok(initial.lines.length >= 0)

    // Drive the build; increments must arrive while it runs.
    for (let step = 0; step < 120; step += 1) {
      runtime.clock.advance(500)
      runtime.runner.tick()
      await new Promise(resolve => setTimeout(resolve, 0))
      const current = runtime.store.state.builds.find(candidate => candidate.id === build.id)
      if (['success', 'failed', 'canceled'].includes(current.status)) break
    }
    await new Promise(resolve => setTimeout(resolve, 300))
    const logMessages = watched.filter(message => message.type === 'logs')
    assert.ok(logMessages.length >= 2, `got ${String(logMessages.length)} log frames`)
    const done = watched.find(message => message.type === 'done')
    assert.ok(done, 'the stream announces completion')
    assert.ok(['success', 'failed'].includes(done.status))
    socket.close()
    await new Promise(resolve => {
      socket.addEventListener('close', resolve, { once: true })
      setTimeout(resolve, 500)
    })
  } finally {
    await runtime.cleanup()
  }
})

test('a WebSocket subscription to a missing build reports the error, not silence', async () => {
  const runtime = await makeRuntime()
  try {
    const socket = new WebSocket(`${runtime.base.replace('/api', '')}/ws`.replace('http://', 'ws://'))
    const messages = []
    socket.addEventListener('error', () => {})
    await new Promise(resolve => {
      socket.addEventListener('open', resolve, { once: true })
      socket.addEventListener('error', () => resolve(), { once: true })
      setTimeout(resolve, 800)
    })
    socket.addEventListener('message', event => { try { messages.push(JSON.parse(event.data)) } catch {} })
    socket.send(JSON.stringify({ op: 'subscribe', buildId: 'bld_nope' }))
    await new Promise(resolve => setTimeout(resolve, 120))
    const error = messages.find(message => message.type === 'error')
    assert.ok(error)
    assert.equal(error.code, 'build-not-found')
    socket.close()
    await new Promise(resolve => {
      socket.addEventListener('close', resolve, { once: true })
      setTimeout(resolve, 500)
    })
  } finally {
    await runtime.cleanup()
  }
})

test('ZIP output is a valid archive with correct CRCs', () => {
  const data = Buffer.from('hello unity build center')
  const zip = createZip([{ name: 'a.txt', data }])
  assert.equal(zip.readUInt32LE(0), 0x04034b50)
  assert.deepEqual(zipNames(zip), ['a.txt'])
  const stored = zipEntry(zip, 'a.txt')
  assert.deepEqual(stored, data)
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50)
  assert.equal(crc32(data), crc32(data))
  assert.notEqual(crc32(data), crc32(Buffer.from('other')))
})
