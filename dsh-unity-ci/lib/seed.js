/**
 * The demo team the build center starts with.
 *
 * One Unity client project and one tools project, six realistic profiles, four
 * build machines (one offline), three days of build history with the failure
 * kinds a Unity team actually hits, and four schedule rules. Everything is
 * generated at first start so the product is understandable before anyone
 * configures a thing.
 */

import { nextRunAt } from './cron.js'
import {
  commitSubject,
  machineTagFor,
  mulberry32,
  planBuild,
  randomSha,
} from './simulate.js'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** Build ids are generated once, so seeded logs stay stable across restarts. */
function seededRandom(text) {
  return mulberry32(hash(text))
}

function hash(text) {
  let value = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

/** Which people trigger builds in the demo. */
const PEOPLE = ['andy', '林舟', '周可', '陈默', '沈青']

/** The seed state used when no state.json exists. */
export function createSeedState(now = Date.now()) {
  const projects = [
    {
      id: 'prj_client',
      name: 'game-client',
      description: '主线 Unity 客户端 · 所有正式包都从这里出',
      repo: 'git@gitlab.example.com:game/client.git',
      branch: 'develop',
      unityVersion: '2022.3.62f1',
      notify: {
        channel: 'wecom',
        webhookUrl: '',
        onCall: ['张伟', '李娜'],
      },
      createdAt: now - 120 * DAY,
    },
    {
      id: 'prj_tools',
      name: 'game-tools',
      description: '运营与研发工具集 · Windows 内网工具',
      repo: 'git@gitlab.example.com:game/tools.git',
      branch: 'main',
      unityVersion: '2022.3.62f1',
      notify: {
        channel: 'none',
        webhookUrl: '',
        onCall: ['周可'],
      },
      createdAt: now - 90 * DAY,
    },
  ]

  const profiles = [
    {
      id: 'prf_android_daily',
      projectId: 'prj_client',
      name: 'Android-日构建-测试环境',
      branch: 'develop',
      platform: 'Android',
      unityVersion: '2022.3.62f1',
      executeMethod: 'BuildScript.BuildAndroid',
      development: true,
      machineTag: 'windows-build',
      artifactTemplate: '{project}_{platform}_{env}_{buildNo}_{sha7}',
      uploadTarget: { kind: 'local' },
      env: 'test',
      timeoutMinutes: 90,
      keepArtifacts: 10,
      createdAt: now - 100 * DAY,
    },
    {
      id: 'prf_android_prod',
      projectId: 'prj_client',
      name: 'Android-封版-生产环境',
      branch: 'release/1.4',
      platform: 'Android',
      unityVersion: '2022.3.62f1',
      executeMethod: 'BuildScript.BuildAndroid',
      development: false,
      machineTag: 'windows-build',
      artifactTemplate: '{project}_{platform}_{env}_{version}_{buildNo}',
      uploadTarget: { kind: 'pgyer', appKey: 'pk_demo_9f3c' },
      env: 'prod',
      timeoutMinutes: 90,
      keepArtifacts: 10,
      createdAt: now - 95 * DAY,
    },
    {
      id: 'prf_ios_test',
      projectId: 'prj_client',
      name: 'iOS-内测包',
      branch: 'develop',
      platform: 'iOS',
      unityVersion: '2022.3.62f1',
      executeMethod: 'BuildScript.BuildIOS',
      development: true,
      machineTag: 'mac-build',
      artifactTemplate: '{project}_{platform}_{env}_{buildNo}_{sha7}',
      uploadTarget: { kind: 'pgyer', appKey: 'pk_demo_9f3c' },
      env: 'test',
      timeoutMinutes: 120,
      keepArtifacts: 10,
      createdAt: now - 92 * DAY,
    },
    {
      id: 'prf_win_test',
      projectId: 'prj_client',
      name: 'Windows-内测包',
      branch: 'develop',
      platform: 'StandaloneWindows64',
      unityVersion: '2022.3.62f1',
      executeMethod: 'BuildScript.BuildWindows',
      development: false,
      machineTag: 'windows-build',
      artifactTemplate: '{project}_{platform}_{env}_{buildNo}_{sha7}',
      uploadTarget: { kind: 'oss', bucket: 'game-ci' },
      env: 'test',
      timeoutMinutes: 90,
      keepArtifacts: 10,
      createdAt: now - 80 * DAY,
    },
    {
      id: 'prf_webgl_preview',
      projectId: 'prj_client',
      name: 'WebGL-策划预览',
      branch: 'develop',
      platform: 'WebGL',
      unityVersion: '2022.3.62f1',
      executeMethod: 'BuildScript.BuildWebGL',
      development: true,
      machineTag: 'windows-build',
      artifactTemplate: '{project}_{platform}_{env}_{buildNo}',
      uploadTarget: { kind: 'local' },
      env: 'test',
      timeoutMinutes: 90,
      keepArtifacts: 5,
      createdAt: now - 60 * DAY,
    },
    {
      id: 'prf_tools_daily',
      projectId: 'prj_tools',
      name: '工具链-每日构建',
      branch: 'main',
      platform: 'StandaloneWindows64',
      unityVersion: '2022.3.62f1',
      executeMethod: 'ToolsBuild.Build',
      development: true,
      machineTag: 'windows-build',
      artifactTemplate: '{project}_{buildNo}_{sha7}',
      uploadTarget: { kind: 'local' },
      env: 'test',
      timeoutMinutes: 90,
      keepArtifacts: 10,
      createdAt: now - 50 * DAY,
    },
  ]

  const machines = [
    {
      id: 'mch_win01',
      name: 'win-build-01',
      os: 'Windows 11 · 23H2',
      ip: '10.20.3.11',
      tags: ['windows', 'windows-build', 'android', 'webgl', 'standalone'],
      unityVersion: '2022.3.62f1',
      status: 'idle',
      currentBuildId: null,
      disk: { totalGB: 1024, usedGB: 758 },
      cacheGB: 46.2,
      lastSeenAt: now,
    },
    {
      id: 'mch_win02',
      name: 'win-build-02',
      os: 'Windows 11 · 23H2',
      ip: '10.20.3.12',
      tags: ['windows', 'windows-build', 'android', 'webgl', 'standalone'],
      unityVersion: '2022.3.62f1',
      status: 'idle',
      currentBuildId: null,
      disk: { totalGB: 512, usedGB: 446 },
      cacheGB: 31.8,
      lastSeenAt: now,
    },
    {
      id: 'mch_mac01',
      name: 'mac-build-01',
      os: 'macOS 14.5 · Apple M2 Pro',
      ip: '10.20.3.21',
      tags: ['mac', 'mac-build', 'ios'],
      unityVersion: '2022.3.62f1',
      status: 'idle',
      currentBuildId: null,
      disk: { totalGB: 1024, usedGB: 623 },
      cacheGB: 58.4,
      lastSeenAt: now,
    },
    {
      id: 'mch_mac02',
      name: 'mac-build-02',
      os: 'macOS 14.5 · Intel i9',
      ip: '10.20.3.22',
      tags: ['mac', 'mac-build', 'ios'],
      unityVersion: '2022.3.61f1',
      status: 'offline',
      currentBuildId: null,
      disk: { totalGB: 512, usedGB: 410 },
      cacheGB: 22.6,
      lastSeenAt: now - 26 * MINUTE,
    },
  ]

  const settings = {
    user: { name: 'andy', role: 'admin' },
    defaultRetention: 10,
    successPolicy: 'prod-scheduled',
    deliverWebhooks: false,
    seedDemo: true,
  }

  const projectById = new Map(projects.map(project => [project.id, project]))
  const profileById = new Map(profiles.map(profile => [profile.id, profile]))
  const machinesByTag = new Map()
  for (const machine of machines) {
    for (const tag of machine.tags) {
      if (!machinesByTag.has(tag)) machinesByTag.set(tag, [])
      machinesByTag.get(tag).push(machine)
    }
  }
  const online = machine => machine.status !== 'offline'

  const numbers = {
    prf_android_daily: 1238,
    prf_android_prod: 87,
    prf_ios_test: 544,
    prf_win_test: 311,
    prf_webgl_preview: 96,
    prf_tools_daily: 208,
  }

  /** Specs are generated oldest first so artifact size deltas are coherent. */
  const specs = [
    { id: 'bld_seed_20', profileId: 'prf_android_daily', at: now - 46 * HOUR, status: 'success', trigger: 'schedule' },
    { id: 'bld_seed_19', profileId: 'prf_ios_test', at: now - 44 * HOUR, status: 'success', trigger: 'manual', by: '沈青' },
    { id: 'bld_seed_18', profileId: 'prf_tools_daily', at: now - 25 * HOUR, status: 'failed', fail: 'compile', trigger: 'schedule' },
    { id: 'bld_seed_17', profileId: 'prf_android_daily', at: now - 24 * HOUR, status: 'success', trigger: 'schedule' },
    { id: 'bld_seed_16', profileId: 'prf_win_test', at: now - 22 * HOUR, status: 'success', trigger: 'manual', by: '林舟' },
    { id: 'bld_seed_15', profileId: 'prf_ios_test', at: now - 20 * HOUR, status: 'success', trigger: 'schedule' },
    { id: 'bld_seed_14', profileId: 'prf_android_prod', at: now - 18 * HOUR, status: 'failed', fail: 'upload', trigger: 'schedule' },
    { id: 'bld_seed_13', profileId: 'prf_webgl_preview', at: now - 16 * HOUR, status: 'success', trigger: 'manual', by: '周可' },
    { id: 'bld_seed_12', profileId: 'prf_android_daily', at: now - 10 * HOUR, status: 'canceled', trigger: 'manual', by: 'andy' },
    { id: 'bld_seed_11', profileId: 'prf_win_test', at: now - 9 * HOUR, status: 'failed', fail: 'disk', trigger: 'manual', by: '陈默' },
    { id: 'bld_seed_10', profileId: 'prf_ios_test', at: now - 8 * HOUR, status: 'failed', fail: 'signing', trigger: 'manual', by: 'andy' },
    { id: 'bld_seed_09', profileId: 'prf_android_daily', at: now - 7 * HOUR, status: 'failed', fail: 'license', trigger: 'schedule' },
    { id: 'bld_seed_08', profileId: 'prf_android_daily', at: now - 6 * HOUR, status: 'failed', fail: 'compile', trigger: 'manual', by: '林舟' },
    { id: 'bld_seed_07', profileId: 'prf_tools_daily', at: now - 5.5 * HOUR, status: 'success', trigger: 'schedule' },
    { id: 'bld_seed_06', profileId: 'prf_webgl_preview', at: now - 5 * HOUR, status: 'success', trigger: 'manual', by: '周可' },
    { id: 'bld_seed_05', profileId: 'prf_win_test', at: now - 4 * HOUR, status: 'success', trigger: 'manual', by: '陈默' },
    { id: 'bld_seed_04', profileId: 'prf_ios_test', at: now - 3.2 * HOUR, status: 'success', trigger: 'manual', by: '沈青' },
    { id: 'bld_seed_03', profileId: 'prf_android_prod', at: now - 2.1 * HOUR, status: 'success', trigger: 'manual', by: 'andy' },
    { id: 'bld_seed_02', profileId: 'prf_android_daily', at: now - 1 * HOUR, status: 'failed', fail: 'compile', trigger: 'manual', by: '林舟' },
    { id: 'bld_seed_01', profileId: 'prf_android_daily', at: now - 35 * MINUTE, status: 'success', trigger: 'manual', by: 'andy' },
  ]

  const builds = []
  const previousSuccess = new Map()
  const cacheByProfile = {}
  const machineCursor = new Map()

  for (const spec of specs) {
    const profile = profileById.get(spec.profileId)
    const project = projectById.get(profile.projectId)
    const random = seededRandom(spec.id)
    const number = numbers[spec.profileId]
    numbers[spec.profileId] += 1
    const createdAt = Math.round(spec.at)
    const startedAt = createdAt + 8_000 + Math.round(random() * 22_000)
    const commit = randomSha(random)
    const subject = commitSubject(`${spec.id}:${commit}`)
    const version = profile.env === 'prod' ? '1.4.0' : `1.4.0.${number}`
    const eligible = (machinesByTag.get(profile.machineTag) ?? machines).filter(online)
    const machine = eligible[(machineCursor.get(spec.profileId) ?? 0) % eligible.length]
    machineCursor.set(spec.profileId, (machineCursor.get(spec.profileId) ?? 0) + 1)

    const partial = {
      id: spec.id,
      number,
      commit,
      commitSubject: subject,
      env: profile.env,
      version,
      createdAt,
    }
    const failCategory = spec.status === 'failed'
      ? spec.fail
      : spec.status === 'canceled'
        ? null
        : null
    const plan = planBuild({
      build: partial,
      profile,
      project,
      previousSizeBytes: previousSuccess.get(profile.id) ?? null,
      failCategory,
      cacheHit: !(spec.id.endsWith('3') || spec.id.endsWith('8') || spec.id.endsWith('4')),
      live: false,
    })

    let logs = plan.events
      .filter(event => event.text !== '')
      .map((event, index) => ({ seq: index + 1, at: startedAt + event.at, level: event.level, text: event.text }))

    let status = spec.status
    let durationMs = plan.durationMs
    let artifact = plan.artifact
    let failure = plan.failure
    if (status === 'canceled') {
      const cut = Math.max(8, Math.floor(logs.length * 0.45))
      logs = logs.slice(0, cut)
      durationMs = Math.round(plan.durationMs * 0.42)
      logs.push({ seq: logs.length + 1, at: startedAt + durationMs, level: 'warn', text: `[ci] cancel requested by ${spec.by ?? 'andy'}` })
      logs.push({ seq: logs.length + 1, at: startedAt + durationMs + 200, level: 'error', text: '[ci] Build canceled — the machine released its Unity seat' })
      artifact = null
      failure = null
    }

    if (status === 'failure') status = 'failed'
    const finishedAt = startedAt + durationMs

    if (status === 'success' && artifact) {
      artifact.createdAt = finishedAt
      previousSuccess.set(profile.id, artifact.sizeBytes)
    }
    if (status === 'failed') artifact = null

    cacheByProfile[profile.id] = {
      sizeGB: plan.cache.sizeGB,
      hit: plan.cache.hit,
      warm: plan.cache.hit,
      lastRestoredAt: startedAt,
    }

    const trigger = spec.trigger === 'schedule'
      ? { kind: 'schedule', by: '定时任务', scheduleId: spec.profileId === 'prf_ios_test' ? 'sch_ios' : 'sch_weekday' }
      : { kind: 'manual', by: spec.by ?? PEOPLE[number % PEOPLE.length] }

    builds.push({
      id: spec.id,
      number,
      projectId: project.id,
      profileId: profile.id,
      profileName: profile.name,
      projectName: project.name,
      platform: profile.platform,
      env: profile.env,
      branch: profile.branch,
      commit,
      commitSubject: subject,
      unityVersion: profile.unityVersion,
      executeMethod: profile.executeMethod,
      development: profile.development,
      machineId: machine.id,
      machineName: machine.name,
      status,
      progress: 100,
      createdAt,
      startedAt,
      finishedAt,
      durationMs,
      trigger,
      version,
      note: spec.note ?? '',
      rerunOf: null,
      cache: plan.cache,
      failure,
      artifact,
      logs,
    })
  }

  builds.sort((left, right) => right.createdAt - left.createdAt)
  // Seeded rows predate the queue, so give them stable ascending tickets.
  builds.slice().reverse().forEach((build, index) => { build.ticket = index + 1 })

  // One demo build is queued on first install so the live pipeline is visible
  // without anyone clicking first. It goes through the same queue as a manual
  // build and is labeled as a demo both in the list and in its logs.
  const demoNumber = numbers.prf_android_daily
  builds.unshift({
    id: 'bld_seed_00',
    number: demoNumber,
    projectId: 'prj_client',
    profileId: 'prf_android_daily',
    profileName: 'Android-日构建-测试环境',
    projectName: 'game-client',
    platform: 'Android',
    env: 'test',
    branch: 'develop',
    commit: randomSha(seededRandom('demo-commit')),
    commitSubject: 'chore: 演示构建（首次安装自动排队）',
    unityVersion: '2022.3.62f1',
    executeMethod: 'BuildScript.BuildAndroid',
    development: true,
    machineId: null,
    machineName: null,
    status: 'queued',
    progress: 0,
    createdAt: now - 20_000,
    startedAt: null,
    finishedAt: null,
    durationMs: null,
    trigger: { kind: 'demo', by: 'system' },
    version: `1.4.0.${demoNumber}`,
    note: '首次安装的演示构建',
    rerunOf: null,
    cache: null,
    failure: null,
    artifact: null,
    logs: [],
  })

  const latestByProfile = new Map()
  for (const build of builds) {
    if (!latestByProfile.has(build.profileId) && build.status === 'success') latestByProfile.set(build.profileId, build)
  }
  const head = (project, branch, fallbackBuild) => {
    const build = builds.find(candidate => candidate.projectId === project.id && candidate.branch === branch && candidate.commit)
      ?? fallbackBuild
    return {
      sha: build?.commit ?? '0000000',
      subject: build?.commitSubject ?? 'chore: initial commit',
      at: build?.createdAt ?? now - DAY,
    }
  }
  const heads = {
    'prj_client:develop': head(projectById.get('prj_client'), 'develop', builds[1]),
    'prj_client:release/1.4': head(projectById.get('prj_client'), 'release/1.4', builds[5]),
    'prj_tools:main': head(projectById.get('prj_tools'), 'main', builds[6]),
  }

  const schedules = [
    {
      id: 'sch_weekday',
      name: 'Android 每日构建',
      profileId: 'prf_android_daily',
      cron: '0 22 * * 1-5',
      preset: 'weekday-2200',
      skipNoChanges: true,
      enabled: true,
      onCall: ['张伟'],
      createdAt: now - 60 * DAY,
      runs: [
        { at: now - 7 * HOUR, result: 'failed', buildId: 'bld_seed_09' },
        { at: now - 24 * HOUR, result: 'success', buildId: 'bld_seed_17' },
        { at: now - 48 * HOUR, result: 'skipped', note: '同一 commit 已成功构建' },
        { at: now - 72 * HOUR, result: 'success', buildId: 'bld_seed_20' },
        { at: now - 96 * HOUR, result: 'success' },
      ],
    },
    {
      id: 'sch_ios',
      name: 'iOS 每日内测包',
      profileId: 'prf_ios_test',
      cron: '0 6 * * *',
      preset: 'daily-0600',
      skipNoChanges: true,
      enabled: true,
      onCall: ['李娜'],
      createdAt: now - 45 * DAY,
      runs: [
        { at: now - 20 * HOUR, result: 'success', buildId: 'bld_seed_15' },
        { at: now - 44 * HOUR, result: 'success', buildId: 'bld_seed_19' },
        { at: now - 68 * HOUR, result: 'skipped', note: '同一 commit 已成功构建' },
        { at: now - 92 * HOUR, result: 'failed', buildId: 'bld_seed_10' },
        { at: now - 116 * HOUR, result: 'success' },
      ],
    },
    {
      id: 'sch_4h',
      name: 'Windows 每 4 小时',
      profileId: 'prf_win_test',
      cron: '0 */4 * * *',
      preset: 'every-4h',
      skipNoChanges: false,
      enabled: false,
      onCall: [],
      createdAt: now - 30 * DAY,
      runs: [
        { at: now - 4 * HOUR, result: 'success', buildId: 'bld_seed_05' },
        { at: now - 8 * HOUR, result: 'success' },
        { at: now - 12 * HOUR, result: 'failed', buildId: 'bld_seed_11' },
        { at: now - 16 * HOUR, result: 'success' },
        { at: now - 20 * HOUR, result: 'success' },
      ],
    },
    {
      id: 'sch_friday',
      name: '1.4 封版包（每周五）',
      profileId: 'prf_android_prod',
      cron: '0 18 * * 5',
      preset: 'friday-1800',
      skipNoChanges: false,
      enabled: true,
      onCall: ['张伟'],
      createdAt: now - 25 * DAY,
      runs: [
        { at: now - 18 * HOUR, result: 'failed', note: '生产环境构建需要人工确认' },
        { at: now - 7 * DAY, result: 'success', buildId: 'bld_seed_03' },
        { at: now - 14 * DAY, result: 'success' },
        { at: now - 21 * DAY, result: 'skipped' },
        { at: now - 28 * DAY, result: 'success' },
      ],
    },
  ]

  for (const schedule of schedules) {
    schedule.nextRunAt = nextRunAt(schedule.cron, now)
  }

  const notifications = [
    {
      id: 'ntf_seed_1',
      at: now - 1 * HOUR + 3 * MINUTE,
      buildId: 'bld_seed_02',
      kind: 'failure',
      channel: 'wecom',
      title: '构建失败 · game-client / Android-日构建-测试环境',
      summary: "Assets/Scripts/Battle/BattleFlow.cs(214,17): error CS1061: 'BattleState' does not contain a definition for 'Round'",
      mention: '@林舟',
      delivered: 'skipped',
      reason: '未配置 Webhook URL',
    },
    {
      id: 'ntf_seed_2',
      at: now - 7 * HOUR + 2 * MINUTE,
      buildId: 'bld_seed_09',
      kind: 'failure',
      channel: 'wecom',
      title: '构建失败 · game-client / Android-日构建-测试环境',
      summary: "[Licensing::Module] Error: 'Serial' license is currently not available.",
      mention: '@张伟',
      delivered: 'skipped',
      reason: '未配置 Webhook URL',
    },
    {
      id: 'ntf_seed_3',
      at: now - 2.1 * HOUR + 2 * MINUTE,
      buildId: 'bld_seed_03',
      kind: 'success',
      channel: 'wecom',
      title: '构建成功 · game-client / Android-封版-生产环境',
      summary: '1.4.0 · 92.4 MB · 可在后台下载或扫码安装',
      mention: '',
      delivered: 'skipped',
      reason: '成功通知默认只发 prod 与定时构建，且未配置 Webhook URL',
    },
    {
      id: 'ntf_seed_4',
      at: now - 20 * HOUR + 1 * MINUTE,
      buildId: 'bld_seed_15',
      kind: 'success',
      channel: 'none',
      title: '构建成功 · game-client / iOS-内测包',
      summary: '1.4.0.544 · 118.6 MB',
      mention: '',
      delivered: 'skipped',
      reason: '项目未配置通知渠道',
    },
  ]

  return {
    version: 1,
    meta: { seededAt: now, updatedAt: now },
    settings,
    projects,
    profiles,
    machines,
    builds,
    schedules,
    notifications,
    heads,
    cache: cacheByProfile,
    sequences: { build: 1300, ticket: 20 },
  }
}

/** Machine fleet tag that a profile needs, for empty-state suggestions. */
export { machineTagFor }
