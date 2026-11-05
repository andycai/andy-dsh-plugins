import assert from 'node:assert/strict'
import test from 'node:test'
import { nextRunAt, parseCron, presetForCron, SCHEDULE_PRESETS } from '../lib/cron.js'

/** Local-time helper so assertions do not depend on the machine's zone. */
function at(year, month, day, hour, minute) {
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime()
}

test('weekday rule fires at 22:00 on the next weekday', () => {
  // 2026-11-05 is a Thursday; 12:00 that day -> 22:00 the same day.
  const from = at(2026, 11, 5, 12, 0)
  assert.equal(nextRunAt('0 22 * * 1-5', from), at(2026, 11, 5, 22, 0))
  // After 22:00 Thursday, the next weekday occurrence is Friday 22:00.
  assert.equal(nextRunAt('0 22 * * 1-5', at(2026, 11, 5, 22, 30)), at(2026, 11, 6, 22, 0))
  // Friday after 22:00 skips the weekend to Monday.
  assert.equal(nextRunAt('0 22 * * 1-5', at(2026, 11, 6, 23, 0)), at(2026, 11, 9, 22, 0))
})

test('step rules expand over the whole range', () => {
  const rule = parseCron('0 */4 * * *')
  assert.deepEqual([...rule.hours].sort((a, b) => a - b), [0, 4, 8, 12, 16, 20])
  assert.equal(nextRunAt('0 */4 * * *', at(2026, 11, 5, 5, 0)), at(2026, 11, 5, 8, 0))
})

test('minutes and ranges produce every matching slot', () => {
  const rule = parseCron('15,45 9-10 * * *')
  assert.deepEqual([...rule.minutes].sort((a, b) => a - b), [15, 45])
  assert.deepEqual([...rule.hours].sort((a, b) => a - b), [9, 10])
  assert.equal(nextRunAt(rule, at(2026, 11, 5, 9, 20)), at(2026, 11, 5, 9, 45))
})

test('Sunday accepts both 0 and 7', () => {
  const from = at(2026, 11, 7, 0, 0) // Saturday
  assert.equal(nextRunAt('0 8 * * 0', from), at(2026, 11, 8, 8, 0))
  assert.equal(nextRunAt('0 8 * * 7', from), at(2026, 11, 8, 8, 0))
})

test('day-of-month and day-of-week combine with OR', () => {
  // 2026-11-05 is a Thursday; day 10 is a Tuesday. Both should match.
  const from = at(2026, 11, 5, 0, 0)
  assert.equal(nextRunAt('0 9 10 * 1', from), at(2026, 11, 9, 9, 0)) // Monday the 9th wins first
  const next = nextRunAt('0 9 10 * 1', at(2026, 11, 9, 10, 0))
  assert.equal(next, at(2026, 11, 10, 9, 0)) // then the 10th
})

test('month boundaries and year rollover', () => {
  assert.equal(nextRunAt('0 0 1 * *', at(2026, 12, 15, 0, 0)), at(2027, 1, 1, 0, 0))
})

test('an impossible rule returns null instead of looping', () => {
  assert.equal(nextRunAt('0 0 31 2 *', at(2026, 2, 1, 0, 0)), null)
})

test('invalid expressions throw with a readable reason', () => {
  for (const bad of ['', '* * *', '60 * * * *', '* 24 * * *', '*/0 * * * *', 'a b c d e', '* * * * * *']) {
    assert.throws(() => parseCron(bad), /cron:/, bad)
  }
})

test('the presets map back to their ids', () => {
  assert.equal(presetForCron('0 22 * * 1-5').id, 'weekday-2200')
  assert.equal(presetForCron('0 6 * * *').id, 'daily-0600')
  assert.equal(presetForCron('0 */4 * * *').id, 'every-4h')
  assert.equal(presetForCron('0 18 * * 5').id, 'friday-1800')
  assert.equal(presetForCron('5 4 * * *').id, 'custom')
  for (const preset of SCHEDULE_PRESETS) {
    if (preset.id === 'custom') continue
    assert.equal(presetForCron(preset.cron).id, preset.id)
  }
})
