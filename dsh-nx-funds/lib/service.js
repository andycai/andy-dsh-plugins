/**
 * Business logic for the Funds workbench.
 *
 * The service composes the SQLite repository, the ported analysis functions and
 * the upstream clients. It is deliberately independent of Cordis: the Host half
 * passes in a repository and this object can be exercised by the package tests
 * without a web server.
 *
 * @module dsh-nx-funds/lib/service
 */

import { randomUUID } from 'node:crypto'
import {
  chinaClock, chinaToday, computeAcceleration, computeProbability, computeRSI,
  computeStats, returnFromRecords, scoreFunds, queryNAV,
} from './stats.js'
import { readTags } from './db.js'
import * as remote from './remote.js'

const FUND_CODE = /^\d{6}$/
const TYPE_LABELS = { stock: '股票型', mixed: '混合型', index: '指数型', bond: '债券型' }
const TYPE_LIKE = { stock: '股票型%', mixed: '混合型%', index: '指数型%', bond: '债券型%' }
const RANKING_TTL = 5 * 60 * 1000

const num = (value, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}
const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits
const isoNow = () => new Date().toISOString()

function marketState(now = Date.now()) {
  const { hour, minute } = chinaClock(now)
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', weekday: 'short' }).format(new Date(now))
  const weekend = weekday === 'Sat' || weekday === 'Sun'
  const minutes = hour * 60 + minute
  const open = !weekend && minutes >= 9 * 60 + 30 && minutes < 15 * 60
  return {
    open,
    interval: open ? 10 : 60,
    date: chinaToday(now),
    time: String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0'),
    weekday,
    timezone: 'Asia/Shanghai',
  }
}

function parseTags(value) {
  if (Array.isArray(value)) return value.slice()
  if (typeof value !== 'string' || value.trim() === '') return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/** Turn DB history rows into the analysis record shape. */
function historyRecords(rows) {
  return (Array.isArray(rows) ? rows : []).map(row => ({
    date: row.nav_date,
    nav: num(row.nav),
    acc_nav: num(row.acc_nav),
    change_pct: num(row.change_pct),
  }))
}

function returnFromStats(stats, period) {
  const item = stats.returns.find(entry => entry.period === period)
  return item ? item.return_pct : null
}

function errorWithStatus(message, status, code = 'request-failed') {
  return Object.assign(new Error(message), { status, code })
}

/**
 * Create the service.
 * @param {object} options
 * @param {ReturnType<import('./db.js').createRepository>} options.repo
 * @param {string} [options.tagPath]
 * @param {object} [options.logger]
 * @param {{dbPath: string, tagPath: string, dataDir: string, seeded: boolean}} [options.storage]
 */
export function createService({ repo, tagPath = '', logger = console, storage = {} }) {
  const rankingCache = new Map()
  const syncState = {
    running: false,
    startedAt: '',
    finishedAt: '',
    step: '',
    stepIndex: 0,
    totalSteps: 5,
    steps: [],
    error: '',
  }

  function tags() {
    const list = readTags(tagPath)
    return list.length > 0 ? list : defaultTags()
  }
  function tagIds() {
    return new Set(tags().map(tag => tag.id))
  }

  function watchlistRows() {
    return repo.watchlist()
  }

  function historyFor(code, limit = 0) {
    return historyRecords(repo.history(code, limit))
  }

  function statsFor(code) {
    const staticRow = repo.static(code)
    const records = historyFor(code)
    const stats = computeStats(records, staticRow?.name ?? '')
    stats.code = code
    stats.name = staticRow?.name ?? ''
    const metrics = repo.metrics(code)
    if (metrics) stats.metrics = metrics
    return stats
  }

  function returnFor(code, days) {
    return returnFromRecords(historyFor(code), days)
  }

  function scoreGroup(codes) {
    const funds = []
    const histories = new Map()
    for (const code of codes) {
      const records = historyFor(code)
      histories.set(code, records)
      funds.push({ code, name: repo.static(code)?.name ?? '', records })
    }
    const scores = scoreFunds(funds)
    return { scores, histories }
  }

  function fundItem(row, staticRow, realtime, metrics, prediction) {
    const code = row.code
    const records = historyFor(code)
    const latest = records.length > 0 ? records[0] : null
    const previous = records.length > 1 ? records[1] : null
    const navChange = latest !== null && previous !== null && previous.nav > 0
      ? round((latest.nav - previous.nav) / previous.nav * 100, 2)
      : latest !== null ? num(latest.change_pct) : 0
    const estimatedNav = num(realtime?.estimated_nav)
    const hasEstimate = estimatedNav > 0 && String(realtime?.estimated_time ?? '') !== ''
    const change = hasEstimate ? num(realtime?.estimated_change_pct) : (latest ? num(latest.change_pct) || navChange : 0)
    return {
      code,
      name: staticRow?.name ?? '',
      fund_type: staticRow?.fund_type ?? '',
      company: staticRow?.company ?? '',
      tags: parseTags(row.tags),
      added_at: row.added_at ?? '',
      nav: num(realtime?.last_nav) || num(latest?.nav),
      nav_date: realtime?.last_nav_date ?? latest?.date ?? '',
      estimated_nav: hasEstimate ? estimatedNav : null,
      estimated_change_pct: hasEstimate ? num(realtime?.estimated_change_pct) : null,
      estimated_time: hasEstimate ? String(realtime?.estimated_time ?? '') : '',
      change,
      nav_change_pct: navChange,
      change_source: hasEstimate ? 'estimate' : 'nav',
      return_1w: returnFromRecords(records, 7),
      return_1m: returnFromRecords(records, 30),
      return_90d: metrics ? num(metrics.return_90d) : null,
      return_1y: metrics ? num(metrics.return_1y) : null,
      return_3y: metrics ? num(metrics.return_3y) : null,
      ma_20: metrics ? num(metrics.ma_20) : null,
      ma_60: metrics ? num(metrics.ma_60) : null,
      ma_120: metrics ? num(metrics.ma_120) : null,
      ma_250: metrics ? num(metrics.ma_250) : null,
      trend_signal: metrics?.trend_signal ?? null,
      sharpe_1y: metrics ? num(metrics.sharpe_1y) : null,
      max_drawdown_1y: metrics ? num(metrics.max_drawdown_1y) : null,
      volatility_1y: metrics ? num(metrics.volatility_1y) : null,
      data_days: metrics ? num(metrics.data_days) : records.length,
      up_probability: prediction ? num(prediction.up_probability) : null,
      confidence: prediction?.confidence ?? null,
      metrics_updated_at: metrics?.updated_at ?? '',
    }
  }

  function listFunds({ tag = '', query = '', sort = 'added' } = {}) {
    const rows = watchlistRows()
    const staticMap = new Map(repo.allStatic().map(row => [row.code, row]))
    const realtimeMap = new Map(repo.allRealtime().map(row => [row.code, row]))
    const metricsMap = new Map(repo.allMetrics().map(row => [row.code, row]))
    const predictionMap = new Map(repo.allPredictions().map(row => [row.code, row]))
    let items = rows.map(row => fundItem(
      row,
      staticMap.get(row.code),
      realtimeMap.get(row.code),
      metricsMap.get(row.code),
      predictionMap.get(row.code),
    ))
    const text = String(query).trim().toLowerCase()
    if (text !== '') {
      items = items.filter(item => item.code.includes(text) || item.name.toLowerCase().includes(text))
    }
    if (tag !== '') items = items.filter(item => item.tags.includes(tag))
    items.sort((a, b) => {
      if (sort === 'change') return b.change - a.change
      if (sort === 'name') return a.name.localeCompare(b.name, 'zh-CN')
      if (sort === 'code') return a.code.localeCompare(b.code)
      return String(b.added_at).localeCompare(String(a.added_at))
    })
    return { items, total: items.length, all: rows.length }
  }

  function fundDetail(code) {
    if (!FUND_CODE.test(String(code))) throw errorWithStatus('invalid fund code, must be 6 digits', 400, 'invalid-code')
    const staticRow = repo.static(code)
    const realtime = repo.realtime(code)
    const metrics = repo.metrics(code)
    const prediction = repo.prediction(code)
    const watch = repo.watchlist().find(row => row.code === code) ?? null
    const records = historyFor(code)
    const stats = computeStats(records, staticRow?.name ?? '')
    stats.code = code
    stats.name = staticRow?.name ?? ''
    if (metrics) stats.metrics = metrics
    return {
      code,
      name: staticRow?.name ?? '',
      fund_type: staticRow?.fund_type ?? '',
      company: staticRow?.company ?? '',
      risk_level: staticRow?.risk_level ?? '',
      inception_date: staticRow?.inception_date ?? '',
      watched: watch !== null,
      tags: parseTags(watch?.tags),
      realtime: realtime ?? null,
      metrics: metrics ?? null,
      prediction: prediction ?? null,
      stats,
      positions: repo.positions(code),
      history_days: records.length,
    }
  }

  function history(code, days = 0) {
    if (!FUND_CODE.test(String(code))) throw errorWithStatus('invalid fund code, must be 6 digits', 400, 'invalid-code')
    const rows = repo.history(code, Number(days) > 0 ? Number(days) : 0)
    return {
      code,
      name: repo.static(code)?.name ?? '',
      last_updated: rows[0]?.nav_date ?? '',
      records: historyRecords(rows),
    }
  }

  function prediction(code) {
    if (!FUND_CODE.test(String(code))) throw errorWithStatus('invalid fund code, must be 6 digits', 400, 'invalid-code')
    const records = historyFor(code)
    if (records.length < 5) {
      return { fund_code: code, fund_name: repo.static(code)?.name ?? '', up_probability: 0, down_probability: 0, confidence: 'low', signals: {} }
    }
    const codes = watchlistRows().map(row => row.code)
    if (!codes.includes(code)) codes.push(code)
    const { scores, histories } = scoreGroup(codes)
    const score = scores.find(item => item.fund_code === code)
    const stats = computeStats(histories.get(code) ?? records, repo.static(code)?.name ?? '')
    if (score === undefined) {
      return { fund_code: code, fund_name: repo.static(code)?.name ?? '', up_probability: 0, down_probability: 0, confidence: 'low', signals: {} }
    }
    const computed = computeProbability(score, returnFromStats(stats, '7d'), returnFromStats(stats, '30d'),
      computeRSI(histories.get(code) ?? records, 14), computeAcceleration(histories.get(code) ?? records))
    return {
      fund_code: code,
      fund_name: repo.static(code)?.name ?? '',
      ...computed,
    }
  }

  function search(query, { remoteFallback = true } = {}) {
    const text = String(query ?? '').trim()
    if (text === '') return { items: [], source: 'local' }
    const local = repo.search(text, 20).map(row => ({
      code: row.code,
      name: row.name,
      type: row.fund_type ?? '',
      watched: Number(row.watched) === 1,
      source: 'local',
    }))
    if (local.length > 0 || !remoteFallback) return { items: local, source: 'local' }
    return { items: local, source: 'local' }
  }

  async function searchWithRemote(query) {
    const local = search(query, { remoteFallback: false })
    const text = String(query ?? '').trim()
    if (local.items.length >= 3 || text.length < 2 || FUND_CODE.test(text)) return local
    try {
      const rows = await remote.searchFunds(query)
      const seen = new Set(local.items.map(item => item.code))
      const merged = local.items.slice()
      for (const row of rows) {
        if (seen.has(row.code)) continue
        merged.push({ ...row, watched: repo.watchlistHas(row.code), source: 'upstream' })
      }
      return { items: merged.slice(0, 20), source: merged.length > local.items.length ? 'mixed' : 'local' }
    } catch {
      return local
    }
  }

  async function ensureStatic(code) {
    const existing = repo.static(code)
    try {
      const info = await remote.fetchFund(code)
      const now = isoNow()
      repo.upsertStatic({
        code,
        name: info.name,
        company: existing?.company ?? '',
        fund_type: existing?.fund_type ?? '',
        risk_level: existing?.risk_level ?? '',
        inception_date: existing?.inception_date ?? '',
        created_at: existing?.created_at ?? now,
        updated_at: now,
      })
      repo.upsertRealtime({
        code,
        last_nav: info.last_nav,
        last_nav_date: info.last_nav_date,
        estimated_nav: info.estimated_nav ?? 0,
        estimated_change_pct: info.estimated_change_pct ?? 0,
        estimated_time: info.estimated_time ?? '',
        updated_at: now,
      })
      return { ...existing, ...info, code }
    } catch (error) {
      if (existing !== null) return existing
      throw errorWithStatus('fund not found or unavailable: ' + String(error?.message ?? error), 404, 'fund-not-found')
    }
  }

  async function addFund(code) {
    const value = String(code ?? '').trim()
    if (!FUND_CODE.test(value)) throw errorWithStatus('invalid fund code, must be 6 digits', 400, 'invalid-code')
    if (repo.watchlistHas(value)) throw errorWithStatus('fund already in watchlist', 409, 'already-watched')
    let staticRow = repo.static(value)
    if (staticRow === null) staticRow = await ensureStatic(value)
    repo.addWatchlist(value)
    void ensureHistory(value).catch(error => logger?.warn?.('[funds] background history failed for ' + value + ': ' + String(error?.message ?? error)))
    return { code: value, name: staticRow?.name ?? '', tags: [] }
  }

  function removeFund(code) {
    if (!FUND_CODE.test(String(code))) throw errorWithStatus('invalid fund code, must be 6 digits', 400, 'invalid-code')
    const removed = repo.removeWatchlist(code)
    if (!removed) throw errorWithStatus('fund not in watchlist', 404, 'not-watched')
    return { removed: true }
  }

  function setTags(code, list) {
    const value = String(code ?? '')
    if (!FUND_CODE.test(value)) throw errorWithStatus('invalid fund code, must be 6 digits', 400, 'invalid-code')
    if (!repo.watchlistHas(value)) throw errorWithStatus('fund not in watchlist', 404, 'not-watched')
    const known = tagIds()
    const next = []
    for (const raw of Array.isArray(list) ? list : []) {
      const tag = String(raw)
      if (!known.has(tag)) throw errorWithStatus('invalid tag: ' + tag, 400, 'invalid-tag')
      if (!next.includes(tag)) next.push(tag)
    }
    repo.setWatchlistTags(value, next)
    return next
  }

  async function ensureHistory(code, { years = 3 } = {}) {
    const latest = repo.latestHistory(code)
    const today = chinaToday()
    let startDate
    if (latest === null) {
      const date = new Date(Date.now() - years * 365 * 86_400_000)
      startDate = date.toISOString().slice(0, 10)
    } else {
      if (latest.nav_date >= today) return { fetched: 0, skipped: true }
      const date = new Date(Date.parse(latest.nav_date + 'T00:00:00Z') + 86_400_000)
      startDate = date.toISOString().slice(0, 10)
    }
    if (startDate > today) return { fetched: 0, skipped: true }
    const records = await remote.fetchHistory(code, startDate, today)
    if (records.length > 0) repo.upsertHistory(code, records)
    return { fetched: records.length, skipped: false }
  }

  function computeMetricsForAll() {
    const codes = watchlistRows().map(row => row.code)
    let updated = 0
    for (const code of codes) {
      const records = historyFor(code)
      if (records.length === 0) continue
      const stats = computeStats(records, repo.static(code)?.name ?? '')
      if (stats.data_days < 5) continue
      repo.upsertMetrics({
        code,
        latest_nav: stats.latest_nav,
        latest_date: stats.latest_date,
        data_days: stats.data_days,
        return_7d: returnFromStats(stats, '7d') ?? 0,
        return_30d: returnFromStats(stats, '30d') ?? 0,
        return_90d: returnFromStats(stats, '90d') ?? 0,
        return_180d: returnFromStats(stats, '180d') ?? 0,
        return_1y: returnFromStats(stats, '1y') ?? 0,
        return_3y: returnFromStats(stats, '3y') ?? 0,
        ma_20: maValue(stats, 20),
        ma_60: maValue(stats, 60),
        ma_120: maValue(stats, 120),
        ma_250: maValue(stats, 250),
        max_drawdown_1y: stats.drawdown_1y.max_drawdown_pct,
        max_drawdown_3y: stats.drawdown_3y.max_drawdown_pct,
        volatility_1y: stats.volatility_1y,
        volatility_3y: stats.volatility_3y,
        sharpe_1y: stats.sharpe_1y,
        sharpe_3y: stats.sharpe_3y,
        trend_signal: stats.trend_signal,
        updated_at: isoNow(),
      })
      updated += 1
    }
    repo.incrementVersion('metrics_version')
    return { updated }
  }

  function computePredictionsForAll() {
    const codes = watchlistRows().map(row => row.code).filter(code => historyFor(code).length >= 5)
    if (codes.length === 0) return { updated: 0 }
    const { scores, histories } = scoreGroup(codes)
    const byCode = new Map(scores.map(score => [score.fund_code, score]))
    let updated = 0
    for (const code of codes) {
      const score = byCode.get(code)
      if (score === undefined) continue
      const records = histories.get(code) ?? []
      const stats = computeStats(records, repo.static(code)?.name ?? '')
      const computed = computeProbability(score, returnFromStats(stats, '7d'), returnFromStats(stats, '30d'),
        computeRSI(records, 14), computeAcceleration(records))
      repo.upsertPrediction({
        code,
        up_probability: computed.up_probability,
        down_probability: computed.down_probability,
        confidence: computed.confidence,
        signals: computed.signals,
        calculated_at: isoNow(),
        nav_date: records[0]?.date ?? '',
      })
      updated += 1
    }
    repo.incrementVersion('prediction_version')
    return { updated }
  }

  async function ranking(type = 'stock') {
    const kind = TYPE_LABELS[type] ? type : 'stock'
    const cached = rankingCache.get(kind)
    if (cached !== undefined && Date.now() - cached.at < RANKING_TTL) return cached.value
    try {
      const items = (await remote.fetchRanking(kind, 30)).map(item => ({ ...item, watched: repo.watchlistHas(item.code) }))
      const value = { items, source: 'upstream', warning: '', fetched_at: isoNow() }
      rankingCache.set(kind, { at: Date.now(), value })
      return value
    } catch (error) {
      logger?.warn?.('[funds] ranking upstream failed: ' + String(error?.message ?? error))
      const items = localRanking(kind)
      return {
        items,
        source: 'local',
        warning: 'Upstream ranking unavailable; showing the locally cached universe.',
        fetched_at: isoNow(),
      }
    }
  }

  function localRanking(type) {
    const staticMap = new Map(repo.allStatic().map(row => [row.code, row]))
    const prefix = TYPE_LIKE[type] ?? TYPE_LIKE.stock
    return repo.allMetrics()
      .filter(metric => (staticMap.get(metric.code)?.fund_type ?? '').startsWith(prefix.slice(0, -1)))
      .map(metric => ({
        code: metric.code,
        name: staticMap.get(metric.code)?.name ?? metric.code,
        type,
        nav: num(metric.latest_nav),
        acc_nav: num(metric.latest_nav),
        daily_change: 0,
        week_return: num(metric.return_7d),
        month_return: num(metric.return_30d),
        quarter_return: num(metric.return_90d),
        halfyear_return: num(metric.return_180d),
        year_return: num(metric.return_1y),
        twoyear_return: 0,
        threeyear_return: num(metric.return_3y),
        thisyear_return: 0,
        since_return: num(metric.return_3y),
        watched: repo.watchlistHas(metric.code),
      }))
      .filter(item => item.year_return !== 0 || item.week_return !== 0)
      .sort((a, b) => b.year_return - a.year_return)
      .slice(0, 30)
  }

  async function recommendation({ scope = 'market', type = 'stock' } = {}) {
    const kind = TYPE_LABELS[type] ? type : 'stock'
    let codes = []
    let source = 'local'
    let warning = ''
    const names = new Map()
    if (scope === 'watchlist') {
      codes = watchlistRows().map(row => row.code)
      source = 'watchlist'
    } else {
      try {
        const ranked = await remote.fetchRanking(kind, 30)
        codes = ranked.map(item => item.code)
        for (const item of ranked) names.set(item.code, item.name)
        source = 'upstream'
      } catch (error) {
        warning = 'Upstream ranking unavailable; showing the locally cached universe.'
        const prefix = TYPE_LIKE[kind].slice(0, -1)
        const staticRows = repo.allStatic().filter(row => (row.fund_type ?? '').startsWith(prefix))
        codes = staticRows.map(row => row.code)
        for (const row of staticRows) names.set(row.code, row.name)
      }
    }
    const unique = [...new Set(codes)]
    const funds = []
    for (const code of unique) {
      const records = historyFor(code)
      const name = names.get(code) ?? repo.static(code)?.name ?? code
      if (records.length < 5) continue
      funds.push({ code, name, records })
    }
    // Live ranking codes are often not in the migrated database. Supplement the
    // peer group from the local universe so the page still has something to
    // compare instead of silently returning an empty list online.
    if (scope === 'market' && source === 'upstream' && funds.length < 10) {
      const prefix = TYPE_LIKE[kind].slice(0, -1)
      let supplemented = false
      for (const row of repo.allStatic()) {
        if (funds.length >= 30) break
        if (!(row.fund_type ?? '').startsWith(prefix)) continue
        if (funds.some(fund => fund.code === row.code)) continue
        const records = historyFor(row.code)
        if (records.length < 5) continue
        funds.push({ code: row.code, name: row.name, records })
        if (!names.has(row.code)) names.set(row.code, row.name)
        supplemented = true
      }
      if (supplemented) {
        source = 'mixed'
        if (warning === '') warning = 'Live ranking is combined with the locally cached universe for scoring.'
      }
    }
    if (funds.length === 0) return { items: [], source, warning, scope, type: kind }
    const scores = scoreFunds(funds)
    const items = scores.map(score => {
      const records = funds.find(fund => fund.code === score.fund_code)?.records ?? []
      const stats = computeStats(records, score.fund_name)
      return {
        ...score,
        fund_name: score.fund_name || repo.static(score.fund_code)?.name || score.fund_code,
        watched: repo.watchlistHas(score.fund_code),
        nav: stats.latest_nav,
        nav_date: stats.latest_date,
        data_days: stats.data_days,
        up_probability: null,
        return_1w: returnFromStats(stats, '7d'),
        return_1m: returnFromStats(stats, '30d'),
        return_1y: returnFromStats(stats, '1y'),
      }
    })
    return { items, source, warning, scope, type: kind }
  }

  function holdings() {
    const rows = repo.holdings()
    const groups = new Map()
    for (const row of rows) {
      let group = groups.get(row.code)
      if (group === undefined) {
        group = {
          fund_code: row.code,
          fund_name: row.name ?? '',
          total_shares: 0,
          total_invest: 0,
          transactions: [],
        }
        groups.set(row.code, group)
      }
      const amount = num(row.amount)
      const shares = num(row.shares)
      if (row.action === 'buy') {
        group.total_shares += shares
        group.total_invest += amount
      } else {
        group.total_shares -= shares
        group.total_invest -= amount
      }
      group.transactions.push({
        id: row.id,
        fund_code: row.code,
        fund_name: row.name ?? '',
        type: row.action,
        amount,
        shares,
        nav: num(row.nav),
        traded_at: row.traded_at,
        created_at: row.created_at,
      })
    }
    const items = []
    for (const group of groups.values()) {
      if (group.total_shares <= 0) continue
      const staticRow = repo.static(group.fund_code)
      const realtime = repo.realtime(group.fund_code)
      const latest = repo.latestHistory(group.fund_code)
      const nav = num(realtime?.last_nav) || num(latest?.nav)
      const estimatedNav = num(realtime?.estimated_nav)
      const currentNav = estimatedNav > 0 ? estimatedNav : nav
      const currentValue = group.total_shares * currentNav
      const profit = currentValue - group.total_invest
      items.push({
        fund_code: group.fund_code,
        fund_name: group.fund_name || staticRow?.name || group.fund_code,
        total_shares: round(group.total_shares, 4),
        avg_cost: group.total_shares > 0 ? round(group.total_invest / group.total_shares, 4) : 0,
        total_invest: round(group.total_invest, 2),
        current_nav: round(nav, 4),
        estimated_nav: estimatedNav > 0 ? round(estimatedNav, 4) : null,
        estimated_change_pct: realtime ? round(num(realtime.estimated_change_pct), 2) : null,
        current_value: round(currentValue, 2),
        profit: round(profit, 2),
        profit_pct: group.total_invest > 0 ? round(profit / group.total_invest * 100, 2) : 0,
        transactions: group.transactions,
      })
    }
    items.sort((a, b) => b.current_value - a.current_value)
    const totalInvest = items.reduce((sum, item) => sum + item.total_invest, 0)
    const totalValue = items.reduce((sum, item) => sum + item.current_value, 0)
    return {
      items,
      summary: {
        funds: items.length,
        total_invest: round(totalInvest, 2),
        current_value: round(totalValue, 2),
        profit: round(totalValue - totalInvest, 2),
        profit_pct: totalInvest > 0 ? round((totalValue - totalInvest) / totalInvest * 100, 2) : 0,
      },
    }
  }

  function addHolding(input) {
    const code = String(input?.fund_code ?? '').trim()
    if (!FUND_CODE.test(code)) throw errorWithStatus('invalid fund code, must be 6 digits', 400, 'invalid-code')
    const type = String(input?.type ?? '')
    if (type !== 'buy' && type !== 'sell') throw errorWithStatus("invalid type, must be 'buy' or 'sell'", 400, 'invalid-type')
    const amount = Number(input?.amount)
    if (!(amount > 0)) throw errorWithStatus('amount must be positive', 400, 'invalid-amount')
    const nav = Number(input?.nav)
    if (!(nav > 0)) throw errorWithStatus('NAV must be positive', 400, 'invalid-nav')
    const date = String(input?.date ?? '').trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw errorWithStatus('date is required (YYYY-MM-DD)', 400, 'invalid-date')
    if (type === 'sell') {
      const current = holdings().items.find(item => item.fund_code === code)
      const requested = amount / nav
      if (current === undefined || requested > current.total_shares) {
        throw errorWithStatus('insufficient shares: requesting ' + requested.toFixed(4) + ' but only have ' + (current?.total_shares ?? 0).toFixed(4), 400, 'insufficient-shares')
      }
    }
    const id = randomUUID()
    const shares = amount / nav
    const name = String(input?.fund_name ?? '') || repo.static(code)?.name || code
    const transaction = {
      id, fund_code: code, fund_name: name, type, amount, shares, nav, traded_at: date, created_at: isoNow(),
    }
    repo.upsertHolding({
      id, code, name, action: type, nav, shares, amount, traded_at: date, created_at: transaction.created_at,
    })
    return transaction
  }

  function deleteHolding(id) {
    const value = String(id ?? '')
    if (value === '') throw errorWithStatus('missing transaction id', 400, 'missing-id')
    if (!repo.deleteHolding(value)) throw errorWithStatus('transaction not found', 404, 'not-found')
    return { removed: true }
  }

  function queryNav(code, date) {
    if (!FUND_CODE.test(String(code))) throw errorWithStatus('invalid fund code, must be 6 digits', 400, 'invalid-code')
    const records = historyFor(code)
    if (records.length === 0) throw errorWithStatus('no NAV history for this fund', 404, 'no-history')
    try {
      return { fund_code: code, ...queryNAV(records, date) }
    } catch (error) {
      throw errorWithStatus(String(error?.message ?? error), 400, 'invalid-date')
    }
  }

  function positions() {
    const watchlist = watchlistRows()
    const staticMap = new Map(repo.allStatic().map(row => [row.code, row]))
    const realtimeMap = new Map(repo.allRealtime().map(row => [row.code, row]))
    const funds = []
    const stockToFunds = new Map()
    for (const row of watchlist) {
      const positions = repo.positions(row.code)
      const stocks = positions.map(position => ({
        code: position.stock_code,
        name: position.stock_name,
        ratio: round(num(position.ratio), 2),
        count: 1,
        sharedBy: [],
      }))
      for (const stock of stocks) {
        if (stock.code === '') continue
        let set = stockToFunds.get(stock.code)
        if (set === undefined) { set = new Set(); stockToFunds.set(stock.code, set) }
        set.add(row.code)
      }
      funds.push({
        code: row.code,
        name: staticMap.get(row.code)?.name ?? row.code,
        last_nav: num(realtimeMap.get(row.code)?.last_nav),
        change_pct: num(realtimeMap.get(row.code)?.estimated_change_pct),
        report_date: positions[0]?.report_date ?? '',
        stocks,
      })
    }
    for (const fund of funds) {
      for (const stock of fund.stocks) {
        const set = stockToFunds.get(stock.code)
        stock.count = set?.size ?? 1
        stock.sharedBy = set ? [...set] : []
      }
    }
    return { funds, generated_at: isoNow() }
  }

  function news(page = 1, pageSize = 20) {
    const value = repo.news(page, pageSize)
    return { ...value, last_fetched: repo.lastNewsFetched() }
  }

  async function fetchNews() {
    const rows = await remote.fetchNews()
    let inserted = 0
    const now = new Date().toISOString()
    for (const row of rows) {
      if (repo.insertNews({ ...row, fetched_at: now })) inserted += 1
    }
    return { new_count: inserted, total_count: repo.newsCount(), fetched_at: now }
  }

  async function newsContent(url) {
    if (!remote.isAllowedNewsUrl(url)) throw errorWithStatus('unsupported news URL', 400, 'invalid-url')
    const content = await remote.fetchNewsContent(url)
    const title = content.split('\n')[0]?.slice(0, 120) ?? ''
    return { title, content, link: url }
  }

  function state() {
    return {
      market: marketState(),
      counts: repo.counts(),
      versions: repo.versions(),
      tags: tags(),
      storage: {
        db_path: storage.dbPath ?? repo.path ?? '',
        tag_path: storage.tagPath ?? tagPath,
        data_dir: storage.dataDir ?? '',
        seeded: storage.seeded === true,
      },
      last_sync: repo.metaGet('last_sync'),
      last_news_fetch: repo.lastNewsFetched(),
      sync: syncSnapshot(),
    }
  }

  function syncSnapshot() {
    return {
      running: syncState.running,
      started_at: syncState.startedAt,
      finished_at: syncState.finishedAt,
      step: syncState.step,
      step_index: syncState.stepIndex,
      total_steps: syncState.totalSteps,
      steps: syncState.steps.slice(),
      error: syncState.error,
    }
  }

  async function runSync() {
    syncState.running = true
    syncState.startedAt = isoNow()
    syncState.finishedAt = ''
    syncState.error = ''
    syncState.steps = []
    const codes = watchlistRows().map(row => row.code)
    const steps = [
      ['realtime', async () => syncRealtime(codes)],
      ['history', async () => syncHistory(codes)],
      ['metrics', async () => computeMetricsForAll()],
      ['predictions', async () => computePredictionsForAll()],
      ['news', async () => fetchNews()],
    ]
    syncState.totalSteps = steps.length
    for (let index = 0; index < steps.length; index += 1) {
      const [name, run] = steps[index]
      syncState.step = name
      syncState.stepIndex = index + 1
      const startedAt = Date.now()
      try {
        const value = await run()
        syncState.steps.push({ name, ok: true, value, ms: Date.now() - startedAt })
      } catch (error) {
        logger?.warn?.('[funds] sync step ' + name + ' failed: ' + String(error?.message ?? error))
        syncState.steps.push({ name, ok: false, error: String(error?.message ?? error), ms: Date.now() - startedAt })
      }
    }
    syncState.running = false
    syncState.step = 'done'
    syncState.finishedAt = isoNow()
    const failed = syncState.steps.filter(step => step.ok !== true)
    syncState.error = failed.length > 0 ? failed.map(step => step.name + ': ' + step.error).join('; ') : ''
    repo.metaSet('last_sync', syncState.finishedAt)
    return syncSnapshot()
  }

  async function syncRealtime(codes) {
    if (codes.length === 0) return { updated: 0, failed: 0 }
    const now = isoNow()
    let updated = 0
    let failed = 0
    const failures = []
    const queue = codes.slice()
    const workers = Array.from({ length: Math.min(6, queue.length) }, async () => {
      for (;;) {
        const code = queue.shift()
        if (code === undefined) return
        try {
          const info = await remote.fetchFund(code)
          const existing = repo.static(code)
          repo.upsertStatic({
            code,
            name: info.name,
            company: existing?.company ?? '',
            fund_type: existing?.fund_type ?? '',
            risk_level: existing?.risk_level ?? '',
            inception_date: existing?.inception_date ?? '',
            created_at: existing?.created_at ?? now,
            updated_at: now,
          })
          repo.upsertRealtime({
            code,
            last_nav: info.last_nav,
            last_nav_date: info.last_nav_date,
            estimated_nav: info.estimated_nav ?? 0,
            estimated_change_pct: info.estimated_change_pct ?? 0,
            estimated_time: info.estimated_time ?? '',
            updated_at: now,
          })
          if (info.estimated_nav !== null && info.estimated_nav > 0 && info.estimated_time !== '') {
            repo.upsertHistory(code, [{
              date: chinaToday(),
              nav: info.estimated_nav,
              acc_nav: info.estimated_nav,
              change_pct: info.estimated_change_pct ?? 0,
            }], now)
          }
          updated += 1
        } catch (error) {
          failed += 1
          if (failures.length < 5) failures.push(code + ': ' + String(error?.message ?? error))
        }
      }
    })
    await Promise.all(workers)
    repo.incrementVersion('realtime_version')
    return { updated, failed, failures }
  }

  async function syncHistory(codes) {
    let fetched = 0
    let skipped = 0
    let failed = 0
    const failures = []
    const queue = codes.slice()
    const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
      for (;;) {
        const code = queue.shift()
        if (code === undefined) return
        try {
          const result = await ensureHistory(code)
          if (result.skipped) skipped += 1
          else fetched += result.fetched
        } catch (error) {
          failed += 1
          if (failures.length < 5) failures.push(code + ': ' + String(error?.message ?? error))
        }
      }
    })
    await Promise.all(workers)
    return { fetched, skipped, failed, failures }
  }

  function startSync() {
    if (syncState.running) throw errorWithStatus('data sync already in progress', 409, 'sync-in-progress')
    void runSync().catch(error => {
      syncState.running = false
      syncState.step = 'failed'
      syncState.finishedAt = isoNow()
      syncState.error = String(error?.message ?? error)
      logger?.warn?.('[funds] sync failed: ' + syncState.error)
    })
    return syncSnapshot()
  }

  function computeMetrics() {
    const value = computeMetricsForAll()
    return { ...value, version: repo.version('metrics_version') }
  }

  function computePredictions() {
    const value = computePredictionsForAll()
    return { ...value, version: repo.version('prediction_version') }
  }

  return {
    state,
    listFunds,
    fundDetail,
    history,
    stats: statsFor,
    prediction,
    ranking,
    recommendation,
    holdings,
    addHolding,
    deleteHolding,
    queryNav,
    positions,
    news,
    fetchNews,
    newsContent,
    addFund,
    removeFund,
    setTags,
    search: searchWithRemote,
    startSync,
    syncSnapshot,
    computeMetrics,
    computePredictions,
    market: marketState,
  }
}

function maValue(stats, period) {
  const item = stats.moving_averages.find(ma => ma.period === period)
  return item ? item.value : 0
}

/** Fallback tag catalogue when the migrated tag.json is missing. */
export function defaultTags() {
  return [
    { id: 'bought', name: 'bought' },
    { id: 'bond', name: 'bond' },
    { id: 'cpo', name: 'cpo' },
    { id: 'index', name: 'index' },
    { id: 'infrastructure', name: 'infrastructure' },
    { id: 'manufacture', name: 'manufacture' },
    { id: 'mixed', name: 'mixed' },
  ]
}

export { marketState, FUND_CODE }
