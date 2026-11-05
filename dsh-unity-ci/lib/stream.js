/**
 * WebSocket message handling for the live log panel.
 *
 * The panel subscribes to one build, gets the full log replayed once, then
 * receives only increments: one `logs` frame per batch of new lines, one
 * `build` frame for status, and one `done` frame at the end. Subscribing is
 * idempotent and safe to repeat after a reconnect, because every line carries a
 * monotonic `seq` the browser merges by.
 */

import { buildSummary } from './views.js'

const TERMINAL = ['success', 'failed', 'canceled']

/**
 * Attach the log-stream protocol to a hub.
 * @param {{ store: import('./store.js').Store, hub: import('./ws.js').WebSocketHub }} deps - state and transport.
 * @returns {(client: object, message: unknown) => void} the message handler.
 */
export function attachLogStream({ store, hub }) {
  return function onMessage(client, message) {
    if (typeof message !== 'object' || message === null) return
    if (message.op === 'subscribe' && typeof message.buildId === 'string') {
      const build = store.state.builds.find(candidate => candidate.id === message.buildId)
      if (build === undefined) {
        hub.send(client, { type: 'error', code: 'build-not-found', buildId: message.buildId })
        return
      }
      client.subscriptions.add(build.id)
      hub.send(client, { type: 'build', build: buildSummary(build) })
      const after = Number(message.after ?? 0)
      const logs = (build.logs ?? []).filter(line => line.seq > (Number.isFinite(after) ? after : 0))
      hub.send(client, { type: 'logs', buildId: build.id, lines: logs, progress: build.progress, status: build.status })
      if (TERMINAL.includes(build.status)) {
        hub.send(client, { type: 'done', buildId: build.id, status: build.status })
      }
      return
    }
    if (message.op === 'unsubscribe' && typeof message.buildId === 'string') {
      client.subscriptions.delete(message.buildId)
      return
    }
    if (message.op === 'ping') {
      hub.send(client, { type: 'pong', now: Date.now() })
    }
  }
}
