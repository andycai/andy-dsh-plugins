/**
 * Durable state for the Worktable bundle.
 *
 * The state is a small JSON document: worktables, their projects, the
 * conversations bound to each worktable, and the recent activity feed. It
 * lives under `$DSH_HOME/data/nx-worktable/state.json` unless the bundle row
 * sets `dataDir`. Writes are debounced and atomic (write-then-rename), so a
 * crash leaves either the previous document or the next one, never half of
 * each.
 *
 * The store is the only writer. The API layer validates HTTP input and calls
 * these methods; every method returns an immutable snapshot the API can send.
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import path from 'node:path'

/** Persisted schema version. Bump when a field's meaning changes. */
export const STATE_VERSION = 1

/** Icons a worktable may choose; the client renders the matching glyph. */
export const WORKTABLE_ICONS = Object.freeze(['grid', 'layers', 'folder', 'spark', 'book', 'compass'])

/** Number of accent slots; the client maps each to a theme token. */
export const WORKTABLE_COLORS = 6

/** Project lifecycle states. */
export const PROJECT_STATUSES = Object.freeze(['active', 'paused', 'done'])

const LIMITS = Object.freeze({ worktables: 50, projects: 300, sessions: 2000, activities: 300 })
const TITLE_MAX = 60
const DESCRIPTION_MAX = 280
const PROJECT_NAME_MAX = 80
const PROJECT_NOTE_MAX = 500
const SESSION_TITLE_MAX = 120
const SESSION_ID_MAX = 200

const SESSION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,199}$/

/** A rejected store operation with a stable code and HTTP status. */
export class WorktableError extends Error {
  /**
   * @param {string} code - stable machine-readable code.
   * @param {string} message - operator-facing message.
   * @param {number} [status] - HTTP status the API should use.
   */
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'WorktableError'
    this.code = code
    this.status = status
  }
}

function fail(code, message, status = 400) {
  throw new WorktableError(code, message, status)
}

function homeDirectory() {
  const configured = process.env.DSH_HOME?.trim()
  return configured === undefined || configured === '' ? path.join(homedir(), '.dsh') : configured
}

/**
 * Resolve the state file for a bundle row.
 * @param {string | undefined} dataDir - configured directory, when supplied.
 * @returns {string} absolute state file path.
 */
export function stateFileFor(dataDir) {
  const base = typeof dataDir === 'string' && dataDir.trim() !== ''
    ? dataDir.trim()
    : path.join(homeDirectory(), 'data', 'nx-worktable')
  return path.join(base, 'state.json')
}

/** Read a user-supplied string with a length bound. */
function readText(value, field, max, { required = false, fallback = '' } = {}) {
  if (value === undefined || value === null) {
    if (required) fail('invalid-field', `${field} is required`)
    return fallback
  }
  if (typeof value !== 'string') fail('invalid-field', `${field} must be a string`)
  const trimmed = value.trim()
  if (required && trimmed === '') fail('invalid-field', `${field} is required`)
  if (trimmed.length > max) fail('invalid-field', `${field} must be at most ${String(max)} characters`)
  return trimmed
}

/** Read one enum member. */
function readEnum(value, field, allowed, fallback) {
  if (value === undefined || value === null) return fallback
  if (typeof value !== 'string' || !allowed.includes(value)) {
    fail('invalid-field', `${field} must be one of ${allowed.join(', ')}`)
  }
  return value
}

/** Read a boolean with a default. */
function readBoolean(value, fallback) {
  return typeof value === 'boolean' ? value : fallback
}

/** Read an object input; undefined becomes an empty patch. */
function readObject(value) {
  if (value === undefined || value === null) return {}
  if (typeof value !== 'object' || Array.isArray(value)) fail('invalid-field', 'request body must be an object')
  return value
}

/** Read a session id the store will accept. */
function readSessionId(value) {
  if (typeof value !== 'string' || !SESSION_ID_PATTERN.test(value)) fail('invalid-field', 'sessionId is invalid')
  return value
}

/** Allocate an id that is not already taken. */
function newId(prefix, taken) {
  let id
  do {
    id = `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 10)}`
  } while (taken.has(id))
  return id
}

/** An empty document with no seeded content. */
export function emptyState(now = Date.now()) {
  return {
    version: STATE_VERSION,
    meta: { createdAt: now, updatedAt: now },
    settings: { selectedWorktableId: null },
    worktables: [],
    projects: [],
    sessions: [],
    activities: [],
  }
}

const asText = (value, max, fallback = '') => (typeof value === 'string' ? value.trim().slice(0, max) : fallback)
const asTime = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)

/**
 * Coerce a loaded document into the current shape. Unknown or broken rows are
 * dropped rather than failing the whole profile; the original file is never
 * overwritten until the next successful mutation.
 */
export function normalizeState(raw, now = Date.now()) {
  const state = emptyState(now)
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return state

  state.meta.createdAt = asTime(raw.meta?.createdAt, now)
  state.meta.updatedAt = asTime(raw.meta?.updatedAt, now)

  const worktables = []
  const seenWorktables = new Set()
  for (const item of Array.isArray(raw.worktables) ? raw.worktables : []) {
    if (item === null || typeof item !== 'object' || typeof item.id !== 'string' || seenWorktables.has(item.id)) continue
    const title = asText(item.title, TITLE_MAX)
    if (title === '') continue
    seenWorktables.add(item.id)
    worktables.push({
      id: item.id,
      title,
      description: asText(item.description, DESCRIPTION_MAX),
      icon: WORKTABLE_ICONS.includes(item.icon) ? item.icon : 'grid',
      color: Number.isInteger(item.color) && item.color >= 0 && item.color < WORKTABLE_COLORS ? item.color : 0,
      pinned: item.pinned === true,
      createdAt: asTime(item.createdAt, now),
      updatedAt: asTime(item.updatedAt, now),
    })
    if (worktables.length >= LIMITS.worktables) break
  }

  const projects = []
  const seenProjects = new Set()
  for (const item of Array.isArray(raw.projects) ? raw.projects : []) {
    if (item === null || typeof item !== 'object' || typeof item.id !== 'string' || seenProjects.has(item.id)) continue
    if (!seenWorktables.has(item.worktableId)) continue
    const name = asText(item.name, PROJECT_NAME_MAX)
    if (name === '') continue
    seenProjects.add(item.id)
    projects.push({
      id: item.id,
      worktableId: item.worktableId,
      name,
      note: asText(item.note, PROJECT_NOTE_MAX),
      status: PROJECT_STATUSES.includes(item.status) ? item.status : 'active',
      createdAt: asTime(item.createdAt, now),
      updatedAt: asTime(item.updatedAt, now),
    })
    if (projects.length >= LIMITS.projects) break
  }

  const sessions = []
  const seenSessions = new Set()
  for (const item of Array.isArray(raw.sessions) ? raw.sessions : []) {
    if (item === null || typeof item !== 'object' || typeof item.sessionId !== 'string') continue
    if (!SESSION_ID_PATTERN.test(item.sessionId) || seenSessions.has(item.sessionId)) continue
    if (!seenWorktables.has(item.worktableId)) continue
    seenSessions.add(item.sessionId)
    sessions.push({
      sessionId: item.sessionId,
      worktableId: item.worktableId,
      title: asText(item.title, SESSION_TITLE_MAX),
      workspaceId: asText(item.workspaceId, SESSION_ID_MAX),
      boundAt: asTime(item.boundAt, now),
      lastOpenedAt: asTime(item.lastOpenedAt, asTime(item.boundAt, now)),
    })
    if (sessions.length >= LIMITS.sessions) break
  }

  const activities = []
  for (const item of Array.isArray(raw.activities) ? raw.activities : []) {
    if (item === null || typeof item !== 'object') continue
    if (typeof item.kind !== 'string' || item.kind.length === 0) continue
    if (!seenWorktables.has(item.worktableId)) continue
    activities.push({
      id: typeof item.id === 'string' ? item.id : newId('act', new Set(activities.map(activity => activity.id))),
      worktableId: item.worktableId,
      kind: item.kind.slice(0, 40),
      params: item.params !== null && typeof item.params === 'object' && !Array.isArray(item.params) ? item.params : {},
      at: asTime(item.at, now),
    })
    if (activities.length >= LIMITS.activities) break
  }

  state.worktables = worktables
  state.projects = projects
  state.sessions = sessions
  state.activities = activities
  const selected = raw.settings?.selectedWorktableId
  state.settings.selectedWorktableId = typeof selected === 'string' && seenWorktables.has(selected) ? selected : null
  state.version = STATE_VERSION
  return state
}

/** Append one activity row, keeping the newest entries and the cap. */
function recordActivity(state, worktableId, kind, params, at) {
  state.activities.unshift({
    id: newId('act', new Set(state.activities.map(activity => activity.id))),
    worktableId,
    kind,
    params,
    at,
  })
  if (state.activities.length > LIMITS.activities) state.activities.length = LIMITS.activities
}

/** One state document with debounced atomic persistence. */
export class WorktableStore {
  /**
   * @param {string} file - absolute state file.
   * @param {object} state - normalized mutable state.
   * @param {{ onError?: (message: string) => void, delayMs?: number }} [options] - persistence knobs.
   */
  constructor(file, state, options = {}) {
    this.file = file
    this.state = state
    this.onError = options.onError
    this.delayMs = options.delayMs ?? 150
    this.timer = null
    this.dirty = false
    this.closed = false
    this.writes = Promise.resolve()
  }

  /**
   * Load the store, tolerating a missing or unreadable document.
   * @param {{ dataDir?: string, onError?: (message: string) => void, delayMs?: number }} [options] - row config.
   * @returns {Promise<WorktableStore>} the ready store.
   */
  static async open(options = {}) {
    const file = stateFileFor(options.dataDir)
    const now = Date.now()
    let state = emptyState(now)
    let raw = null
    try {
      raw = JSON.parse(await readFile(file, 'utf8'))
      state = normalizeState(raw, now)
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        // Preserve a broken document for inspection instead of silently
        // replacing it on the next write.
        try {
          await rename(file, `${file}.corrupt-${String(now)}`)
        } catch {}
        options.onError?.(`nx-worktable: could not read ${file}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return new WorktableStore(file, state, options)
  }

  /** An immutable JSON snapshot for the API. */
  snapshot() {
    return JSON.parse(JSON.stringify(this.state))
  }

  /** Mark the document dirty and schedule one coalesced write. */
  scheduleWrite() {
    if (this.closed) return
    this.dirty = true
    if (this.timer !== null) return
    this.timer = setTimeout(() => {
      this.timer = null
      void this.flush()
    }, this.delayMs)
  }

  /** Persist immediately; concurrent calls are serialized. */
  flush() {
    this.writes = this.writes.then(async () => {
      if (!this.dirty || this.closed) return
      this.dirty = false
      const payload = JSON.stringify(this.state)
      const temporary = `${this.file}.tmp-${String(process.pid)}`
      try {
        await mkdir(path.dirname(this.file), { recursive: true })
        await writeFile(temporary, payload, 'utf8')
        await rename(temporary, this.file)
      } catch (error) {
        this.dirty = true
        this.onError?.(`nx-worktable: could not write ${this.file}: ${error instanceof Error ? error.message : String(error)}`)
      }
    })
    return this.writes
  }

  /** Stop the timer, flush the last change, and refuse later writes. */
  async close() {
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    await this.flush()
    this.closed = true
  }

  /** Run one mutation, stamp the document, and schedule persistence. */
  mutate(operation) {
    const result = operation(this.state, Date.now())
    this.state.meta.updatedAt = Date.now()
    this.scheduleWrite()
    return result
  }

  /** Resolve one worktable or fail with 404. */
  worktable(id) {
    const found = this.state.worktables.find(item => item.id === id)
    if (found === undefined) fail('not-found', 'worktable not found', 404)
    return found
  }

  /** Create a worktable and return the new snapshot. */
  createWorktable(input) {
    const body = readObject(input)
    return this.mutate((state, now) => {
      if (state.worktables.length >= LIMITS.worktables) fail('limit-reached', 'too many worktables', 409)
      const title = readText(body.title, 'title', TITLE_MAX, { required: true })
      const worktable = {
        id: newId('wt', new Set(state.worktables.map(item => item.id))),
        title,
        description: readText(body.description, 'description', DESCRIPTION_MAX),
        icon: readEnum(body.icon, 'icon', WORKTABLE_ICONS, 'grid'),
        color: Number.isInteger(body.color) && body.color >= 0 && body.color < WORKTABLE_COLORS ? body.color : 0,
        pinned: readBoolean(body.pinned, false),
        createdAt: now,
        updatedAt: now,
      }
      state.worktables.push(worktable)
      state.settings.selectedWorktableId = worktable.id
      recordActivity(state, worktable.id, 'worktable-created', { title }, now)
      return this.snapshot()
    })
  }

  /** Update the editable fields of one worktable. */
  updateWorktable(id, input) {
    const body = readObject(input)
    return this.mutate((state, now) => {
      const worktable = this.worktable(id)
      const before = worktable.title
      if (body.title !== undefined) worktable.title = readText(body.title, 'title', TITLE_MAX, { required: true })
      if (body.description !== undefined) worktable.description = readText(body.description, 'description', DESCRIPTION_MAX)
      if (body.icon !== undefined) worktable.icon = readEnum(body.icon, 'icon', WORKTABLE_ICONS, worktable.icon)
      if (body.color !== undefined && Number.isInteger(body.color) && body.color >= 0 && body.color < WORKTABLE_COLORS) worktable.color = body.color
      if (body.pinned !== undefined) worktable.pinned = readBoolean(body.pinned, worktable.pinned)
      worktable.updatedAt = now
      if (worktable.title !== before) {
        recordActivity(state, worktable.id, 'worktable-renamed', { from: before, to: worktable.title }, now)
      }
      return this.snapshot()
    })
  }

  /** Delete a worktable, its projects and its activity, keeping conversations. */
  deleteWorktable(id) {
    return this.mutate((state) => {
      this.worktable(id)
      state.worktables = state.worktables.filter(item => item.id !== id)
      state.projects = state.projects.filter(item => item.worktableId !== id)
      state.sessions = state.sessions.filter(item => item.worktableId !== id)
      state.activities = state.activities.filter(item => item.worktableId !== id)
      if (state.settings.selectedWorktableId === id) {
        state.settings.selectedWorktableId = state.worktables[0]?.id ?? null
      }
      return this.snapshot()
    })
  }

  /** Remember which worktable the page should reopen. */
  selectWorktable(id) {
    return this.mutate((state) => {
      if (id === null || id === undefined) {
        state.settings.selectedWorktableId = null
      } else {
        state.settings.selectedWorktableId = this.worktable(String(id)).id
      }
      return this.snapshot()
    })
  }

  /** Add a project to one worktable. */
  createProject(worktableId, input) {
    const body = readObject(input)
    return this.mutate((state, now) => {
      this.worktable(worktableId)
      if (state.projects.length >= LIMITS.projects) fail('limit-reached', 'too many projects', 409)
      const project = {
        id: newId('prj', new Set(state.projects.map(item => item.id))),
        worktableId,
        name: readText(body.name, 'name', PROJECT_NAME_MAX, { required: true }),
        note: readText(body.note, 'note', PROJECT_NOTE_MAX),
        status: readEnum(body.status, 'status', PROJECT_STATUSES, 'active'),
        createdAt: now,
        updatedAt: now,
      }
      state.projects.push(project)
      recordActivity(state, worktableId, 'project-added', { name: project.name }, now)
      return this.snapshot()
    })
  }

  /** Edit one project; a status change is recorded as its own activity. */
  updateProject(id, input) {
    const body = readObject(input)
    return this.mutate((state, now) => {
      const project = state.projects.find(item => item.id === id)
      if (project === undefined) fail('not-found', 'project not found', 404)
      const beforeName = project.name
      const beforeStatus = project.status
      if (body.name !== undefined) project.name = readText(body.name, 'name', PROJECT_NAME_MAX, { required: true })
      if (body.note !== undefined) project.note = readText(body.note, 'note', PROJECT_NOTE_MAX)
      if (body.status !== undefined) project.status = readEnum(body.status, 'status', PROJECT_STATUSES, project.status)
      project.updatedAt = now
      if (project.name !== beforeName) {
        recordActivity(state, project.worktableId, 'project-renamed', { from: beforeName, to: project.name }, now)
      }
      if (project.status !== beforeStatus) {
        recordActivity(state, project.worktableId, 'project-status', { name: project.name, status: project.status }, now)
      }
      return this.snapshot()
    })
  }

  /** Remove one project. */
  deleteProject(id) {
    return this.mutate((state, now) => {
      const project = state.projects.find(item => item.id === id)
      if (project === undefined) fail('not-found', 'project not found', 404)
      state.projects = state.projects.filter(item => item.id !== id)
      recordActivity(state, project.worktableId, 'project-removed', { name: project.name }, now)
      return this.snapshot()
    })
  }

  /**
   * Bind a conversation to a worktable. Rebinding moves it; the conversation
   * itself is never touched or deleted.
   */
  bindSession(input) {
    const body = readObject(input)
    return this.mutate((state, now) => {
      const sessionId = readSessionId(body.sessionId)
      const worktable = this.worktable(String(body.worktableId ?? ''))
      const title = readText(body.title, 'title', SESSION_TITLE_MAX)
      const workspaceId = readText(body.workspaceId, 'workspaceId', SESSION_ID_MAX)
      const existing = state.sessions.find(item => item.sessionId === sessionId)
      if (existing !== undefined) {
        const previous = state.worktables.find(item => item.id === existing.worktableId)
        if (existing.worktableId === worktable.id) {
          if (title !== '') existing.title = title
          if (workspaceId !== '') existing.workspaceId = workspaceId
          existing.lastOpenedAt = now
          return this.snapshot()
        }
        existing.worktableId = worktable.id
        if (title !== '') existing.title = title
        if (workspaceId !== '') existing.workspaceId = workspaceId
        existing.lastOpenedAt = now
        recordActivity(state, worktable.id, 'session-moved', {
          title: existing.title,
          from: previous?.title ?? '',
        }, now)
        return this.snapshot()
      }
      if (state.sessions.length >= LIMITS.sessions) fail('limit-reached', 'too many bound sessions', 409)
      state.sessions.push({
        sessionId,
        worktableId: worktable.id,
        title,
        workspaceId,
        boundAt: now,
        lastOpenedAt: now,
      })
      recordActivity(state, worktable.id, 'session-bound', { title }, now)
      return this.snapshot()
    })
  }

  /** Remove one binding; the conversation stays. */
  unbindSession(sessionId) {
    return this.mutate((state, now) => {
      const binding = state.sessions.find(item => item.sessionId === sessionId)
      if (binding === undefined) return this.snapshot()
      state.sessions = state.sessions.filter(item => item.sessionId !== sessionId)
      recordActivity(state, binding.worktableId, 'session-unbound', { title: binding.title }, now)
      return this.snapshot()
    })
  }

  /** Note that a bound conversation was opened. */
  touchSession(sessionId) {
    return this.mutate((state, now) => {
      const binding = state.sessions.find(item => item.sessionId === sessionId)
      if (binding === undefined) return this.snapshot()
      binding.lastOpenedAt = now
      return this.snapshot()
    })
  }
}
