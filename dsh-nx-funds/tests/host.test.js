/**
 * The Host half against a real copy of the migrated database.
 *
 * The tests never touch the user's data: `preparePaths` seeds the bundled
 * `data/fund.db` into a temporary directory, and every write happens there.
 */

import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath } from 'node:url'

import { createRepository, openDatabase, preparePaths } from '../lib/db.js'
import { createService } from '../lib/service.js'
import { PREFIX, createRouter } from '../index.js'

const here = dirname(fileURLToPath(import.meta.url))
const directory = mkdtempSync(join(tmpdir(), 'dsh-nx-funds-test-'))
const paths = preparePaths({
  dbPath: join(directory, 'fund.db'),
  tagPath: join(directory, 'tag.json'),
  seedDbPath: join(here, '..', 'data', 'fund.db'),
  seedTagPath: join(here, '..', 'data', 'tag.json'),
})
const handle = openDatabase(paths.dbPath)
const repo = createRepository(handle)
const service = createService({ repo, tagPath: paths.tagPath, storage: paths })

after(() => {
  handle.close()
  rmSync(directory, { recursive: true, force: true })
})

test('the bundled database is migrated on first start', () => {
  assert.equal(paths.seeded, true)
  const counts = service.state().counts
  assert.ok(counts.watchlist >= 50, 'watchlist rows migrated')
  assert.ok(counts.historyDays >= 10_000, 'NAV history migrated')
  assert.ok(counts.historyFunds >= 50, 'history covers the universe')
  assert.ok(counts.metrics >= 50, 'metrics migrated')
  assert.ok(counts.predictions >= 50, 'forecasts migrated')
  assert.ok(counts.positions >= 100, 'stock positions migrated')
  assert.ok(counts.news >= 100, 'news migrated')
  assert.ok(paths.dbPath.endsWith(join('fund.db')))
  assert.equal(service.state().storage.seeded, true)
})

test('the watchlist joins realtime, metrics and tags', () => {
  const value = service.listFunds()
  assert.equal(value.items.length, value.total)
  assert.ok(value.total >= 50)
  const item = value.items.find(row => row.code === '001407')
  assert.ok(item !== undefined)
  assert.ok(item.name.length > 0)
  assert.ok(item.nav > 0)
  assert.ok(Array.isArray(item.tags))
  assert.ok(item.return_1w === null || Number.isFinite(item.return_1w))
  assert.ok(item.return_1m === null || Number.isFinite(item.return_1m))
  assert.ok(item.change_source === 'estimate' || item.change_source === 'nav')
})

test('statistics match the reference indicator set', () => {
  const stats = service.stats('001407')
  assert.ok(stats.data_days > 400)
  assert.ok(stats.latest_nav > 0)
  assert.ok(stats.returns.length >= 3)
  assert.ok(stats.moving_averages.length >= 3)
  assert.ok(stats.drawdown_1y.max_drawdown_pct > 0)
  assert.ok(stats.volatility_1y > 0)
  assert.ok(['bullish', 'bearish', 'neutral'].includes(stats.trend_signal))
  assert.ok(stats.recent_records.length > 0)
})

test('a fund detail includes positions and a coherent forecast', () => {
  const detail = service.fundDetail('001407')
  assert.equal(detail.code, '001407')
  assert.ok(detail.positions.length > 0)
  assert.ok(detail.stats.data_days > 0)
  const prediction = service.prediction('001407')
  assert.ok(prediction.up_probability >= 5 && prediction.up_probability <= 95)
  assert.ok(Math.abs(prediction.up_probability + prediction.down_probability - 100) < 0.5)
  assert.ok(['low', 'medium', 'high'].includes(prediction.confidence))
  assert.ok(prediction.signals.rsi >= 0 && prediction.signals.rsi <= 100)
})

test('history is newest first and NAV lookup finds exact trading days', () => {
  const value = service.history('001407', 10)
  assert.equal(value.records.length, 10)
  assert.ok(value.records[0].date >= value.records[1].date)
  const lookup = service.queryNav('001407', '2026-12-01')
  assert.equal(lookup.is_trading_day, true)
  assert.ok(lookup.nav > 0)
  const missing = service.queryNav('001407', '2026-12-02')
  assert.equal(missing.is_trading_day, true)
  assert.throws(() => service.queryNav('001407', '2026-13-01'))
})

test('recommendations score the watchlist without the network', async () => {
  const value = await service.recommendation({ scope: 'watchlist', type: 'stock' })
  assert.ok(value.items.length >= 20)
  assert.ok(value.items[0].composite_score >= value.items[1].composite_score)
  assert.ok(value.items[0].calmar_score >= 0)
  assert.ok(value.items[0].fund_name.length > 0)
})

test('tags are validated against the migrated catalogue', () => {
  const before = service.fundDetail('001407').tags
  assert.deepEqual(service.setTags('001407', ['mixed']), ['mixed'])
  assert.deepEqual(service.fundDetail('001407').tags, ['mixed'])
  assert.throws(() => service.setTags('001407', ['not-a-tag']), /invalid tag/u)
  service.setTags('001407', before)
})

test('the holdings ledger computes cost, value and P/L, and guards oversells', () => {
  const buy = service.addHolding({
    fund_code: '001407', fund_name: '景顺长城稳健回报混合C', type: 'buy',
    amount: 10_000, nav: 4, date: '2026-11-20',
  })
  assert.ok(buy.id.length > 0)
  let value = service.holdings()
  assert.equal(value.items.length, 1)
  assert.equal(value.items[0].total_shares, 2500)
  assert.equal(value.items[0].total_invest, 10_000)
  assert.throws(() => service.addHolding({
    fund_code: '001407', type: 'sell', amount: 20_000, nav: 4, date: '2026-11-21',
  }), /insufficient shares/u)
  service.addHolding({ fund_code: '001407', type: 'sell', amount: 4_000, nav: 4, date: '2026-11-21' })
  value = service.holdings()
  assert.equal(value.items[0].total_shares, 1500)
  assert.equal(value.items[0].total_invest, 6_000)
  for (const transaction of value.items[0].transactions) service.deleteHolding(transaction.id)
  assert.equal(service.holdings().items.length, 0)
})

test('search is local for an exact fund code', async () => {
  const value = await service.search('001407')
  assert.ok(Array.isArray(value.items))
  assert.equal(value.items[0].code, '001407')
  assert.equal(value.source, 'local')
})

test('the router serves the API envelope and a 404', async () => {
  const handler = createRouter({ service, logger: { warn() {}, info() {} } })
  const call = async (path, method = 'GET') => {
    let status = 0
    let payload = ''
    const req = { method, url: PREFIX + path, async *[Symbol.asyncIterator]() {} }
    const res = {
      writeHead(value) { status = value },
      end(chunk) { payload += chunk === undefined ? '' : String(chunk) },
    }
    await handler(req, res)
    return { status, value: JSON.parse(payload) }
  }
  const list = await call('/funds')
  assert.equal(list.status, 200)
  assert.equal(list.value.ok, true)
  assert.ok(list.value.data.items.length >= 50)
  const missing = await call('/does-not-exist')
  assert.equal(missing.status, 404)
  assert.equal(missing.value.ok, false)
  const state = await call('/state')
  assert.equal(state.status, 200)
  assert.equal(state.value.data.storage.seeded, true)
})
