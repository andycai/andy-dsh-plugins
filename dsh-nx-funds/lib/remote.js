/**
 * Upstream data sources used by the reference project.
 *
 * The workbench is usable offline because the migrated database already holds
 * the watchlist, NAV history, metrics, predictions, news and positions. These
 * clients only run when the user explicitly synchronises, refreshes rankings or
 * searches outside the local catalogue. Every call is bounded by a timeout and
 * failures surface as ordinary errors, never as a broken panel.
 *
 * @module dsh-nx-funds/lib/remote
 */

const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const DEFAULT_TIMEOUT = 12_000

/** Decode a response body, tolerating the GB18030 pages some upstreams serve. */
async function decodeBody(response) {
  const buffer = Buffer.from(await response.arrayBuffer())
  const utf8 = buffer.toString('utf8')
  if (!utf8.includes('\uFFFD')) return utf8
  try {
    return new TextDecoder('gb18030').decode(buffer)
  } catch {
    return utf8
  }
}

async function request(url, { headers = {}, timeout = DEFAULT_TIMEOUT } = {}) {
  const response = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, ...headers },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout),
  })
  if (!response.ok) throw new Error('HTTP ' + response.status + ' from ' + new URL(url).host)
  return decodeBody(response)
}

function number(value, fallback = 0) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback
  const text = String(value ?? '').trim()
  if (text === '' || text === '--' || text === '-' || text === 'null' || text === 'undefined' || text === 'NaN') return fallback
  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : fallback
}

/** Parse a string value that is a number or empty, returning null when empty. */
function optionalNumber(value) {
  const text = String(value ?? '').trim()
  if (text === '' || text === '--' || text === '-' || text === 'null' || text === 'undefined' || text === 'NaN') return null
  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : null
}

/** Confirmed NAV + name from East Money's mobile endpoint. */
export async function fetchSnapshot(code) {
  const url = 'https://fundmobapi.eastmoney.com/FundMNewApi/FundMNFInfo?Fcodes=' + encodeURIComponent(code) +
    '&deviceid=FindFunds&plat=Android&product=EFund&version=6.3.8'
  const raw = await request(url)
  const value = JSON.parse(raw)
  if (value?.Success !== true || !Array.isArray(value?.Datas) || value.Datas.length !== 1) {
    throw new Error('fund snapshot unavailable')
  }
  const snapshot = value.Datas[0]
  if (String(snapshot.FCODE) !== code || !snapshot.SHORTNAME) throw new Error('fund snapshot returned invalid identity')
  const nav = optionalNumber(snapshot.NAV)
  if (nav === null) throw new Error('fund snapshot returned invalid NAV')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(snapshot.PDATE ?? ''))) throw new Error('fund snapshot returned invalid NAV date')
  return {
    code: String(snapshot.FCODE),
    name: String(snapshot.SHORTNAME),
    last_nav: nav,
    last_nav_date: String(snapshot.PDATE),
  }
}

/** Intraday estimate from Sina. Returns nulls when the fund has no quote. */
export async function fetchEstimate(code) {
  const url = 'https://hq.sinajs.cn/list=fu_' + encodeURIComponent(code)
  const raw = await request(url, { headers: { referer: 'https://finance.sina.com.cn/' } })
  const prefix = 'var hq_str_fu_' + code + '="'
  const start = raw.indexOf(prefix)
  if (start < 0) throw new Error('fund estimate returned an invalid response')
  const payload = raw.slice(start + prefix.length)
  const end = payload.indexOf('";')
  if (end < 0) throw new Error('fund estimate returned an unterminated response')
  const fields = payload.slice(0, end).split(',')
  if (fields.length === 1 && fields[0] === '') return { estimated_nav: null, estimated_change_pct: null, estimated_time: '' }
  if (fields.length < 8) throw new Error('fund estimate returned too few fields')
  const estimatedNav = optionalNumber(fields[2])
  const estimatedChange = optionalNumber(fields[6])
  if (estimatedNav === null && estimatedChange === null) {
    return { estimated_nav: null, estimated_change_pct: null, estimated_time: '' }
  }
  if (estimatedNav === null || !(estimatedNav > 0)) throw new Error('fund estimate returned invalid estimated NAV')
  if (estimatedChange === null) throw new Error('fund estimate returned invalid change percent')
  const estimatedTime = fields[7] + ' ' + fields[1]
  return { estimated_nav: estimatedNav, estimated_change_pct: estimatedChange, estimated_time: estimatedTime }
}

/** Confirmed NAV plus (best-effort) estimate. */
export async function fetchFund(code) {
  const snapshot = await fetchSnapshot(code)
  try {
    const estimate = await fetchEstimate(code)
    return { ...snapshot, ...estimate }
  } catch {
    return { ...snapshot, estimated_nav: null, estimated_change_pct: null, estimated_time: '' }
  }
}

/** Search East Money's fund suggestion endpoint. */
export async function searchFunds(keyword) {
  const url = 'https://fundsuggest.eastmoney.com/FundSearch/api/FundSearchAPI.ashx?m=1&key=' + encodeURIComponent(keyword)
  const raw = await request(url)
  const value = JSON.parse(raw)
  const rows = Array.isArray(value?.Datas) ? value.Datas : []
  return rows.slice(0, 20).map(row => ({
    code: String(row.CODE ?? ''),
    name: String(row.NAME ?? ''),
    type: String(row.FundBaseInfo?.FTYPE ?? ''),
  })).filter(row => /^\d{6}$/.test(row.code))
}

/** Paginated historical NAV from East Money (40 rows per page). */
export async function fetchHistory(code, startDate, endDate) {
  const records = []
  let pageIndex = 1
  for (;;) {
    const url = 'https://api.fund.eastmoney.com/f10/lsjz?fundCode=' + encodeURIComponent(code) +
      '&pageIndex=' + pageIndex + '&pageSize=40&startDate=' + encodeURIComponent(startDate) +
      '&endDate=' + encodeURIComponent(endDate) + '&callback='
    const raw = await request(url, {
      headers: { referer: 'https://fund.eastmoney.com/' },
      timeout: 20_000,
    })
    let value
    try {
      value = JSON.parse(raw)
    } catch {
      const start = raw.indexOf('(')
      const end = raw.lastIndexOf(')')
      if (start < 0 || end <= start) throw new Error('history response was not JSON')
      value = JSON.parse(raw.slice(start + 1, end))
    }
    if (number(value?.ErrCode) !== 0) throw new Error(String(value?.ErrMsg ?? 'history API error'))
    const rows = Array.isArray(value?.Data?.LSJZList) ? value.Data.LSJZList : []
    for (const row of rows) {
      const nav = optionalNumber(row.DWJZ)
      if (nav === null) continue
      records.push({
        date: String(row.FSRQ ?? ''),
        nav,
        acc_nav: number(row.LJJZ),
        change_pct: number(row.JZZZL),
      })
    }
    const total = number(value?.TotalCount)
    if (rows.length === 0 || pageIndex * 40 >= total) break
    pageIndex += 1
    await new Promise(resolve => setTimeout(resolve, 180))
  }
  return records
}

/** Top funds by one-year return from East Money's ranking endpoint. */
export async function fetchRanking(type, pageSize = 30) {
  const map = { stock: 'gp', mixed: 'hh', index: 'zs', bond: 'zq', all: 'all' }
  const ft = map[type] ?? type
  const url = 'https://fund.eastmoney.com/data/rankhandler.aspx?op=ph&dt=kf&ft=' + encodeURIComponent(ft) +
    '&sc=6yzf&st=desc&pi=1&pn=' + String(Math.min(100, Math.max(1, pageSize))) + '&dx=1'
  const raw = await request(url, { headers: { referer: 'https://fund.eastmoney.com/data/fundranking.html' } })
  const marker = raw.indexOf('datas:[')
  if (marker < 0) throw new Error('ranking response missing datas array')
  const start = marker + 'datas:['.length
  const content = raw.slice(start)
  let end = -1
  let inString = false
  let escaped = false
  for (let i = 0; i < content.length; i += 1) {
    const char = content[i]
    if (char === '\\') { if (inString) escaped = true; continue }
    if (char === '"') {
      if (!escaped) inString = !inString
      escaped = false
      continue
    }
    if (char === ']' && !inString) { end = i; break }
    escaped = false
  }
  if (end < 0) throw new Error('ranking response datas array not closed')
  const rows = parseQuotedStrings(content.slice(0, end))
  return rows.map(row => {
    const parts = row.split(',')
    if (parts.length < 16) return null
    return {
      code: parts[0],
      name: parts[1],
      type: ft,
      nav: number(parts[4]),
      acc_nav: number(parts[5]),
      daily_change: number(parts[6]),
      week_return: number(parts[7]),
      month_return: number(parts[8]),
      quarter_return: number(parts[9]),
      halfyear_return: number(parts[10]),
      year_return: number(parts[11]),
      twoyear_return: number(parts[12]),
      threeyear_return: number(parts[13]),
      thisyear_return: number(parts[14]),
      since_return: number(parts[15]),
    }
  }).filter(Boolean)
}

/** Extract the quoted strings from a JS array body. */
export function parseQuotedStrings(text) {
  const results = []
  let current = ''
  let inString = false
  let escaped = false
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (escaped) { current += char; escaped = false; continue }
    if (char === '\\' && inString) { escaped = true; continue }
    if (char === '"') {
      if (inString) { results.push(current); current = '' }
      inString = !inString
      continue
    }
    if (inString) current += char
  }
  return results
}

function extractJsString(body, key) {
  const pattern = key + ':"'
  const index = body.indexOf(pattern)
  if (index < 0) throw new Error('key ' + key + ' not found')
  let cursor = index + pattern.length
  let result = ''
  while (cursor < body.length) {
    const char = body[cursor]
    if (char === '\\' && cursor + 1 < body.length) {
      result += body[cursor + 1]
      cursor += 2
      continue
    }
    if (char === '"') return result
    result += char
    cursor += 1
  }
  throw new Error('unclosed string for key ' + key)
}

function parsePositionsHtml(html) {
  const start = html.indexOf('<tbody>')
  const end = html.indexOf('</tbody>')
  if (start < 0 || end <= start) throw new Error('tbody not found')
  const body = html.slice(start + 7, end)
  const results = []
  for (const row of body.split('<tr>')) {
    if (row.trim() === '') continue
    const code = extractStockCode(row)
    if (code === '') continue
    const name = extractStockName(row) || code
    const ratio = extractStockRatio(row)
    if (ratio === '') continue
    results.push({ stock_code: code, stock_name: name, ratio: number(ratio) })
  }
  return results
}

function extractStockCode(row) {
  const index = row.indexOf('<td><a href=')
  if (index < 0) return ''
  const rest = row.slice(index)
  const end = rest.indexOf('</a>')
  if (end < 0) return ''
  const before = rest.slice(0, end)
  const open = before.lastIndexOf('>')
  return open < 0 ? '' : before.slice(open + 1).trim()
}

function extractStockName(row) {
  const marker = "<td class='tol'><a href="
  const index = row.indexOf(marker)
  if (index < 0) return ''
  let rest = row.slice(index + marker.length)
  const end = rest.indexOf('</a>')
  if (end < 0) return ''
  const before = rest.slice(0, end)
  const open = before.lastIndexOf('>')
  return open < 0 ? '' : before.slice(open + 1).trim()
}

function extractStockRatio(row) {
  let searchFrom = 0
  const marker = "<td class='tor'>"
  for (;;) {
    const index = row.indexOf(marker, searchFrom)
    if (index < 0) return ''
    const rest = row.slice(index + marker.length)
    const end = rest.indexOf('</td>')
    if (end < 0) return ''
    const value = rest.slice(0, end).trim()
    if (value.endsWith('%') && !value.includes('<span')) {
      const numeric = value.slice(0, -1)
      if (Number.isFinite(Number(numeric))) return value
    }
    searchFrom = index + marker.length
  }
}

/** Top-10 stock holdings for one fund. */
export async function fetchStockPositions(code) {
  const url = 'https://fundf10.eastmoney.com/FundArchivesDatas.aspx?type=jjcc&code=' + encodeURIComponent(code) + '&topline=10'
  const raw = await request(url, { headers: { referer: 'https://fundf10.eastmoney.com/' }, timeout: 20_000 })
  const html = extractJsString(raw, 'content')
  const rows = parsePositionsHtml(html)
  const reportDate = (() => {
    const match = /(\d{4}-\d{2}-\d{2})/.exec(html)
    return match ? match[1] : ''
  })()
  return { report_date: reportDate, stocks: rows }
}

/** Latest fund news from East Money's roll endpoint. */
export async function fetchNews() {
  const url = 'https://roll.eastmoney.com/list?count=50&type=fund&pageindex=1'
  const raw = await request(url, { headers: { referer: 'https://roll.eastmoney.com/' }, timeout: 20_000 })
  const rows = JSON.parse(raw)
  if (!Array.isArray(rows)) throw new Error('news response was not an array')
  return rows.map(row => ({
    title: String(row.title ?? ''),
    link: String(row.url ?? ''),
    source: '东方财富',
    publish_time: String(row.time ?? ''),
  })).filter(item => item.title !== '' && item.link !== '')
}

const NEWS_HOSTS = ['eastmoney.com', 'sina.com.cn', 'cnstock.com', 'cs.com.cn', 'stcn.com', 'yicai.com']

/** Only proxy article pages from known finance hosts (the route is public). */
export function isAllowedNewsUrl(raw) {
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
    return NEWS_HOSTS.some(host => url.hostname === host || url.hostname.endsWith('.' + host))
  } catch {
    return false
  }
}

/** Fetch an article and return readable text (best effort). */
export async function fetchNewsContent(url) {
  const raw = await request(url, { headers: { referer: 'https://roll.eastmoney.com/' }, timeout: 20_000 })
  let html = raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<(header|footer|nav|aside)[^>]*>[\s\S]*?<\/\1>/gi, '')
  const patterns = [
    /class="article-content"[^>]*>([\s\S]*?)<\/div>/i,
    /id="articleContent"[^>]*>([\s\S]*?)<\/div>/i,
    /class="news-content"[^>]*>([\s\S]*?)<\/div>/i,
    /<article[^>]*>([\s\S]*?)<\/article>/i,
  ]
  let body = ''
  for (const pattern of patterns) {
    const match = pattern.exec(html)
    if (match && match[1].length > 200) { body = match[1]; break }
  }
  if (body === '') body = html
  const text = body
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
  return text
}
