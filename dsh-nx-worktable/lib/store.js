/**
 * Durable state for the Worktable bundle.
 *
 * The shape follows DSH Desktop's workbench state: a workbench is a business
 * app registered at runtime by a plugin, so this document never stores the
 * workbench itself. It stores only what the user decided about the registered
 * ones, plus the per-workbench facts the frame cannot derive:
 *
 *   added            workbench ids the user added to their sidebar
 *   pinned           the added subset pinned to the top
 *   favorites        the added subset marked as favorites
 *   active           the workbench whose business panel is in front
 *   sessionBindings  session id -> workbench id, immutable once written
 *   recentSessions   workbench id -> the session it last opened
 *   notes            workbench id -> free text the workbench keeps
 *   hiddenWorkspaces workbench id -> workspaces hidden inside that workbench
 *
 * Two rules matter more than the fields:
 *
 * 1. **Ownership never moves.** A session that belongs to a workbench keeps
 *    that owner. Rebinding, or silently adopting an ordinary session into a
 *    workbench, is refused rather than written.
 * 2. **Removing a workbench preserves what the user would otherwise lose.**
 *    Notes, workspace visibility and the session bindings stay, so re-adding
 *    the same workbench restores its place.
 *
 * Writes are debounced and atomic (write-then-rename). A document that cannot
 * be read is quarantined instead of being overwritten.
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

/** Persisted schema version; the same generation the reference workbench state uses. */
export const STATE_VERSION = 1

/** Largest document accepted, in bytes. */
export const MAX_STATE_BYTES = 1024 * 1024

const IDENTITY = /^[a-zA-Z0-9][a-zA-Z0-9._:@/-]{0,199}$/
const MAX_NOTE = 200_000
const RESERVED = new Set(['__proto__', 'prototype', 'constructor'])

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

const fail = (code, message, status = 400) => { throw new WorktableError(code, message, status) }

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/**
 * Read one identity string.
 * @param {unknown} value - candidate.
 * @param {string} field - field name for the error message.
 * @returns {string} the identity.
 */
function readId(value, field) {
  if (typeof value !== 'string' || !IDENTITY.test(value) || RESERVED.has(value)) {
    fail('invalid-field', `${field} is not a valid identity`)
  }
  return value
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

/** A document with nothing added yet. */
export function emptyState() {
  return {
    version: STATE_VERSION,
    added: [],
    pinned: [],
    favorites: [],
    active: null,
    sessionBindings: {},
    recentSessions: {},
    notes: {},
    hiddenWorkspaces: {},
  }
}

const uniqueIds = value => Array.isArray(value)
  && value.every(id => typeof id === 'string' && IDENTITY.test(id) && !RESERVED.has(id))
  && new Set(value).size === value.length

/**
 * Validate one document, optionally against the document it replaces.
 *
 * The `previous` rules are the reference workbench's invariants: an existing
 * session ownership cannot change or disappear, a new binding requires the
 * workbench to be added, and removing a workbench must keep its notes and
 * workspace visibility.
 *
 * @param {unknown} value - candidate document.
 * @param {object} [previous] - the document being replaced.
 * @returns {object} a detached copy.
 */
export function validateState(value, previous) {
  if (!isObject(value) || value.version !== STATE_VERSION) fail('invalid-state', 'Unsupported worktable state version.')
  const allowed = new Set(Object.keys(emptyState()))
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) fail('invalid-state', 'Unknown worktable state field.')
  }
  for (const key of ['added', 'pinned', 'favorites']) {
    if (!uniqueIds(value[key])) fail('invalid-state', `Invalid ${key} workbench identities.`)
  }
  if (value.pinned.some(id => !value.added.includes(id))) fail('invalid-state', 'Pinned workbenches must be added.')
  if (value.favorites.some(id => !value.added.includes(id))) fail('invalid-state', 'Favorite workbenches must be added.')
  if (value.active !== null && (typeof value.active !== 'string' || !value.added.includes(value.active))) {
    fail('invalid-state', 'The active workbench must be added.')
  }
  if (!isObject(value.sessionBindings)
    || !Object.entries(value.sessionBindings).every(([session, owner]) => IDENTITY.test(session) && typeof owner === 'string' && IDENTITY.test(owner))) {
    fail('invalid-state', 'Invalid sessionBindings.')
  }
  if (!isObject(value.recentSessions)
    || !Object.entries(value.recentSessions).every(([owner, session]) => IDENTITY.test(owner) && typeof session === 'string' && IDENTITY.test(session))) {
    fail('invalid-state', 'Invalid recentSessions.')
  }
  if (!isObject(value.notes)
    || !Object.entries(value.notes).every(([owner, note]) => IDENTITY.test(owner) && typeof note === 'string' && note.length <= MAX_NOTE)) {
    fail('invalid-state', 'Invalid notes.')
  }
  if (!isObject(value.hiddenWorkspaces)
    || !Object.entries(value.hiddenWorkspaces).every(([owner, list]) => IDENTITY.test(owner) && uniqueIds(list))) {
    fail('invalid-state', 'Invalid hiddenWorkspaces.')
  }
  for (const [owner, session] of Object.entries(value.recentSessions)) {
    if (value.sessionBindings[session] !== owner) fail('invalid-state', 'A recent session must belong to its workbench.')
  }

  if (previous !== undefined) {
    for (const [session, owner] of Object.entries(previous.sessionBindings)) {
      if (value.sessionBindings[session] !== owner) {
        fail('ownership-immutable', `session ${session} already belongs to ${owner}`, 409)
      }
    }
    for (const [session, owner] of Object.entries(value.sessionBindings)) {
      if (!Object.hasOwn(previous.sessionBindings, session) && !value.added.includes(owner)) {
        fail('invalid-state', 'A new session binding requires an added workbench.')
      }
    }
    for (const owner of Object.keys(previous.notes)) {
      if (!Object.hasOwn(value.notes, owner)) fail('invalid-state', 'Removing a workbench must preserve its notes.')
    }
    for (const owner of Object.keys(previous.hiddenWorkspaces)) {
      if (!Object.hasOwn(value.hiddenWorkspaces, owner)) fail('invalid-state', 'Removing a workbench must preserve its workspace visibility.')
    }
  }

  if (Buffer.byteLength(JSON.stringify(value)) > MAX_STATE_BYTES - 100) fail('invalid-state', 'Worktable state is too large.')
  return structuredClone(value)
}

/** One state document with debounced atomic persistence. */
export class WorktableStore {
  /**
   * @param {string} file - absolute state file.
   * @param {object} state - validated mutable state.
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
   * Load the store, quarantining a document that cannot be read.
   * @param {{ dataDir?: string, onError?: (message: string) => void, delayMs?: number }} [options] - row config.
   * @returns {Promise<WorktableStore>} the ready store.
   */
  static async open(options = {}) {
    const file = stateFileFor(options.dataDir)
    let state = emptyState()
    try {
      const raw = await readFile(file, 'utf8')
      if (Buffer.byteLength(raw) > MAX_STATE_BYTES) throw new Error('the file exceeds the size limit')
      state = validateState(JSON.parse(raw))
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        // Keep the original bytes for inspection; never overwrite them on the
        // next write, which would destroy the only copy of the user's data.
        try {
          await rename(file, `${file}.corrupt-${String(Date.now())}`)
        } catch {}
        const detail = error instanceof Error ? error.message : String(error)
        options.onError?.(`nx-worktable: could not read ${file}: ${detail}`)
      }
    }
    return new WorktableStore(file, state, options)
  }

  /** A detached JSON snapshot for the API. */
  snapshot() {
    return structuredClone(this.state)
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

  /**
   * Apply one change under the reference validation rules: the next document is
   * checked against the current one, so an invariant cannot be bypassed by a
   * code path that forgets it.
   * @param {(draft: object) => void} change - mutates the draft.
   * @returns {object} the new snapshot.
   */
  commit(change) {
    const draft = structuredClone(this.state)
    change(draft)
    this.state = validateState(draft, this.state)
    this.scheduleWrite()
    return this.snapshot()
  }

  /** Require one workbench to be added before acting on it. */
  requireAdded(id) {
    if (!this.state.added.includes(id)) fail('not-added', `workbench ${id} is not added`, 404)
  }

  /** Add a registered workbench and make it the active one. */
  addWorkbench(id, input = {}) {
    const workbenchId = readId(id, 'workbenchId')
    return this.commit(draft => {
      if (!draft.added.includes(workbenchId)) draft.added.push(workbenchId)
      if (input.pinned === true && !draft.pinned.includes(workbenchId)) draft.pinned.push(workbenchId)
      if (input.favorite === true && !draft.favorites.includes(workbenchId)) draft.favorites.push(workbenchId)
      draft.active = workbenchId
    })
  }

  /**
   * Remove a workbench from the sidebar. Its notes, hidden workspaces and
   * session bindings stay, so adding it again restores them.
   */
  removeWorkbench(id) {
    const workbenchId = readId(id, 'workbenchId')
    return this.commit(draft => {
      draft.added = draft.added.filter(entry => entry !== workbenchId)
      draft.pinned = draft.pinned.filter(entry => entry !== workbenchId)
      draft.favorites = draft.favorites.filter(entry => entry !== workbenchId)
      if (draft.active === workbenchId) draft.active = draft.added.at(-1) ?? null
      // recentSessions entries must keep pointing at a binding, so drop only
      // the pointer, never the ownership.
      delete draft.recentSessions[workbenchId]
    })
  }

  /** Pin or unpin an added workbench. */
  setPinned(id, pinned) {
    const workbenchId = readId(id, 'workbenchId')
    return this.commit(draft => {
      if (!draft.added.includes(workbenchId)) fail('not-added', `workbench ${workbenchId} is not added`, 404)
      draft.pinned = pinned === true
        ? [...draft.pinned.filter(entry => entry !== workbenchId), workbenchId]
        : draft.pinned.filter(entry => entry !== workbenchId)
    })
  }

  /** Mark an added workbench as a favorite. */
  setFavorite(id, favorite) {
    const workbenchId = readId(id, 'workbenchId')
    return this.commit(draft => {
      if (!draft.added.includes(workbenchId)) fail('not-added', `workbench ${workbenchId} is not added`, 404)
      draft.favorites = favorite === true
        ? [...draft.favorites.filter(entry => entry !== workbenchId), workbenchId]
        : draft.favorites.filter(entry => entry !== workbenchId)
    })
  }

  /** Make an added workbench the one in front. */
  activate(id) {
    const workbenchId = id === null ? null : readId(id, 'workbenchId')
    return this.commit(draft => {
      if (workbenchId !== null && !draft.added.includes(workbenchId)) {
        fail('not-added', `workbench ${workbenchId} is not added`, 404)
      }
      draft.active = workbenchId
    })
  }

  /**
   * Claim a session for a workbench. This is a one-time claim: a session that
   * already belongs to a workbench keeps that owner, and the caller is told so
   * rather than having the binding moved.
   */
  bindSession(sessionId, workbenchId) {
    const session = readId(sessionId, 'sessionId')
    const owner = readId(workbenchId, 'workbenchId')
    return this.commit(draft => {
      // Ownership is answered first: a claim on an already-owned conversation
      // must say so, whatever state the requested workbench is in.
      const existing = draft.sessionBindings[session]
      if (existing !== undefined && existing !== owner) {
        fail('ownership-immutable', `session ${session} already belongs to ${existing}`, 409)
      }
      if (!draft.added.includes(owner)) fail('not-added', `workbench ${owner} is not added`, 404)
      draft.sessionBindings[session] = owner
      draft.recentSessions[owner] = session
    })
  }

  /** Record which session a workbench last opened; it must already belong to it. */
  setRecentSession(workbenchId, sessionId) {
    const owner = readId(workbenchId, 'workbenchId')
    const session = readId(sessionId, 'sessionId')
    return this.commit(draft => {
      if (draft.sessionBindings[session] !== owner) {
        fail('not-owner', `session ${session} does not belong to ${owner}`, 409)
      }
      draft.recentSessions[owner] = session
    })
  }

  /** Replace a workbench's note. Notes survive removal. */
  setNote(workbenchId, text) {
    const owner = readId(workbenchId, 'workbenchId')
    if (typeof text !== 'string') fail('invalid-field', 'note must be a string')
    if (text.length > MAX_NOTE) fail('invalid-field', 'note is too long')
    return this.commit(draft => {
      draft.notes[owner] = text
    })
  }

  /** Hide or show one workspace inside a workbench. */
  setWorkspaceHidden(workbenchId, workspaceId, hidden) {
    const owner = readId(workbenchId, 'workbenchId')
    const workspace = readId(workspaceId, 'workspaceId')
    return this.commit(draft => {
      const list = draft.hiddenWorkspaces[owner] ?? []
      draft.hiddenWorkspaces[owner] = hidden === true
        ? [...list.filter(entry => entry !== workspace), workspace]
        : list.filter(entry => entry !== workspace)
    })
  }
}
