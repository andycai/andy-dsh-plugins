/**
 * The bot engine: real DeepSeek Harness sessions wearing a persona.
 *
 * A bot is not a model call hidden in the panel. It is an ordinary Harness
 * Session, created through `sessionController`, with its persona registered as
 * a system-prompt section, its abilities turned into tool restrictions, and its
 * model selected on the Agent. That means a bot can read files, run commands,
 * search the web and hand over artifacts — everything Harness can do.
 *
 * The workbench chat is a timeline over those sessions: it records what the
 * person said and what the bot answered, and it also records what is typed
 * directly in Harness's own conversation view, so the two views never disagree.
 *
 * Work handed out becomes a task with a Session of its own, so a bot can work
 * on several tasks at once without mixing them into its own conversation.
 *
 * @module dsh-nx-bot/lib/engine
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

import { ABILITY_IDS, denyFor } from './abilities.js'
import { DISPATCHER, TEAM_TEMPLATES, localizedTemplate, personaText } from './teams.js'
import { ANIMAL_BG, dshHome } from './store.js'

/** Tasks worked on at the same time, when settings say nothing. */
export const DEFAULT_MAX_TASKS = 4
/** A turn that has been quiet this long is shown as idle rather than working. */
const LIVE_STALE_MS = 30 * 60_000

const isObject = value => value !== null && typeof value === 'object'

/** Every text block of a content array. */
export function textOf(content) {
  if (!Array.isArray(content)) return ''
  return content
    .filter(block => block && block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text)
    .join('\n')
    .trim()
}

/** A one-line excerpt, used for quotes and task titles. */
export function excerpt(value, max = 80) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** The language personas are written in. */
function langOf(state) {
  return state.settings.language === 'zh' ? 'zh' : 'en'
}

/** Service lookup that never throws outside a full Harness. */
function service(ctx, name) {
  try {
    const found = ctx?.get?.(name)
    if (found !== undefined && found !== null) return found
  } catch {
    // Not composed in this profile.
  }
  return ctx?.[name]
}

/** Local calendar key `YYYY-MM-DD`. */
export function dayKey(at) {
  const d = new Date(at)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Whether a schedule is due at `now`, given when it last ran. */
export function isScheduleDue(schedule, now) {
  if (!schedule || schedule.enabled === false) return false
  const last = schedule.lastRunAt || 0
  const date = new Date(now)
  if (schedule.kind === 'interval') {
    return now - last >= schedule.everyMinutes * 60_000
  }
  if (schedule.kind === 'once') {
    return schedule.at > 0 && now >= schedule.at && last < schedule.at
  }
  const [hour, minute] = String(schedule.time).split(':').map(Number)
  const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute, 0, 0).getTime()
  if (now < at) return false
  if (last >= at) return false
  if (schedule.kind === 'weekly') {
    return Array.isArray(schedule.weekdays) && schedule.weekdays.includes(date.getDay())
  }
  return true
}

/** The next time a schedule would run, for display. */
export function nextRunAt(schedule, now = Date.now()) {
  if (!schedule || schedule.enabled === false) return 0
  if (schedule.kind === 'interval') return (schedule.lastRunAt || now) + schedule.everyMinutes * 60_000
  if (schedule.kind === 'once') return schedule.at > (schedule.lastRunAt || 0) ? schedule.at : 0
  const [hour, minute] = String(schedule.time).split(':').map(Number)
  for (let offset = 0; offset <= 8; offset += 1) {
    const day = new Date(now)
    day.setDate(day.getDate() + offset)
    day.setHours(hour, minute, 0, 0)
    if (day.getTime() <= now) continue
    if (schedule.kind === 'weekly' && !schedule.weekdays.includes(day.getDay())) continue
    return day.getTime()
  }
  return 0
}

/**
 * Create the engine.
 *
 * @param {object} options
 * @param {object} options.ctx - the Cordis plugin context.
 * @param {object} options.store - the store from `./store.js`.
 * @param {{info?: Function, warn?: Function}} [options.logger]
 * @param {() => number} [options.now]
 */
export function createEngine({ ctx, store, logger = console, now = () => Date.now() }) {
  /** sessionId → { agent, botId, signature, disposers } */
  const installed = new Map()
  /** sessionId → live turn state the panel polls. */
  const live = new Map()
  /** sessionId → prompts this engine delivered, waiting for their user/message echo. */
  const pending = new Map()
  /** task sessionId → the last assistant text, used as the task's report. */
  const taskLast = new Map()
  /** Cards queued for a task, so the card can move when the task ends. */
  const taskCard = new Map()
  let pumping = false
  let disposed = false
  const timers = []

  const state = () => store.read()
  const bots = () => store.bots()
  const bot = id => store.bot(id)

  function lang() {
    return langOf(state())
  }

  function sessionController() {
    return service(ctx, 'sessionController')
  }

  function agentFor(sessionId) {
    try {
      return service(ctx, 'agents')?.get?.(sessionId)
    } catch {
      return undefined
    }
  }

  function taskOfSession(sessionId) {
    return store.tasks().find(task => task.sessionId === sessionId)
  }

  function botOfSession(sessionId) {
    if (!sessionId) return undefined
    const home = store.bots().find(b => b.sessionId === sessionId)
    if (home) return home
    const task = taskOfSession(sessionId)
    return task ? store.bot(task.botId) : undefined
  }

  function folderFor(botRecord, task) {
    const project = task?.projectId ? store.project(task.projectId) : undefined
    const configured = project?.dir || botRecord?.folder || state().settings.workdir
    const dir = configured && configured.trim() !== '' ? configured.trim() : join(dshHome(), 'bots', 'workspace')
    try {
      mkdirSync(dir, { recursive: true })
    } catch {
      // The session controller reports a folder it cannot use.
    }
    return dir
  }

  /** Register the persona, abilities and model on one Agent. */
  function decorate(agent) {
    const sessionId = agent?.session?.id
    const botRecord = botOfSession(sessionId)
    if (!sessionId || !botRecord) {
      uninstall(sessionId)
      return
    }
    const task = taskOfSession(sessionId)
    const signature = JSON.stringify({
      updatedAt: botRecord.updatedAt,
      teamId: botRecord.teamId,
      task: task?.id ?? '',
      taskStatus: task?.status ?? '',
      lang: lang(),
      abilities: botRecord.abilities,
      model: botRecord.model,
    })
    const previous = installed.get(sessionId)
    if (previous && previous.agent === agent && previous.signature === signature) return
    uninstall(sessionId)
    const disposers = []
    const actx = agent.ctx
    if (!actx || typeof actx !== 'object') return
    try {
      const prompts = service(actx, 'systemPrompt')
      if (prompts && typeof prompts.section === 'function') {
        disposers.push(prompts.section({
          name: 'dsh-nx-bot:persona',
          order: 50,
          interpolate: false,
          text: () => {
            const liveBot = store.bot(botRecord.id)
            if (!liveBot) return ''
            const liveTask = taskOfSession(sessionId)
            const project = liveTask?.projectId ? store.project(liveTask.projectId) : undefined
            return personaText(liveBot, store.read(), { lang: lang(), task: liveTask, project })
          },
        }))
      }
    } catch (error) {
      logger.warn?.(`dsh-nx-bot: persona for @${botRecord.handle}: ${error?.message ?? error}`)
    }
    try {
      const disabled = ABILITY_IDS.filter(id => botRecord.abilities?.[id] === false)
      const deny = denyFor(disabled)
      const tools = service(actx, 'tools')
      if (deny.length > 0 && typeof tools?.restrict === 'function') disposers.push(tools.restrict({ deny }))
    } catch (error) {
      logger.warn?.(`dsh-nx-bot: tool access for @${botRecord.handle}: ${error?.message ?? error}`)
    }
    if (botRecord.model?.provider && botRecord.model?.model) {
      try {
        agent.model?.select?.(botRecord.model)
      } catch (error) {
        logger.warn?.(`dsh-nx-bot: model for @${botRecord.handle}: ${error?.message ?? error}`)
      }
    }
    installed.set(sessionId, { agent, botId: botRecord.id, signature, disposers })
  }

  function uninstall(sessionId) {
    const record = installed.get(sessionId)
    if (!record) return
    installed.delete(sessionId)
    for (const dispose of record.disposers.reverse()) {
      try {
        const result = dispose()
        if (result && typeof result.catch === 'function') result.catch(() => {})
      } catch {
        // Already gone with the Agent.
      }
    }
  }

  /** Re-apply every live bot after its profile changed. */
  function reapply() {
    for (const [sessionId, record] of [...installed]) {
      const botRecord = botOfSession(sessionId)
      if (!botRecord) {
        uninstall(sessionId)
        continue
      }
      decorate(record.agent)
    }
    for (const botRecord of store.bots()) {
      if (!botRecord.sessionId) continue
      const agent = agentFor(botRecord.sessionId)
      if (agent) decorate(agent)
    }
  }

  const offChange = store.onChange(() => {
    if (disposed) return
    try {
      reapply()
    } catch (error) {
      logger.warn?.(`dsh-nx-bot: re-apply failed: ${error?.message ?? error}`)
    }
  })

  // --- sessions ---------------------------------------------------------------
  /**
   * The bot's home Session, created on first use.
   * @returns {Promise<string>} the Session id.
   */
  async function ensureHome(botRecord) {
    const controller = sessionController()
    if (!controller?.create) throw new Error('bot conversations need the Web profile (no session controller here)')
    if (botRecord.sessionId) {
      try {
        const found = await controller.resolveAgent?.(botRecord.sessionId)
        if (found && !('error' in found)) return botRecord.sessionId
      } catch {
        // A cold or archived Session gets a fresh one.
      }
    }
    const sessionId = `session-${randomUUID()}`
    // Mapped before the Agent exists, so its creation already finds the bot.
    store.updateBot(botRecord.id, { sessionId })
    try {
      const created = await controller.create({ sessionId, cwd: folderFor(botRecord) })
      const id = created?.sessionId ?? sessionId
      if (id !== sessionId) store.updateBot(botRecord.id, { sessionId: id })
      const agent = agentFor(id)
      if (agent) {
        decorate(agent)
        try {
          service(ctx, 'sessionTitle')?.rename?.(agent.session, botRecord.name)
        } catch {
          // A title is cosmetic.
        }
      }
      return id
    } catch (error) {
      store.updateBot(botRecord.id, { sessionId: null })
      throw error
    }
  }

  /** A fresh Session for one task. */
  async function createTaskSession(task) {
    const controller = sessionController()
    if (!controller?.create) throw new Error('tasks need the Web profile (no session controller here)')
    const botRecord = store.bot(task.botId)
    if (!botRecord) throw new Error('the task has no bot')
    const sessionId = `session-${randomUUID()}`
    const project = task.projectId ? store.project(task.projectId) : undefined
    store.updateTask(task.id, { sessionId, status: 'working', startedAt: now() })
    try {
      const created = await controller.create({ sessionId, cwd: folderFor(botRecord, task) })
      if (created?.sessionId && created.sessionId !== sessionId) store.updateTask(task.id, { sessionId: created.sessionId })
      const id = store.task(task.id)?.sessionId ?? sessionId
      const agent = agentFor(id)
      if (agent) {
        decorate(agent)
        try {
          service(ctx, 'sessionTitle')?.rename?.(agent.session, `${botRecord.name} · ${task.title}`)
        } catch {
          // Cosmetic.
        }
      }
      return id
    } catch (error) {
      store.updateTask(task.id, { status: 'failed', endedAt: now(), error: String(error?.message ?? error) })
      throw error
    }
  }

  /** Deliver a prompt into a Session. */
  async function promptSession(sessionId, text, meta = {}) {
    const controller = sessionController()
    if (!controller?.prompt) throw new Error('this profile cannot deliver prompts')
    const entry = { text, messageId: meta.messageId ?? '', threadId: meta.threadId ?? null, taskId: meta.taskId ?? '' }
    const queue = pending.get(sessionId) ?? []
    queue.push(entry)
    pending.set(sessionId, queue)
    live.set(sessionId, {
      botId: meta.botId ?? '',
      taskId: meta.taskId ?? '',
      status: 'working',
      activity: '',
      since: now(),
      threadId: meta.threadId ?? null,
    })
    try {
      await controller.prompt({
        requestId: `nx-bot:${randomUUID()}`,
        sessionId,
        mode: 'queue',
        content: [{ type: 'text', text }],
      }, new AbortController().signal)
    } catch (error) {
      pending.delete(sessionId)
      live.delete(sessionId)
      if (meta.messageId) store.patchMessage(meta.messageId, { status: 'failed', error: excerpt(error?.message ?? error, 400) })
      throw error
    }
  }

  // --- routing ----------------------------------------------------------------
  /** The bot a message names with @handle, if any. */
  function mentioned(text) {
    const found = []
    for (const match of String(text).matchAll(/@([a-z0-9][a-z0-9-]*)/gi)) {
      const handle = match[1].toLowerCase()
      const target = store.botByHandle(handle)
      if (target && !found.includes(target)) found.push(target)
    }
    return found
  }

  /** The team whose name, description or members the text is about. */
  function teamFor(text) {
    const haystack = String(text).toLowerCase()
    let best = null
    let bestScore = 0
    for (const team of store.teams()) {
      const words = [team.name, team.description, ...store.bots().filter(b => b.teamId === team.id).map(b => `${b.name} ${b.role}`)]
        .join(' ')
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(word => word.length > 2)
      let score = 0
      for (const word of new Set(words)) if (haystack.includes(word)) score += 1
      if (score > bestScore) {
        best = team
        bestScore = score
      }
    }
    return best
  }

  /** Where the dispatcher hands a request. */
  function route(text, dispatcher) {
    const named = mentioned(text).filter(b => b.id !== dispatcher.id)
    if (named.length > 0) return named[0]
    const haystack = String(text).toLowerCase()
    const others = store.bots().filter(b => b.id !== dispatcher.id)
    // A teammate called by name ("ask Tester to reproduce it") is not a guess.
    const byName = others
      .filter(b => haystack.includes(b.name.toLowerCase()) || haystack.includes(`@${b.handle}`))
      .sort((a, b) => b.name.length - a.name.length)
    if (byName.length > 0) return byName[0]
    const team = teamFor(text)
    if (team) {
      const members = store.bots().filter(b => b.teamId === team.id)
      return members.find(b => b.id === team.leadBotId) ?? members[0]
    }
    if (others.length === 0) return dispatcher
    const leads = others.filter(b => b.lead)
    return leads[0] ?? others[0]
  }

  function titleOf(text) {
    const first = String(text).split('\n').find(line => line.trim() !== '') ?? 'Task'
    return excerpt(first, 90)
  }

  /** Log a message from the dispatcher announcing a hand-off. */
  function logHandoff(dispatcher, target, text) {
    const message = lang() === 'zh'
      ? `交给 @${target.handle}（${target.name}）：${excerpt(text, 140)}`
      : `Handing this to @${target.handle} (${target.name}): ${excerpt(text, 140)}`
    store.logMessage({
      botId: dispatcher.id,
      from: 'bot',
      senderBotId: dispatcher.id,
      kind: 'handoff',
      text: message,
      status: 'sent',
    })
  }

  // --- sending ----------------------------------------------------------------
  /**
   * Send a chat message.
   * @param {{botId: string, text: string, threadId?: string|null, replyTo?: string|null}} input
   */
  async function sendMessage({ botId, text, threadId = null, replyTo = null }) {
    const body = String(text ?? '').trim()
    if (body === '') throw new Error('a message needs text')
    const botRecord = store.bot(botId)
    if (!botRecord) throw new Error('no such bot')
    const userMessage = store.logMessage({
      botId: botRecord.id,
      from: 'user',
      text: body,
      threadId: threadId || null,
      replyTo: replyTo || null,
      status: 'queued',
    })
    const others = store.bots().filter(b => b.id !== botRecord.id)
    if (botRecord.dispatcher && others.length > 0) {
      const target = route(body, botRecord)
      if (target && target.id !== botRecord.id) {
        const task = store.createTask({
          botId: target.id,
          title: titleOf(body),
          text: body,
          status: 'queued',
          requester: { kind: 'user', botId: botRecord.id },
        })
        logHandoff(botRecord, target, body)
        store.patchMessage(userMessage.id, { status: 'sent' })
        void pump()
        return { message: store.message(userMessage.id), task }
      }
    }
    void deliverDirect(botRecord, body, { messageId: userMessage.id, threadId, replyTo }).catch(error => {
      logger.warn?.(`dsh-nx-bot: send to @${botRecord.handle}: ${error?.message ?? error}`)
    })
    return { message: store.message(userMessage.id) }
  }

  /** Send one message to a bot's own conversation. */
  async function deliverDirect(botRecord, body, { messageId = '', threadId = null, replyTo = null } = {}) {
    const sessionId = await ensureHome(botRecord)
    const quote = replyTo ? store.message(replyTo) : undefined
    const prefix = quote
      ? lang() === 'zh'
        ? `[回复这条消息]
"${excerpt(quote.text, 400)}"

`
        : `[Replying to this message]
"${excerpt(quote.text, 400)}"

`
      : ''
    store.patchMessage(messageId || 'none', { status: 'sent' })
    try {
      await promptSession(sessionId, `${prefix}${body}`, { messageId, threadId, botId: botRecord.id })
    } catch (error) {
      store.logMessage({
        botId: botRecord.id,
        from: 'system',
        kind: 'system',
        text: lang() === 'zh'
          ? `消息没有送到：${excerpt(error?.message ?? error, 300)}`
          : `The message could not be delivered: ${excerpt(error?.message ?? error, 300)}`,
        status: 'failed',
      })
    }
  }

  // --- tasks ------------------------------------------------------------------
  const maxTasks = () => state().settings.maxTasks || DEFAULT_MAX_TASKS

  /** Start as many queued tasks as the setting allows. */
  async function pump() {
    if (pumping || disposed) return
    pumping = true
    try {
      const queue = store.tasks().filter(task => task.status === 'queued').sort((a, b) => a.createdAt - b.createdAt)
      for (const task of queue) {
        const working = store.tasks().filter(t => t.status === 'working').length
        if (working >= maxTasks()) break
        await startTask(task)
      }
    } catch (error) {
      logger.warn?.(`dsh-nx-bot: task pump: ${error?.message ?? error}`)
    } finally {
      pumping = false
    }
  }

  async function startTask(task) {
    const botRecord = store.bot(task.botId)
    if (!botRecord) {
      store.updateTask(task.id, { status: 'failed', endedAt: now(), error: 'the bot was removed' })
      return
    }
    if (task.cardId) taskCard.set(task.id, task.cardId)
    try {
      const sessionId = await createTaskSession(task)
      const project = task.projectId ? store.project(task.projectId) : undefined
      const header = [
        lang() === 'zh' ? `[任务 ${task.id}]` : `[Task ${task.id}]`,
        lang() === 'zh' ? `标题：${task.title}` : `Title: ${task.title}`,
        project ? (lang() === 'zh' ? `项目：${project.key} ${project.name}` : `Project: ${project.key} ${project.name}`) : '',
        lang() === 'zh' ? '请完成这项工作，然后把结果作为最终回答直接写给用户。' : 'Do the work, then write the result as your final answer, directly to the person.',
      ].filter(Boolean).join('\n')
      const assignment = `${header}\n\n${task.text}`
      await promptSession(sessionId, assignment, { taskId: task.id, botId: botRecord.id })
      if (task.cardId) store.updateCard(task.cardId, { status: 'doing', taskId: task.id })
    } catch (error) {
      logger.warn?.(`dsh-nx-bot: task ${task.id}: ${error?.message ?? error}`)
    }
  }

  /** Finish one task and put its report in front of whoever asked. */
  function finishTask(task, status, report, error = '') {
    const endedAt = now()
    const current = store.task(task.id)
    const last = current?.reports.at(-1)
    const reports = report && report.trim() !== '' && last?.status === 'progress' && last.text === report
      ? [...current.reports.slice(0, -1), { ...last, status, at: endedAt }]
      : current?.reports
    store.updateTask(task.id, {
      status,
      endedAt,
      ...(reports ? { reports } : {}),
      ...(error ? { error } : {}),
    })
    if (report && report.trim() !== '') {
      if (!(last?.status === 'progress' && last.text === report)) store.addReport(task.id, { text: report, status })
      const botRecord = store.bot(task.botId)
      const chatId = task.requester?.botId || task.botId
      store.logMessage({
        botId: chatId,
        from: 'bot',
        senderBotId: task.botId,
        kind: 'report',
        text: report,
        taskId: task.id,
        status: 'sent',
      })
      if (!botRecord) logger.warn?.(`dsh-nx-bot: task ${task.id} has no bot`)
    }
    if (task.cardId) {
      store.updateCard(task.cardId, { status: status === 'done' ? 'done' : 'todo', taskId: task.id })
      taskCard.delete(task.id)
    }
    taskLast.delete(task.sessionId)
    if (task.sessionId) live.delete(task.sessionId)
  }

  function stopTask(id) {
    const task = store.task(id)
    if (!task) throw new Error('no such task')
    if (task.status === 'done' || task.status === 'stopped') return task
    store.updateTask(task.id, { status: 'stopped', endedAt: now() })
    if (task.sessionId) {
      live.delete(task.sessionId)
      try {
        const agent = agentFor(task.sessionId)
        agent?.abort?.()
        agent?.interrupt?.()
      } catch {
        // Nothing left to stop.
      }
    }
    if (task.cardId) store.updateCard(task.cardId, { status: 'todo', taskId: task.id })
    void pump()
    return store.task(id)
  }

  function retryTask(id) {
    const task = store.task(id)
    if (!task) throw new Error('no such task')
    if (task.status === 'working' || task.status === 'queued') throw new Error('that task is still running')
    const next = store.createTask({
      botId: task.botId,
      title: task.title,
      text: task.text,
      status: 'queued',
      requester: task.requester,
      projectId: task.projectId,
      cardId: task.cardId,
    })
    void pump()
    return next
  }

  async function messageTask(id, text) {
    const task = store.task(id)
    if (!task) throw new Error('no such task')
    const body = String(text ?? '').trim()
    if (body === '') throw new Error('a message needs text')
    store.addReport(task.id, { text: body, status: 'user' })
    const sessionId = task.sessionId
    if (!sessionId) {
      if (task.status === 'queued') return task
      throw new Error('that task has no conversation')
    }
    const prefix = lang() === 'zh' ? '[用户发来的跟进]\n' : '[A follow-up from the person]\n'
    await promptSession(sessionId, `${prefix}${body}`, { taskId: task.id, botId: task.botId })
    store.updateTask(task.id, { status: 'working', endedAt: 0 })
    return store.task(id)
  }

  // --- cards ------------------------------------------------------------------
  async function startCard(id, botId = '') {
    const card = store.card(id)
    if (!card) throw new Error('no such card')
    if (card.taskId) {
      const existing = store.task(card.taskId)
      if (existing && (existing.status === 'working' || existing.status === 'queued')) return existing
    }
    const dispatcher = store.bots().find(b => b.dispatcher)
    const target = botId ? store.bot(botId) : card.botId ? store.bot(card.botId) : dispatcher
    if (!target) throw new Error('hire a bot first: a card needs someone to work on it')
    const task = store.createTask({
      botId: target.id,
      title: card.ref ? `${card.ref} · ${card.title}` : card.title,
      text: [card.title, card.description].filter(Boolean).join('\n\n'),
      status: 'queued',
      requester: { kind: 'card', botId: dispatcher?.id ?? '' },
      projectId: card.projectId,
      cardId: card.id,
    })
    store.updateCard(card.id, { status: 'doing', botId: target.id, taskId: task.id })
    void pump()
    return task
  }

  // --- schedules --------------------------------------------------------------
  function tick() {
    if (disposed) return
    const at = now()
    let launched = false
    for (const schedule of store.schedules()) {
      if (!isScheduleDue(schedule, at)) continue
      const botRecord = store.bot(schedule.botId)
      if (!botRecord) continue
      store.updateSchedule(schedule.id, { lastRunAt: at, ...(schedule.kind === 'once' ? { enabled: false } : {}) })
      if (schedule.kind === 'interval' || schedule.kind === 'once') {
        const task = store.createTask({
          botId: botRecord.id,
          title: schedule.title,
          text: schedule.prompt || schedule.title,
          status: 'queued',
          requester: { kind: 'schedule', botId: '' },
        })
        logSchedule(schedule, botRecord, task)
        launched = true
      } else {
        void deliverDirect(botRecord, `[Routine · ${schedule.title}]\n\n${schedule.prompt || schedule.title}`, {})
        launched = true
      }
      store.logMessage({
        botId: botRecord.id,
        from: 'system',
        kind: 'system',
        text: lang() === 'zh' ? `定时任务「${schedule.title}」已触发。` : `Routine "${schedule.title}" fired.`,
        status: 'sent',
      })
    }
    if (launched) void pump()
  }

  function logSchedule(schedule, botRecord, task) {
    store.logMessage({
      botId: botRecord.id,
      from: 'system',
      kind: 'system',
      text: lang() === 'zh' ? `定时任务「${schedule.title}」创建了任务 ${task.id}。` : `Routine "${schedule.title}" opened task ${task.id}.`,
      status: 'sent',
    })
  }

  // --- teams ------------------------------------------------------------------
  /**
   * Hire a template team, creating the dispatcher when there is none.
   * @param {string} templateId
   * @param {'en'|'zh'} language
   */
  function hireTeam(templateId, language = 'en') {
    const template = TEAM_TEMPLATES.find(t => t.id === templateId)
    if (!template) throw new Error('no such team template')
    store.setSettings({ language })
    let dispatcher = store.bots().find(b => b.dispatcher)
    if (!dispatcher) {
      dispatcher = store.createBot({
        name: DISPATCHER.name[language] ?? DISPATCHER.name.en,
        handle: DISPATCHER.handle,
        role: DISPATCHER.role[language] ?? DISPATCHER.role.en,
        persona: DISPATCHER.persona[language] ?? DISPATCHER.persona.en,
        avatar: { kind: 'animal', animal: DISPATCHER.animal, color: ANIMAL_BG[DISPATCHER.animal] },
        dispatcher: true,
        abilities: Object.fromEntries(ABILITY_IDS.map(id => [id, true])),
      })
      store.setSettings({ dispatcherId: dispatcher.id })
    }
    const localized = localizedTemplate(template, language)
    const team = store.createTeam({
      name: localized.name,
      key: template.id,
      description: localized.description,
      color: localized.color,
      templateId: template.id,
    })
    const hired = []
    for (const [index, member] of localized.members.entries()) {
      const record = store.createBot({
        name: member.name,
        handle: member.handle,
        role: member.role,
        teamId: team.id,
        persona: member.persona,
        avatar: { kind: 'animal', animal: member.animal, color: ANIMAL_BG[member.animal] ?? member.color },
        abilities: Object.fromEntries(ABILITY_IDS.map(id => [id, member.abilities.includes(id)])),
        skills: member.skills.map(name => ({ name, description: '' })),
      })
      hired.push(record)
      if (index === 0) store.updateTeam(team.id, { leadBotId: record.id })
    }
    store.updateTeam(team.id, { leadBotId: hired[0]?.id ?? '' })
    return { team: store.team(team.id), bots: hired, dispatcher: store.bot(dispatcher.id) }
  }

  // --- events -----------------------------------------------------------------
  function onAgentCreated(agent) {
    try {
      decorate(agent)
    } catch (error) {
      logger.warn?.(`dsh-nx-bot: decorate agent: ${error?.message ?? error}`)
    }
  }

  function onAgentDisposed(agent) {
    const sessionId = agent?.session?.id
    if (!sessionId) return
    if (installed.get(sessionId)?.agent === agent) uninstall(sessionId)
  }

  function noteActivity(sessionId, botRecord, text) {
    if (!sessionId) return
    const task = taskOfSession(sessionId)
    live.set(sessionId, {
      ...(live.get(sessionId) ?? { since: now() }),
      botId: botRecord.id,
      taskId: task?.id ?? '',
      status: 'working',
      activity: excerpt(text, 120),
      at: now(),
    })
  }

  /**
   * The Host's session event stream for this engine's sessions.
   * @param {{id: string}} session
   * @param {{type: string, data?: any}} event
   */
  function onSessionEvent(session, event) {
    if (disposed || !session?.id || !event) return
    const sessionId = session.id
    try {
      const botRecord = botOfSession(sessionId)
      if (!botRecord) return
      const task = taskOfSession(sessionId)
      if (event.type === 'user/message') {
        const content = textOf(event.data?.content)
        const queue = pending.get(sessionId) ?? []
        const matchIndex = queue.findIndex(entry => content.includes(entry.text.trim()))
        if (matchIndex >= 0) {
          const [entry] = queue.splice(matchIndex, 1)
          if (queue.length === 0) pending.delete(sessionId)
          if (entry.messageId) store.patchMessage(entry.messageId, { status: 'delivered' })
        } else if (content.trim() !== '' && event.data?.source?.kind === 'user') {
          // Typed in Harness's own conversation view: show it in the panel too.
          // Runtime context (workspace instructions, the session description, the
          // skill catalog) arrives as user-role messages too; it is not chat.
          const duplicate = store.messages().slice(-5).some(m => m.botId === botRecord.id && m.text === content && m.from === 'user')
          if (!duplicate) {
            store.logMessage({ botId: botRecord.id, from: 'user', text: content, status: 'delivered' })
          }
        }
        noteActivity(sessionId, botRecord, '')
        return
      }
      if (event.type === 'turn/start') {
        noteActivity(sessionId, botRecord, '')
        live.set(sessionId, { ...(live.get(sessionId) ?? {}), botId: botRecord.id, status: 'working', since: now() })
        return
      }
      if (event.type === 'assistant/message') {
        const content = event.data?.message?.content ?? []
        const text = textOf(content)
        const calls = Array.isArray(content) ? content.filter(block => block && block.type === 'tool-call') : []
        if (calls.length > 0) {
          const call = calls[calls.length - 1]
          noteActivity(sessionId, botRecord, `Running ${String(call.name ?? call.toolName ?? 'a tool')}`)
        } else if (text !== '') {
          noteActivity(sessionId, botRecord, 'Thinking')
        }
        const usage = event.data?.message?.usage ?? event.data?.usage
        if (usage) {
          store.addUsage({
            botId: botRecord.id,
            taskId: task?.id ?? '',
            provider: event.data?.message?.provider ?? '',
            model: event.data?.message?.model ?? '',
            input: Number(usage.inputTokens ?? 0) + Number(usage.cacheReadTokens ?? 0) + Number(usage.cacheWriteTokens ?? 0),
            output: Number(usage.outputTokens ?? 0),
          })
        } else if (text !== '') {
          store.addUsage({
            botId: botRecord.id,
            taskId: task?.id ?? '',
            input: 0,
            output: Math.ceil(text.length / 4),
            estimated: true,
          })
        }
        if (text === '') return
        if (task) {
          // A late answer from a task that already ended is not progress.
          if (task.status === 'working' || task.status === 'queued') {
            taskLast.set(sessionId, text)
            store.addReport(task.id, { text, status: 'progress' })
          }
          return
        }
        const turn = live.get(sessionId)
        store.logMessage({
          botId: botRecord.id,
          from: 'bot',
          senderBotId: botRecord.id,
          text,
          status: 'sent',
          threadId: turn?.threadId ?? null,
        })
        return
      }
      if (event.type === 'turn/end') {
        const reason = event.data?.reason
        const failed = reason && typeof reason === 'object' && reason.kind && reason.kind !== 'completed'
        if (task) {
          const draft = taskLast.get(sessionId) ?? ''
          if (failed) {
            finishTask(task, 'failed', draft, excerpt(reason?.message ?? reason?.kind ?? 'the turn failed', 500))
          } else if (task.status === 'working' || task.status === 'queued') {
            finishTask(task, 'done', draft)
          }
        }
        const turn = live.get(sessionId)
        if (turn && !task) {
          // Keep the status for a moment so the panel sees the turn end.
          live.set(sessionId, { ...turn, status: 'idle', activity: '', at: now() })
        } else if (task) {
          live.delete(sessionId)
        }
        if (task) void pump()
        return
      }
    } catch (error) {
      logger.warn?.(`dsh-nx-bot: session event: ${error?.message ?? error}`)
    }
  }

  /** The live state the panel polls, pruned of stale turns. */
  function liveState() {
    const out = {}
    const at = now()
    for (const [sessionId, turn] of live) {
      if (turn.status === 'working' && at - (turn.since ?? at) > LIVE_STALE_MS) continue
      if (turn.status === 'idle' && at - (turn.at ?? turn.since ?? at) > 120_000) {
        live.delete(sessionId)
        continue
      }
      out[sessionId] = { ...turn }
    }
    return out
  }

  /** Models the client offers, grouped by provider, cached for five minutes. */
  let modelCache = null
  let modelCachedAt = 0
  async function modelCatalog() {
    if (modelCache && now() - modelCachedAt < 5 * 60_000) return modelCache
    try {
      const catalog = await Promise.race([
        sessionController()?.modelCatalog?.(),
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('the model catalog did not answer in 10s')), 10_000)
          timer.unref?.()
        }),
      ])
      if (catalog && Array.isArray(catalog.groups)) {
        modelCache = catalog
        modelCachedAt = now()
        return catalog
      }
    } catch (error) {
      logger.warn?.(`dsh-nx-bot: model catalog: ${error?.message ?? error}`)
    }
    return modelCache ?? { default: null, groups: [], failures: [] }
  }

  /** Start the periodic schedule check. */
  function start() {
    const timer = setInterval(() => {
      try {
        tick()
      } catch (error) {
        logger.warn?.(`dsh-nx-bot: schedule tick: ${error?.message ?? error}`)
      }
    }, 30_000)
    timer.unref?.()
    timers.push(timer)
  }

  function dispose() {
    disposed = true
    for (const timer of timers) clearInterval(timer)
    timers.length = 0
    offChange()
    for (const sessionId of [...installed.keys()]) uninstall(sessionId)
    store.flush()
  }

  return {
    // lifecycle
    start,
    dispose,
    onAgentCreated,
    onAgentDisposed,
    onSessionEvent,
    // reads
    state: () => ({ ...store.summary(), live: liveState() }),
    liveState,
    modelCatalog,
    botOfSession,
    // writes
    sendMessage,
    startCard,
    stopTask,
    retryTask,
    messageTask,
    hireTeam,
    pump,
    tick,
    ensureHome,
    // helpers exported for tests
    route,
    isScheduleDue,
  }
}
