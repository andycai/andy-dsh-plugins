/**
 * Host half of the bots workbench.
 *
 * It owns four things the browser half cannot:
 *
 *   - the store (one JSON document under `~/.dsh/data/dsh-nx-bot`);
 *   - the bot sessions, created through `sessionController` and decorated with
 *     the bot's persona, abilities and model when their Agent comes up;
 *   - routing: a message to the dispatcher becomes a task on the teammate who
 *     owns it, worked in a Session of its own;
 *   - schedules, which open tasks or wake a bot on their own.
 *
 * Routes (all under `/api/dsh-nx-bot`, all `auth: 'required'`):
 *
 *   GET  state      everything the panel polls (no message timeline)
 *   GET  messages   one bot's chat, newest last
 *   GET  models     the Host's model catalog
 *   POST action     one mutation, named by `type`
 *
 * @module dsh-nx-bot
 */

import { join } from 'node:path'

import { createStore, dataDir, dshHome } from './lib/store.js'
import { createEngine, dayKey, nextRunAt } from './lib/engine.js'
import { ABILITIES } from './lib/abilities.js'
import { TEAM_TEMPLATES } from './lib/teams.js'

export const name = 'dsh-nx-bot'

/** This half needs HTTP routes; bot sessions need the Web profile's controller. */
export const inject = ['webServer']

/** Where this workbench's API lives. */
export const PREFIX = '/api/dsh-nx-bot'

/** Largest JSON body an action may carry. */
const MAX_BODY = 2 * 1024 * 1024

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/** The state a fresh workbench starts from. */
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

/** Read a JSON request body. */
async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw Object.assign(new Error('request body too large'), { status: 413 })
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!isObject(value)) throw new Error('body must be an object')
    return value
  } catch (error) {
    throw Object.assign(new Error(`invalid JSON: ${error?.message ?? error}`), { status: 400 })
  }
}

/** Aggregate usage rows into what a table can show without shipping everything. */
export function usageView(rows, bots, now = Date.now()) {
  const byBot = new Map()
  const byDay = new Map()
  const total = { input: 0, output: 0, calls: 0, estimated: 0 }
  const cutoff = now - 400 * 86_400_000
  for (const row of rows) {
    if (!row || row.at < cutoff) continue
    total.input += row.input
    total.output += row.output
    total.calls += 1
    if (row.estimated) total.estimated += 1
    const bot = byBot.get(row.botId) ?? { botId: row.botId, input: 0, output: 0, calls: 0 }
    bot.input += row.input
    bot.output += row.output
    bot.calls += 1
    byBot.set(row.botId, bot)
    const day = dayKey(row.at)
    const entry = byDay.get(day) ?? { day, input: 0, output: 0, calls: 0 }
    entry.input += row.input
    entry.output += row.output
    entry.calls += 1
    byDay.set(day, entry)
  }
  const names = new Map(bots.map(bot => [bot.id, { name: bot.name, handle: bot.handle }]))
  return {
    total,
    byBot: [...byBot.values()]
      .map(row => ({ ...row, ...(names.get(row.botId) ?? { name: '—', handle: '' }) }))
      .sort((a, b) => (b.input + b.output) - (a.input + a.output)),
    byDay: [...byDay.values()].sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 60),
    rows: rows.slice(-300).reverse(),
  }
}

/** The summary the panel polls, with derived fields the browser should not compute. */
function stateView(engine, store, now = Date.now()) {
  const base = engine.state()
  const tasks = base.tasks
  const lastMessage = new Map()
  for (const message of store.messages()) lastMessage.set(message.botId, message)
  const openByBot = new Map()
  for (const task of tasks) {
    if (task.status === 'queued' || task.status === 'working' || task.status === 'needs-you') {
      openByBot.set(task.botId, (openByBot.get(task.botId) ?? 0) + 1)
    }
  }
  return {
    ...base,
    storage: store.file,
    bots: base.bots.map(bot => ({
      ...bot,
      lead: base.teams.some(team => team.leadBotId === bot.id),
      lastMessage: lastMessage.get(bot.id) ?? null,
      openTasks: openByBot.get(bot.id) ?? 0,
    })),
    // Reports can be long; the poll carries their shape, and the task route
    // carries the text when a drawer is actually open.
    tasks: tasks.map(task => ({
      ...task,
      reports: [],
      reportCount: task.reports.length,
      lastReport: task.reports.at(-1)?.text ?? '',
      cardRef: task.cardId ? store.card(task.cardId)?.ref ?? '' : '',
    })),
    schedules: base.schedules.map(schedule => ({ ...schedule, nextRunAt: nextRunAt(schedule, now) })),
    usage: usageView(base.usage, base.bots, now),
    abilities: ABILITIES,
    templates: TEAM_TEMPLATES.map(template => ({
      id: template.id,
      name: template.name,
      tagline: template.tagline,
      description: template.description,
      color: template.color,
      members: template.members.map(member => ({
        handle: member.handle,
        name: member.name,
        role: member.role,
        color: member.color,
        animal: member.animal,
      })),
    })),
  }
}

/** Build the action table for one engine/store pair. */
export function actionsFor({ engine, store, logger }) {
  const requireBot = id => {
    const bot = store.bot(String(id ?? ''))
    if (!bot) throw new Error('no such bot')
    return bot
  }
  return {
    'bot.create': input => {
      const bot = store.createBot({
        name: input.name,
        handle: input.handle,
        role: input.role,
        teamId: input.teamId,
        persona: input.persona,
        avatar: input.avatar,
        model: input.model,
        skills: input.skills,
        abilities: input.abilities,
        folder: input.folder,
        dispatcher: input.dispatcher === true,
        lead: input.lead === true,
      })
      if (bot.dispatcher) {
        // One front desk: taking the role from an older dispatcher is explicit.
        store.updateBot(bot.id, { dispatcher: true })
        store.setSettings({ dispatcherId: bot.id })
      }
      if (input.lead && bot.teamId) store.updateTeam(bot.teamId, { leadBotId: bot.id })
      if (!store.bots().some(other => other.dispatcher) && store.bots().length === 1) {
        store.updateBot(bot.id, { dispatcher: true })
        store.setSettings({ dispatcherId: bot.id })
      }
      return bot
    },
    'bot.update': input => {
      const bot = requireBot(input.id)
      const patch = {}
      for (const key of ['name', 'handle', 'role', 'teamId', 'persona', 'avatar', 'model', 'skills', 'abilities', 'folder', 'dispatcher']) {
        if (input[key] !== undefined) patch[key] = input[key]
      }
      const next = store.updateBot(bot.id, patch)
      if (next.dispatcher) store.setSettings({ dispatcherId: next.id })
      if (input.lead === true && next.teamId) store.updateTeam(next.teamId, { leadBotId: next.id })
      if (input.lead === false && next.teamId) store.updateTeam(next.teamId, { leadBotId: '' })
      return next
    },
    'bot.delete': input => {
      const bot = requireBot(input.id)
      const removed = store.removeBot(bot.id)
      if (removed && !store.bots().some(b => b.dispatcher)) {
        const fallback = store.bots()[0]
        if (fallback) {
          store.updateBot(fallback.id, { dispatcher: true })
          store.setSettings({ dispatcherId: fallback.id })
        }
      }
      return { removed }
    },
    'bot.newTopic': input => {
      const bot = requireBot(input.id)
      store.updateBot(bot.id, { sessionId: null })
      return { ok: true }
    },
    'team.hire': input => engine.hireTeam(String(input.templateId ?? ''), input.lang === 'zh' ? 'zh' : 'en'),
    'team.create': input => store.createTeam(input),
    'team.update': input => {
      const team = store.team(String(input.id ?? ''))
      if (!team) throw new Error('no such team')
      return store.updateTeam(team.id, input)
    },
    'team.delete': input => {
      const team = store.team(String(input.id ?? ''))
      if (!team) throw new Error('no such team')
      return { removed: store.removeTeam(team.id) }
    },
    'message.send': input => engine.sendMessage({
      botId: String(input.botId ?? ''),
      text: String(input.text ?? ''),
      threadId: input.threadId ?? null,
      replyTo: input.replyTo ?? null,
    }),
    'task.stop': input => engine.stopTask(String(input.id ?? '')),
    'task.retry': input => engine.retryTask(String(input.id ?? '')),
    'task.message': input => engine.messageTask(String(input.id ?? ''), String(input.text ?? '')),
    'task.start': input => {
      const card = store.card(String(input.cardId ?? ''))
      if (!card) throw new Error('no such card')
      return engine.startCard(card.id, String(input.botId ?? ''))
    },
    'card.create': input => store.createCard(input),
    'card.update': input => {
      const card = store.card(String(input.id ?? ''))
      if (!card) throw new Error('no such card')
      return store.updateCard(card.id, input)
    },
    'card.delete': input => {
      const card = store.card(String(input.id ?? ''))
      if (!card) throw new Error('no such card')
      return { removed: store.removeCard(card.id) }
    },
    'project.create': input => store.createProject(input),
    'project.update': input => {
      const project = store.project(String(input.id ?? ''))
      if (!project) throw new Error('no such project')
      return store.updateProject(project.id, input)
    },
    'project.delete': input => {
      const project = store.project(String(input.id ?? ''))
      if (!project) throw new Error('no such project')
      return { removed: store.removeProject(project.id) }
    },
    'memory.add': input => store.addNote({
      scope: input.scope,
      ownerId: input.ownerId,
      text: input.text,
      kind: input.kind,
    }),
    'memory.delete': input => ({ removed: store.removeNote(String(input.id ?? '')) }),
    'schedule.create': input => store.createSchedule(input),
    'schedule.update': input => {
      const schedule = store.schedule(String(input.id ?? ''))
      if (!schedule) throw new Error('no such schedule')
      return store.updateSchedule(schedule.id, input)
    },
    'schedule.delete': input => ({ removed: store.removeSchedule(String(input.id ?? '')) }),
    'settings.update': input => {
      const patch = {}
      for (const key of ['workdir', 'maxTasks', 'language', 'chatMode']) {
        if (input[key] !== undefined) patch[key] = input[key]
      }
      const before = store.read().settings
      const changed = Object.entries(patch).some(([key, value]) => before[key] !== value)
      return changed ? store.setSettings(patch) : before
    },
  }
}

/**
 * Start the Host half.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{workdir?: string, dataFile?: string}} [config]
 */
export function apply(ctx, config = {}) {
  const logger = ctx.logger ?? console
  const store = createStore({
    file: typeof config.dataFile === 'string' && config.dataFile.trim() !== ''
      ? config.dataFile
      : join(dataDir(), 'state.json'),
    logger,
  })
  if (typeof config.workdir === 'string' && config.workdir.trim() !== '' && store.read().settings.workdir === '') {
    store.setSettings({ workdir: config.workdir.trim() })
  }
  if (Number.isInteger(config.maxTasks) && config.maxTasks > 0 && store.read().settings.maxTasks === 4) {
    store.setSettings({ maxTasks: config.maxTasks })
  }
  const engine = createEngine({ ctx, store, logger })
  engine.start()
  // Warm the model catalog in the background: providers can take a while, and
  // the Profile picker should not be the request that waits for them.
  void engine.modelCatalog().catch(() => {})

  const actions = actionsFor({ engine, store, logger })

  // A bot's persona, abilities and model are applied when its Agent comes up.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['agents'], scope => {
      scope.on?.('agent/created', payload => engine.onAgentCreated(payload?.agent))
      scope.on?.('agent/disposed', payload => engine.onAgentDisposed(payload?.agent))
      for (const agent of scope.agents?.list?.() ?? []) engine.onAgentCreated(agent)
    })
  }

  ctx.on?.('session/event', (session, event) => engine.onSessionEvent(session, event))

  ctx.effect(() => () => {
    engine.dispose()
    store.close()
  }, 'dsh-nx-bot: engine')

  const webServer = ctx.webServer
  if (webServer === undefined || webServer === null) {
    logger.warn?.('dsh-nx-bot: no webServer service, routes not registered')
    return
  }

  ctx.effect(() => webServer.register({
    kind: 'prefix',
    path: PREFIX,
    auth: 'required',
    handler: async (req, res) => {
      try {
        const url = new URL(req.url ?? '/', 'http://dsh-nx-bot.invalid')
        const route = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : url.pathname
        if (req.method === 'GET' || req.method === 'HEAD') {
          if (route === '/state' || route === '') {
            sendJson(res, 200, { ok: true, ...stateView(engine, store) })
            return
          }
          if (route === '/messages') {
            const botId = url.searchParams.get('botId') ?? ''
            if (!store.bot(botId)) {
              sendJson(res, 404, { ok: false, error: { code: 'no-such-bot', message: 'no such bot' } })
              return
            }
            const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 500, 1), 2000)
            const messages = store.messagesFor(botId, limit)
            sendJson(res, 200, { ok: true, messages, seq: store.read().seq })
            return
          }
          if (route === '/models') {
            sendJson(res, 200, { ok: true, catalog: await engine.modelCatalog() })
            return
          }
          if (route === '/task') {
            const task = store.task(url.searchParams.get('id') ?? '')
            if (!task) {
              sendJson(res, 404, { ok: false, error: { code: 'no-such-task', message: 'no such task' } })
              return
            }
            sendJson(res, 200, { ok: true, task })
            return
          }
          sendJson(res, 404, { ok: false, error: { code: 'not-found', message: 'unknown route' } })
          return
        }
        if (req.method === 'POST' && (route === '/action' || route === '')) {
          const body = await readJson(req)
          const type = String(body.type ?? '')
          const run = actions[type]
          if (!run) {
            sendJson(res, 400, { ok: false, error: { code: 'unknown-action', message: `unknown action: ${type}` } })
            return
          }
          const value = await run(body)
          sendJson(res, 200, { ok: true, value, ...(body.echo === true ? { state: stateView(engine, store) } : {}) })
          return
        }
        sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use GET or POST' } })
      } catch (error) {
        const status = Number.isInteger(error?.status) ? error.status : 400
        if (status >= 500) logger.warn?.(`dsh-nx-bot: route: ${error?.message ?? error}`)
        sendJson(res, status, {
          ok: false,
          error: {
            code: typeof error?.code === 'string' ? error.code : 'action-failed',
            message: String(error?.message ?? error),
          },
        })
      }
    },
  }), 'dsh-nx-bot: API')

  logger.info?.(`dsh-nx-bot: ready at ${PREFIX}`)
}

export { createStore, dataDir, dshHome }
