/**
 * Host half of __WORKBENCH_TITLE__.
 *
 * This route is the template's one piece of real behaviour. It exists so the
 * generated package is a *working* workbench rather than a shell: the panel
 * fetches it, renders its answer, and the whole loop — edit this file, reload,
 * see the change — is exercisable on the first run.
 *
 * Replace it with your own business route. Two rules hold for any route you add:
 *
 * - `auth: 'required'`, because a route this bundle registers is not covered by
 *   the Host's own API admission;
 * - register it inside `ctx.effect`, so unloading the plugin removes it.
 */

/** Stable Cordis plugin name. */
export const name = '__WORKBENCH_SLUG__'

/** Services this half needs: HTTP routes. */
export const inject = ['webServer']

/** Where this workbench's API lives. */
const PREFIX = '/api/__WORKBENCH_SLUG__'

/**
 * The items this workbench shows.
 *
 * Sample data, and deliberately not persisted: a real workbench reads its own
 * storage here. Keeping the shape simple is what makes the template honest —
 * everything the panel renders comes from this route.
 */
function items() {
  return [
    { id: 'first', title: 'First item', done: false },
    { id: 'second', title: 'Second item', done: true },
  ]
}

/**
 * Start the Host half.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host plugin context.
 */
export function apply(ctx) {
  const webServer = ctx.webServer
  if (webServer === undefined || webServer === null) {
    ctx.logger?.warn?.('__WORKBENCH_SLUG__: no webServer service, routes not registered')
    return
  }

  ctx.effect(() => webServer.register({
    kind: 'prefix',
    path: PREFIX,
    // Stated rather than inherited: this prefix reads the workbench's data and
    // must not be reachable anonymously.
    auth: 'required',
    handler: (req, res) => {
      const body = JSON.stringify({ ok: true, items: items() })
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'content-length': String(Buffer.byteLength(body)),
      })
      res.end(body)
    },
  }), '__WORKBENCH_SLUG__: items route')

  ctx.logger?.info?.('__WORKBENCH_SLUG__: ready at ' + PREFIX)
}
