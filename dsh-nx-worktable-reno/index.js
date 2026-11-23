/**
 * Host half of the renovation workbench.
 *
 * The business UI is one self-contained page (ported from
 * cinderzhan/dsh-zhuangxiu-workbench, MIT). It is served from here rather than
 * embedded in the client bundle, so the page stays an editable, diffable file
 * instead of a 400 KB string literal.
 *
 * The route is admitted with WebServer's `required` policy: the page reads and
 * writes the user's own renovation data in this origin's storage, so anonymous
 * admission would be a bug.
 */

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Stable Cordis plugin name. */
export const name = 'nx-worktable-reno'

/** Services the Host half needs: HTTP routes. */
export const inject = ['webServer']

const ROUTE = '/_nx-worktable-reno'
const PAGE = `${ROUTE}/workbench.html`
const here = path.dirname(fileURLToPath(import.meta.url))

/** Write one short JSON error. */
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

/**
 * Serve the business page.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host plugin context.
 */
export async function apply(ctx) {
  // Read at activation, so a missing or unreadable page fails while the plugin
  // is loading instead of when the user opens the workbench.
  const html = await readFile(path.join(here, 'workbench.html'), 'utf8')

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE,
    auth: 'required',
    handler: (req, res) => {
      const url = new URL(req.url ?? '/', 'http://nx-worktable-reno.invalid')
      if (url.pathname !== PAGE) {
        sendJson(res, 404, { error: 'not-found' })
        return
      }
      if ((req.method ?? 'GET') !== 'GET') {
        sendJson(res, 405, { error: 'method-not-allowed' })
        return
      }
      const body = Buffer.from(html, 'utf8')
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        // The page is versioned with the bundle; a cached copy would keep
        // running an older business UI after an upgrade.
        'cache-control': 'no-cache',
        'content-length': String(body.byteLength),
        'x-content-type-options': 'nosniff',
      })
      res.end(body)
    },
  }), 'nx-worktable-reno: business page')

  ctx.logger.info(`nx-worktable-reno: serving ${PAGE}`)
}
