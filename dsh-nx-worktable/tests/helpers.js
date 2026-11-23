/**
 * Shared test harness: a temporary state directory, a real HTTP listener over
 * the worktable API, and a logger that keeps output readable.
 */

import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { WorktableStore } from '../lib/store.js'
import { createApi } from '../lib/api.js'

/** A logger that writes nothing. */
export const quiet = { info() {}, warn() {}, error() {}, debug() {} }

/**
 * Build a store plus an HTTP listener around a fresh temporary directory.
 * @param {{ listen?: boolean, delayMs?: number }} [options] - harness knobs.
 * @returns {Promise<{ store: object, api: object, base: string | null, dir: string, cleanup: () => Promise<void> }>} the runtime.
 */
export async function makeRuntime(options = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'nx-worktable-test-'))
  const store = await WorktableStore.open({ dataDir: dir, delayMs: options.delayMs ?? 0, onError: quiet.warn })
  const api = createApi({ store, logger: quiet, ...(options.api ?? {}) })
  let server = null
  let base = null

  if (options.listen !== false) {
    server = createServer((req, res) => { void api.handle(req, res) })
    await new Promise(resolve => { server.listen(0, '127.0.0.1', resolve) })
    const address = server.address()
    base = `http://127.0.0.1:${String(address.port)}/_nx-worktable/api`
  }

  const cleanup = async () => {
    await store.close()
    if (server !== null) {
      await new Promise(resolve => { server.close(resolve) })
    }
    await rm(dir, { recursive: true, force: true })
  }

  return { store, api, base, dir, cleanup }
}

/**
 * One request against the API base.
 * @param {string} base - API base URL.
 * @param {string} pathname - action path, such as '/state'.
 * @param {{ method?: string, body?: unknown }} [options] - request knobs.
 * @returns {Promise<{ status: number, value: any }>} parsed response.
 */
export async function call(base, pathname, options = {}) {
  const response = await fetch(`${base}${pathname}`, {
    method: options.method ?? 'GET',
    headers: options.body === undefined ? {} : { 'content-type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const text = await response.text()
  return { status: response.status, value: text === '' ? {} : JSON.parse(text) }
}
