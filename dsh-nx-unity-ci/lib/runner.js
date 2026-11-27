/**
 * The build queue and the simulated Unity runner.
 *
 * Scheduling rules from the PRD are enforced here rather than in the UI:
 *   - one Unity instance per machine, so a second build queues instead of
 *     running concurrently;
 *   - a profile's machine tag must match one of the machine's tags (iOS only
 *     runs on macOS);
 *   - the five-state pipeline is queued → fetching → building → uploading →
 *     success / failed / canceled;
 *   - a repeated trigger inside five minutes is reported but not blocked;
 *   - Library cache state survives between builds and a failed import marks it
 *     cold.
 *
 * The actual Unity invocation is simulated; `planBuild` owns the log content.
 * Connecting a real build script means replacing `dispatch`'s plan call with a
 * subprocess and streaming its stdout here instead.
 */

import { buildSummary } from './views.js'
import { findErrorLine, hashString, mulberry32, planBuild, rollFailure } from './simulate.js'

/** Statuses that mean the build is still moving. */
export const ACTIVE_STATUSES = ['queued', 'fetching', 'building', 'uploading']

/** All non-terminal statuses. */
export function isActive(status) {
  return ACTIVE_STATUSES.includes(status)
}

/** A short commit hash from an arbitrary branch name. */
function syntheticSha(text) {
  const random = mulberry32(hashString(text + String(Date.now())))
  const alphabet = '0123456789abcdef'
  let sha = ''
  for (let index = 0; index < 7; index += 1) sha += alphabet[Math.floor(random() * 16)]
  return sha
}

/** The runner owns timers, the queue and the live plan of each build. */
export class BuildRunner {
  /**
   * @param {{ store: import('./store.js').Store, hub: import('./ws.js').WebSocketHub, notifier: import('./notify.js').Notifier, config: object, logger: object }} options - runtime seams.
   */
  constructor(options) {
    this.store = options.store
    this.hub = options.hub
    this.notifier = options.notifier
    this.config = options.config ?? {}
    this.logger = options.logger
    // A seam so tests (and any deterministic replay) can supply randomness.
    this.random = options.random ?? Math.random
    this.timer = null
    this.ticking = false
    this.runtimes = new Map()
    this.startedAt = Date.now()
  }

  /** Start the scheduler loop. */
  start() {
    if (this.timer !== null) return
    this.timer = setInterval(() => this.tick(), 700)
    this.timer.unref?.()
    // Dispatch whatever survived a restart on the next tick.
    this.tick()
  }

  /** Stop the loop and discard in-memory plans. */
  stop() {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
    this.runtimes.clear()
  }

  /** Broadcast a build row to every connected page. */
  publishBuild(build) {
    this.hub.broadcast({ type: 'build', build: buildSummary(build) })
  }

  /** Broadcast the whole machine fleet after a status or disk change. */
  publishMachines() {
    this.hub.broadcast({ type: 'machines', machines: this.store.state.machines })
  }

  /**
   * Queue one build.
   * @param {object} request - profile, overrides and trigger details.
   * @returns {{ build: object, warning: object | null }} the queued row and a soft duplicate warning.
   */
  enqueue(request) {
    const context = this.store.profileContext(request.profileId)
    if (context === undefined) throw Object.assign(new Error('profile-not-found'), { status: 404 })
    const { profile, project } = context
    const now = Date.now()
    const number = this.store.nextBuildNumber(profile.id)
    const env = request.env === 'prod' || request.env === 'test' ? request.env : profile.env
    const branch = typeof request.branch === 'string' && request.branch.trim() !== '' ? request.branch.trim() : profile.branch
    const head = this.store.headFor(project.id, branch)
    const requestedCommit = typeof request.commit === 'string' ? request.commit.trim() : ''
    const commit = requestedCommit !== ''
      ? (/^[0-9a-f]{7,40}$/i.test(requestedCommit) ? requestedCommit.slice(0, 7) : syntheticSha(requestedCommit))
      : (head?.sha ?? syntheticSha(`${profile.id}:${branch}`))
    const version = typeof request.version === 'string' && request.version.trim() !== ''
      ? request.version.trim()
      : (env === 'prod' ? '1.4.0' : `1.4.0.${number}`)
    const trigger = {
      kind: request.kind ?? 'manual',
      by: request.by ?? this.store.state.settings.user.name,
      ...(request.scheduleId ? { scheduleId: request.scheduleId } : {}),
    }
    const duplicate = this.store.state.builds
      .filter(build => build.profileId === profile.id && build.createdAt >= now - 5 * 60_000 && build.status !== 'canceled')
      .sort((left, right) => right.createdAt - left.createdAt)[0]
    const warning = duplicate
      ? {
          code: 'duplicate-within-5m',
          buildId: duplicate.id,
          buildNumber: duplicate.number,
          at: duplicate.createdAt,
          status: duplicate.status,
        }
      : null

    const build = {
      id: this.store.nextBuildId(),
      number,
      ticket: this.store.nextTicket(),
      projectId: project.id,
      profileId: profile.id,
      profileName: profile.name,
      projectName: project.name,
      platform: profile.platform,
      env,
      branch,
      commit,
      commitSubject: requestedCommit !== '' ? `requested ref: ${requestedCommit}` : (head?.subject ?? 'chore: resolve branch head'),
      unityVersion: profile.unityVersion,
      executeMethod: profile.executeMethod,
      development: profile.development,
      machineId: null,
      machineName: null,
      status: 'queued',
      progress: 0,
      createdAt: now,
      startedAt: null,
      finishedAt: null,
      durationMs: null,
      trigger,
      version,
      note: typeof request.note === 'string' ? request.note.trim().slice(0, 200) : '',
      rerunOf: request.rerunOf ?? null,
      cache: null,
      failure: null,
      artifact: null,
      logs: [
        { seq: 1, at: now, level: 'info', text: `[ci] build #${String(number)} queued · ${profile.name} · ${profile.platform} · env ${env} · branch ${branch}` },
        { seq: 2, at: now + 1, level: 'info', text: `[ci] waiting for a machine tagged '${profile.machineTag}' (single Unity instance per machine)` },
      ],
    }
    this.store.state.builds.unshift(build)
    this.store.state.builds.sort((left, right) => right.createdAt - left.createdAt)
    // Logs are the only unbounded field. Keep every recent build's full log and
    // trim deep history to its last 20 lines so state.json stays small.
    this.store.state.builds.forEach((candidate, index) => {
      if (index < 120 || !Array.isArray(candidate.logs) || candidate.logs.length <= 20) return
      candidate.logs = candidate.logs.slice(-20)
      candidate.logsTrimmed = true
    })

    // A manual build on a branch is the team's usual "what is on the branch
    // now" moment; simulate the next commit arriving so later scheduled runs
    // see something new. A rerun keeps its original commit and does not move
    // the branch.
    if (trigger.kind === 'manual' && requestedCommit === '' && Math.random() < 0.65) {
      this.store.advanceHead(project.id, branch)
    }

    this.store.saveSoon()
    this.publishBuild(build)
    this.hub.broadcast({ type: 'invalidate', scope: 'schedules' })
    return { build, warning }
  }

  /**
   * Cancel a queued or running build.
   * @param {string} id - build id.
   * @param {string} by - who asked.
   * @returns {object} the updated build.
   */
  cancel(id, by) {
    const build = this.store.state.builds.find(candidate => candidate.id === id)
    if (build === undefined) throw Object.assign(new Error('build-not-found'), { status: 404 })
    if (!isActive(build.status)) throw Object.assign(new Error('build-not-active'), { status: 409 })
    const now = Date.now()
    const runtime = this.runtimes.get(id)
    const wasQueued = build.status === 'queued'
    build.status = 'canceled'
    build.progress = 100
    build.finishedAt = now
    build.durationMs = build.startedAt ? now - build.startedAt : 0
    build.artifact = null
    build.failure = null
    build.logs.push({ seq: (build.logs.at(-1)?.seq ?? 0) + 1, at: now, level: 'warn', text: `[ci] cancel requested by ${by}` })
    if (!wasQueued) {
      build.logs.push({ seq: (build.logs.at(-1)?.seq ?? 0) + 1, at: now + 1, level: 'error', text: '[ci] Build canceled — the machine released its Unity seat' })
      this.releaseMachine(build)
    } else {
      build.logs.push({ seq: (build.logs.at(-1)?.seq ?? 0) + 1, at: now + 1, level: 'error', text: '[ci] Build canceled while queued' })
    }
    if (runtime !== undefined) this.runtimes.delete(id)
    this.store.saveSoon()
    this.publishBuild(build)
    this.publishMachines()
    this.hub.broadcastToSubscribers(build.id, { type: 'done', buildId: build.id, status: 'canceled' })
    return build
  }

  /**
   * Queue a fresh build with the previous build's whole parameter set.
   * @param {string} id - original build id.
   * @param {string} by - who reran it.
   * @returns {{ build: object, warning: object | null }} the new row.
   */
  rerun(id, by) {
    const original = this.store.state.builds.find(build => build.id === id)
    if (original === undefined) throw Object.assign(new Error('build-not-found'), { status: 404 })
    return this.enqueue({
      profileId: original.profileId,
      branch: original.branch,
      env: original.env,
      version: original.version,
      note: original.note,
      commit: original.commit,
      kind: 'rerun',
      by,
      rerunOf: original.id,
    })
  }

  /** One dispatch + advance pass. */
  tick() {
    if (this.ticking) return
    this.ticking = true
    try {
      const now = Date.now()
      this.dispatchQueued(now)
      for (const build of this.store.state.builds) {
        if (!['fetching', 'building', 'uploading'].includes(build.status)) continue
        const runtime = this.runtimes.get(build.id)
        if (runtime === undefined) {
          // Recovered from disk after a restart; reconcile() already failed
          // those, so this is only a guard.
          continue
        }
        this.advance(build, runtime, now)
      }
    } catch (error) {
      this.logger?.warn?.(`dsh-nx-unity-ci: runner tick failed: ${error instanceof Error ? error.stack : String(error)}`)
    } finally {
      this.ticking = false
    }
  }

  /**
   * Find an idle machine for a profile. The profile's `machineTag` is a pool
   * tag ("windows-build", "mac-build") or one concrete machine name
   * ("mac-build-01"); a machine matches when either names it. Tag matching is
   * what keeps iOS off a Windows box.
   */
  machineFor(profile) {
    return this.store.state.machines.find(machine =>
      machine.status === 'idle'
      && machine.currentBuildId === null
      && (machine.name === profile.machineTag || (Array.isArray(machine.tags) && machine.tags.includes(profile.machineTag))),
    ) ?? null
  }

  /** Start every queued build that can get a machine. */
  dispatchQueued(now) {
    const queued = this.store.state.builds
      .filter(build => build.status === 'queued')
      .sort((left, right) => (left.ticket ?? 0) - (right.ticket ?? 0))
    let changed = false
    for (const build of queued) {
      const context = this.store.profileContext(build.profileId)
      if (context === undefined) continue
      const { profile, project } = context
      const machine = this.machineFor(profile)
      if (machine === null) continue
      machine.status = 'busy'
      machine.currentBuildId = build.id
      machine.lastSeenAt = now
      build.machineId = machine.id
      build.machineName = machine.name
      build.status = 'fetching'
      build.startedAt = now
      build.progress = 2
      if (build.logs.length === 0) {
        build.logs.push({ seq: 1, at: now, level: 'info', text: `[ci] build #${String(build.number)} dispatched to ${machine.name} (${machine.os})` })
      } else {
        build.logs.push({
          seq: (build.logs.at(-1)?.seq ?? 0) + 1,
          at: now,
          level: 'info',
          text: `[ci] dispatched to ${machine.name} · ${machine.tags.filter(tag => !['windows', 'mac', 'android', 'ios', 'webgl', 'standalone'].includes(tag)).join(', ') || machine.tags[0]}`,
        })
      }

      const random = mulberry32(hashString(`${build.id}:${String(now)}`))
      // Roll the failure from the injected source, then use the seeded stream
      // for everything else so one build always renders the same log.
      const failCategory = rollFailure(this.random, profile.platform, this.failureChance)
      const cacheHit = this.store.state.cache[profile.id]?.warm ?? false
      const previous = this.store.latestSuccess(profile.id)
      const plan = planBuild({
        build,
        profile,
        project,
        previousSizeBytes: previous?.artifact?.sizeBytes ?? null,
        failCategory,
        cacheHit,
        live: true,
        pace: this.config.demoPace === 'normal' ? 'normal' : 'fast',
      })
      build.cache = plan.cache
      this.runtimes.set(build.id, {
        events: plan.events,
        index: 0,
        plan,
        lastPush: 0,
        lastPhase: build.status,
        waitingLoggedAt: now,
      })
      this.advance(build, this.runtimes.get(build.id), now)
      changed = true
    }
    if (changed) {
      this.store.saveSoon()
      this.publishMachines()
    }
  }

  /** Append every event whose offset has passed. */
  advance(build, runtime, now) {
    const elapsed = now - (build.startedAt ?? now)
    const lines = []
    let phaseChanged = false
    for (;;) {
      const event = runtime.events[runtime.index]
      if (event === undefined || event.at > elapsed) break
      runtime.index += 1
      if (event.phase && event.phase !== build.status && ['fetching', 'building', 'uploading'].includes(event.phase)) {
        build.status = event.phase
        phaseChanged = true
      }
      if (typeof event.progress === 'number' && event.progress > build.progress) build.progress = event.progress
      if (typeof event.text === 'string' && event.text !== '') {
        const line = { seq: (build.logs.at(-1)?.seq ?? 0) + 1, at: now, level: event.level, text: event.text }
        build.logs.push(line)
        lines.push(line)
      }
      if (event.final) {
        this.finish(build, runtime, event.final, lines)
        return
      }
    }

    if (lines.length > 0) {
      this.hub.broadcastToSubscribers(build.id, { type: 'logs', buildId: build.id, lines, progress: build.progress, status: build.status })
      runtime.lastPush = now
    }
    if (phaseChanged || lines.length > 0 || now - runtime.lastPush > 1500) {
      runtime.lastPush = now
      this.publishBuild(build)
    }
    if (lines.length > 0 || phaseChanged) this.store.saveSoon()
  }

  /** Complete a build and release its machine. */
  finish(build, runtime, outcome, pendingLines) {
    const now = Date.now()
    build.status = outcome
    build.progress = 100
    build.finishedAt = now
    build.durationMs = build.startedAt ? now - build.startedAt : 0
    const profile = this.store.state.profiles.find(candidate => candidate.id === build.profileId)
    if (outcome === 'success' && runtime.plan.artifact) {
      build.artifact = { ...runtime.plan.artifact, createdAt: now }
      build.failure = null
    } else if (outcome === 'success') {
      build.artifact = null
    } else {
      const detected = findErrorLine(build.logs)
      build.failure = {
        ...(runtime.plan.failure ?? { category: 'unknown', firstLine: 'Build failed' }),
        lineIndex: detected?.index ?? Math.max(0, build.logs.length - 1),
        firstLine: detected?.text ?? runtime.plan.failure?.firstLine ?? 'Build failed',
      }
      build.artifact = null
    }
    if (profile !== undefined) {
      const previous = this.store.state.cache[profile.id]
      this.store.state.cache[profile.id] = {
        sizeGB: Math.max(8, (previous?.sizeGB ?? runtime.plan.cache.sizeGB) + (outcome === 'success' ? 0.1 : 0)),
        warm: outcome === 'success' ? true : build.failure?.category !== 'import',
        hit: runtime.plan.cache.hit,
        lastRestoredAt: now,
      }
      const pruned = this.store.pruneArtifacts(profile.id, profile.keepArtifacts ?? this.store.state.settings.defaultRetention ?? 10)
      if (pruned.length > 0) {
        const line = { seq: (build.logs.at(-1)?.seq ?? 0) + 1, at: now, level: 'info', text: `[ci] retention: pruned ${String(pruned.length)} older artifact(s) · ${pruned.join(', ')}` }
        build.logs.push(line)
        pendingLines.push(line)
      }
      if (build.machineId) {
        const machine = this.store.state.machines.find(candidate => candidate.id === build.machineId)
        if (machine !== undefined) {
          machine.cacheGB = Math.round((machine.cacheGB + (outcome === 'success' ? 0.3 : 0)) * 10) / 10
        }
      }
    }
    this.releaseMachine(build)
    this.runtimes.delete(build.id)
    this.store.saveSoon()
    if (pendingLines.length > 0) {
      this.hub.broadcastToSubscribers(build.id, { type: 'logs', buildId: build.id, lines: pendingLines, progress: 100, status: outcome })
    }
    this.publishBuild(build)
    this.publishMachines()
    this.hub.broadcastToSubscribers(build.id, { type: 'done', buildId: build.id, status: outcome })
    try {
      this.notifier?.notifyFinished(build)
    } catch (error) {
      this.logger?.warn?.(`dsh-nx-unity-ci: notification failed: ${error instanceof Error ? error.message : String(error)}`)
    }
    this.hub.broadcast({ type: 'invalidate', scope: 'notifications' })
  }

  /** Free one machine and register its simulated disk churn. */
  releaseMachine(build) {
    const machine = this.store.state.machines.find(candidate => candidate.id === build.machineId)
    if (machine === undefined) return
    machine.status = machine.status === 'offline' ? 'offline' : 'idle'
    machine.currentBuildId = null
    machine.lastSeenAt = Date.now()
    machine.disk = {
      ...machine.disk,
      usedGB: Math.min(machine.disk.totalGB, Math.round((machine.disk.usedGB + 0.4 + Math.random() * 1.4) * 10) / 10),
    }
  }
}
