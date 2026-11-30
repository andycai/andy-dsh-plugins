/**
 * The bots workbench's own store.
 *
 * Everything the workbench knows lives in one JSON document under the DSH home
 * (default `~/.dsh/data/dsh-nx-bot/state.json`): the roster, the teams, the chat
 * timeline, tasks, board cards, projects, memory notes, schedules, usage and
 * settings. Writes go through one atomic rename, so a crash never leaves half a
 * document behind.
 *
 * Messages are capped: a chat tool is not an archive, and the store is read by
 * every poll. Older messages fall off the front of the log (the task reports
 * they produced stay on the task).
 *
 * @module dsh-nx-bot/lib/store
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { randomUUID } from 'node:crypto'

/** Messages the timeline keeps. */
export const KEEP_MESSAGES = 4000
/** Longest text one message keeps. */
export const MAX_TEXT = 12000
/** Longest persona a bot keeps. */
export const MAX_PERSONA = 20000
/** Schedules one bot may have. */
export const MAX_SCHEDULES = 24

export const HANDLE_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/

export const PALETTE = [
  '#7c5cff', '#2f80ed', '#00a3a3', '#27ae60', '#f2994a',
  '#eb5757', '#d6409f', '#9b51e0', '#56ccf2', '#f2c94c',
]

/**
 * The little animal portraits a bot can wear. The drawing lives in the browser
 * half; this list is the contract (id + tile colour) the Host stores and hands
 * to templates. Unknown ids fall back to the cat.
 */
export const ANIMALS = [
  { id: 'octopus', color: '#e6e1ff' },
  { id: 'cat', color: '#dce9ff' },
  { id: 'fox', color: '#ffe8d6' },
  { id: 'panda', color: '#e8f3ea' },
  { id: 'bunny', color: '#ffe9f0' },
  { id: 'bear', color: '#f7ead9' },
  { id: 'frog', color: '#e6f7e0' },
  { id: 'owl', color: '#f1e6d6' },
  { id: 'penguin', color: '#dff0ff' },
  { id: 'koala', color: '#e9eef5' },
  { id: 'dog', color: '#f8e9d8' },
  { id: 'hamster', color: '#fff1d8' },
  { id: 'chick', color: '#fff4c9' },
  { id: 'pig', color: '#ffe7ef' },
  { id: 'deer', color: '#eaf4e6' },
  { id: 'raccoon', color: '#eef0f4' },
]

/** Every animal id. */
export const ANIMAL_IDS = ANIMALS.map(animal => animal.id)

/** An animal's default tile colour. */
export const ANIMAL_BG = Object.fromEntries(ANIMALS.map(animal => [animal.id, animal.color]))

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = (value, max = MAX_TEXT) => (typeof value === 'string' ? value.slice(0, max) : '')
const oneOf = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback)
const positive = (value, fallback, max = 1_000_000) => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), max) : fallback
}

/** The DSH home directory, matching the Host's own resolution. */
export function dshHome() {
  const configured = process.env.DSH_HOME
  return configured && configured !== '' ? configured : join(homedir(), '.dsh')
}

/** The workbench's data directory. */
export function dataDir() {
  return join(dshHome(), 'data', 'dsh-nx-bot')
}

/** A short sortable unique id. */
export function newId(prefix, now = Date.now()) {
  return `${prefix}-${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

/** A handle from a display name. */
export function slugify(value, fallback = 'bot') {
  const s = String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/g, '')
  return s || fallback
}

const PINYIN_BOUNDS = '阿八嚓哒妸发旮哈丌咔垃妈拏噢妑七呥仨他屲夕丫帀'
const PINYIN_LETTERS = 'ABCDEFGHJKLMNOPQRSTWXYZ'
let pinyinCollator = null

/** The pinyin initial of one Han character, by collation. */
export function pinyinInitial(ch) {
  try {
    pinyinCollator ??= new Intl.Collator('zh-Hans-u-co-pinyin')
  } catch {
    return ''
  }
  let letter = ''
  for (let i = 0; i < PINYIN_BOUNDS.length; i += 1) {
    if (pinyinCollator.compare(ch, PINYIN_BOUNDS[i]) >= 0) letter = PINYIN_LETTERS[i]
    else break
  }
  return letter
}

/** Up to two letters for an avatar. */
export function initialsOf(name) {
  const value = String(name ?? '').trim()
  if (value === '') return '?'
  const chars = [...value]
  if (/[\u4e00-\u9fff]/.test(chars[0])) {
    const han = chars.filter(c => /[\u4e00-\u9fff]/.test(c)).slice(0, 2)
    const letters = han.map(c => pinyinInitial(c)).join('')
    return letters.length === han.length && letters !== '' ? letters : han.join('')
  }
  const words = value.split(/[\s_\-·.]+/).filter(Boolean)
  const first = c => (/[\u4e00-\u9fff]/.test(c) ? pinyinInitial(c) || c : c.toUpperCase())
  if (words.length >= 2) return first([...words[0]][0]) + first([...words[1]][0])
  const w = [...words[0]]
  if (/^[A-Za-z]/.test(w[0])) {
    const caps = w.filter((c, i) => i > 0 && /[A-Z]/.test(c))
    return (w[0] + (caps[0] ?? w[1] ?? '')).toUpperCase()
  }
  return w[0]
}

/** The avatar of a bot: one of the animal portraits, an emoji, or initials. */
export function normalizeAvatar(value, seed = 0) {
  const color = typeof value?.color === 'string' && /^#[0-9a-f]{3,8}$|^(rgb|hsl)a?\(/i.test(value.color.trim())
    ? value.color.trim().slice(0, 40)
    : ''
  const animal = typeof value?.animal === 'string' && ANIMAL_IDS.includes(value.animal) ? value.animal : ''
  if (value?.kind === 'animal' && animal !== '') {
    return { kind: 'animal', animal, color: color || ANIMAL_BG[animal] }
  }
  if (value?.kind === 'emoji' && typeof value.text === 'string' && value.text.trim() !== '') {
    return { kind: 'emoji', text: [...value.text.trim()].slice(0, 2).join(''), color: color || PALETTE[Math.abs(seed) % PALETTE.length] }
  }
  const initials = text(value?.text, 4).trim().toUpperCase()
  if (initials !== '') return { kind: 'initials', text: initials, color: color || PALETTE[Math.abs(seed) % PALETTE.length] }
  // A bot with no avatar starts as the cat, not as anonymous initials.
  return { kind: 'animal', animal: 'cat', color: color || ANIMAL_BG.cat }
}

/** A stored skill: a name the persona can point at, and what it is for. */
export function normalizeSkill(value) {
  const name = text(value?.name, 80).trim()
  if (name === '') return null
  return {
    id: text(value?.id, 40) || newId('skill'),
    name,
    description: text(value?.description, 600).trim(),
    enabled: value?.enabled !== false,
  }
}

/** A stored schedule. */
export function normalizeSchedule(value, bots) {
  const botId = bots.some(b => b.id === value?.botId) ? value.botId : ''
  if (!botId) return null
  const kind = oneOf(value?.kind, ['daily', 'weekly', 'interval', 'once'], 'daily')
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(value?.time ?? '') ? value.time : '09:00'
  const weekdays = Array.isArray(value?.weekdays)
    ? [...new Set(value.weekdays.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))]
    : [1, 2, 3, 4, 5]
  return {
    id: text(value?.id, 40) || newId('sch'),
    botId,
    title: text(value?.title, 120).trim() || 'Routine',
    prompt: text(value?.prompt, 4000).trim(),
    kind,
    time,
    weekdays: weekdays.length ? weekdays : [1, 2, 3, 4, 5],
    everyMinutes: positive(value?.everyMinutes, 60, 60 * 24 * 30),
    at: positive(value?.at, 0, 8.64e15),
    enabled: value?.enabled !== false,
    lastRunAt: positive(value?.lastRunAt, 0, 8.64e15),
    createdAt: positive(value?.createdAt, Date.now(), 8.64e15),
  }
}

function normalizeBot(value, index) {
  const name = text(value?.name, 80).trim()
  if (name === '') return null
  const id = text(value?.id, 60) || newId('bot')
  return {
    id,
    handle: HANDLE_RE.test(value?.handle ?? '') ? value.handle : slugify(name, `bot${index + 1}`),
    name,
    role: text(value?.role, 120).trim(),
    teamId: text(value?.teamId, 60),
    dispatcher: value?.dispatcher === true,
    lead: value?.lead === true,
    avatar: normalizeAvatar(value?.avatar, index),
    persona: text(value?.persona, MAX_PERSONA),
    model: isObject(value?.model) && typeof value.model.provider === 'string' && typeof value.model.model === 'string'
      ? {
          provider: text(value.model.provider, 80),
          model: text(value.model.model, 160),
          ...(typeof value.model.reasoningEffort === 'string' && value.model.reasoningEffort
            ? { reasoningEffort: text(value.model.reasoningEffort, 40) }
            : {}),
        }
      : null,
    skills: Array.isArray(value?.skills) ? value.skills.map(normalizeSkill).filter(Boolean).slice(0, 200) : [],
    abilities: isObject(value?.abilities) ? Object.fromEntries(Object.entries(value.abilities).filter(([, v]) => typeof v === 'boolean')) : {},
    folder: text(value?.folder, 1000),
    sessionId: text(value?.sessionId, 120) || null,
    createdAt: positive(value?.createdAt, Date.now(), 8.64e15),
    updatedAt: positive(value?.updatedAt, Date.now(), 8.64e15),
  }
}

function normalizeTeam(value) {
  const name = text(value?.name, 80).trim()
  if (name === '') return null
  return {
    id: text(value?.id, 60) || newId('team'),
    key: text(value?.key, 40) || slugify(name, 'team'),
    name,
    description: text(value?.description, 800).trim(),
    color: typeof value?.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(value.color) ? value.color : PALETTE[0],
    templateId: text(value?.templateId, 60),
    leadBotId: text(value?.leadBotId, 60),
    createdAt: positive(value?.createdAt, Date.now(), 8.64e15),
  }
}

function normalizeMessage(value) {
  const body = text(value?.text, MAX_TEXT)
  if (body.trim() === '' && value?.kind !== 'image') return null
  return {
    id: text(value?.id, 60) || newId('msg'),
    seq: positive(value?.seq, 0, 8.64e15),
    botId: text(value?.botId, 60),
    threadId: text(value?.threadId, 60) || null,
    replyTo: text(value?.replyTo, 60) || null,
    from: oneOf(value?.from, ['user', 'bot', 'system', 'task'], 'bot'),
    senderBotId: text(value?.senderBotId, 60) || null,
    text: body,
    kind: oneOf(value?.kind, ['text', 'note', 'report', 'handoff', 'system'], 'text'),
    at: positive(value?.at, Date.now(), 8.64e15),
    status: oneOf(value?.status, ['sent', 'queued', 'delivered', 'failed'], 'sent'),
    taskId: text(value?.taskId, 60) || null,
    requestId: text(value?.requestId, 120) || null,
    ...(value?.error ? { error: text(value.error, 500) } : {}),
  }
}

function normalizeTask(value) {
  const title = text(value?.title, 200).trim()
  if (title === '') return null
  return {
    id: text(value?.id, 60) || newId('task'),
    botId: text(value?.botId, 60),
    title,
    text: text(value?.text, MAX_TEXT),
    status: oneOf(value?.status, ['queued', 'working', 'needs-you', 'blocked', 'done', 'failed', 'stopped'], 'queued'),
    createdAt: positive(value?.createdAt, Date.now(), 8.64e15),
    startedAt: positive(value?.startedAt, 0, 8.64e15),
    endedAt: positive(value?.endedAt, 0, 8.64e15),
    sessionId: text(value?.sessionId, 120) || null,
    requester: isObject(value?.requester) ? { kind: oneOf(value.requester.kind, ['user', 'bot', 'schedule', 'card'], 'user'), botId: text(value.requester.botId, 60) } : { kind: 'user', botId: '' },
    projectId: text(value?.projectId, 60),
    cardId: text(value?.cardId, 60),
    reports: Array.isArray(value?.reports)
      ? value.reports.map(r => ({ at: positive(r?.at, Date.now(), 8.64e15), text: text(r?.text, MAX_TEXT), status: text(r?.status, 40) })).slice(-50)
      : [],
    error: text(value?.error, 1000),
  }
}

function normalizeCard(value, index) {
  const title = text(value?.title, 200).trim()
  if (title === '') return null
  return {
    id: text(value?.id, 60) || newId('card'),
    ref: text(value?.ref, 40) || `CARD-${index + 1}`,
    title,
    description: text(value?.description, 8000),
    projectId: text(value?.projectId, 60),
    status: oneOf(value?.status, ['todo', 'doing', 'done'], 'todo'),
    botId: text(value?.botId, 60),
    taskId: text(value?.taskId, 60),
    createdAt: positive(value?.createdAt, Date.now(), 8.64e15),
    updatedAt: positive(value?.updatedAt, Date.now(), 8.64e15),
  }
}

function normalizeProject(value, index) {
  const name = text(value?.name, 80).trim()
  if (name === '') return null
  return {
    id: text(value?.id, 60) || newId('prj'),
    key: text(value?.key, 20).toUpperCase().replace(/[^A-Z0-9]/g, '') || `P${index + 1}`,
    name,
    description: text(value?.description, 4000),
    dir: text(value?.dir, 1000),
    color: typeof value?.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(value.color) ? value.color : PALETTE[(index + 2) % PALETTE.length],
    createdAt: positive(value?.createdAt, Date.now(), 8.64e15),
  }
}

function normalizeNote(value) {
  const body = text(value?.text, 4000).trim()
  if (body === '') return null
  return {
    id: text(value?.id, 60) || newId('note'),
    scope: oneOf(value?.scope, ['bot', 'team', 'project', 'shared'], 'bot'),
    ownerId: text(value?.ownerId, 60),
    text: body,
    kind: oneOf(value?.kind, ['note', 'decision', 'fact'], 'note'),
    at: positive(value?.at, Date.now(), 8.64e15),
  }
}

function normalizeUsage(value) {
  if (!value || typeof value !== 'object') return null
  const at = positive(value.at, Date.now(), 8.64e15)
  const botId = text(value.botId, 60)
  if (!botId) return null
  return {
    at,
    botId,
    taskId: text(value.taskId, 60),
    provider: text(value.provider, 80),
    model: text(value.model, 160),
    input: positive(value.input, 0, 1e12),
    output: positive(value.output, 0, 1e12),
    estimated: value.estimated === true,
  }
}

/** The default state of a fresh workbench. */
export function emptyState() {
  return {
    version: 1,
    seq: 0,
    bots: [],
    teams: [],
    messages: [],
    tasks: [],
    cards: [],
    projects: [],
    memory: [],
    schedules: [],
    usage: [],
    settings: {
      workdir: '',
      maxTasks: 4,
      dispatcherId: '',
      chatMode: 'grouped',
      language: '',
    },
  }
}

/** Normalise a document read from disk (or built by a test). */
export function normalizeState(raw) {
  const base = emptyState()
  if (!isObject(raw)) return base
  const teams = Array.isArray(raw.teams) ? raw.teams.map(normalizeTeam).filter(Boolean) : []
  const bots = Array.isArray(raw.bots) ? raw.bots.map(normalizeBot).filter(Boolean) : []
  const validTeam = id => teams.some(t => t.id === id)
  for (const bot of bots) {
    if (!validTeam(bot.teamId)) bot.teamId = ''
    if (bot.dispatcher) bot.dispatcher = true
  }
  const cards = Array.isArray(raw.cards) ? raw.cards.map(normalizeCard).filter(Boolean) : []
  const projects = Array.isArray(raw.projects) ? raw.projects.map(normalizeProject).filter(Boolean) : []
  const tasks = Array.isArray(raw.tasks) ? raw.tasks.map(normalizeTask).filter(Boolean) : []
  const messages = Array.isArray(raw.messages) ? raw.messages.map(normalizeMessage).filter(Boolean) : []
  messages.sort((a, b) => a.seq - b.seq)
  const schedules = Array.isArray(raw.schedules) ? raw.schedules.map(s => normalizeSchedule(s, bots)).filter(Boolean) : []
  const memory = Array.isArray(raw.memory) ? raw.memory.map(normalizeNote).filter(Boolean) : []
  const usage = Array.isArray(raw.usage) ? raw.usage.map(normalizeUsage).filter(Boolean).slice(-20000) : []
  const settings = isObject(raw.settings) ? {
    workdir: text(raw.settings.workdir, 1000),
    maxTasks: positive(raw.settings.maxTasks, 4, 16),
    dispatcherId: bots.some(b => b.id === raw.settings.dispatcherId) ? raw.settings.dispatcherId : '',
    chatMode: oneOf(raw.settings.chatMode, ['grouped', 'full'], 'grouped'),
    language: text(raw.settings.language, 8),
  } : base.settings
  // A team's lead must be a bot of that team; a bot marks its team's lead exactly.
  for (const team of teams) {
    const lead = bots.find(b => b.id === team.leadBotId && b.teamId === team.id)
    if (!lead) team.leadBotId = ''
  }
  for (const bot of bots) bot.lead = Boolean(bot.teamId && teams.find(t => t.id === bot.teamId)?.leadBotId === bot.id)
  return {
    version: 1,
    seq: positive(raw.seq, messages.reduce((max, m) => Math.max(max, m.seq), 0), 8.64e15),
    bots,
    teams,
    messages: messages.slice(-KEEP_MESSAGES),
    tasks: tasks.slice(-2000),
    cards,
    projects,
    memory: memory.slice(-2000),
    schedules,
    usage,
    settings,
  }
}

/**
 * Open the store. The document is read once, then kept in memory; every
 * mutation marks it dirty and schedules one atomic write.
 * @param {{file?: string, logger?: {warn?: Function}, now?: () => number}} [options]
 */
export function createStore(options = {}) {
  const file = options.file ?? join(dataDir(), 'state.json')
  const logger = options.logger ?? console
  const now = options.now ?? (() => Date.now())
  let state = emptyState()
  let dirty = false
  let timer = null
  let closed = false
  const listeners = new Set()

  try {
    if (existsSync(file)) {
      state = normalizeState(JSON.parse(readFileSync(file, 'utf8')))
    }
  } catch (error) {
    logger.warn?.(`dsh-nx-bot: could not read ${file}: ${error?.message ?? error}; starting empty`)
    state = emptyState()
  }

  function writeNow() {
    if (!dirty || closed) return
    dirty = false
    try {
      mkdirSync(dirname(file), { recursive: true })
      const tmp = `${file}.${process.pid}.tmp`
      writeFileSync(tmp, JSON.stringify(state), 'utf8')
      renameSync(tmp, file)
    } catch (error) {
      logger.warn?.(`dsh-nx-bot: could not save ${file}: ${error?.message ?? error}`)
    }
  }

  function touch() {
    dirty = true
    if (timer === null) {
      timer = setTimeout(() => {
        timer = null
        writeNow()
      }, 60)
      timer.unref?.()
    }
    for (const listener of listeners) {
      try {
        listener()
      } catch {
        // A listener must never break a mutation.
      }
    }
  }

  const nextSeq = () => {
    state.seq += 1
    return state.seq
  }

  const api = {
    /** The file this store writes. */
    file,
    /** The whole document (read by the routes; treat as read-only). */
    read: () => state,
    /** Flush pending writes now. */
    flush: writeNow,
    /** Subscribe to mutations; returns an unsubscribe function. */
    onChange(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    /** Stop writing; used when the plugin unloads. */
    close() {
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      writeNow()
      closed = true
    },
    /** Replace settings (normalised). */
    setSettings(patch) {
      const next = normalizeState({ ...state, settings: { ...state.settings, ...patch } })
      state.settings = next.settings
      touch()
      return state.settings
    },
    // --- bots -------------------------------------------------------------
    bots: () => state.bots,
    bot(id) {
      return state.bots.find(b => b.id === id)
    },
    botByHandle(handle) {
      return state.bots.find(b => b.handle === handle)
    },
    createBot(input) {
      const bot = normalizeBot({ ...input, id: newId('bot'), createdAt: now(), updatedAt: now() }, state.bots.length)
      if (!bot) throw new Error('a bot needs a name')
      let handle = bot.handle
      let n = 2
      while (state.bots.some(b => b.handle === handle)) {
        handle = `${bot.handle.slice(0, 28)}-${n}`
        n += 1
      }
      bot.handle = handle
      state.bots.push(bot)
      touch()
      return bot
    },
    updateBot(id, patch) {
      const bot = api.bot(id)
      if (!bot) throw new Error('no such bot')
      const next = normalizeBot({ ...bot, ...patch, id: bot.id, createdAt: bot.createdAt, updatedAt: now() }, state.bots.indexOf(bot))
      if (!next) throw new Error('a bot needs a name')
      if (next.handle !== bot.handle && state.bots.some(b => b.id !== id && b.handle === next.handle)) throw new Error('that handle is taken')
      Object.assign(bot, next)
      if (bot.dispatcher) for (const other of state.bots) if (other.id !== bot.id) other.dispatcher = false
      if (bot.teamId) {
        const team = state.teams.find(t => t.id === bot.teamId)
        if (team && bot.lead) team.leadBotId = bot.id
        if (team && !bot.lead && team.leadBotId === bot.id) team.leadBotId = ''
      } else {
        bot.lead = false
      }
      for (const team of state.teams) if (team.leadBotId === bot.id && team.id !== bot.teamId) team.leadBotId = ''
      touch()
      return bot
    },
    removeBot(id) {
      const index = state.bots.findIndex(b => b.id === id)
      if (index < 0) return false
      const [bot] = state.bots.splice(index, 1)
      for (const team of state.teams) if (team.leadBotId === bot.id) team.leadBotId = ''
      if (state.settings.dispatcherId === bot.id) state.settings.dispatcherId = ''
      for (const task of state.tasks) {
        if (task.botId === bot.id && (task.status === 'queued' || task.status === 'working')) {
          task.status = 'stopped'
          task.endedAt = now()
        }
      }
      state.schedules = state.schedules.filter(s => s.botId !== bot.id)
      state.memory = state.memory.filter(m => !(m.scope === 'bot' && m.ownerId === bot.id))
      touch()
      return true
    },
    // --- teams ------------------------------------------------------------
    teams: () => state.teams,
    team(id) {
      return state.teams.find(t => t.id === id)
    },
    createTeam(input) {
      const team = normalizeTeam({ ...input, id: newId('team'), createdAt: now() })
      if (!team) throw new Error('a team needs a name')
      if (state.teams.some(t => t.key === team.key)) team.key = `${team.key}-${state.teams.length + 1}`
      state.teams.push(team)
      touch()
      return team
    },
    updateTeam(id, patch) {
      const team = api.team(id)
      if (!team) throw new Error('no such team')
      const next = normalizeTeam({ ...team, ...patch, id: team.id, createdAt: team.createdAt })
      if (!next) throw new Error('a team needs a name')
      Object.assign(team, next)
      if (team.leadBotId && !state.bots.some(b => b.id === team.leadBotId && b.teamId === team.id)) team.leadBotId = ''
      for (const bot of state.bots) if (bot.teamId === team.id) bot.lead = bot.id === team.leadBotId
      touch()
      return team
    },
    removeTeam(id) {
      const index = state.teams.findIndex(t => t.id === id)
      if (index < 0) return false
      state.teams.splice(index, 1)
      for (const bot of state.bots) if (bot.teamId === id) {
        bot.teamId = ''
        bot.lead = false
      }
      state.memory = state.memory.filter(m => !(m.scope === 'team' && m.ownerId === id))
      touch()
      return true
    },
    // --- messages ---------------------------------------------------------
    messages: () => state.messages,
    logMessage(input) {
      const message = normalizeMessage({ ...input, id: input?.id ?? newId('msg'), seq: nextSeq(), at: input?.at ?? now() })
      if (!message) throw new Error('an empty message')
      state.messages.push(message)
      if (state.messages.length > KEEP_MESSAGES) state.messages.splice(0, state.messages.length - KEEP_MESSAGES)
      touch()
      return message
    },
    message(id) {
      return state.messages.find(m => m.id === id)
    },
    patchMessage(id, patch) {
      const message = api.message(id)
      if (!message) return undefined
      Object.assign(message, patch)
      touch()
      return message
    },
    messagesFor(botId, limit = 500) {
      const rows = state.messages.filter(m => m.botId === botId)
      return rows.slice(-limit)
    },
    // --- tasks ------------------------------------------------------------
    tasks: () => state.tasks,
    task(id) {
      return state.tasks.find(t => t.id === id)
    },
    createTask(input) {
      const task = normalizeTask({ ...input, id: input?.id ?? newId('task'), createdAt: now() })
      if (!task) throw new Error('a task needs a title')
      state.tasks.push(task)
      if (state.tasks.length > 2000) state.tasks.splice(0, state.tasks.length - 2000)
      touch()
      return task
    },
    updateTask(id, patch) {
      const task = api.task(id)
      if (!task) throw new Error('no such task')
      const next = normalizeTask({ ...task, ...patch, id: task.id, createdAt: task.createdAt })
      Object.assign(task, next)
      touch()
      return task
    },
    addReport(taskId, report) {
      const task = api.task(taskId)
      if (!task) return undefined
      task.reports.push({ at: now(), text: text(report?.text, MAX_TEXT), status: text(report?.status, 40) })
      if (task.reports.length > 50) task.reports.splice(0, task.reports.length - 50)
      touch()
      return task
    },
    // --- cards ------------------------------------------------------------
    cards: () => state.cards,
    card(id) {
      return state.cards.find(c => c.id === id)
    },
    createCard(input) {
      const providedRef = typeof input?.ref === 'string' && input.ref.trim() !== ''
      const card = normalizeCard({ ...input, id: newId('card'), createdAt: now(), updatedAt: now() }, state.cards.length)
      if (!card) throw new Error('a card needs a title')
      if (!providedRef) {
        const project = state.projects.find(p => p.id === card.projectId)
        const prefix = project?.key ?? 'BOT'
        const n = state.cards.filter(c => c.ref.startsWith(`${prefix}-`)).reduce((max, c) => {
          const n = Number(c.ref.split('-').pop())
          return Number.isFinite(n) ? Math.max(max, n) : max
        }, 0) + 1
        card.ref = `${prefix}-${n}`
      } else if (state.cards.some(c => c.ref === card.ref)) {
        throw new Error('that card reference is taken')
      }
      state.cards.push(card)
      touch()
      return card
    },
    updateCard(id, patch) {
      const card = api.card(id)
      if (!card) throw new Error('no such card')
      const next = normalizeCard({ ...card, ...patch, id: card.id, createdAt: card.createdAt, updatedAt: now() }, state.cards.indexOf(card))
      Object.assign(card, next)
      touch()
      return card
    },
    removeCard(id) {
      const index = state.cards.findIndex(c => c.id === id)
      if (index < 0) return false
      state.cards.splice(index, 1)
      touch()
      return true
    },
    // --- projects ---------------------------------------------------------
    projects: () => state.projects,
    project(id) {
      return state.projects.find(p => p.id === id)
    },
    createProject(input) {
      const project = normalizeProject({ ...input, id: newId('prj'), createdAt: now() }, state.projects.length)
      if (!project) throw new Error('a project needs a name')
      if (state.projects.some(p => p.key === project.key)) project.key = `${project.key}${state.projects.length + 1}`
      state.projects.push(project)
      touch()
      return project
    },
    updateProject(id, patch) {
      const project = api.project(id)
      if (!project) throw new Error('no such project')
      const next = normalizeProject({ ...project, ...patch, id: project.id, createdAt: project.createdAt }, state.projects.indexOf(project))
      Object.assign(project, next)
      touch()
      return project
    },
    removeProject(id) {
      const index = state.projects.findIndex(p => p.id === id)
      if (index < 0) return false
      state.projects.splice(index, 1)
      for (const card of state.cards) if (card.projectId === id) card.projectId = ''
      state.memory = state.memory.filter(m => !(m.scope === 'project' && m.ownerId === id))
      touch()
      return true
    },
    // --- memory -----------------------------------------------------------
    memory: () => state.memory,
    addNote(input) {
      const note = normalizeNote({ ...input, id: newId('note'), at: now() })
      if (!note) throw new Error('a note needs text')
      state.memory.push(note)
      if (state.memory.length > 2000) state.memory.splice(0, state.memory.length - 2000)
      touch()
      return note
    },
    removeNote(id) {
      const index = state.memory.findIndex(m => m.id === id)
      if (index < 0) return false
      state.memory.splice(index, 1)
      touch()
      return true
    },
    // --- schedules --------------------------------------------------------
    schedules: () => state.schedules,
    schedule(id) {
      return state.schedules.find(s => s.id === id)
    },
    createSchedule(input) {
      if (state.schedules.length >= MAX_SCHEDULES * Math.max(1, state.bots.length)) throw new Error('too many schedules')
      const schedule = normalizeSchedule({ ...input, id: newId('sch'), createdAt: now() }, state.bots)
      if (!schedule) throw new Error('a schedule needs a bot')
      state.schedules.push(schedule)
      touch()
      return schedule
    },
    updateSchedule(id, patch) {
      const schedule = api.schedule(id)
      if (!schedule) throw new Error('no such schedule')
      const next = normalizeSchedule({ ...schedule, ...patch, id: schedule.id, createdAt: schedule.createdAt }, state.bots)
      Object.assign(schedule, next)
      touch()
      return schedule
    },
    removeSchedule(id) {
      const index = state.schedules.findIndex(s => s.id === id)
      if (index < 0) return false
      state.schedules.splice(index, 1)
      touch()
      return true
    },
    // --- usage ------------------------------------------------------------
    usage: () => state.usage,
    addUsage(row) {
      const entry = normalizeUsage({ ...row, at: row?.at ?? now() })
      if (!entry) return undefined
      state.usage.push(entry)
      if (state.usage.length > 20000) state.usage.splice(0, state.usage.length - 20000)
      touch()
      return entry
    },
    /** Everything the panel reads on a poll, without the message timeline. */
    summary() {
      return {
        bots: state.bots,
        teams: state.teams,
        tasks: state.tasks,
        cards: state.cards,
        projects: state.projects,
        memory: state.memory,
        schedules: state.schedules,
        settings: state.settings,
        usage: state.usage,
        seq: state.seq,
      }
    },
    /** Bump and read a tiny revision the panel uses to decide whether to re-read messages. */
    bumpMessages() {
      state.seq += 1
      touch()
      return state.seq
    },
  }
  return api
}
