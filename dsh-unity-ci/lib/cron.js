/**
 * A deliberately small cron subset for build schedules.
 *
 * Five fields (minute hour day-of-month month day-of-week), numbers, `*`,
 * ranges, lists and `/step` in any field. Day-of-week accepts both 0 and 7 for
 * Sunday. When both day-of-month and day-of-week are restricted, the day
 * matches if either matches, which is the classic Vixie-cron behaviour.
 *
 * Everything is evaluated in the Host's local time zone, because a game team's
 * "every weekday at 22:00" means 22:00 on the office clock.
 */

/** Preset rules offered to users instead of raw cron. */
export const SCHEDULE_PRESETS = [
  { id: 'weekday-2200', cron: '0 22 * * 1-5', label: { zh: '每日构建（工作日 22:00）', en: 'Weekday build (22:00)' } },
  { id: 'daily-0600', cron: '0 6 * * *', label: { zh: '每日构建（每天 06:00）', en: 'Daily build (06:00)' } },
  { id: 'every-4h', cron: '0 */4 * * *', label: { zh: '每 4 小时一次', en: 'Every 4 hours' } },
  { id: 'friday-1800', cron: '0 18 * * 5', label: { zh: '每周五封版包', en: 'Friday release build (18:00)' } },
  { id: 'custom', cron: '', label: { zh: '自定义 cron', en: 'Custom cron' } },
]

const FIELD_RANGES = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 7],
]

/** Parse one numeric cron field into a set. */
function parseField(text, min, max, { sundaySeven = false } = {}) {
  const values = new Set()
  for (const part of String(text).split(',')) {
    if (part === '') throw new Error('cron: empty list item')
    const slash = part.split('/')
    if (slash.length > 2) throw new Error(`cron: bad step in "${part}"`)
    const range = slash[0]
    const step = slash.length === 2 ? Number(slash[1]) : 1
    if (!Number.isInteger(step) || step < 1) throw new Error(`cron: bad step in "${part}"`)

    let start
    let end
    if (range === '*') {
      start = min
      end = max
    } else if (range.includes('-')) {
      const [a, b] = range.split('-')
      start = Number(a)
      end = Number(b)
    } else {
      start = Number(range)
      end = slash.length === 2 ? max : start
    }
    if (!Number.isInteger(start) || !Number.isInteger(end)) throw new Error(`cron: bad value in "${part}"`)
    if (start < min || end > max || start > end) throw new Error(`cron: out of range "${part}"`)

    for (let value = start; value <= end; value += step) {
      let normalised = value
      if (sundaySeven && normalised === 7) normalised = 0
      values.add(normalised)
    }
  }
  return values
}

/**
 * Parse a five-field cron expression.
 * @param {string} expression - the user-entered cron rule.
 * @returns {{ minutes: Set<number>, hours: Set<number>, daysOfMonth: Set<number> | null, months: Set<number>, daysOfWeek: Set<number> | null, expression: string }} parsed rule.
 */
export function parseCron(expression) {
  const text = String(expression ?? '').trim().replace(/\s+/g, ' ')
  if (text === '') throw new Error('cron: empty expression')
  const fields = text.split(' ')
  if (fields.length !== 5) throw new Error('cron: expected 5 fields')
  const minutes = parseField(fields[0], ...FIELD_RANGES[0])
  const hours = parseField(fields[1], ...FIELD_RANGES[1])
  const daysOfMonth = fields[2] === '*' ? null : parseField(fields[2], ...FIELD_RANGES[2])
  const months = parseField(fields[3], ...FIELD_RANGES[3])
  const daysOfWeek = fields[4] === '*' ? null : parseField(fields[4], ...FIELD_RANGES[4], { sundaySeven: true })
  return { minutes, hours, daysOfMonth, months, daysOfWeek, expression: text }
}

/** Whether a calendar day matches the parsed rule's day constraints. */
function dayMatches(rule, date) {
  if (!rule.months.has(date.getMonth() + 1)) return false
  const dom = rule.daysOfMonth === null ? null : rule.daysOfMonth.has(date.getDate())
  const dow = rule.daysOfWeek === null ? null : rule.daysOfWeek.has(date.getDay())
  if (dom === null && dow === null) return true
  if (dom === null) return dow
  if (dow === null) return dom
  return dom || dow
}

/**
 * Compute the next run strictly after `from`.
 * @param {string | ReturnType<typeof parseCron>} expression - cron rule or parsed rule.
 * @param {number} [from] - epoch milliseconds to search after.
 * @returns {number | null} next run in epoch milliseconds, or null when the rule can never fire.
 */
export function nextRunAt(expression, from = Date.now()) {
  const rule = typeof expression === 'string' ? parseCron(expression) : expression
  const start = new Date(from)
  start.setSeconds(0, 0)
  start.setMinutes(start.getMinutes() + 1)
  const startTime = start.getTime()
  const hours = [...rule.hours].sort((a, b) => a - b)
  const minutes = [...rule.minutes].sort((a, b) => a - b)

  for (let offset = 0; offset <= 400; offset += 1) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset)
    if (!dayMatches(rule, day)) continue
    for (const hour of hours) {
      for (const minute of minutes) {
        const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0).getTime()
        if (at >= startTime) return at
      }
    }
  }
  return null
}

/** A stable preset descriptor for an expression, for display and editing. */
export function presetForCron(expression) {
  const text = String(expression ?? '').trim().replace(/\s+/g, ' ')
  return SCHEDULE_PRESETS.find(preset => preset.cron === text && preset.id !== 'custom') ?? { id: 'custom', cron: text }
}

/** Humanize one epoch timestamp for notification text in the server's zone. */
export function formatLocal(at) {
  return new Date(at).toLocaleString('zh-CN', { hour12: false })
}
