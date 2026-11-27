/**
 * The JSON shapes the browser reads. Logs are the only expensive field, so the
 * list API strips them and the detail page fetches them once, then receives
 * increments over the WebSocket.
 */

import { SCHEDULE_PRESETS } from './cron.js'
import { FAILURE_CATEGORIES, PLATFORMS } from './simulate.js'

/** One build row without its log body. */
export function buildSummary(build) {
  const { logs, ...rest } = build
  return {
    ...rest,
    logCount: Array.isArray(logs) ? logs.length : 0,
    tail: Array.isArray(logs) && logs.length > 0 ? logs.at(-1).text : '',
  }
}

/** Start of the local day. */
function startOfDay(now) {
  const date = new Date(now)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

/** Numbers over the recent window that the build list's stat strip shows. */
export function computeStats(state, now = Date.now()) {
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000
  const todayStart = startOfDay(now)
  const finished = state.builds.filter(build => (build.status === 'success' || build.status === 'failed') && (build.finishedAt ?? build.createdAt) >= weekAgo)
  const successes = finished.filter(build => build.status === 'success')
  const durations = successes.map(build => build.durationMs).filter(value => typeof value === 'number' && value > 0)
  const average = durations.length > 0 ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length) : null
  const active = state.builds.filter(build => ['queued', 'fetching', 'building', 'uploading'].includes(build.status))
  const categories = new Map()
  for (const build of finished) {
    if (build.status !== 'failed') continue
    const category = build.failure?.category ?? 'unknown'
    categories.set(category, (categories.get(category) ?? 0) + 1)
  }
  return {
    todayBuilds: state.builds.filter(build => build.createdAt >= todayStart).length,
    successRate: finished.length === 0 ? null : Math.round((successes.length / finished.length) * 100),
    averageDurationMs: average,
    activeCount: active.length,
    queuedCount: active.filter(build => build.status === 'queued').length,
    weekFinished: finished.length,
    failureTop: [...categories.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((left, right) => right.count - left.count)
      .slice(0, 3),
  }
}

/** Last-build information for every profile, for the projects page rows. */
export function profileStats(state) {
  const map = {}
  for (const profile of state.profiles) {
    const builds = state.builds
      .filter(build => build.profileId === profile.id)
      .sort((left, right) => right.createdAt - left.createdAt)
    const last = builds[0]
    map[profile.id] = {
      lastBuildId: last?.id ?? null,
      lastStatus: last?.status ?? null,
      lastAt: last?.createdAt ?? null,
      lastNumber: last?.number ?? null,
      lastCommit: last?.commit ?? null,
      lastVersion: last?.version ?? null,
      activeBuildId: builds.find(build => ['queued', 'fetching', 'building', 'uploading'].includes(build.status))?.id ?? null,
      recent: builds.slice(0, 6).map(build => ({ id: build.id, status: build.status, number: build.number })),
      successCount: builds.filter(build => build.status === 'success').length,
    }
  }
  return map
}

/** The full bootstrap payload for the page. */
export function stateView(store, options = {}) {
  const state = store.state
  const now = Date.now()
  const builds = [...state.builds]
    .sort((left, right) => right.createdAt - left.createdAt)
    .slice(0, 90)
    .map(buildSummary)
  return {
    now,
    server: {
      runner: 'simulated',
      pace: options.pace ?? 'fast',
      stateFile: store.file,
      startedAt: options.startedAt ?? now,
    },
    user: state.settings.user,
    settings: {
      defaultRetention: state.settings.defaultRetention,
      successPolicy: state.settings.successPolicy,
      deliverWebhooks: state.settings.deliverWebhooks,
      seedDemo: state.settings.seedDemo,
    },
    projects: state.projects,
    profiles: state.profiles,
    machines: state.machines,
    schedules: state.schedules,
    builds,
    notifications: state.notifications.slice(0, 40),
    cache: state.cache,
    heads: state.heads,
    stats: computeStats(state, now),
    profileStats: profileStats(state),
    presets: SCHEDULE_PRESETS,
    failureCategories: FAILURE_CATEGORIES,
    platforms: Object.values(PLATFORMS).map(platform => ({ key: platform.key, timeout: platform.timeout, ext: platform.ext })),
  }
}

/**
 * Turn a repository URL into a commit permalink for the common forges.
 * Returns undefined when the remote is not a web URL we can address.
 * @param {string | undefined} repo - project repository (ssh or https).
 * @param {string} sha - commit hash.
 * @returns {string | undefined} the commit URL.
 */
export function commitUrl(repo, sha) {
  if (typeof repo !== 'string' || repo.trim() === '' || typeof sha !== 'string' || sha === '') return undefined
  const raw = repo.trim()
  // A URL with a scheme is only addressable when it is http(s); anything else
  // (file://, ssh://, git://) has no browsable commit page here.
  if (/^[a-z][\w+.-]*:\/\//i.test(raw) && !/^https?:\/\//i.test(raw)) return undefined
  let web
  if (/^https?:\/\//i.test(raw)) {
    web = raw.replace(/\.git$/, '').replace(/\/$/, '')
  } else {
    const scp = /^(?:[\w.-]+@)?([\w.-]+):(.+?)(?:\.git)?\/?$/.exec(raw)
    if (scp === null) return undefined
    web = `https://${scp[1]}/${scp[2]}`
  }
  try {
    const url = new URL(web)
    if (!/^https?:$/.test(url.protocol)) return undefined
    const path = url.pathname.replace(/\.git$/, '')
    // GitLab uses /-/commit, GitHub and Gitea use /commit.
    const suffix = /gitlab/i.test(url.hostname) ? `/-/commit/${sha}` : `/commit/${sha}`
    return `${url.origin}${path}${suffix}`
  } catch {
    return undefined
  }
}

/** The detail payload: one build with logs and its artifact link. */
export function buildDetail(store, build, origin) {
  const project = stateProject(store, build.projectId)
  const artifact = build.artifact && !build.artifact.pruned
    ? {
        ...build.artifact,
        downloadPath: `_nx-unity-ci/api/artifacts/${build.artifact.id}/download`,
        qrPath: `_nx-unity-ci/api/artifacts/${build.artifact.id}/qr.svg`,
        installUrl: `${origin}/#unity-ci/build/${build.id}`,
      }
    : build.artifact
      ? { ...build.artifact, downloadPath: null, qrPath: null, installUrl: null }
      : null
  return {
    ...buildSummary(build),
    logs: build.logs ?? [],
    artifact,
    project,
    cache: build.cache,
    commitUrl: commitUrl(project?.repo, build.commit),
  }
}

function stateProject(store, projectId) {
  return store.state.projects.find(project => project.id === projectId) ?? null
}
