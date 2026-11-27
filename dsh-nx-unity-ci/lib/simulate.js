/**
 * The Unity build-log simulator.
 *
 * There is no Unity Editor on this machine, so the build center ships a runner
 * that produces a realistic batchmode log for the profile: git fetch, Library
 * cache restore or cold import, script compilation, IL2CPP, Addressables,
 * signing, upload, and a final artifact. The sequence lives here so the seeded
 * history, the live runner and the tests all share one source of truth.
 *
 * Every event is one log line with an offset from the build start. The runner
 * replays the offsets; the seed stores them as absolute timestamps.
 */

/** Target-platform metadata: artifact extension, size, timeout and host. */
export const PLATFORMS = {
  Android: { key: 'Android', ext: 'apk', baseMB: 92.4, timeout: 90, host: 'windows' },
  iOS: { key: 'iOS', ext: 'ipa', baseMB: 118.6, timeout: 120, host: 'mac' },
  StandaloneWindows64: { key: 'StandaloneWindows64', ext: 'zip', baseMB: 486.2, timeout: 90, host: 'windows' },
  WebGL: { key: 'WebGL', ext: 'zip', baseMB: 34.8, timeout: 90, host: 'windows' },
}

/** Stable failure-category keys; the client owns their localized labels. */
export const FAILURE_CATEGORIES = ['compile', 'import', 'signing', 'license', 'disk', 'upload', 'timeout', 'unknown']

/** Commits used by the demo's branches and build history. */
export const COMMIT_SUBJECTS = [
  'feat: 新增关卡结算动画',
  'fix: 修复战斗回合同步问题',
  'chore: 升级 Addressables 到 1.21.21',
  'feat(battle): 支持三倍速',
  'fix(ui): 背包红点不消失',
  'perf: 合并图集减少 DrawCall',
  'feat: 活动中心入口与配置表',
  'fix: 弱网重连后技能冷却异常',
  'refactor: 拆分战斗表现层',
  'feat: 新增角色皮肤展示',
  'fix(audio): 背景音乐切换爆音',
  'chore: 清理未引用的旧资源',
  'feat: 新手引导第三步',
  'fix: iOS 刘海屏安全区适配',
  'feat: 邮件附件一键领取',
  'perf: 场景加载改为异步',
  'fix: 排行榜头像偶现空白',
  'feat: 商城限时礼包',
  'test: 补充战斗结算用例',
  'fix: 修复离线奖励重复领取',
]

/** Mulberry32 seeded PRNG so a build id always yields the same log. */
export function mulberry32(seed) {
  let state = seed >>> 0
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Stable 32-bit hash for a string. */
export function hashString(text) {
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** A random short commit hash. */
export function randomSha(random) {
  const alphabet = '0123456789abcdef'
  let text = ''
  for (let index = 0; index < 7; index += 1) text += alphabet[Math.floor(random() * 16)]
  return text
}

/** One artifact file name from the profile template. */
export function artifactName(template, values) {
  const platform = PLATFORMS[values.platform] ?? PLATFORMS.Android
  const date = new Date(values.at)
  const dateText = `${String(date.getFullYear())}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`
  const filled = String(template || '{project}_{platform}_{env}_{buildNo}_{sha7}')
    .replaceAll('{project}', values.project ?? 'project')
    .replaceAll('{profile}', values.profile ?? 'profile')
    .replaceAll('{platform}', platform.key)
    .replaceAll('{env}', values.env ?? 'test')
    .replaceAll('{buildNo}', String(values.buildNo ?? 0))
    .replaceAll('{sha7}', values.sha7 ?? '0000000')
    .replaceAll('{version}', values.version ?? '0.0.0')
    .replaceAll('{date}', dateText)
  const safe = filled.replace(/[^\w.+-]+/g, '-').replace(/^-+|-+$/g, '')
  return safe.toLowerCase().endsWith(`.${platform.ext}`) ? safe : `${safe}.${platform.ext}`
}

/** Read a commit subject deterministically from the demo pool. */
export function commitSubject(seedText) {
  return COMMIT_SUBJECTS[hashString(seedText) % COMMIT_SUBJECTS.length]
}

/** Whether a text line looks like the first build error worth jumping to. */
const ERROR_LINE_PATTERNS = [
  /error CS\d{4}/,
  /BuildFailedException/,
  /(^|\s)ERROR:/,
  /FAILURE:/,
]

/** Pick the first error line and its index using the PRD's priority order. */
export function findErrorLine(lines) {
  for (const pattern of ERROR_LINE_PATTERNS) {
    const index = lines.findIndex(line => pattern.test(typeof line === 'string' ? line : line.text))
    if (index >= 0) return { index, text: typeof lines[index] === 'string' ? lines[index] : lines[index].text }
  }
  const fallback = lines.findIndex(line => /(^|\s)(Exception|error:)/i.test(typeof line === 'string' ? line : line.text))
  return fallback >= 0 ? { index: fallback, text: typeof lines[fallback] === 'string' ? lines[fallback] : lines[fallback].text } : null
}

/** Classify a failed build into one stable category key. */
export function classifyFailure(texts) {
  const all = texts.join('\n')
  if (/licens(e|ing)[^\n]*(error|not available|unavailable|expired)|No valid Unity Editor license|License is not activated|seat[^\n]*(not|un)available/i.test(all)) return 'license'
  if (/No space left on device|disk[^\n]*(full|space)|ENOSPC|磁盘/i.test(all)) return 'disk'
  if (/code ?sign|provisioning profile|SecKeychain|xcodebuild[^\n]*(error|failed)|signing certificate|证书/i.test(all)) return 'signing'
  if (/upload (failed|error)|pgyer[^\n]*(fail|error)|fir\.im[^\n]*(fail|error)|OSS[^\n]*(fail|error)|MinIO[^\n]*(fail|error)/i.test(all)) return 'upload'
  if (/timed out after|watchdog[^\n]*(timeout|kill)/i.test(all)) return 'timeout'
  if (/import (error|failed)|Failed to import package|asset import/i.test(all)) return 'import'
  // "Compilation finished ... with 0 errors" must not read as a failure.
  if (/error CS\d{4}|BuildFailedException|Compilation failed|compil[^\n]*\b[1-9]\d* error/i.test(all)) return 'compile'
  return 'unknown'
}

/** Build a cached-or-cold Library description. */
function cacheDetail({ hit, sizeGB, restoreMs, missText }) {
  return hit
    ? [
        `[ci] restoring Library with move (same volume) — ArtifactDB 268.4 MB, assetDatabase.info 12.1 MB verified`,
        `[ci] cache restored in ${(restoreMs / 1000).toFixed(1)}s · ${sizeGB.toFixed(1)} GB`,
      ]
    : [
        `[ci] cache miss: Library/ArtifactDB is missing or empty — cold import expected${missText ? ` (${missText})` : ''}`,
        `[ci] workspace left cold · full reimport will follow`,
      ]
}

/**
 * Plan a whole build: every log line, its phase and offset, the artifact
 * metadata, the cache result and the inferred failure.
 * @param {object} options - build, profile, project, cache/failure decisions.
 * @returns {{ events: object[], durationMs: number, cache: object, artifact: object | null, failure: object | null }}
 */
export function planBuild(options) {
  const { build, profile, project } = options
  const live = options.live !== false
  const fast = options.pace !== 'normal'
  const platform = PLATFORMS[profile.platform] ?? PLATFORMS.Android
  const random = mulberry32(hashString(`${build.id}:${build.number}:${profile.id}`))
  const cacheHit = options.cacheHit ?? random() < 0.78
  const sizeGB = 28 + random() * 38
  const restoreMs = Math.round(500 + random() * 900)
  const failCategory = options.failCategory ?? null
  const lineGap = live ? (fast ? 240 : 900) : 3800
  const cache = { hit: cacheHit, sizeGB: Math.round(sizeGB * 10) / 10, restoreMs }
  // The log sample is short; stretch it across a realistic wall-clock build.
  // Live fast mode finishes in about 35–55s so the log panel visibly streams;
  // normal mode and seeded history use multi-minute Unity build times.
  const targetMs = live
    ? fast
      ? 32_000 + random() * 20_000
      : ((cacheHit ? 4 : 7) + random() * 2.4) * 60_000
    : ((cacheHit ? 3.2 : 6.4) + random() * 2.0) * 60_000

  const events = []
  let cursor = 0
  const push = (phase, text, level = 'info', gap = lineGap) => {
    cursor += gap
    events.push({ at: cursor, phase, text, level })
  }

  const profileSlug = `${project?.name ?? 'project'}-${profile.name}`.replace(/[^\w.-]+/g, '-').toLowerCase()
  const workspace = `/srv/ci/workspaces/${profileSlug}-${build.number}`
  const sha = build.commit
  const subject = build.commitSubject ?? commitSubject(build.id)
  const legacyLicence = failCategory === 'license'

  // ---- fetching -----------------------------------------------------------
  const fetchLabel = 'fetching'
  push(fetchLabel, `$ git fetch --prune --tags origin +refs/heads/*:refs/remotes/origin/*`, 'cmd', 300)
  push(fetchLabel, `$ git checkout --detach ${sha}`, 'cmd', 160)
  push(fetchLabel, `HEAD is now at ${sha} ${subject}`, 'info', 160)
  push(fetchLabel, `[ci] workspace   ${workspace}`)
  for (const line of cacheDetail({
    hit: cacheHit,
    sizeGB,
    restoreMs,
    missText: cacheHit ? '' : 'a previous build did not return its cache',
  })) push(fetchLabel, line)
  push(fetchLabel, `[ci] target ${platform.key} · env ${build.env} · development ${profile.development ? 'true' : 'false'} · timeout ${profile.timeoutMinutes}m`)
  if (legacyLicence) {
    push(fetchLabel, `[Licensing::Module] Error: 'Serial' license is currently not available. Check that the license is not in use by another machine.`, 'error', 220)
    push(fetchLabel, `[Licensing::Client] Error: Code 500 received while processing request`, 'error', 140)
    push(fetchLabel, `[ci] ERROR: Unity license unavailable — the previous build likely did not return its seat`, 'error', 160)
    push(fetchLabel, `[ci] release the licence on the build machine, then retry this build`, 'warn', 120)
  } else {
    push(fetchLabel, `[ci] license: Unity ${profile.unityVersion} · seat acquired from /srv/ci/licenses/unity.ulf (2/3 in use)`)
  }

  // ---- building -----------------------------------------------------------
  if (!legacyLicence) {
    const buildLabel = 'building'
    push(buildLabel, `$ /opt/unity/${profile.unityVersion}/Editor/Unity -batchmode -nographics -quit -projectPath ${workspace} -executeMethod ${profile.executeMethod} -buildTarget ${profile.platform}${profile.development ? ' -development' : ''} -logFile -`, 'cmd', 320)
    push(buildLabel, `Unity ${profile.unityVersion} (c9b1f7b5a1e0)`)
    push(buildLabel, `[Licensing::Module] License activated: Unity Personal (seat 2/3 in use)`)
    push(buildLabel, `Refreshing native plugins compatible for Editor in 62.41 ms, found 4 plugins.`)
    push(buildLabel, `Initialize engine version: ${profile.unityVersion} (c9b1f7b5a1e0)`)
    push(buildLabel, `[Subsystems] Discovering subsystems at path /opt/unity/${profile.unityVersion}/Editor/Data/Resources/UnitySubsystems`)
    push(buildLabel, `[Package Manager] Resolving packages...`)
    push(buildLabel, `[Package Manager] Done resolving packages in ${(cacheHit ? 2.31 : 41.8).toFixed(2)} seconds`)
    if (failCategory === 'import') {
      push(buildLabel, `[AssetDatabase] Importing Assets/Art/Characters/Hero.fbx`, 'info', 260)
      push(buildLabel, `[AssetDatabase] Import Error: Failed to import package Assets/Art/Characters/Hero.fbx (Library may be corrupt)`, 'error', 220)
      push(buildLabel, `[ci] ERROR: asset import failed — Library cache marked cold, next build will reimport`, 'error', 180)
    } else {
      push(buildLabel, `Refresh completed in ${cacheHit ? '1.084' : '184.362'} seconds.`)
      push(buildLabel, `Asset Pipeline Refresh (idempotent): $e4b391, total: ${cacheHit ? '1084ms' : '184362ms'}`)
      push(buildLabel, `[ScriptCompilation] Compiling 4 assemblies for ${platform.key}`)
      push(buildLabel, `[ScriptCompilation] Assembly-CSharp.dll (18.4s)`)
      push(buildLabel, `[ScriptCompilation] Assembly-CSharp-Editor.dll (9.2s)`)
      if (failCategory === 'compile') {
        push(buildLabel, `[ScriptCompilation] Compilation failed with 2 error(s)`, 'error', 220)
        push(buildLabel, `Assets/Scripts/Battle/BattleFlow.cs(214,17): error CS1061: 'BattleState' does not contain a definition for 'Round' and no accessible extension method 'Round' accepting a first argument of type 'BattleState' could be found`, 'error', 300)
        push(buildLabel, `Assets/Scripts/UI/HudController.cs(88,9): error CS0103: The name 'GameRoot' does not exist in the current context`, 'error', 180)
        push(buildLabel, `[ci] compiler reported 2 error(s) — stopping before player build`, 'warn', 120)
        push(buildLabel, `BuildFailedException: Player build failed`, 'error', 160)
        push(buildLabel, `[ci] ERROR: BuildFailedException: Player build failed`, 'error', 120)
      } else {
        push(buildLabel, `[ScriptCompilation] Compilation finished in 31.2s with 0 errors, 2 warnings`)
        if (random() < 0.3) push(buildLabel, `Assets/Art/UI/Atlas.spriteatlas: Sprite atlas packing took 2.1s; consider a tighter pack`, 'warn')
        push(buildLabel, `Building ${platform.key} player${profile.platform === 'Android' || profile.platform === 'iOS' ? ' (IL2CPP)' : ''}...`, 'info', 320)
        if (profile.platform === 'Android' || profile.platform === 'iOS') {
          push(buildLabel, `IL2CPP: converting 412 assemblies...`)
          push(buildLabel, `IL2CPP: 2143 methods, 18.2s`)
        }
        if (profile.platform === 'WebGL') push(buildLabel, `WebGL: compressing build with Brotli (quality 11)...`)
        push(buildLabel, `[Addressables] Building content catalog...`)
        push(buildLabel, `[Addressables] 214 bundles · 1.21 GB`)
        push(buildLabel, `[Addressables] Content build finished in 48.6s`)

        if (failCategory === 'disk') {
          push(buildLabel, `IOException: No space left on device`, 'error', 260)
          push(buildLabel, `  at System.IO.FileStream.WriteNative(ReadOnlySpan\`1 buffer)`, 'error', 100)
          push(buildLabel, `BuildFailedException: Player build failed`, 'error', 160)
          push(buildLabel, `[ci] ERROR: No space left on device — the build machine is above 95% used`, 'error', 140)
        } else if (failCategory === 'signing') {
          push(buildLabel, `$ xcodebuild -project Unity-iPhone.xcodeproj -scheme Unity-iPhone -configuration Release archive -archivePath build/Game.xcarchive`, 'cmd', 320)
          push(buildLabel, `xcodebuild: error: No signing certificate "iOS Development" found: No "iOS Development" signing certificate matching team ID "AB12CD34" with a private key was found.`, 'error', 240)
          push(buildLabel, `[ci] ERROR: code signing failed — provisioning profile 'Game_Dev' not found`, 'error', 180)
        } else if (failCategory === 'timeout') {
          push(buildLabel, `[ci] watchdog: no log output for 900s`, 'warn', 280)
          push(buildLabel, `[ci] ERROR: build timed out after ${profile.timeoutMinutes} minutes (limit ${profile.timeoutMinutes}m)`, 'error', 200)
        } else {
          push(buildLabel, `Total build time: 00:${String(2 + Math.floor(random() * 5)).padStart(2, '0')}:${String(Math.floor(random() * 60)).padStart(2, '0')}.482`)
        }
      }
    }

    // ---- uploading --------------------------------------------------------
    // A build reaches this phase when it compiled fine; the upload itself can
    // still fail (bad pgyer key, full OSS bucket, broken network).
    if (!failCategory || failCategory === 'upload') {
      const uploadLabel = 'uploading'
      const target = profile.uploadTarget?.kind ?? 'local'
      push(uploadLabel, `[ci] upload target: ${target === 'pgyer' ? 'pgyer (内测分发)' : target === 'oss' ? 'internal OSS' : '后台下载（local）'}`)
      if (target === 'pgyer') {
        push(uploadLabel, `[ci] uploading to pgyer ... 42%`)
        if (failCategory === 'upload') push(uploadLabel, `ERROR: pgyer upload failed: 401 invalid app key`, 'error', 180)
        else {
          push(uploadLabel, `[ci] uploading to pgyer ... 100%`)
          push(uploadLabel, `[ci] pgyer build key: 9f3c2a1b8e · short url ready`)
        }
      } else if (target === 'oss') {
        push(uploadLabel, `[ci] oss://game-ci/artifacts/${profileSlug}/${build.number}/ uploading 96.4 MB`)
        if (failCategory === 'upload') push(uploadLabel, `ERROR: OSS upload failed: 403 AccessDenied for bucket game-ci`, 'error', 180)
      } else if (failCategory === 'upload') {
        push(uploadLabel, `ERROR: upload failed: cannot copy the package into the artifact store (ENOSPC)`, 'error', 180)
      } else {
        push(uploadLabel, `[ci] stored in artifact store · retention keeps the last ${profile.keepArtifacts ?? 10} successful builds`)
      }
    }
  }

  // ---- final line ---------------------------------------------------------
  const failed = ['compile', 'import', 'signing', 'license', 'disk', 'upload', 'timeout'].includes(failCategory)
  if (!failCategory) {
    push('uploading', `[ci] artifact ready · ${artifactName(profile.artifactTemplate, {
      project: project?.name,
      profile: profile.name,
      platform: profile.platform,
      env: build.env,
      buildNo: build.number,
      sha7: sha.slice(0, 7),
      version: build.version,
      at: build.createdAt,
    })}`, 'success', 180)
    push('uploading', `[ci] Build succeeded in ${formatDuration(targetMs)}`, 'success', 220)
    events.push({ at: cursor + 300, phase: 'uploading', final: 'success', text: '', level: 'info' })
  } else {
    events.push({ at: cursor + 240, phase: events.at(-1)?.phase ?? 'building', final: 'failed', text: '', level: 'error' })
  }

  // ---- stretch to the wall clock and assign progress ---------------------
  const natural = events.at(-1)?.at ?? 1
  const factor = targetMs / natural
  for (const event of events) event.at = Math.max(1, Math.round(event.at * factor))

  const phaseRanges = { fetching: [2, 10], building: [12, 86], uploading: [88, 96] }
  const byPhase = new Map()
  for (const event of events) {
    if (!byPhase.has(event.phase)) byPhase.set(event.phase, [])
    byPhase.get(event.phase).push(event)
  }
  for (const [phase, group] of byPhase) {
    const range = phaseRanges[phase] ?? [96, 99]
    group.forEach((event, index) => {
      const ratio = group.length <= 1 ? 1 : index / (group.length - 1)
      event.progress = Math.round(range[0] + (range[1] - range[0]) * ratio)
    })
  }

  const visible = events.filter(event => event.text !== '')
  const errorLine = failed ? findErrorLine(visible) : null
  const failure = failed
    ? {
        category: classifyFailure(visible.map(event => event.text)) === 'unknown' && failCategory ? failCategory : classifyFailure(visible.map(event => event.text)),
        firstLine: errorLine?.text ?? visible.at(-1)?.text ?? 'Build failed',
        lineIndex: errorLine?.index ?? Math.max(0, visible.length - 1),
      }
    : null

  // ---- artifact ----------------------------------------------------------
  let artifact = null
  if (!failed) {
    const previous = options.previousSizeBytes ?? null
    const size = Math.round(platform.baseMB * 1024 * 1024 * (0.9 + random() * 0.24))
    const name = artifactName(profile.artifactTemplate, {
      project: project?.name,
      profile: profile.name,
      platform: profile.platform,
      env: build.env,
      buildNo: build.number,
      sha7: sha.slice(0, 7),
      version: build.version,
      at: build.createdAt,
    })
    artifact = {
      id: `art_${build.id.replace(/^bld_/, '')}`,
      name,
      sizeBytes: size,
      previousSizeBytes: previous,
      deltaBytes: previous === null ? null : size - previous,
      platform: profile.platform,
      createdAt: 0,
    }
  }

  const durationMs = Math.max(1000, Math.round(targetMs) + 200)
  return { events, durationMs, cache, artifact, failure }
}

/** `6m 12s` style duration for log lines. */
export function formatDuration(ms) {
  const total = Math.max(0, Math.round(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return minutes > 0 ? `${minutes}m ${String(seconds).padStart(2, '0')}s` : `${seconds}s`
}

/**
 * Which failure a live build should hit, if any. Weighted so compilation
 * errors dominate, as they do on a real Unity team.
 */
export function rollFailure(random, platform, failureChance = 0.26) {
  if (random() >= failureChance) return null
  const roll = random()
  if (roll < 0.5) return 'compile'
  if (roll < 0.62) return 'license'
  if (roll < 0.72) return 'disk'
  if (roll < 0.82) return platform === 'iOS' ? 'signing' : 'upload'
  if (roll < 0.92) return 'upload'
  return 'timeout'
}

/**
 * The default machine pool a platform needs. A profile may instead name one
 * concrete machine; dispatch matches either the machine's name or a tag.
 */
export function machineTagFor(platform) {
  return platform === 'iOS' ? 'mac-build' : 'windows-build'
}
