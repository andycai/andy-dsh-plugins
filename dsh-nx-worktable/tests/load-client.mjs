/**
 * Load the browser half the way the Web Client loader does.
 *
 * `client.js` calls `window.__ModuleLoader__.load({ id, factory })`; the factory
 * receives a `require` that only resolves the shared React baseline. This helper
 * provides that global, a minimal Cordis-style context, and a fetch either from
 * a script or from a real listener, so tests can exercise the module without a
 * browser.
 */

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const SOURCE = readFileSync(path.join(here, '..', 'client.js'), 'utf8')

/** A tiny stand-in for the shared React baseline; only what module load touches. */
export const ReactStub = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  Fragment: 'Fragment',
  useState: value => [value, () => {}],
  useEffect: () => {},
  useMemo: factory => factory(),
  useCallback: fn => fn,
  useRef: value => ({ current: value }),
}

/** The empty Host document. */
export const EMPTY_STATE = {
  version: 1,
  meta: { createdAt: 1, updatedAt: 1 },
  settings: { selectedWorktableId: null },
  worktables: [],
  projects: [],
  sessions: [],
  activities: [],
}

/**
 * Load `client.js`, run `apply`, and return what the module registered.
 * @param {{
 *   baseUri?: string,
 *   fetchImpl?: (url: string, init?: object) => Promise<Response>,
 *   responses?: Array<{ status?: number, body?: unknown }>,
 *   onRequest?: (url: string, init: object) => void,
 * }} [options] - loader and fetch knobs.
 * @returns {Promise<{ service: object, ctx: object, requests: Array<object>, dictionaries: object, provided: object, dispose: () => void }>} the loaded module.
 */
export async function loadClient(options = {}) {
  const responses = [...options.responses ?? []]
  const requests = []
  const dictionaries = {}
  const provided = {}
  const effects = []

  globalThis.document = { baseURI: options.baseUri ?? 'http://127.0.0.1:3080/', activeElement: null }
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'en' }, configurable: true })

  if (options.fetchImpl !== undefined) {
    globalThis.fetch = options.fetchImpl
  } else {
    globalThis.fetch = async (url, init = {}) => {
      requests.push({ url, init })
      options.onRequest?.(url, init)
      const scripted = responses.shift() ?? { body: { ok: true, state: EMPTY_STATE } }
      const status = scripted.status ?? 200
      return {
        ok: status >= 200 && status < 300,
        status,
        text: async () => JSON.stringify(scripted.body ?? {}),
      }
    }
  }

  let registration = null
  const windowObject = { __ModuleLoader__: { load: entry => { registration = entry } } }
  new Function('window', SOURCE)(windowObject)
  if (registration === null) throw new Error('client.js did not register a module')
  if (registration.id !== 'dsh-nx-worktable') throw new Error(`unexpected module id: ${registration.id}`)

  const moduleExports = registration.factory(name => {
    if (name === 'react') return ReactStub
    throw new Error(`unexpected require: ${name}`)
  })

  const ctx = {
    effect(factory) {
      const dispose = factory()
      effects.push(dispose)
      return dispose
    },
    locale: {
      register(namespace, values) {
        dictionaries[namespace] = values
        return () => {}
      },
      bind: namespace => key => (dictionaries[namespace]?.en ?? {})[key] ?? key,
    },
    reflect: {
      provide(name, value) {
        provided[name] = value
        return () => { delete provided[name] }
      },
    },
    slots: {
      inject: () => () => {},
      register: () => () => {},
    },
    get: () => undefined,
  }
  moduleExports.apply(ctx)

  return {
    service: provided.worktables,
    ctx,
    requests,
    dictionaries,
    provided,
    dispose() {
      for (const effect of effects.reverse()) effect?.()
    },
  }
}
