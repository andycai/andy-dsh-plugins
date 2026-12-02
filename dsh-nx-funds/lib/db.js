/**
 * SQLite storage for the Funds workbench.
 *
 * The reference project ships a `data/fund.db` (SQLite, 3.6 MB) holding the
 * watchlist, NAV history, computed metrics, predictions, news and stock
 * positions. This module opens that schema — not a copy of the Go data types —
 * so a database migrated from the reference server keeps working here.
 *
 * The package seeds its copy of the database into the user's DSH data directory
 * on first run (`~/.dsh/data/dsh-nx-funds/fund.db`). The package copy is never
 * written to, so reinstalling the plugin cannot lose the migrated data.
 *
 * @module dsh-nx-funds/lib/db
 */

import { DatabaseSync } from 'node:sqlite'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** The reference project's schema. `IF NOT EXISTS` keeps it idempotent. */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS fund_static (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    company TEXT,
    fund_type TEXT,
    risk_level TEXT,
    inception_date TEXT,
    created_at TEXT,
    updated_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS fund_realtime (
    code TEXT PRIMARY KEY,
    last_nav REAL,
    last_nav_date TEXT,
    estimated_nav REAL,
    estimated_change_pct REAL,
    estimated_time TEXT,
    updated_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS fund_metrics (
    code TEXT PRIMARY KEY,
    latest_nav REAL,
    latest_date TEXT,
    data_days INTEGER,
    return_7d REAL,
    return_30d REAL,
    return_90d REAL,
    return_180d REAL,
    return_1y REAL,
    return_3y REAL,
    ma_20 REAL,
    ma_60 REAL,
    ma_120 REAL,
    ma_250 REAL,
    max_drawdown_1y REAL,
    max_drawdown_3y REAL,
    volatility_1y REAL,
    volatility_3y REAL,
    sharpe_1y REAL,
    sharpe_3y REAL,
    trend_signal TEXT,
    updated_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS fund_nav_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL,
    nav_date TEXT NOT NULL,
    nav REAL,
    acc_nav REAL,
    change_pct REAL,
    created_at TEXT,
    UNIQUE(code, nav_date)
  )`,
  `CREATE TABLE IF NOT EXISTS fund_watchlist (
    code TEXT PRIMARY KEY,
    tags TEXT,
    added_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS fund_holdings (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    name TEXT,
    action TEXT NOT NULL,
    nav REAL NOT NULL,
    shares REAL NOT NULL,
    amount REAL NOT NULL,
    traded_at TEXT NOT NULL,
    created_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS fund_prediction (
    code TEXT PRIMARY KEY,
    up_probability REAL,
    down_probability REAL,
    confidence TEXT,
    signals TEXT,
    calculated_at TEXT,
    nav_date TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS fund_stock_positions (
    code TEXT NOT NULL,
    stock_name TEXT NOT NULL,
    stock_code TEXT NOT NULL,
    ratio REAL,
    market_value REAL,
    report_date TEXT,
    updated_at TEXT,
    PRIMARY KEY (code, stock_code, report_date)
  )`,
  `CREATE TABLE IF NOT EXISTS fund_news (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    link TEXT NOT NULL UNIQUE,
    source TEXT,
    publish_time TEXT,
    fetched_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS system_version (
    key TEXT PRIMARY KEY,
    value INTEGER NOT NULL,
    updated_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS nx_meta (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS fund_nav_history_code_date ON fund_nav_history (code, nav_date DESC)`,
  `CREATE INDEX IF NOT EXISTS fund_news_publish ON fund_news (publish_time DESC)`,
  `INSERT OR IGNORE INTO system_version (key, value, updated_at) VALUES ('realtime_version', 0, '')`,
  `INSERT OR IGNORE INTO system_version (key, value, updated_at) VALUES ('metrics_version', 0, '')`,
  `INSERT OR IGNORE INTO system_version (key, value, updated_at) VALUES ('prediction_version', 0, '')`,
]

/** The DSH home directory (the same convention as the other workbenches). */
export function dshHome() {
  const configured = process.env.DSH_HOME
  return configured && configured !== '' ? configured : join(homedir(), '.dsh')
}

/** This workbench's writable data directory. */
export function defaultDataDir() {
  return join(dshHome(), 'data', 'dsh-nx-funds')
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/** Read and validate a JSON value, returning `fallback` on any problem. */
export function readJsonFile(path, fallback) {
  try {
    const raw = readFileSync(path, 'utf8')
    const value = JSON.parse(raw)
    return value ?? fallback
  } catch {
    return fallback
  }
}

/** Write a JSON document atomically (temp file + rename). */
export function writeJsonFile(path, value) {
  mkdirSync(dirname(path), { recursive: true })
  const temporary = path + '.tmp-' + process.pid
  writeFileSync(temporary, JSON.stringify(value, null, 2), 'utf8')
  renameSync(temporary, path)
}

/**
 * Make sure the database and tag config exist, seeding from the package copy
 * the first time. Returns where the live database lives and whether it was just
 * seeded.
 */
export function preparePaths({ dbPath, tagPath, seedDbPath, seedTagPath, logger } = {}) {
  const root = defaultDataDir()
  const liveDb = dbPath && String(dbPath).trim() !== '' ? String(dbPath) : join(root, 'fund.db')
  const liveTags = tagPath && String(tagPath).trim() !== '' ? String(tagPath) : join(root, 'tag.json')
  mkdirSync(dirname(liveDb), { recursive: true })
  mkdirSync(dirname(liveTags), { recursive: true })
  let seeded = false
  if (!existsSync(liveDb) && seedDbPath && existsSync(seedDbPath)) {
    copyFileSync(seedDbPath, liveDb)
    seeded = true
    logger?.info?.('[funds] seeded database from ' + seedDbPath)
  }
  if (!existsSync(liveTags) && seedTagPath && existsSync(seedTagPath)) {
    copyFileSync(seedTagPath, liveTags)
  }
  return { dbPath: liveDb, tagPath: liveTags, seeded, dataDir: root }
}

/**
 * Open the database and guarantee the schema exists.
 * @param {string} path
 * @param {{readOnly?: boolean}} [options]
 */
export function openDatabase(path, options = {}) {
  const db = new DatabaseSync(path, { readOnly: options.readOnly === true })
  try {
    db.exec('PRAGMA busy_timeout = 5000')
    db.exec('PRAGMA journal_mode = WAL')
    db.exec('PRAGMA synchronous = NORMAL')
    for (const statement of SCHEMA) db.exec(statement)
  } catch (error) {
    db.close()
    throw error
  }
  const statements = new Map()
  const prepare = sql => {
    let statement = statements.get(sql)
    if (statement === undefined) {
      statement = db.prepare(sql)
      statements.set(sql, statement)
    }
    return statement
  }
  const all = (sql, ...params) => prepare(sql).all(...params)
  const get = (sql, ...params) => prepare(sql).get(...params) ?? null
  const run = (sql, ...params) => prepare(sql).run(...params)
  const exec = sql => db.exec(sql)
  const close = () => {
    statements.clear()
    db.close()
  }
  const immediate = fn => {
    exec('BEGIN IMMEDIATE')
    try {
      const value = fn()
      exec('COMMIT')
      return value
    } catch (error) {
      try { exec('ROLLBACK') } catch {}
      throw error
    }
  }
  return { path, db, all, get, run, exec, close, immediate }
}

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}
const parseTags = value => {
  if (typeof value !== 'string' || value.trim() === '') return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.filter(item => typeof item === 'string') : []
  } catch {
    return []
  }
}
const tagsJson = tags => JSON.stringify(Array.isArray(tags) ? tags : [])

/**
 * A thin data-access layer over the reference schema. The Host half only talks
 * to the database through this object, which keeps the route code readable and
 * lets tests open a temporary database with the same API.
 */
export function createRepository(handle) {
  const { all, get, run, exec, immediate } = handle

  const version = key => toNumber(get('SELECT value FROM system_version WHERE key=?', key)?.value)
  const incrementVersion = key => {
    run("UPDATE system_version SET value=value+1, updated_at=? WHERE key=?", new Date().toISOString(), key)
    return version(key)
  }
  const versions = () => {
    const result = {}
    for (const row of all('SELECT key, value FROM system_version')) result[row.key] = toNumber(row.value)
    return result
  }
  const metaGet = key => get('SELECT value FROM nx_meta WHERE key=?', key)?.value ?? ''
  const metaSet = (key, value) => {
    run('INSERT INTO nx_meta (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at',
      key, String(value ?? ''), new Date().toISOString())
  }

  return {
    ...handle,
    version,
    incrementVersion,
    versions,
    metaGet,
    metaSet,

    watchlist() {
      return all('SELECT code, tags, added_at FROM fund_watchlist ORDER BY added_at ASC, code ASC').map(row => ({
        code: row.code, tags: parseTags(row.tags), added_at: row.added_at ?? '',
      }))
    },
    watchlistCodes() {
      return all('SELECT code FROM fund_watchlist ORDER BY added_at ASC, code ASC').map(row => row.code)
    },
    watchlistHas(code) {
      return get('SELECT 1 AS found FROM fund_watchlist WHERE code=?', code) !== null
    },
    addWatchlist(code, tags = []) {
      run('INSERT INTO fund_watchlist (code, tags, added_at) VALUES (?, ?, ?) ON CONFLICT(code) DO NOTHING',
        code, tagsJson(tags), new Date().toISOString())
    },
    setWatchlistTags(code, tags) {
      run('UPDATE fund_watchlist SET tags=? WHERE code=?', tagsJson(tags), code)
    },
    removeWatchlist(code) {
      return run('DELETE FROM fund_watchlist WHERE code=?', code).changes > 0
    },

    static(code) {
      return get('SELECT * FROM fund_static WHERE code=?', code)
    },
    allStatic() {
      return all('SELECT * FROM fund_static ORDER BY code')
    },
    upsertStatic(value) {
      run(`INSERT INTO fund_static (code, name, company, fund_type, risk_level, inception_date, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET name=excluded.name, company=excluded.company,
          fund_type=excluded.fund_type, risk_level=excluded.risk_level,
          inception_date=excluded.inception_date, updated_at=excluded.updated_at`,
      value.code, value.name ?? '', value.company ?? '', value.fund_type ?? '',
      value.risk_level ?? '', value.inception_date ?? '', value.created_at ?? new Date().toISOString(),
      value.updated_at ?? new Date().toISOString())
    },

    realtime(code) {
      return get('SELECT * FROM fund_realtime WHERE code=?', code)
    },
    allRealtime() {
      return all('SELECT * FROM fund_realtime')
    },
    upsertRealtime(value) {
      run(`INSERT INTO fund_realtime (code, last_nav, last_nav_date, estimated_nav, estimated_change_pct, estimated_time, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET last_nav=excluded.last_nav, last_nav_date=excluded.last_nav_date,
          estimated_nav=excluded.estimated_nav, estimated_change_pct=excluded.estimated_change_pct,
          estimated_time=excluded.estimated_time, updated_at=excluded.updated_at`,
      value.code, toNumber(value.last_nav), value.last_nav_date ?? '',
      toNumber(value.estimated_nav), toNumber(value.estimated_change_pct),
      value.estimated_time ?? '', value.updated_at ?? new Date().toISOString())
    },

    metrics(code) {
      return get('SELECT * FROM fund_metrics WHERE code=?', code)
    },
    allMetrics() {
      return all('SELECT * FROM fund_metrics')
    },
    upsertMetrics(value) {
      run(`INSERT INTO fund_metrics (code, latest_nav, latest_date, data_days,
          return_7d, return_30d, return_90d, return_180d, return_1y, return_3y,
          ma_20, ma_60, ma_120, ma_250, max_drawdown_1y, max_drawdown_3y,
          volatility_1y, volatility_3y, sharpe_1y, sharpe_3y, trend_signal, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET latest_nav=excluded.latest_nav, latest_date=excluded.latest_date,
          data_days=excluded.data_days, return_7d=excluded.return_7d, return_30d=excluded.return_30d,
          return_90d=excluded.return_90d, return_180d=excluded.return_180d, return_1y=excluded.return_1y,
          return_3y=excluded.return_3y, ma_20=excluded.ma_20, ma_60=excluded.ma_60,
          ma_120=excluded.ma_120, ma_250=excluded.ma_250, max_drawdown_1y=excluded.max_drawdown_1y,
          max_drawdown_3y=excluded.max_drawdown_3y, volatility_1y=excluded.volatility_1y,
          volatility_3y=excluded.volatility_3y, sharpe_1y=excluded.sharpe_1y, sharpe_3y=excluded.sharpe_3y,
          trend_signal=excluded.trend_signal, updated_at=excluded.updated_at`,
      value.code, toNumber(value.latest_nav), value.latest_date ?? '', toNumber(value.data_days),
      toNumber(value.return_7d), toNumber(value.return_30d), toNumber(value.return_90d),
      toNumber(value.return_180d), toNumber(value.return_1y), toNumber(value.return_3y),
      toNumber(value.ma_20), toNumber(value.ma_60), toNumber(value.ma_120), toNumber(value.ma_250),
      toNumber(value.max_drawdown_1y), toNumber(value.max_drawdown_3y),
      toNumber(value.volatility_1y), toNumber(value.volatility_3y),
      toNumber(value.sharpe_1y), toNumber(value.sharpe_3y),
      value.trend_signal ?? 'neutral', value.updated_at ?? new Date().toISOString())
    },

    history(code, limit = 0) {
      const sql = 'SELECT code, nav_date, nav, acc_nav, change_pct, created_at FROM fund_nav_history WHERE code=? ORDER BY nav_date DESC' +
        (limit > 0 ? ' LIMIT ' + String(Math.trunc(limit)) : '')
      return all(sql, code)
    },
    historyAsc(code) {
      return all('SELECT code, nav_date, nav, acc_nav, change_pct, created_at FROM fund_nav_history WHERE code=? ORDER BY nav_date ASC', code)
    },
    latestHistory(code) {
      return get('SELECT code, nav_date, nav, acc_nav, change_pct FROM fund_nav_history WHERE code=? ORDER BY nav_date DESC LIMIT 1', code)
    },
    upsertHistory(code, records, createdAt = new Date().toISOString()) {
      const statement = 'INSERT INTO fund_nav_history (code, nav_date, nav, acc_nav, change_pct, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(code, nav_date) DO UPDATE SET nav=excluded.nav, acc_nav=excluded.acc_nav, change_pct=excluded.change_pct'
      immediate(() => {
        for (const record of records) {
          run(statement, code, record.date, toNumber(record.nav), toNumber(record.acc_nav), toNumber(record.change_pct), createdAt)
        }
      })
    },
    historyCodes() {
      return all('SELECT code, COUNT(*) AS days, MAX(nav_date) AS last_date FROM fund_nav_history GROUP BY code')
    },

    prediction(code) {
      const row = get('SELECT * FROM fund_prediction WHERE code=?', code)
      if (row === null) return null
      return { ...row, signals: parseSignals(row.signals) }
    },
    allPredictions() {
      return all('SELECT * FROM fund_prediction').map(row => ({ ...row, signals: parseSignals(row.signals) }))
    },
    upsertPrediction(value) {
      run(`INSERT INTO fund_prediction (code, up_probability, down_probability, confidence, signals, calculated_at, nav_date)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET up_probability=excluded.up_probability,
          down_probability=excluded.down_probability, confidence=excluded.confidence,
          signals=excluded.signals, calculated_at=excluded.calculated_at, nav_date=excluded.nav_date`,
      value.code, toNumber(value.up_probability), toNumber(value.down_probability),
      value.confidence ?? 'low', JSON.stringify(isObject(value.signals) ? value.signals : {}),
      value.calculated_at ?? new Date().toISOString(), value.nav_date ?? '')
    },

    holdings() {
      return all('SELECT * FROM fund_holdings ORDER BY traded_at DESC, created_at DESC')
    },
    holding(id) {
      return get('SELECT * FROM fund_holdings WHERE id=?', id)
    },
    upsertHolding(value) {
      run(`INSERT INTO fund_holdings (id, code, name, action, nav, shares, amount, traded_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET code=excluded.code, name=excluded.name, action=excluded.action,
          nav=excluded.nav, shares=excluded.shares, amount=excluded.amount, traded_at=excluded.traded_at`,
      value.id, value.code, value.name ?? '', value.action,
      toNumber(value.nav), toNumber(value.shares), toNumber(value.amount),
      value.traded_at, value.created_at ?? new Date().toISOString())
    },
    deleteHolding(id) {
      return run('DELETE FROM fund_holdings WHERE id=?', id).changes > 0
    },

    positions(code) {
      return all(`SELECT * FROM fund_stock_positions WHERE code=? AND report_date=(
        SELECT report_date FROM fund_stock_positions WHERE code=? ORDER BY report_date DESC LIMIT 1
      ) ORDER BY ratio DESC`, code, code)
    },
    allPositions() {
      return all('SELECT * FROM fund_stock_positions')
    },
    upsertPosition(value) {
      run(`INSERT INTO fund_stock_positions (code, stock_name, stock_code, ratio, market_value, report_date, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(code, stock_code, report_date) DO UPDATE SET stock_name=excluded.stock_name,
          ratio=excluded.ratio, market_value=excluded.market_value, updated_at=excluded.updated_at`,
      value.code, value.stock_name, value.stock_code, toNumber(value.ratio),
      toNumber(value.market_value), value.report_date ?? '', value.updated_at ?? new Date().toISOString())
    },

    news(page = 1, pageSize = 20) {
      const currentPage = Math.max(1, Math.trunc(page) || 1)
      const size = Math.min(100, Math.max(1, Math.trunc(pageSize) || 20))
      const offset = (currentPage - 1) * size
      const total = toNumber(get('SELECT COUNT(*) AS total FROM fund_news')?.total)
      const items = all('SELECT * FROM fund_news ORDER BY publish_time DESC LIMIT ? OFFSET ?', size, offset)
      return { items, total, page: currentPage, pageSize: size, totalPages: Math.ceil(total / size) }
    },
    insertNews(value) {
      const result = run(`INSERT OR IGNORE INTO fund_news (title, link, source, publish_time, fetched_at)
        VALUES (?, ?, ?, ?, ?)`, value.title, value.link, value.source ?? '',
      value.publish_time ?? '', value.fetched_at ?? new Date().toISOString())
      return result.changes > 0
    },
    newsCount() {
      return toNumber(get('SELECT COUNT(*) AS total FROM fund_news')?.total)
    },
    lastNewsFetched() {
      return get('SELECT fetched_at FROM fund_news ORDER BY fetched_at DESC LIMIT 1')?.fetched_at ?? ''
    },

    counts() {
      return {
        watchlist: toNumber(get('SELECT COUNT(*) AS n FROM fund_watchlist')?.n),
        static: toNumber(get('SELECT COUNT(*) AS n FROM fund_static')?.n),
        historyDays: toNumber(get('SELECT COUNT(*) AS n FROM fund_nav_history')?.n),
        historyFunds: toNumber(get('SELECT COUNT(DISTINCT code) AS n FROM fund_nav_history')?.n),
        metrics: toNumber(get('SELECT COUNT(*) AS n FROM fund_metrics')?.n),
        predictions: toNumber(get('SELECT COUNT(*) AS n FROM fund_prediction')?.n),
        holdings: toNumber(get('SELECT COUNT(*) AS n FROM fund_holdings')?.n),
        positions: toNumber(get('SELECT COUNT(*) AS n FROM fund_stock_positions')?.n),
        news: toNumber(get('SELECT COUNT(*) AS n FROM fund_news')?.n),
      }
    },
    search(query, limit = 20) {
      const text = String(query ?? '').trim()
      if (text === '') return []
      const pattern = '%' + text.replace(/[%_]/g, match => '\\' + match) + '%'
      return all(`SELECT s.code, s.name, s.fund_type, s.company,
        w.code IS NOT NULL AS watched
        FROM fund_static s LEFT JOIN fund_watchlist w ON w.code = s.code
        WHERE s.code LIKE ? ESCAPE '\\' OR s.name LIKE ? ESCAPE '\\'
        ORDER BY (s.code = ?) DESC, watched DESC, s.code ASC LIMIT ?`, pattern, pattern, text, Math.min(50, Math.max(1, limit)))
    },
    staticByCodes(codes) {
      if (codes.length === 0) return []
      return all('SELECT * FROM fund_static WHERE code IN (' + codes.map(() => '?').join(',') + ')', ...codes)
    },
  }
}

function parseSignals(value) {
  if (typeof value !== 'string' || value.trim() === '') return {}
  try {
    const parsed = JSON.parse(value)
    return isObject(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

/** Read the tag catalogue (falling back to the reference default tags). */
export function readTags(tagPath) {
  const value = readJsonFile(tagPath, null)
  if (isObject(value) && Array.isArray(value.tags)) {
    return value.tags
      .filter(tag => isObject(tag) && typeof tag.id === 'string' && tag.id !== '')
      .map(tag => ({ id: tag.id, name: typeof tag.name === 'string' && tag.name !== '' ? tag.name : tag.id }))
  }
  return []
}
