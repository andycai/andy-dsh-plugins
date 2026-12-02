/**
 * Host half of the Funds workbench.
 *
 * It owns everything the browser cannot:
 *
 *   - the SQLite database migrated from the reference `findfunds` project,
 *     seeded once into `~/.dsh/data/dsh-nx-funds/fund.db`;
 *   - the JSON API under `/api/dsh-nx-funds` (watchlist, history, statistics,
 *     ranking, recommendations, holdings, positions, news and sync);
 *   - the upstream synchronisation, which is the only code that touches the
 *     network and always reports its progress instead of blocking a request.
 *
 * All routes are `auth: 'required'`: a route this bundle registers is not
 * covered by the Host's own API admission.
 *
 * @module dsh-nx-funds
 */

import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

import { createRepository, openDatabase, preparePaths, readTags } from './lib/db.js'
import { createService } from './lib/service.js'

export const name = 'dsh-nx-funds'

/** This half needs HTTP routes. */
export const inject = ['webServer']

/** Where this workbench's API lives. */
export const PREFIX = '/api/dsh-nx-funds'

/** Largest JSON body an action may carry. */
const MAX_BODY = 1024 * 1024

const PACKAGE_ROOT = fileURLToPath(new URL('.', import.meta.url))

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(body.byteLength),
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw Object.assign(new Error('request body too large'), { status: 413 })
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('body must be an object')
    return value
  } catch (error) {
    throw Object.assign(new Error('invalid JSON: ' + String(error?.message ?? error)), { status: 400 })
  }
}

function errorBody(error) {
  return {
    ok: false,
    error: {
      code: typeof error?.code === 'string' ? error.code : 'request-failed',
      message: String(error?.message ?? error),
    },
  }
}

/** Split a pathname below PREFIX into decoded segments. */
function pathSegments(route) {
  return route.split('/').filter(segment => segment !== '').map(segment => decodeURIComponent(segment))
}

/**
 * Build the route handler. Exported so tests can exercise the API without a
 * Cordis context or a listening socket.
 */
export function createRouter({ service, logger = console }) {
  return async function handler(req, res) {
    const url = new URL(req.url ?? '/', 'http://funds.invalid')
    const route = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : url.pathname
    const segments = pathSegments(route)
    const method = req.method ?? 'GET'
    const query = url.searchParams

    try {
      if (method === 'GET' || method === 'HEAD') {
        if (segments.length === 0 || segments[0] === 'state') {
          sendJson(res, 200, { ok: true, data: service.state() })
          return
        }
        if (segments[0] === 'funds' && segments.length === 1) {
          sendJson(res, 200, {
            ok: true,
            data: service.listFunds({
              tag: query.get('tag') ?? '',
              query: query.get('q') ?? '',
              sort: query.get('sort') ?? 'added',
            }),
          })
          return
        }
        if (segments[0] === 'funds' && segments.length >= 2) {
          const code = segments[1]
          if (segments.length === 2) {
            sendJson(res, 200, { ok: true, data: service.fundDetail(code) })
            return
          }
          if (segments[2] === 'history') {
            sendJson(res, 200, { ok: true, data: service.history(code, Number(query.get('days') ?? 0)) })
            return
          }
          if (segments[2] === 'stats') {
            sendJson(res, 200, { ok: true, data: service.stats(code) })
            return
          }
          if (segments[2] === 'predict') {
            sendJson(res, 200, { ok: true, data: service.prediction(code) })
            return
          }
          if (segments[2] === 'positions') {
            sendJson(res, 200, { ok: true, data: { code, stocks: service.fundDetail(code).positions } })
            return
          }
        }
        if (segments[0] === 'search') {
          const q = query.get('q') ?? ''
          sendJson(res, 200, { ok: true, data: await service.search(q) })
          return
        }
        if (segments[0] === 'market') {
          sendJson(res, 200, { ok: true, data: service.market() })
          return
        }
        if (segments[0] === 'tags' && segments.length === 1) {
          sendJson(res, 200, { ok: true, data: service.state().tags })
          return
        }
        if (segments[0] === 'ranking') {
          sendJson(res, 200, { ok: true, data: await service.ranking(query.get('type') ?? 'stock') })
          return
        }
        if (segments[0] === 'recommendation') {
          sendJson(res, 200, {
            ok: true,
            data: await service.recommendation({
              scope: query.get('scope') ?? 'market',
              type: query.get('type') ?? 'stock',
            }),
          })
          return
        }
        if (segments[0] === 'holdings' && segments.length === 1) {
          sendJson(res, 200, { ok: true, data: service.holdings() })
          return
        }
        if (segments[0] === 'holdings' && segments[1] === 'nav') {
          sendJson(res, 200, {
            ok: true,
            data: service.queryNav(query.get('code') ?? '', query.get('date') ?? ''),
          })
          return
        }
        if (segments[0] === 'positions') {
          sendJson(res, 200, { ok: true, data: service.positions() })
          return
        }
        if (segments[0] === 'news' && segments[1] === 'content') {
          sendJson(res, 200, { ok: true, data: await service.newsContent(query.get('url') ?? '') })
          return
        }
        if (segments[0] === 'news') {
          sendJson(res, 200, {
            ok: true,
            data: service.news(Number(query.get('page') ?? 1), Number(query.get('pageSize') ?? 20)),
          })
          return
        }
        if (segments[0] === 'sync' && segments[1] === 'status') {
          sendJson(res, 200, { ok: true, data: service.syncSnapshot() })
          return
        }
        if (segments[0] === 'version') {
          const keys = query.getAll('keys')
          const versions = service.state().versions
          if (keys.length === 0) {
            sendJson(res, 200, { ok: true, data: versions })
          } else {
            const result = {}
            for (const key of keys) result[key] = versions[key + '_version'] ?? 0
            sendJson(res, 200, { ok: true, data: result })
          }
          return
        }
        sendJson(res, 404, { ok: false, error: { code: 'not-found', message: 'unknown route' } })
        return
      }

      if (method === 'POST') {
        if (segments[0] === 'funds' && segments.length === 1) {
          const body = await readJson(req)
          sendJson(res, 200, { ok: true, data: await service.addFund(body.code) })
          return
        }
        if (segments[0] === 'holdings' && segments.length === 1) {
          const body = await readJson(req)
          sendJson(res, 200, { ok: true, data: service.addHolding(body) })
          return
        }
        if (segments[0] === 'news' && segments[1] === 'fetch') {
          sendJson(res, 200, { ok: true, data: await service.fetchNews() })
          return
        }
        if (segments[0] === 'admin' && segments[1] === 'sync') {
          sendJson(res, 202, { ok: true, data: service.startSync() })
          return
        }
        if (segments[0] === 'admin' && segments[1] === 'compute-metrics') {
          sendJson(res, 200, { ok: true, data: service.computeMetrics() })
          return
        }
        if (segments[0] === 'admin' && segments[1] === 'compute-prediction') {
          sendJson(res, 200, { ok: true, data: service.computePredictions() })
          return
        }
        sendJson(res, 404, { ok: false, error: { code: 'not-found', message: 'unknown route' } })
        return
      }

      if (method === 'PUT' && segments[0] === 'funds' && segments[2] === 'tags') {
        const body = await readJson(req)
        sendJson(res, 200, { ok: true, data: service.setTags(segments[1], body.tags) })
        return
      }

      if (method === 'DELETE' && segments[0] === 'funds' && segments.length === 2) {
        sendJson(res, 200, { ok: true, data: service.removeFund(segments[1]) })
        return
      }
      if (method === 'DELETE' && segments[0] === 'holdings' && segments[1] === 'transactions' && segments.length === 3) {
        sendJson(res, 200, { ok: true, data: service.deleteHolding(segments[2]) })
        return
      }

      sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'unsupported method' } })
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500
      if (status >= 500) logger?.warn?.('[funds] route failed: ' + String(error?.stack ?? error))
      sendJson(res, status, errorBody(error))
    }
  }
}

/**
 * Start the Host half.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{databasePath?: string, tagPath?: string}} [config]
 */
export function apply(ctx, config = {}) {
  const logger = ctx.logger ?? console
  const paths = preparePaths({
    dbPath: config.databasePath,
    tagPath: config.tagPath,
    seedDbPath: join(PACKAGE_ROOT, 'data', 'fund.db'),
    seedTagPath: join(PACKAGE_ROOT, 'data', 'tag.json'),
    logger,
  })
  const handle = openDatabase(paths.dbPath)
  const repo = createRepository(handle)
  const service = createService({
    repo,
    tagPath: paths.tagPath,
    logger,
    storage: paths,
  })
  const tags = readTags(paths.tagPath)
  logger?.info?.(('[funds] database ' + paths.dbPath + ' (' + String(service.state().counts.watchlist) + ' funds, ' +
    String(service.state().counts.historyDays) + ' NAV rows' + (paths.seeded ? ', seeded' : '') + ')'))
  if (tags.length === 0) logger?.warn?.('[funds] tag catalogue is empty: ' + paths.tagPath)

  ctx.effect(() => () => handle.close(), 'funds: database')

  const webServer = ctx.webServer
  if (webServer === undefined || webServer === null) {
    logger?.warn?.('[funds] no webServer service, routes not registered')
    return
  }

  ctx.effect(() => webServer.register({
    kind: 'prefix',
    path: PREFIX,
    // Stated rather than inherited: this prefix reads and writes the user's
    // portfolio data and must not be reachable anonymously.
    auth: 'required',
    handler: createRouter({ service, logger }),
  }), 'funds: API')

  logger?.info?.('[funds] ready at ' + PREFIX)
}
