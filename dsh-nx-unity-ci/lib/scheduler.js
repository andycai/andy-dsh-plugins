/**
 * Cron rules → builds.
 *
 * A rule is nothing more than "a profile plus a cron", exactly as the PRD
 * asks. The scheduler enforces the no-change policy: when the branch head is
 * the same commit as the profile's last successful build, a rule with
 * "skip when unchanged" records a skipped run instead of burning machine time.
 */

import { nextRunAt, parseCron } from './cron.js'

/** One due-rule pass. */
export class Scheduler {
  /**
   * @param {{ store: import('./store.js').Store, runner: import('./runner.js').BuildRunner, hub: import('./ws.js').WebSocketHub, logger: object }} options - runtime seams.
   */
  constructor(options) {
    this.store = options.store
    this.runner = options.runner
    this.hub = options.hub
    this.logger = options.logger
    this.timer = null
    this.ticking = false
  }

  start() {
    if (this.timer !== null) return
    this.timer = setInterval(() => this.tick(), 10_000)
    this.timer.unref?.()
    this.tick()
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
  }

  /** Record one run result on the rule, keeping the latest five. */
  recordRun(rule, entry) {
    rule.runs = [entry, ...(rule.runs ?? [])].slice(0, 5)
    this.store.saveSoon()
    this.hub.broadcast({ type: 'invalidate', scope: 'schedules' })
  }

  /** Fire every rule whose next run has arrived. */
  tick() {
    if (this.ticking) return
    this.ticking = true
    try {
      const now = Date.now()
      for (const rule of this.store.state.schedules) {
        if (!rule.enabled) continue
        if (typeof rule.nextRunAt !== 'number' || !Number.isFinite(rule.nextRunAt)) {
          try {
            rule.nextRunAt = nextRunAt(rule.cron, now)
          } catch {
            rule.enabled = false
            rule.nextRunAt = null
          }
          continue
        }
        if (rule.nextRunAt > now) continue
        this.fire(rule, now)
      }
    } catch (error) {
      this.logger?.warn?.(`dsh-nx-unity-ci: scheduler failed: ${error instanceof Error ? error.stack : String(error)}`)
    } finally {
      this.ticking = false
    }
  }

  /**
   * Run or skip one rule now.
   * @param {object} rule - the schedule record.
   * @param {number} now - current time.
   * @param {{ force?: boolean, by?: string }} [options] - an explicit "run now" ignores the skip policy.
   */
  fire(rule, now, options = {}) {
    const context = this.store.profileContext(rule.profileId)
    if (context === undefined) {
      this.recordRun(rule, { at: now, result: 'failed', note: '关联的构建方案已被删除' })
      rule.nextRunAt = safeNext(rule.cron, now)
      return
    }
    const { profile, project } = context
    const head = this.store.headFor(project.id, profile.branch)
    const lastSuccess = this.store.latestSuccess(profile.id)
    const sameCommit = head !== undefined
      && lastSuccess?.commit === head.sha
      && lastSuccess?.branch === profile.branch

    if (!options.force && rule.skipNoChanges && sameCommit) {
      this.recordRun(rule, { at: now, result: 'skipped', note: `commit ${head.sha} 已成功构建过，跳过本次` })
      rule.nextRunAt = safeNext(rule.cron, now)
      rule.lastRunAt = now
      this.store.saveSoon()
      return
    }

    try {
      const { build, warning } = this.runner.enqueue({
        profileId: profile.id,
        kind: 'schedule',
        by: '定时任务',
        scheduleId: rule.id,
      })
      this.recordRun(rule, {
        at: now,
        result: 'queued',
        buildId: build.id,
        ...(warning ? { note: `5 分钟内已有构建 #${String(warning.buildNumber)}` } : {}),
      })
      rule.lastRunAt = now
      rule.nextRunAt = safeNext(rule.cron, now)
      this.store.saveSoon()
    } catch (error) {
      this.recordRun(rule, {
        at: now,
        result: 'failed',
        note: error instanceof Error ? error.message : String(error),
      })
      rule.nextRunAt = safeNext(rule.cron, now)
    }
  }

  /** Manual "run now" from the schedules page. */
  runNow(ruleId, by) {
    const rule = this.store.state.schedules.find(candidate => candidate.id === ruleId)
    if (rule === undefined) throw Object.assign(new Error('schedule-not-found'), { status: 404 })
    this.fire(rule, Date.now(), { force: true, by })
    return rule
  }
}

function safeNext(cron, from) {
  try {
    if (parseCron(cron) === null) return null
    return nextRunAt(cron, from)
  } catch {
    return null
  }
}
