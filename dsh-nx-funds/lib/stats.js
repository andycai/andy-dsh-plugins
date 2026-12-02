/**
 * Technical analysis for the Funds workbench.
 *
 * This is a direct port of the reference project's `fund/stats.go`,
 * `fund/recommend.go`, `fund/predict.go` and `server/predict.go`. The
 * calculations are kept numerically identical so a database migrated from the
 * Go server produces the same numbers here.
 *
 * Every function is pure: it takes plain records and returns plain objects.
 * Records are `{ date, nav, acc_nav, change_pct }` strings/numbers, and the
 * public entry points accept either date order (they normalise internally).
 *
 * @module dsh-nx-funds/lib/stats
 */

export const RISK_FREE_RATE = 0.02
export const TRADING_DAYS = 252

const DAY_MS = 86_400_000

const isNum = value => typeof value === 'number' && Number.isFinite(value)
const num = value => {
  if (isNum(value)) return value
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}
const round = (value, digits = 2) => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Parse a YYYY-MM-DD date as UTC midnight (timezone independent). */
export function parseDate(value) {
  const text = String(value ?? '')
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!match) return null
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  const date = new Date(ms)
  if (
    date.getUTCFullYear() !== Number(match[1]) ||
    date.getUTCMonth() !== Number(match[2]) - 1 ||
    date.getUTCDate() !== Number(match[3])
  ) return null
  return ms
}

/** Format a UTC millisecond value as YYYY-MM-DD. */
export function formatDate(ms) {
  const d = new Date(ms)
  const y = String(d.getUTCFullYear()).padStart(4, '0')
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Today in Asia/Shanghai as YYYY-MM-DD. */
export function chinaToday(now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(now))
  const get = type => parts.find(part => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** Current wall clock in Asia/Shanghai. */
export function chinaClock(now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date(now))
  const get = type => parts.find(part => part.type === type)?.value ?? '00'
  return { hour: Number(get('hour')), minute: Number(get('minute')) }
}

/** Date-ascending copy of a date-descending list. */
export function reverseRecords(records) {
  const list = Array.isArray(records) ? records : []
  return list.slice().reverse()
}

/** Keep the newest N records of a date-descending list. */
export function trimRecords(records, n) {
  const list = Array.isArray(records) ? records : []
  if (!Number.isInteger(n) || n <= 0 || n >= list.length) return list.slice()
  return list.slice(0, n)
}

/** Normalise a DB/API record into the shape the analysis functions expect. */
export function normaliseRecord(record) {
  return {
    date: String(record?.date ?? record?.nav_date ?? ''),
    nav: num(record?.nav),
    acc_nav: num(record?.acc_nav ?? record?.accNav),
    change_pct: num(record?.change_pct ?? record?.changePct),
  }
}

/** Sort date-descending (newest first). */
export function sortDesc(records) {
  return records.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

function findOnOrBefore(records, targetDate) {
  let best = null
  for (const record of records) {
    if (record.date <= targetDate) best = record
    else break
  }
  return best
}

function filterByDays(recordsAsc, calendarDays) {
  if (recordsAsc.length === 0) return []
  const latest = parseDate(recordsAsc[recordsAsc.length - 1].date)
  if (latest === null) return recordsAsc.slice()
  const cutoff = formatDate(latest - calendarDays * DAY_MS)
  const index = recordsAsc.findIndex(record => record.date >= cutoff)
  return index < 0 ? [] : recordsAsc.slice(index)
}

function computePeriodReturns(recordsAsc) {
  if (recordsAsc.length < 2) return []
  const latest = recordsAsc[recordsAsc.length - 1]
  const latestDate = parseDate(latest.date)
  if (latestDate === null) return []
  const periods = [['7d', 7], ['30d', 30], ['90d', 90], ['180d', 180], ['1y', 365], ['3y', 1095]]
  const results = []
  for (const [period, days] of periods) {
    const target = formatDate(latestDate - days * DAY_MS)
    const start = findOnOrBefore(recordsAsc, target)
    if (start === null || !(start.nav > 0)) continue
    results.push({
      period,
      return_pct: round((latest.nav - start.nav) / start.nav * 100, 2),
      start_nav: start.nav,
      end_nav: latest.nav,
    })
  }
  return results
}

function computeMovingAverages(recordsAsc, currentNav) {
  const windows = [20, 60, 120, 250]
  const results = []
  const n = recordsAsc.length
  for (const period of windows) {
    if (n < period) continue
    let sum = 0
    for (let i = n - period; i < n; i += 1) sum += recordsAsc[i].nav
    const value = sum / period
    results.push({ period, value: round(value, 4), above_ma: currentNav > value })
  }
  return results
}

function computeMaxDrawdown(recordsAsc) {
  const empty = {
    max_drawdown_pct: 0, peak_date: '', peak_nav: 0,
    trough_date: '', trough_nav: 0, recovery_date: '', recovery_days: -1,
  }
  if (recordsAsc.length < 2) return empty
  let peak = recordsAsc[0].nav
  let peakDate = recordsAsc[0].date
  let maxDD = 0
  let best = { peakDate: '', peakNav: 0, troughDate: '', troughNav: 0 }
  for (const record of recordsAsc) {
    if (record.nav > peak) {
      peak = record.nav
      peakDate = record.date
    }
    if (peak > 0) {
      const dd = (peak - record.nav) / peak
      if (dd > maxDD) {
        maxDD = dd
        best = { peakDate, peakNav: peak, troughDate: record.date, troughNav: record.nav }
      }
    }
  }
  const info = {
    max_drawdown_pct: round(maxDD * 100, 2),
    peak_date: best.peakDate,
    peak_nav: round(best.peakNav, 4),
    trough_date: best.troughDate,
    trough_nav: round(best.troughNav, 4),
    recovery_date: '',
    recovery_days: -1,
  }
  if (best.troughDate !== '') {
    let inTrough = false
    let troughDays = 0
    for (const record of recordsAsc) {
      if (record.date === best.troughDate) {
        inTrough = true
        continue
      }
      if (inTrough) {
        troughDays += 1
        if (record.nav >= best.peakNav) {
          info.recovery_date = record.date
          info.recovery_days = troughDays
          break
        }
      }
    }
  }
  return info
}

function dailyReturns(recordsAsc) {
  const returns = []
  for (let i = 1; i < recordsAsc.length; i += 1) {
    const previous = recordsAsc[i - 1].nav
    returns.push(previous > 0 ? (recordsAsc[i].nav - previous) / previous : 0)
  }
  return returns
}

function computeVolatility(recordsAsc) {
  const returns = dailyReturns(recordsAsc)
  if (returns.length < 2) return 0
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length
  let variance = 0
  for (const value of returns) variance += (value - mean) ** 2
  variance /= returns.length - 1
  return round(Math.sqrt(variance) * Math.sqrt(TRADING_DAYS) * 100, 2)
}

function computeSharpe(recordsAsc) {
  const n = recordsAsc.length
  if (n < 2) return 0
  const start = recordsAsc[0].nav
  const end = recordsAsc[n - 1].nav
  if (!(start > 0)) return 0
  const totalReturn = (end - start) / start
  const annualised = (1 + totalReturn) ** (TRADING_DAYS / (n - 1)) - 1
  const volatility = computeVolatility(recordsAsc) / 100
  if (!(volatility > 0)) return 0
  return round((annualised - RISK_FREE_RATE) / volatility, 2)
}

function determineTrend(movingAverages) {
  if (movingAverages.length === 0) return 'neutral'
  const above = movingAverages.filter(ma => ma.above_ma).length
  if (above === movingAverages.length) return 'bullish'
  if (above === 0) return 'bearish'
  return 'neutral'
}

/**
 * Compute the full statistics block for one fund.
 * @param {Array<object>} records - NAV records, any order.
 * @param {string} [name]
 * @returns {object} the same shape as the Go `FundStats`.
 */
export function computeStats(records, name = '') {
  const list = (Array.isArray(records) ? records : []).map(normaliseRecord).filter(r => r.date !== '')
  const desc = sortDesc(list)
  const empty = {
    code: '', name, latest_nav: 0, latest_date: '', data_days: 0,
    returns: [], moving_averages: [],
    drawdown_1y: { max_drawdown_pct: 0, peak_date: '', peak_nav: 0, trough_date: '', trough_nav: 0, recovery_date: '', recovery_days: -1 },
    drawdown_3y: { max_drawdown_pct: 0, peak_date: '', peak_nav: 0, trough_date: '', trough_nav: 0, recovery_date: '', recovery_days: -1 },
    volatility_1y: 0, volatility_3y: 0, sharpe_1y: 0, sharpe_3y: 0,
    trend_signal: 'neutral', recent_records: [],
  }
  if (desc.length < 5) return empty
  const asc = reverseRecords(desc)
  const latest = asc[asc.length - 1]
  const stats = {
    ...empty,
    latest_nav: latest.nav,
    latest_date: latest.date,
    data_days: asc.length,
    returns: computePeriodReturns(asc),
    moving_averages: computeMovingAverages(asc, latest.nav),
  }
  const oneYear = filterByDays(asc, 365)
  if (oneYear.length > 20) {
    stats.drawdown_1y = computeMaxDrawdown(oneYear)
    stats.volatility_1y = computeVolatility(oneYear)
    stats.sharpe_1y = computeSharpe(oneYear)
  }
  const threeYears = filterByDays(asc, 1095)
  if (threeYears.length > 20) {
    stats.drawdown_3y = computeMaxDrawdown(threeYears)
    stats.volatility_3y = computeVolatility(threeYears)
    stats.sharpe_3y = computeSharpe(threeYears)
  }
  stats.trend_signal = determineTrend(stats.moving_averages)
  stats.recent_records = desc.slice(0, 10)
  return stats
}

/** 14-day RSI over date-descending records (Go-compatible). */
export function computeRSI(records, period = 14) {
  const desc = sortDesc(records.map(normaliseRecord))
  if (desc.length < period + 1) return 50
  const asc = reverseRecords(desc)
  const n = asc.length
  let gains = 0
  let losses = 0
  for (let i = n - period; i < n; i += 1) {
    const previous = asc[i - 1].nav
    if (!(previous > 0)) continue
    const change = (asc[i].nav - previous) / previous
    if (change > 0) gains += change
    else losses += -change
  }
  const avgGain = gains / period
  const avgLoss = losses / period
  if (avgLoss === 0) return 100
  const rs = avgGain / avgLoss
  return round(100 - 100 / (1 + rs), 2)
}

/** Momentum acceleration (Go-compatible, clamped to [-5, 5]). */
export function computeAcceleration(records) {
  const desc = sortDesc(records.map(normaliseRecord))
  if (desc.length < 35) return 0
  const asc = reverseRecords(desc)
  const n = asc.length
  let ret1w = 0
  if (n >= 6 && asc[n - 6].nav > 0) ret1w = (asc[n - 1].nav - asc[n - 6].nav) / asc[n - 6].nav * 100
  let ret1m = 0
  if (n >= 22 && asc[n - 22].nav > 0) ret1m = (asc[n - 1].nav - asc[n - 22].nav) / asc[n - 22].nav * 100
  if (ret1m === 0) return 0
  let acceleration = (ret1w - ret1m / 4) / (ret1m / 4)
  if (acceleration > 5) acceleration = 5
  if (acceleration < -5) acceleration = -5
  return round(acceleration, 2)
}

/** Percentile rank of one value in a list (0-100). */
export function percentileRank(values, value) {
  if (values.length === 0) return 0
  if (values.length === 1) return 50
  let count = 0
  for (const item of values) if (item < value) count += 1
  return count / (values.length - 1) * 100
}

function computeDailyWinRate(recordsDesc) {
  const desc = sortDesc(recordsDesc.map(normaliseRecord))
  if (desc.length < 60) return 50
  const asc = reverseRecords(desc)
  const n = asc.length
  const startIndex = n > TRADING_DAYS ? n - TRADING_DAYS : 0
  let positive = 0
  let total = 0
  for (let i = startIndex + 1; i < n; i += 1) {
    if (!(asc[i - 1].nav > 0)) continue
    if (asc[i].nav > asc[i - 1].nav) positive += 1
    total += 1
  }
  if (total === 0) return 50
  return round(positive / total * 100, 2)
}

function computeCalmarRatio(stats) {
  if (!stats) return 0
  const oneYear = stats.returns.find(item => item.period === '1y')
  const return1Y = oneYear ? oneYear.return_pct : 0
  const maxDD = stats.drawdown_1y.max_drawdown_pct
  if (maxDD <= 0) return return1Y > 0 ? round(return1Y * 2, 2) : 0
  let calmar = return1Y / maxDD
  if (calmar > 5) calmar = 5
  if (calmar < -5) calmar = -5
  return round(calmar, 2)
}

function computeTrendStrength(recordsDesc, stats) {
  const desc = sortDesc(recordsDesc.map(normaliseRecord))
  if (desc.length < 60 || !stats) return 50
  const asc = reverseRecords(desc)
  const latestNav = asc[asc.length - 1].nav
  const n = asc.length
  const maValues = new Map(stats.moving_averages.map(ma => [ma.period, ma.value]))
  const periods = [20, 60, 120, 250]
  const maWeights = [0.10, 0.15, 0.25, 0.50]
  let positionScore = 0
  let positionWeight = 0
  periods.forEach((period, index) => {
    const maValue = maValues.get(period)
    if (maValue !== undefined && maValue > 0) {
      if (latestNav > maValue) positionScore += maWeights[index] * 100
      positionWeight += maWeights[index]
    }
  })
  if (positionWeight > 0) positionScore = positionScore / positionWeight * 0.40
  let slopeScore = 0
  let slopeWeight = 0
  const slopeWeights = [0.15, 0.25, 0.25, 0.35]
  periods.forEach((period, index) => {
    const maValue = maValues.get(period)
    if (maValue !== undefined && maValue > 0) {
      const oldIndex = n - 1 - period
      if (oldIndex >= 0) {
        const oldPrice = asc[oldIndex].nav
        if (oldPrice > 0) {
          const slope = (maValue - oldPrice) / oldPrice
          let normalised = 50 + slope * 1000
          if (normalised < 0) normalised = 0
          if (normalised > 100) normalised = 100
          slopeScore += normalised * slopeWeights[index]
          slopeWeight += slopeWeights[index]
        }
      }
    }
  })
  if (slopeWeight > 0) slopeScore = slopeScore / slopeWeight * 0.30
  let alignmentScore = 0
  if (stats.moving_averages.length >= 4) {
    let correct = 0
    let checks = 0
    if (maValues.has(20)) { if (maValues.has(60) && maValues.get(20) > maValues.get(60)) correct += 1; checks += 1 }
    if (maValues.has(60)) { if (maValues.has(120) && maValues.get(60) > maValues.get(120)) correct += 1; checks += 1 }
    if (maValues.has(120)) { if (maValues.has(250) && maValues.get(120) > maValues.get(250)) correct += 1; checks += 1 }
    if (checks > 0) alignmentScore = correct / checks * 100 * 0.30
  }
  let total = positionScore + slopeScore + alignmentScore
  if (total > 100) total = 100
  if (total < 0) total = 0
  return round(total, 2)
}

/** Build the raw score record for one fund before percentile normalisation. */
export function rawFundScore(code, name, recordsDesc) {
  const stats = computeStats(recordsDesc, name)
  if (stats.data_days < 5) {
    return {
      fund_code: code, fund_name: name, composite_score: 0, calmar_score: 0,
      momentum_score: 0, consistency_score: 0, drawdown_score: 0,
      volatility_score: 0, trend_score: 0, calmar_ratio: 0, daily_win_rate: 0,
      momentum_6m: 0, sharpe_1y: 0, max_dd_1y: 0, volatility_1y: 0,
      trend_signal: 'neutral', trend_strength: 0, return_6m: 0, since_inception: 0,
      _valid: false,
    }
  }
  const dailyWinRate = computeDailyWinRate(recordsDesc)
  const calmarRatio = computeCalmarRatio(stats)
  const sixMonth = stats.returns.find(item => item.period === '180d')
  const return6M = sixMonth ? sixMonth.return_pct : 0
  const threeYear = stats.returns.find(item => item.period === '3y')
  const oneYear = stats.returns.find(item => item.period === '1y')
  const sinceInception = threeYear ? threeYear.return_pct : oneYear ? oneYear.return_pct : 0
  const trendStrength = computeTrendStrength(recordsDesc, stats)
  return {
    fund_code: code,
    fund_name: name,
    composite_score: 0,
    calmar_score: calmarRatio,
    momentum_score: 0,
    consistency_score: dailyWinRate,
    drawdown_score: stats.drawdown_1y.max_drawdown_pct,
    volatility_score: stats.volatility_1y,
    trend_score: trendStrength,
    calmar_ratio: calmarRatio,
    daily_win_rate: dailyWinRate,
    momentum_6m: return6M,
    sharpe_1y: stats.sharpe_1y,
    max_dd_1y: stats.drawdown_1y.max_drawdown_pct,
    volatility_1y: stats.volatility_1y,
    trend_signal: stats.trend_signal,
    trend_strength: trendStrength,
    return_6m: return6M,
    since_inception: sinceInception,
    _valid: true,
  }
}

/** Normalise raw scores to 0-100 percentiles and compute the composite. */
export function normaliseScores(scores) {
  const list = scores.map(score => ({ ...score }))
  const valid = list.filter(score => score._valid)
  if (valid.length === 0) return list
  const calmars = valid.map(s => s.calmar_ratio)
  const drawdowns = valid.map(s => s.max_dd_1y)
  const volatilities = valid.map(s => s.volatility_1y)
  const winRates = valid.map(s => s.daily_win_rate)
  const momentums = valid.map(s => s.momentum_6m)
  for (const score of valid) {
    score.calmar_score = round(percentileRank(calmars, score.calmar_ratio), 2)
    score.momentum_score = round(percentileRank(momentums, score.momentum_6m), 2)
    score.consistency_score = round(percentileRank(winRates, score.daily_win_rate), 2)
    score.drawdown_score = round((1 - percentileRank(drawdowns, score.max_dd_1y) / 100) * 100, 2)
    score.volatility_score = round((1 - percentileRank(volatilities, score.volatility_1y) / 100) * 100, 2)
    score.trend_score = score.trend_strength
  }
  for (const score of list) {
    if (!score._valid) {
      score.composite_score = 0
      continue
    }
    const raw = score.calmar_score * 0.30 +
      score.momentum_score * 0.20 +
      score.consistency_score * 0.20 +
      score.drawdown_score * 0.15 +
      score.volatility_score * 0.10 +
      score.trend_score * 0.05
    score.composite_score = round(raw, 2)
  }
  return list.sort((a, b) => b.composite_score - a.composite_score)
}

/**
 * Score a batch of funds together (percentiles need the whole peer group).
 * @param {Array<{code: string, name?: string, records: Array<object>}>} funds
 */
export function scoreFunds(funds) {
  const raw = funds.map(fund => rawFundScore(fund.code, fund.name ?? '', fund.records ?? []))
  return normaliseScores(raw).map(({ _valid, ...rest }) => rest)
}

/**
 * Estimate a 1-week up probability. Port of `server/predict.go` (the richer
 * eight-signal model that includes RSI and momentum acceleration).
 */
export function computeProbability(score, ret1w, ret1m, rsi, acceleration) {
  const has1w = isNum(ret1w)
  const has1m = isNum(ret1m)
  const r1w = has1w ? ret1w : 0
  const r1m = has1m ? ret1m : 0
  const compositeNorm = num(score.composite_score) / 100
  const momentumNorm = num(score.momentum_score) / 100
  let returnsSignal = 0.5
  if (has1w || has1m) {
    const combined = has1w && has1m ? r1w * 0.6 + r1m * 0.4 : has1w ? r1w : r1m
    returnsSignal = 1 / (1 + Math.exp(-0.3 * combined))
  }
  const consistencyNorm = num(score.daily_win_rate) / 100
  let rsiNorm = 0.5
  const rsiValue = num(rsi)
  if (rsiValue > 50) rsiNorm = 0.5 + 0.3 * Math.min((rsiValue - 50) / 50, 1)
  else rsiNorm = 0.8 - 0.6 * Math.min((50 - rsiValue) / 50, 1)
  const accelNorm = 0.5 + num(acceleration) / 10
  let drawdownNorm = 0.9
  const maxDD = num(score.max_dd_1y)
  if (maxDD > 0) {
    drawdownNorm = 0.9 - 0.8 * Math.min(maxDD / 50, 1)
    if (drawdownNorm < 0.1) drawdownNorm = 0.1
  }
  let volNorm = 0.5
  const volatility = num(score.volatility_1y)
  if (volatility > 0) volNorm = 0.5 - 0.4 * Math.min(volatility / 50, 1)
  let probability = compositeNorm * 0.25 +
    momentumNorm * 0.10 +
    returnsSignal * 0.10 +
    consistencyNorm * 0.10 +
    rsiNorm * 0.10 +
    accelNorm * 0.10 +
    drawdownNorm * 0.10 +
    volNorm * 0.05
  probability = Math.max(0.05, Math.min(0.95, probability))
  probability = Math.round(probability * 1000) / 1000
  const diff = Math.abs(probability - 0.5)
  const confidence = diff > 0.2 ? 'high' : diff > 0.1 ? 'medium' : 'low'
  return {
    up_probability: Math.round(probability * 1000) / 10,
    down_probability: Math.round((1 - probability) * 1000) / 10,
    confidence,
    signals: {
      composite_score: num(score.composite_score),
      sharpe_1y: num(score.sharpe_1y),
      max_dd_1y: maxDD,
      volatility_1y: volatility,
      daily_win_rate: num(score.daily_win_rate),
      momentum_score: num(score.momentum_score),
      trend_signal: String(score.trend_signal ?? 'neutral'),
      return_1w: r1w,
      return_1m: r1m,
      rsi: num(rsi),
      acceleration: num(acceleration),
    },
  }
}

/** Calendar-day return from the latest NAV, matching the Go server's helper. */
export function returnFromRecords(recordsDesc, calendarDays) {
  const desc = sortDesc((Array.isArray(recordsDesc) ? recordsDesc : []).map(normaliseRecord))
  if (desc.length < 2) return null
  const latest = desc[0]
  const latestMs = parseDate(latest.date)
  if (latestMs === null) return null
  const target = formatDate(latestMs - calendarDays * DAY_MS)
  let best = null
  for (let i = desc.length - 1; i >= 0; i -= 1) {
    if (desc[i].date <= target) best = desc[i]
    else break
  }
  if (best === null || !(best.nav > 0)) return null
  return round((latest.nav - best.nav) / best.nav * 100, 2)
}

/** Resolve a NAV for one date with nearest-trading-day options (port of nav_query). */
export function queryNAV(recordsDesc, date) {
  const ms = parseDate(date)
  if (ms === null) throw new Error('invalid date format, expected YYYY-MM-DD')
  const desc = sortDesc((Array.isArray(recordsDesc) ? recordsDesc : []).map(normaliseRecord))
  if (desc.length === 0) throw new Error('no history data available')
  let previous = null
  let next = null
  for (const record of desc) {
    const recordMs = parseDate(record.date)
    if (recordMs === null) continue
    if (record.date === date) {
      return {
        requested_date: date, is_trading_day: true,
        nav: record.nav, acc_nav: record.acc_nav, date: record.date, options: [],
      }
    }
    if (recordMs < ms) { if (previous === null) previous = record }
    else next = record
  }
  const options = []
  if (previous) options.push({ date: previous.date, nav: previous.nav, acc_nav: previous.acc_nav, label: 'previous trading day' })
  if (next) options.push({ date: next.date, nav: next.nav, acc_nav: next.acc_nav, label: 'next trading day' })
  return { requested_date: date, is_trading_day: false, options }
}
