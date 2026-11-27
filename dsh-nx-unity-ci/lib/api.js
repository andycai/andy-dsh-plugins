/**
 * The build center's HTTP API.
 *
 * Routes are fenced by DSH's browser authentication in the Host plugin; this
 * module only owns validation, mutation and JSON shapes. All mutations return
 * the changed entity and the browser reloads `/state` afterwards, so there is
 * one authoritative snapshot instead of a growing set of partial patches.
 */

import { randomUUID } from 'node:crypto'
import { nextRunAt, presetForCron, SCHEDULE_PRESETS } from './cron.js'
import { buildDetail, buildSummary, stateView } from './views.js'
import { FAILURE_CATEGORIES, PLATFORMS } from './simulate.js'
import { isActive } from './runner.js'
import { createZip } from './zip.js'
import { qrSvg } from './qr.js'
import { CATEGORY_NAMES, PLATFORM_NAMES } from './notify.js'

const MAX_BODY = 64 * 1024

class ApiError extends Error {
  constructor(status, code, message) {
    super(message ?? code)
    this.status = status
    this.code = code
  }
}

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(body.byteLength),
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw new ApiError(413, 'body-too-large')
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {}
  } catch {
    throw new ApiError(400, 'invalid-json')
  }
}

function requireText(value, field, { min = 1, max = 120 } = {}) {
  if (typeof value !== 'string') throw new ApiError(400, 'field-required', `${field} is required`)
  const text = value.trim()
  if (text.length < min) throw new ApiError(400, 'field-required', `${field} is required`)
  if (text.length > max) throw new ApiError(400, 'field-too-long', `${field} must be at most ${String(max)} characters`)
  return text
}

function optionalText(value, field, max = 240) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new ApiError(400, 'field-invalid', `${field} must be text`)
  if (value.length > max) throw new ApiError(400, 'field-too-long', `${field} must be at most ${String(max)} characters`)
  return value.trim()
}

function stringList(value, max = 8) {
  if (Array.isArray(value)) {
    return value.map(item => String(item).trim()).filter(Boolean).slice(0, max)
  }
  if (typeof value === 'string') {
    return value.split(/[,，、\s]+/).map(item => item.trim()).filter(Boolean).slice(0, max)
  }
  return []
}

function oneOf(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback
}

function uploadTargetOf(input, fallback = { kind: 'local' }) {
  const source = typeof input === 'object' && input !== null ? input : {}
  const kind = oneOf(source.kind, ['local', 'pgyer', 'oss'], fallback.kind ?? 'local')
  const target = { kind }
  if (kind === 'pgyer') target.appKey = optionalText(source.appKey, 'appKey', 120)
  if (kind === 'oss') target.bucket = optionalText(source.bucket, 'bucket', 120)
  return target
}

function normalizeProject(input, existing, now) {
  const notifyInput = typeof input.notify === 'object' && input.notify !== null ? input.notify : existing?.notify ?? {}
  const channel = oneOf(notifyInput.channel, ['wecom', 'dingtalk', 'feishu', 'none'], existing?.notify?.channel ?? 'none')
  const webhookUrl = optionalText(notifyInput.webhookUrl, 'webhookUrl', 500)
  if (webhookUrl !== '' && !/^https?:\/\/\S+$/i.test(webhookUrl)) throw new ApiError(400, 'invalid-webhook', 'webhookUrl must start with http:// or https://')
  return {
    id: existing?.id ?? `prj_${randomUUID().replaceAll('-', '').slice(0, 8)}`,
    name: input.name === undefined && existing ? existing.name : requireText(input.name, 'name', { max: 60 }),
    description: input.description === undefined ? (existing?.description ?? '') : optionalText(input.description, 'description', 240),
    repo: input.repo === undefined && existing ? existing.repo : requireText(input.repo, 'repo', { max: 300 }),
    branch: input.branch === undefined && existing ? existing.branch : requireText(input.branch, 'branch', { max: 120 }),
    unityVersion: input.unityVersion === undefined && existing ? existing.unityVersion : requireText(input.unityVersion, 'unityVersion', { max: 40 }),
    notify: {
      channel,
      webhookUrl,
      onCall: stringList(notifyInput.onCall, 8),
    },
    createdAt: existing?.createdAt ?? now,
  }
}

function normalizeProfile(input, existing, projects, now) {
  const projectId = existing?.id ? existing.projectId : input.projectId
  if (typeof projectId !== 'string' || !projects.some(project => project.id === projectId)) {
    throw new ApiError(400, 'project-not-found', 'projectId must name an existing project')
  }
  const platform = oneOf(input.platform, Object.keys(PLATFORMS), existing?.platform ?? 'Android')
  const executeMethod = input.executeMethod === undefined && existing
    ? existing.executeMethod
    : requireText(input.executeMethod, 'executeMethod', { max: 160 })
  if (!/^[A-Za-z_][\w.]*$/.test(executeMethod)) throw new ApiError(400, 'invalid-execute-method', 'executeMethod must be a C# static method such as BuildScript.BuildAndroid')
  const timeout = input.timeoutMinutes === undefined ? (existing?.timeoutMinutes ?? PLATFORMS[platform].timeout) : Number(input.timeoutMinutes)
  if (!Number.isFinite(timeout) || timeout < 10 || timeout > 480) throw new ApiError(400, 'invalid-timeout', 'timeoutMinutes must be between 10 and 480')
  const keep = input.keepArtifacts === undefined ? (existing?.keepArtifacts ?? 10) : Number(input.keepArtifacts)
  if (!Number.isInteger(keep) || keep < 1 || keep > 100) throw new ApiError(400, 'invalid-retention', 'keepArtifacts must be between 1 and 100')
  const template = input.artifactTemplate === undefined && existing
    ? existing.artifactTemplate
    : requireText(input.artifactTemplate, 'artifactTemplate', { max: 120 })
  return {
    id: existing?.id ?? `prf_${randomUUID().replaceAll('-', '').slice(0, 8)}`,
    projectId,
    name: input.name === undefined && existing ? existing.name : requireText(input.name, 'name', { max: 60 }),
    branch: input.branch === undefined && existing ? existing.branch : requireText(input.branch, 'branch', { max: 120 }),
    platform,
    unityVersion: input.unityVersion === undefined && existing ? existing.unityVersion : requireText(input.unityVersion, 'unityVersion', { max: 40 }),
    executeMethod,
    development: input.development === undefined ? (existing?.development ?? false) : input.development === true,
    machineTag: input.machineTag === undefined && existing ? existing.machineTag : requireText(input.machineTag, 'machineTag', { max: 60 }),
    artifactTemplate: template,
    uploadTarget: uploadTargetOf(input.uploadTarget, existing?.uploadTarget),
    env: oneOf(input.env, ['test', 'prod'], existing?.env ?? 'test'),
    timeoutMinutes: Math.round(timeout),
    keepArtifacts: keep,
    createdAt: existing?.createdAt ?? now,
  }
}

function normalizeSchedule(input, existing, profiles, now) {
  const profileId = input.profileId ?? existing?.profileId
  if (typeof profileId !== 'string' || !profiles.some(profile => profile.id === profileId)) {
    throw new ApiError(400, 'profile-not-found', 'profileId must name an existing profile')
  }
  const cron = requireText(input.cron ?? existing?.cron, 'cron', { max: 120 }).replace(/\s+/g, ' ')
  let nextAt
  try {
    nextAt = nextRunAt(cron, now)
  } catch (error) {
    throw new ApiError(400, 'invalid-cron', error instanceof Error ? error.message : 'invalid cron')
  }
  if (nextAt === null) throw new ApiError(400, 'invalid-cron', 'cron has no future occurrence')
  const enabled = input.enabled === undefined ? (existing?.enabled ?? true) : input.enabled === true
  const previous = existing?.nextRunAt
  const nextRunAtValue = existing && existing.cron === cron && typeof previous === 'number' && previous > now
    ? previous
    : nextAt
  return {
    id: existing?.id ?? `sch_${randomUUID().replaceAll('-', '').slice(0, 8)}`,
    name: input.name === undefined && existing ? existing.name : requireText(input.name, 'name', { max: 60 }),
    profileId,
    cron,
    preset: presetForCron(cron).id ?? 'custom',
    skipNoChanges: input.skipNoChanges === undefined ? (existing?.skipNoChanges ?? true) : input.skipNoChanges === true,
    enabled,
    onCall: input.onCall === undefined ? (existing?.onCall ?? []) : stringList(input.onCall, 8),
    createdAt: existing?.createdAt ?? now,
    runs: existing?.runs ?? [],
    lastRunAt: existing?.lastRunAt ?? null,
    nextRunAt: enabled ? nextRunAtValue : nextAt,
  }
}

/** Build the manifest served inside the demo artifact archive. */
function manifestFor(build, project) {
  return {
    generator: 'DSH Build center (demo artifact)',
    note: 'This archive is a placeholder produced by the simulated runner. Replace the runner seam with a real Unity build script to publish real packages.',
    build: {
      id: build.id,
      number: build.number,
      status: build.status,
      platform: build.platform,
      env: build.env,
      branch: build.branch,
      commit: build.commit,
      commitSubject: build.commitSubject,
      version: build.version,
      unityVersion: build.unityVersion,
      executeMethod: build.executeMethod,
      development: build.development,
      createdAt: new Date(build.createdAt).toISOString(),
      startedAt: build.startedAt ? new Date(build.startedAt).toISOString() : null,
      finishedAt: build.finishedAt ? new Date(build.finishedAt).toISOString() : null,
      durationMs: build.durationMs,
      machine: build.machineName,
      trigger: build.trigger,
      cache: build.cache,
      artifact: build.artifact,
    },
    project: project ? { id: project.id, name: project.name, repo: project.repo, branch: project.branch } : null,
  }
}

/** Create the route handler shared by HTTP requests. */
export function createApi(deps) {
  const { store, runner, scheduler, notifier, hub, logger, config } = deps
  const origin = deps.origin
  const startedAt = Date.now()

  function admin() {
    if (store.state.settings.user.role !== 'admin') throw new ApiError(403, 'admin-required', 'This action needs the admin role')
  }

  function view() {
    return stateView(store, { pace: config?.demoPace === 'normal' ? 'normal' : 'fast', startedAt })
  }

  function invalidate(scope) {
    hub.broadcast({ type: 'invalidate', scope })
  }

  function findBuild(id) {
    const build = store.state.builds.find(candidate => candidate.id === id)
    if (build === undefined) throw new ApiError(404, 'build-not-found')
    return build
  }

  function artifactBuild(artifactId) {
    const build = store.state.builds.find(candidate => candidate.artifact?.id === artifactId)
    if (build === undefined || !build.artifact) throw new ApiError(404, 'artifact-not-found')
    if (build.artifact.pruned) throw new ApiError(410, 'artifact-pruned', 'This artifact was pruned by the retention policy')
    return build
  }

  async function route(req, res, action) {
    const method = req.method ?? 'GET'
    const now = Date.now()
    const parts = action.split('/').filter(Boolean)
    const resource = parts[0]

    if (resource === 'state' && parts.length === 1) {
      if (method !== 'GET' && method !== 'HEAD') throw new ApiError(405, 'method-not-allowed')
      sendJson(res, 200, view())
      return
    }

    if (resource === 'builds') {
      if (parts.length === 1 && method === 'POST') {
        const body = await readJson(req)
        if (typeof body.profileId !== 'string') throw new ApiError(400, 'profile-not-found')
        const context = store.profileContext(body.profileId)
        if (context === undefined) throw new ApiError(404, 'profile-not-found')
        const env = body.env === 'prod' ? 'prod' : body.env === 'test' ? 'test' : context.profile.env
        if (env === 'prod' && body.confirm !== true) {
          throw new ApiError(409, 'confirm-required', 'A production build needs confirmation')
        }
        const { build, warning } = runner.enqueue({
          profileId: body.profileId,
          branch: body.branch,
          env,
          version: body.version,
          note: body.note,
          commit: body.commit,
          kind: 'manual',
          by: store.state.settings.user.name,
        })
        sendJson(res, 201, { ok: true, build: buildSummary(build), warning })
        return
      }
      const id = parts[1]
      if (parts.length === 2 && method === 'GET') {
        sendJson(res, 200, buildDetail(store, findBuild(id), origin()))
        return
      }
      if (parts.length === 3 && parts[2] === 'logs' && method === 'GET') {
        const build = findBuild(id)
        const url = new URL(req.url ?? '/', 'http://dsh-nx-unity-ci.invalid')
        const after = Number(url.searchParams.get('after') ?? '0')
        const logs = (build.logs ?? []).filter(line => line.seq > (Number.isFinite(after) ? after : 0))
        sendJson(res, 200, {
          ok: true,
          id: build.id,
          status: build.status,
          progress: build.progress,
          failure: build.failure,
          artifact: build.artifact,
          logs,
        })
        return
      }
      if (parts.length === 3 && parts[2] === 'cancel' && method === 'POST') {
        const body = await readJson(req)
        const build = runner.cancel(id, optionalText(body.by, 'by', 60) || store.state.settings.user.name)
        sendJson(res, 200, { ok: true, build: buildSummary(build) })
        return
      }
      if (parts.length === 3 && parts[2] === 'rerun' && method === 'POST') {
        const body = await readJson(req)
        const original = findBuild(id)
        if (original.env === 'prod' && body.confirm !== true) {
          throw new ApiError(409, 'confirm-required', 'A production build needs confirmation')
        }
        const { build, warning } = runner.rerun(id, store.state.settings.user.name)
        sendJson(res, 201, { ok: true, build: buildSummary(build), warning })
        return
      }
    }

    if (resource === 'artifacts') {
      const artifactId = parts[1]
      if (parts[2] === 'download' && method === 'GET') {
        const build = artifactBuild(artifactId)
        const project = store.state.projects.find(candidate => candidate.id === build.projectId)
        const manifest = manifestFor(build, project)
        const readme = [
          `${build.projectName} / ${build.profileName}`,
          `Build #${String(build.number)} · ${build.version} · ${build.platform} · ${build.env}`,
          `Commit ${build.commit} — ${build.commitSubject}`,
          `Built ${new Date(build.finishedAt ?? build.createdAt).toLocaleString('zh-CN')} on ${build.machineName ?? 'unknown machine'}`,
          '',
          'This package is a placeholder generated by the DSH Build center demo runner.',
          'It contains build-manifest.json and the complete build log for inspection.',
          'To publish a real APK/IPA/ZIP, connect a build script at the runner seam (lib/runner.js).',
          '',
          '产物由 DSH 构建中心的演示 Runner 生成，仅包含构建清单与完整日志；',
          '接入真实构建脚本后，这里会直接流式转发构建机上的真实包体。',
        ].join('\n')
        const zip = createZip([
          { name: 'build-manifest.json', data: JSON.stringify(manifest, null, 2) },
          { name: 'README.txt', data: readme },
          { name: 'logs/build.log', data: (build.logs ?? []).map(line => `${new Date(line.at).toISOString()} ${line.text}`).join('\n') + '\n' },
        ])
        const fileName = build.artifact?.name ?? `${build.projectName}-${String(build.number)}.zip`
        const encoded = encodeURIComponent(fileName)
        res.writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-disposition': `attachment; filename="${fileName.replace(/[^\w.-]/g, '_')}"; filename*=UTF-8''${encoded}`,
          'content-length': String(zip.byteLength),
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        })
        res.end(zip)
        return
      }
      if (parts[2] === 'qr.svg' && method === 'GET') {
        const build = artifactBuild(artifactId)
        const requestUrl = new URL(req.url ?? '/', 'http://dsh-nx-unity-ci.invalid')
        let installUrl = `${origin()}/#unity-ci/build/${build.id}`
        const base = requestUrl.searchParams.get('base')
        if (base !== null) {
          // The page knows the address the browser actually opened; a phone
          // scanning the code must be able to reach that same address.
          try {
            const parsed = new URL(base)
            if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.host !== '') {
              installUrl = `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}/#unity-ci/build/${build.id}`
            }
          } catch {}
        }
        const svg = qrSvg(installUrl, { size: 240 })
        res.writeHead(200, {
          'content-type': 'image/svg+xml; charset=utf-8',
          'cache-control': 'private, max-age=300',
          'content-length': String(Buffer.byteLength(svg)),
          'x-content-type-options': 'nosniff',
        })
        res.end(svg)
        return
      }
    }

    if (resource === 'projects') {
      if (parts.length === 1 && method === 'POST') {
        admin()
        const body = await readJson(req)
        const project = normalizeProject(body, undefined, now)
        if (store.state.projects.some(candidate => candidate.name === project.name)) throw new ApiError(409, 'project-exists')
        store.state.projects.push(project)
        store.saveSoon()
        invalidate('projects')
        sendJson(res, 201, { ok: true, project })
        return
      }
      const id = parts[1]
      if (parts.length === 2 && (method === 'PUT' || method === 'DELETE')) {
        admin()
        const index = store.state.projects.findIndex(candidate => candidate.id === id)
        if (index < 0) throw new ApiError(404, 'project-not-found')
        if (method === 'DELETE') {
          if (store.state.profiles.some(profile => profile.projectId === id)) throw new ApiError(409, 'project-has-profiles')
          const [removed] = store.state.projects.splice(index, 1)
          store.saveSoon()
          invalidate('projects')
          sendJson(res, 200, { ok: true, project: removed })
          return
        }
        const body = await readJson(req)
        const updated = normalizeProject(body, store.state.projects[index], now)
        if (store.state.projects.some((candidate, position) => position !== index && candidate.name === updated.name)) throw new ApiError(409, 'project-exists')
        store.state.projects[index] = updated
        store.saveSoon()
        invalidate('projects')
        sendJson(res, 200, { ok: true, project: updated })
        return
      }
    }

    if (resource === 'profiles') {
      if (parts.length === 1 && method === 'POST') {
        admin()
        const body = await readJson(req)
        const profile = normalizeProfile(body, undefined, store.state.projects, now)
        store.state.profiles.push(profile)
        store.saveSoon()
        invalidate('projects')
        sendJson(res, 201, { ok: true, profile })
        return
      }
      const id = parts[1]
      if (parts.length === 3 && parts[2] === 'duplicate' && method === 'POST') {
        admin()
        const original = store.state.profiles.find(candidate => candidate.id === id)
        if (original === undefined) throw new ApiError(404, 'profile-not-found')
        const profile = {
          ...original,
          id: `prf_${randomUUID().replaceAll('-', '').slice(0, 8)}`,
          name: `${original.name}（副本）`.slice(0, 60),
          createdAt: now,
        }
        store.state.profiles.push(profile)
        store.saveSoon()
        invalidate('projects')
        sendJson(res, 201, { ok: true, profile })
        return
      }
      if (parts.length === 2 && (method === 'PUT' || method === 'DELETE')) {
        admin()
        const index = store.state.profiles.findIndex(candidate => candidate.id === id)
        if (index < 0) throw new ApiError(404, 'profile-not-found')
        if (method === 'DELETE') {
          if (store.state.builds.some(build => build.profileId === id && isActive(build.status))) throw new ApiError(409, 'profile-has-active-build')
          const [removed] = store.state.profiles.splice(index, 1)
          store.state.schedules = store.state.schedules.filter(schedule => schedule.profileId !== id)
          delete store.state.cache[id]
          store.saveSoon()
          invalidate('projects')
          sendJson(res, 200, { ok: true, profile: removed })
          return
        }
        const body = await readJson(req)
        const updated = normalizeProfile(body, store.state.profiles[index], store.state.projects, now)
        store.state.profiles[index] = updated
        store.saveSoon()
        invalidate('projects')
        sendJson(res, 200, { ok: true, profile: updated })
        return
      }
    }

    if (resource === 'schedules') {
      if (parts.length === 1 && method === 'POST') {
        admin()
        const body = await readJson(req)
        const schedule = normalizeSchedule(body, undefined, store.state.profiles, now)
        store.state.schedules.push(schedule)
        store.saveSoon()
        invalidate('schedules')
        sendJson(res, 201, { ok: true, schedule })
        return
      }
      const id = parts[1]
      if (parts.length === 3 && parts[2] === 'run' && method === 'POST') {
        const rule = scheduler.runNow(id, store.state.settings.user.name)
        sendJson(res, 200, { ok: true, schedule: rule })
        return
      }
      if (parts.length === 2 && (method === 'PUT' || method === 'DELETE')) {
        admin()
        const index = store.state.schedules.findIndex(candidate => candidate.id === id)
        if (index < 0) throw new ApiError(404, 'schedule-not-found')
        if (method === 'DELETE') {
          const [removed] = store.state.schedules.splice(index, 1)
          store.saveSoon()
          invalidate('schedules')
          sendJson(res, 200, { ok: true, schedule: removed })
          return
        }
        const body = await readJson(req)
        const updated = normalizeSchedule(body, store.state.schedules[index], store.state.profiles, now)
        store.state.schedules[index] = updated
        store.saveSoon()
        invalidate('schedules')
        sendJson(res, 200, { ok: true, schedule: updated })
        return
      }
    }

    if (resource === 'machines') {
      const id = parts[1]
      if (parts.length === 3 && parts[2] === 'clear-cache' && method === 'POST') {
        admin()
        const machine = store.state.machines.find(candidate => candidate.id === id)
        if (machine === undefined) throw new ApiError(404, 'machine-not-found')
        const freed = machine.cacheGB
        machine.cacheGB = 0
        for (const profile of store.state.profiles) {
          if (profile.machineTag === machine.name || (Array.isArray(machine.tags) && machine.tags.includes(profile.machineTag))) {
            store.state.cache[profile.id] = {
              sizeGB: 0,
              warm: false,
              hit: false,
              lastRestoredAt: Date.now(),
            }
          }
        }
        store.saveSoon()
        hub.broadcast({ type: 'machines', machines: store.state.machines })
        sendJson(res, 200, { ok: true, freedGB: freed, machines: store.state.machines, cache: store.state.cache })
        return
      }
    }

    if (resource === 'settings' && parts.length === 1 && method === 'POST') {
      const body = await readJson(req)
      const settings = store.state.settings
      if (body.role !== undefined) {
        if (body.role !== 'admin' && body.role !== 'member') throw new ApiError(400, 'invalid-role')
        settings.user = { ...settings.user, role: body.role }
      }
      if (body.defaultRetention !== undefined) {
        admin()
        const value = Number(body.defaultRetention)
        if (!Number.isInteger(value) || value < 1 || value > 100) throw new ApiError(400, 'invalid-retention')
        settings.defaultRetention = value
      }
      if (body.successPolicy !== undefined) {
        admin()
        if (!['all', 'prod-scheduled', 'off'].includes(body.successPolicy)) throw new ApiError(400, 'invalid-policy')
        settings.successPolicy = body.successPolicy
      }
      if (body.deliverWebhooks !== undefined) {
        admin()
        settings.deliverWebhooks = body.deliverWebhooks === true
      }
      store.saveSoon()
      hub.broadcast({ type: 'invalidate', scope: 'settings' })
      sendJson(res, 200, { ok: true, user: settings.user, settings: { defaultRetention: settings.defaultRetention, successPolicy: settings.successPolicy, deliverWebhooks: settings.deliverWebhooks, seedDemo: settings.seedDemo } })
      return
    }

    if (resource === 'notifications') {
      const id = parts[1]
      if (parts.length === 3 && parts[2] === 'resend' && method === 'POST') {
        admin()
        const record = await notifier.resend(id)
        if (record === undefined) throw new ApiError(404, 'notification-not-found')
        sendJson(res, 200, { ok: true, notification: record })
        return
      }
    }

    if (resource === 'meta') {
      sendJson(res, 200, {
        ok: true,
        presets: SCHEDULE_PRESETS,
        categories: FAILURE_CATEGORIES.map(category => ({ key: category, label: CATEGORY_NAMES[category] })),
        platforms: Object.keys(PLATFORMS),
        platformNames: PLATFORM_NAMES,
        cronFormat: 'minute hour day-of-month month day-of-week',
      })
      return
    }

    throw new ApiError(404, 'not-found')
  }

  return {
    /**
     * Handle one request below `/_nx-unity-ci/api`.
     * @param {import('node:http').IncomingMessage} req - request.
     * @param {import('node:http').ServerResponse} res - response.
     * @param {string} action - pathname after the API prefix.
     */
    async handle(req, res, action) {
      try {
        await route(req, res, action)
      } catch (error) {
        const status = error instanceof ApiError ? error.status : typeof error?.status === 'number' ? error.status : 500
        const code = error instanceof ApiError ? error.code : status === 500 ? 'internal-error' : 'request-failed'
        if (status === 500) logger?.warn?.(`dsh-nx-unity-ci: API ${req.method ?? 'GET'} ${req.url ?? ''} failed: ${error instanceof Error ? error.stack : String(error)}`)
        sendJson(res, status, { error: code, message: error instanceof Error ? error.message : String(error) })
      }
    },
    view,
  }
}

export { ApiError, MAX_BODY }
