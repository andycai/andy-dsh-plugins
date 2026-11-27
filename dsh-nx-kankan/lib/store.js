/**
 * Durable board document for the Kankan workbench.
 *
 * One JSON file holds every board, its columns and its cards. The document is
 * the workbench's own data — never the frame's — so it lives under this
 * package's own directory and the frame's state file is left alone.
 *
 * Four rules shape this module:
 *
 * 1. **Validate on the way in, not just on the way out.** A browser may be an
 *    older build, a hand-edited file may be malformed, and a second window may
 *    race the first. Every write is rebuilt from the fields this module knows,
 *    so an unexpected key never reaches disk.
 * 2. **Revision-checked writes.** Every document carries a `rev`. A save states
 *    the revision it started from; if another window already moved it, the save
 *    is refused with the current document attached instead of silently
 *    overwriting that window's work.
 * 3. **Atomic writes.** Write a sibling temporary file, then rename it over the
 *    real one. A crash cannot leave a half-written document.
 * 4. **A corrupt document is quarantined, never overwritten.** It is moved
 *    aside with a timestamp so the user can rescue it, and the workbench starts
 *    empty rather than refusing to load forever.
 */

import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

/** Persisted document generation. */
export const STATE_VERSION = 1

/** Largest document accepted, in bytes. */
export const MAX_STATE_BYTES = 2 * 1024 * 1024

/** Structural limits. They are generous for a board and strict enough to keep a mistake bounded. */
export const MAX_BOARDS = 40
export const MAX_COLUMNS = 20
export const MAX_CARDS = 2000
export const MAX_LABELS = 12
export const MAX_CHECKLIST = 100

/** The accent colours a board, column or label may use. */
export const PALETTE = ['slate', 'blue', 'green', 'amber', 'red', 'purple', 'pink', 'teal']

/** Card priorities, in ascending order. */
export const PRIORITIES = ['none', 'low', 'medium', 'high', 'urgent']

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/u
const RESERVED = new Set(['__proto__', 'prototype', 'constructor'])

/** A rejected document operation with a stable code and an HTTP status. */
export class BoardError extends Error {
  /**
   * @param {string} code - stable machine-readable code.
   * @param {string} message - operator-facing message.
   * @param {number} [status] - HTTP status the API should use.
   */
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'BoardError'
    this.code = code
    this.status = status
  }
}

const fail = (code, message, status = 400) => { throw new BoardError(code, message, status) }
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/** Read one identifier. */
function readId(value, field) {
  if (typeof value !== 'string' || !ID_RE.test(value) || RESERVED.has(value)) {
    fail('invalid-field', `${field} is not a valid identity`)
  }
  return value
}

/** Read one string, collapsing runs of whitespace outside multi-line fields. */
function readString(value, field, min, max, multiline = false) {
  if (typeof value !== 'string') fail('invalid-field', `${field} must be a string`)
  const text = multiline ? value.replace(/\r\n?/gu, '\n').trim() : value.replace(/\s+/gu, ' ').trim()
  if (text.length < min) fail('invalid-field', `${field} is too short`)
  if (text.length > max) fail('invalid-field', `${field} is too long`)
  return text
}

/** Read an optional string with a default. */
function readOptional(value, field, max, multiline = false) {
  if (value === undefined || value === null || value === '') return ''
  return readString(value, field, 0, max, multiline)
}

/** Read one member of a closed set, with a default. */
function readMember(value, allowed, field, fallback = undefined) {
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback
    fail('invalid-field', `${field} is required`)
  }
  if (typeof value !== 'string' || !allowed.includes(value)) {
    fail('invalid-field', `${field} must be one of ${allowed.join(', ')}`)
  }
  return value
}

/** Read a positive integer, or null when unset. */
function readWipLimit(value, field) {
  if (value === undefined || value === null || value === 0) return null
  if (!Number.isInteger(value) || value < 1 || value > 99) {
    fail('invalid-field', `${field} must be an integer between 1 and 99`)
  }
  return value
}

/** Read an ISO timestamp, with an optional fallback for migrated documents. */
function readTimestamp(value, field, fallback = undefined) {
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback
    fail('invalid-field', `${field} is required`)
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) fail('invalid-field', `${field} must be a timestamp`)
  return date.toISOString()
}

/** Read a calendar day (`YYYY-MM-DD`) or null. */
function readDay(value, field) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string' || !DAY_RE.test(value)) {
    fail('invalid-field', `${field} must be a YYYY-MM-DD date`)
  }
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    fail('invalid-field', `${field} is not a real date`)
  }
  return value
}

/** Read labels: at most `MAX_LABELS`, de-duplicated case-insensitively. */
function readLabels(value, field) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) fail('invalid-field', `${field} must be an array`)
  if (value.length > MAX_LABELS) fail('invalid-field', `${field} has too many entries`)
  const seen = new Set()
  const labels = []
  for (const entry of value) {
    const label = readString(entry, field, 1, 40)
    const key = label.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    labels.push(label)
  }
  return labels
}

/** Read a checklist. */
function readChecklist(value, field) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) fail('invalid-field', `${field} must be an array`)
  if (value.length > MAX_CHECKLIST) fail('invalid-field', `${field} has too many entries`)
  const ids = new Set()
  return value.map((entry, index) => {
    if (!isObject(entry)) fail('invalid-field', `${field}[${String(index)}] must be an object`)
    const id = readId(entry.id, `${field}[${String(index)}].id`)
    if (ids.has(id)) fail('duplicate-id', `${field} repeats the identity ${id}`)
    ids.add(id)
    return {
      id,
      text: readString(entry.text, `${field}[${String(index)}].text`, 1, 500),
      done: entry.done === true,
    }
  })
}

/** Read one card. */
function readCard(value, field, now) {
  if (!isObject(value)) fail('invalid-field', `${field} must be an object`)
  const createdAt = readTimestamp(value.createdAt, `${field}.createdAt`, now)
  return {
    id: readId(value.id, `${field}.id`),
    title: readString(value.title, `${field}.title`, 1, 500),
    description: readOptional(value.description, `${field}.description`, 20_000, true),
    priority: readMember(value.priority, PRIORITIES, `${field}.priority`, 'none'),
    labels: readLabels(value.labels, `${field}.labels`),
    assignee: readOptional(value.assignee, `${field}.assignee`, 100),
    dueDate: readDay(value.dueDate, `${field}.dueDate`),
    checklist: readChecklist(value.checklist, `${field}.checklist`),
    createdAt,
    updatedAt: readTimestamp(value.updatedAt, `${field}.updatedAt`, createdAt),
  }
}

/** Read one column. */
function readColumn(value, field, now) {
  if (!isObject(value)) fail('invalid-field', `${field} must be an object`)
  if (!Array.isArray(value.cards)) fail('invalid-field', `${field}.cards must be an array`)
  const ids = new Set()
  const cards = value.cards.map((card, index) => {
    const parsed = readCard(card, `${field}.cards[${String(index)}]`, now)
    if (ids.has(parsed.id)) fail('duplicate-id', `${field} repeats the card identity ${parsed.id}`)
    ids.add(parsed.id)
    return parsed
  })
  const createdAt = readTimestamp(value.createdAt, `${field}.createdAt`, now)
  return {
    id: readId(value.id, `${field}.id`),
    name: readString(value.name, `${field}.name`, 1, 80),
    color: readMember(value.color, PALETTE, `${field}.color`, 'slate'),
    done: value.done === true,
    wipLimit: readWipLimit(value.wipLimit, `${field}.wipLimit`),
    cards,
    createdAt,
    updatedAt: readTimestamp(value.updatedAt, `${field}.updatedAt`, createdAt),
  }
}

/** Read one board. */
function readBoard(value, field, now) {
  if (!isObject(value)) fail('invalid-field', `${field} must be an object`)
  if (!Array.isArray(value.columns)) fail('invalid-field', `${field}.columns must be an array`)
  if (value.columns.length > MAX_COLUMNS) fail('too-many-columns', `${field} has too many columns`)
  const ids = new Set()
  const columns = value.columns.map((column, index) => {
    const parsed = readColumn(column, `${field}.columns[${String(index)}]`, now)
    if (ids.has(parsed.id)) fail('duplicate-id', `${field} repeats the column identity ${parsed.id}`)
    ids.add(parsed.id)
    return parsed
  })
  const cardCount = columns.reduce((total, column) => total + column.cards.length, 0)
  if (cardCount > MAX_CARDS) fail('too-many-cards', `${field} has too many cards`)
  const createdAt = readTimestamp(value.createdAt, `${field}.createdAt`, now)
  return {
    id: readId(value.id, `${field}.id`),
    name: readString(value.name, `${field}.name`, 1, 120),
    description: readOptional(value.description, `${field}.description`, 2000),
    color: readMember(value.color, PALETTE, `${field}.color`, 'slate'),
    columns,
    createdAt,
    updatedAt: readTimestamp(value.updatedAt, `${field}.updatedAt`, createdAt),
  }
}

/** A document with no boards yet. */
export function emptyState() {
  return {
    version: STATE_VERSION,
    rev: 0,
    updatedAt: new Date().toISOString(),
    activeBoardId: null,
    boards: [],
  }
}

/**
 * Rebuild a document from the fields this module knows.
 *
 * @param {unknown} value - candidate document.
 * @param {{ now?: string }} [options] - clock override, for tests.
 * @returns {object} the normalised document.
 */
export function validateState(value, options = {}) {
  if (!isObject(value)) fail('invalid-state', 'the document must be an object')
  const now = typeof options.now === 'string' ? options.now : new Date().toISOString()
  if (value.version !== undefined && value.version !== STATE_VERSION) {
    fail('unsupported-version', `document version ${String(value.version)} is not supported`)
  }
  if (!Array.isArray(value.boards)) fail('invalid-state', 'boards must be an array')
  if (value.boards.length > MAX_BOARDS) fail('too-many-boards', 'there are too many boards')
  const ids = new Set()
  const boards = value.boards.map((board, index) => {
    const parsed = readBoard(board, `boards[${String(index)}]`, now)
    if (ids.has(parsed.id)) fail('duplicate-id', `the document repeats the board identity ${parsed.id}`)
    ids.add(parsed.id)
    return parsed
  })
  let activeBoardId = null
  if (value.activeBoardId === undefined || value.activeBoardId === null) {
    activeBoardId = value.activeBoardId === null ? null : (boards[0]?.id ?? null)
  } else {
    activeBoardId = readId(value.activeBoardId, 'activeBoardId')
    if (!ids.has(activeBoardId)) fail('invalid-field', 'activeBoardId does not name a board')
  }
  const rev = value.rev === undefined ? 0 : value.rev
  if (!Number.isInteger(rev) || rev < 0) fail('invalid-field', 'rev must be a non-negative integer')
  return {
    version: STATE_VERSION,
    rev,
    updatedAt: readTimestamp(value.updatedAt, 'updatedAt', now),
    activeBoardId,
    boards,
  }
}

/** The DSH home directory, honouring an explicit `DSH_HOME`. */
function homeDirectory() {
  const configured = process.env.DSH_HOME?.trim()
  return configured === undefined || configured === ''
    ? path.join(homedir(), '.dsh')
    : configured
}

/**
 * Resolve the document file for a bundle row.
 * @param {string | undefined} dataDir - configured directory, when supplied.
 * @returns {string} absolute document path.
 */
export function stateFileFor(dataDir) {
  const base = typeof dataDir === 'string' && dataDir.trim() !== ''
    ? dataDir.trim()
    : path.join(homeDirectory(), 'data', 'dsh-nx-kankan')
  return path.join(base, 'boards.json')
}

/** Write a file atomically: a sibling temporary, then rename. */
async function writeAtomic(file, payload) {
  const temporary = `${file}.${String(process.pid)}.${String(Date.now())}.${Math.random().toString(36).slice(2, 8)}.tmp`
  await writeFile(temporary, payload, 'utf8')
  try {
    await rename(temporary, file)
  } catch (error) {
    try { await unlink(temporary) } catch {}
    throw error
  }
}

/** Deep copy a document, so callers cannot mutate the store's own state. */
function copyState(state) {
  return typeof structuredClone === 'function'
    ? structuredClone(state)
    : JSON.parse(JSON.stringify(state))
}

/**
 * The workbench's durable document.
 *
 * Saves are serialised: two requests cannot interleave their read-check-write
 * windows, and a revision conflict is therefore always a *different* writer,
 * never this one racing itself.
 */
export class BoardStore {
  /**
   * Open (or create) the document.
   * @param {{ dataDir?: string, onError?: (message: string) => void }} [options] - directory override and logger.
   * @returns {Promise<BoardStore>} the opened store.
   */
  static async open(options = {}) {
    const store = new BoardStore(stateFileFor(options.dataDir), options)
    await store.load()
    return store
  }

  constructor(file, options = {}) {
    this.file = file
    this.onError = typeof options.onError === 'function' ? options.onError : undefined
    this._state = emptyState()
    this.closed = false
    this.queue = Promise.resolve()
  }

  /** Read the document currently on disk (a copy). */
  get state() {
    return copyState(this._state)
  }

  /** Load the document, quarantining one that cannot be read. */
  async load() {
    await mkdir(path.dirname(this.file), { recursive: true })
    let text
    try {
      text = await readFile(this.file, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') return
      throw error
    }
    try {
      this._state = validateState(JSON.parse(text))
    } catch (error) {
      const backup = `${this.file}.corrupt-${String(Date.now())}`
      try {
        await rename(this.file, backup)
        this.onError?.(`dsh-nx-kankan: unreadable document moved to ${backup}: ${error instanceof Error ? error.message : String(error)}`)
      } catch (moveError) {
        this.onError?.(`dsh-nx-kankan: unreadable document could not be moved aside: ${moveError instanceof Error ? moveError.message : String(moveError)}`)
      }
      this._state = emptyState()
    }
  }

  /**
   * Replace the document, checking the revision the writer started from.
   *
   * @param {unknown} input - candidate document.
   * @param {number | undefined} baseRev - the revision the writer read, when known.
   * @returns {Promise<object>} the stored document with its new revision.
   */
  save(input, baseRev = undefined) {
    const run = async () => {
      if (this.closed) fail('closed', 'the board store is closed', 503)
      if (baseRev !== undefined && baseRev !== null) {
        if (!Number.isInteger(baseRev) || baseRev < 0) fail('invalid-field', 'baseRev must be a non-negative integer')
        if (baseRev !== this._state.rev) {
          const error = new BoardError('conflict', 'the board changed in another window', 409)
          error.state = copyState(this._state)
          throw error
        }
      }
      const next = validateState(input)
      next.rev = this._state.rev + 1
      next.updatedAt = new Date().toISOString()
      const payload = `${JSON.stringify(next, null, 2)}\n`
      if (Buffer.byteLength(payload, 'utf8') > MAX_STATE_BYTES) {
        fail('state-too-large', 'the board document is too large to store', 413)
      }
      await writeAtomic(this.file, payload)
      this._state = next
      return copyState(next)
    }
    const result = this.queue.then(run, run)
    this.queue = result.then(() => undefined, () => undefined)
    return result
  }

  /** Wait for queued writes and stop accepting new ones. */
  async close() {
    this.closed = true
    await this.queue
  }
}
