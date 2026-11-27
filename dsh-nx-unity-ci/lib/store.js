/**
 * Durable, single-file state for the build center.
 *
 * The state is small enough (a few thousand log lines) that a JSON file with
 * atomic replace is the right amount of machinery. It lives under
 * `$DSH_HOME/data/dsh-nx-unity-ci/state.json` unless the bundle row sets
 * `dataDir`. A profile that already used the pre-rename build center keeps its
 * history: the old document is adopted once, when this package has none of its
 * own.
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { createSeedState } from './seed.js'

/** Current persisted schema version. */
const STATE_VERSION = 1

function homeDirectory() {
  return process.env.DSH_HOME && process.env.DSH_HOME.trim() !== ''
    ? process.env.DSH_HOME
    : path.join(homedir(), '.dsh')
}

/** Resolve the state file from the row config. */
export function stateFileFor(dataDir) {
  const base = typeof dataDir === 'string' && dataDir.trim() !== ''
    ? dataDir.trim()
    : path.join(homeDirectory(), 'data', 'dsh-nx-unity-ci')
  return path.join(base, 'state.json')
}

/**
 * The document the pre-rename build center wrote.
 *
 * It is only read, and only when this package has no document of its own, so a
 * user who ported an existing deployment does not lose its build history. An
 * explicit `dataDir` opts out: that row named its own storage.
 *
 * @param {string | undefined} dataDir - the row's override, if any.
 * @returns {string | null} the legacy file, or null when it cannot apply.
 */
export function legacyStateFileFor(dataDir) {
  if (typeof dataDir === 'string' && dataDir.trim() !== '') return null
  return path.join(homeDirectory(), 'data', 'unity-ci', 'state.json')
}

/**
 * Read the legacy document, if it is one this build understands.
 *
 * A file that is absent, unparseable or written by another schema answers
 * `undefined` rather than throwing: the caller is deciding what to seed, and a
 * port that crashed on an old file would be worse than one that starts clean.
 *
 * @param {string} file - absolute path to the pre-rename state file.
 * @returns {Promise<object | undefined>} the state, or undefined when unusable.
 */
async function readLegacy(file) {
  try {
    const state = JSON.parse(await readFile(file, 'utf8'))
    if (typeof state !== 'object' || state === null) return undefined
    return state.version === STATE_VERSION ? state : undefined
  } catch {
    return undefined
  }
}

/** An empty deployment without demo history. */
function emptyState(now = Date.now()) {
  return {
    version: STATE_VERSION,
    meta: { seededAt: now, updatedAt: now },
    settings: {
      user: { name: 'andy', role: 'admin' },
      defaultRetention: 10,
      successPolicy: 'prod-scheduled',
      deliverWebhooks: false,
      seedDemo: false,
    },
    projects: [],
    profiles: [],
    machines: [],
    builds: [],
    schedules: [],
    notifications: [],
    heads: {},
    cache: {},
    sequences: { build: 1 },
  }
}

/** Normalise a loaded state and recover from an interrupted run. */
function reconcile(state, now) {
  const next = state
  next.settings ??= emptyState(now).settings
  next.projects ??= []
  next.profiles ??= []
  next.machines ??= []
  next.builds ??= []
  next.schedules ??= []
  next.notifications ??= []
  next.heads ??= {}
  next.cache ??= {}
  next.sequences ??= { build: 1, ticket: 0 }
  next.sequences.ticket ??= 0
  next.version = STATE_VERSION
  next.meta ??= { seededAt: now, updatedAt: now }

  // A build that was mid-flight when the Host stopped can never finish: its
  // simulator is gone with the process. Say so instead of leaving a phantom
  // "building" row forever. Queued builds survive, as they would in a real CI.
  for (const build of next.builds) {
    if (build.status === 'queued' || build.status === 'success' || build.status === 'failed' || build.status === 'canceled') continue
    build.status = 'failed'
    build.progress = 100
    build.finishedAt ??= now
    build.durationMs ??= (build.startedAt ? now - build.startedAt : 0)
    build.failure = {
      category: 'unknown',
      firstLine: 'Host restarted while the build was running',
      lineIndex: Math.max(0, (build.logs?.length ?? 1) - 1),
    }
    build.artifact = null
    build.logs = [...(build.logs ?? []), {
      seq: (build.logs?.at(-1)?.seq ?? 0) + 1,
      at: now,
      level: 'error',
      text: '[ci] ERROR: the build center restarted while this build was running; the Unity process was lost',
    }]
    const machine = next.machines.find(candidate => candidate.id === build.machineId)
    if (machine) {
      machine.status = machine.status === 'offline' ? 'offline' : 'idle'
      machine.currentBuildId = null
    }
  }

  for (const machine of next.machines) {
    if (machine.currentBuildId !== null && !next.builds.some(build => build.id === machine.currentBuildId && !['success', 'failed', 'canceled'].includes(build.status))) {
      machine.currentBuildId = null
      if (machine.status === 'busy') machine.status = 'idle'
    }
    machine.status ??= 'offline'
    machine.lastSeenAt ??= now
  }

  return next
}

/** One state file with debounced atomic persistence. */
export class Store {
  /**
   * @param {string} file - absolute state file path.
   * @param {object} state - mutable state object.
   * @param {{ delayMs?: number, onError?: (error: Error) => void }} [options] - persistence knobs.
   */
  constructor(file, state, options = {}) {
    this.file = file
    this.state = state
    this.delayMs = options.delayMs ?? 350
    this.onError = options.onError ?? (() => {})
    this.timer = null
    this.writing = Promise.resolve()
    this.closed = false
  }

  /** Load or seed the state file. */
  static async open({ dataDir, seedDemo = true, onError } = {}) {
    const file = stateFileFor(dataDir)
    const now = Date.now()
    let state
    try {
      const text = await readFile(file, 'utf8')
      state = JSON.parse(text)
      if (typeof state !== 'object' || state === null) throw new Error('state is not an object')
      if (state.version !== STATE_VERSION) throw new Error(`state version ${String(state.version)} is not supported`)
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        // Keep the unreadable file for inspection, then start clean.
        try {
          await rename(file, `${file}.corrupt-${String(now)}`)
        } catch {}
        onError?.(new Error(`dsh-nx-unity-ci: could not read ${file}: ${error instanceof Error ? error.message : String(error)}; starting from a fresh state`))
      }
      // A fresh install of the ported package adopts the document the earlier
      // build center left behind, once; after that this package owns its own.
      // A corrupt document of our own never resurrects it — that would hide
      // the failure the quarantine above just recorded.
      const legacy = error?.code === 'ENOENT' ? legacyStateFileFor(dataDir) : null
      const adopted = legacy === null ? undefined : await readLegacy(legacy)
      if (adopted !== undefined) state = adopted
      else state = seedDemo ? createSeedState(now) : emptyState(now)
    }
    await mkdir(path.dirname(file), { recursive: true })
    return new Store(file, reconcile(state, now), { onError })
  }

  /** Persist soon; bursts of log lines and progress updates coalesce. */
  saveSoon() {
    if (this.closed) return
    if (this.timer !== null) return
    this.timer = setTimeout(() => {
      this.timer = null
      void this.flush()
    }, this.delayMs)
    this.timer.unref?.()
  }

  /** Write the current state atomically and wait for it to land. */
  flush() {
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    const payload = JSON.stringify(this.state)
    const temp = `${this.file}.${String(process.pid)}.tmp`
    this.writing = this.writing
      .then(async () => {
        await writeFile(temp, payload, 'utf8')
        await rename(temp, this.file)
      })
      .catch((error) => {
        this.onError?.(error instanceof Error ? error : new Error(String(error)))
      })
    return this.writing
  }

  /** Stop timers after a last write. */
  async close() {
    this.closed = true
    await this.flush()
  }

  /** The highest existing build number for a profile, plus one. */
  nextBuildNumber(profileId) {
    let max = 0
    for (const build of this.state.builds) {
      if (build.profileId === profileId) max = Math.max(max, build.number)
    }
    return max + 1
  }

  /**
   * A monotonic dispatch ticket. Two builds can share a millisecond, and the
   * queue must still be first-in-first-out, so timestamps alone are not enough.
   */
  nextTicket() {
    const next = (this.state.sequences.ticket ?? 0) + 1
    this.state.sequences.ticket = next
    return next
  }

  /** An id that is short in the UI and unique in the file. */
  nextBuildId() {
    return `bld_${randomUUID().replaceAll('-', '').slice(0, 10)}`
  }

  /** Look up a profile and its project, or undefined. */
  profileContext(profileId) {
    const profile = this.state.profiles.find(candidate => candidate.id === profileId)
    if (profile === undefined) return undefined
    const project = this.state.projects.find(candidate => candidate.id === profile.projectId)
    return { profile, project }
  }

  /** Latest finished build for a profile, used for size deltas and skip checks. */
  latestBuild(profileId, predicate = () => true) {
    let best = null
    for (const build of this.state.builds) {
      if (build.profileId !== profileId || !predicate(build)) continue
      if (best === null || build.createdAt > best.createdAt) best = build
    }
    return best
  }

  /** Latest successful build for a profile. */
  latestSuccess(profileId) {
    return this.latestBuild(profileId, build => build.status === 'success')
  }

  /** The simulated remote head for a branch. */
  headFor(projectId, branch) {
    return this.state.heads[`${projectId}:${branch}`] ?? undefined
  }

  /** Simulate a new commit landing on the branch after a manual build. */
  advanceHead(projectId, branch) {
    const key = `${projectId}:${branch}`
    const previous = this.state.heads[key]
    const random = Math.random
    const alphabet = '0123456789abcdef'
    let sha = ''
    for (let index = 0; index < 7; index += 1) sha += alphabet[Math.floor(random() * 16)]
    const subjects = [
      'feat: 性能优化与资源压缩',
      'fix: 修复若干线上反馈',
      'chore: 更新配置表',
      'feat: 新增关卡与活动',
      'fix: 战斗数值调整',
    ]
    this.state.heads[key] = {
      sha,
      subject: subjects[Math.floor(random() * subjects.length)],
      at: Date.now(),
      previous: previous?.sha,
    }
    return this.state.heads[key]
  }

  /** Remove artifacts beyond a profile's retention window. */
  pruneArtifacts(profileId, keep) {
    const successful = this.state.builds
      .filter(build => build.profileId === profileId && build.status === 'success' && build.artifact)
      .sort((left, right) => right.createdAt - left.createdAt)
    const limit = Math.max(1, Math.min(100, keep))
    const pruned = []
    for (const build of successful.slice(limit)) {
      pruned.push(build.artifact.name)
      build.artifact = { ...build.artifact, pruned: true, prunedAt: Date.now() }
    }
    return pruned
  }
}

export { STATE_VERSION, emptyState }
