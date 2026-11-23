/**
 * Load the browser half the way the Web Client loader does.
 *
 * `client.js` calls `window.__ModuleLoader__.load({ id, factory })`; the factory
 * receives a `require` that only resolves the shared React baseline. This helper
 * provides that global, a minimal Cordis-style context, and a fetch either from a
 * script or from a real listener, so tests can exercise the module without a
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

/** The empty Host document: the reference workbench state with nothing added. */
export function emptyState() {
  return {
    version: 1,
    added: [],
    pinned: [],
    favorites: [],
    active: null,
    sessionBindings: {},
    recentSessions: {},
    notes: {},
    hiddenWorkspaces: {},
  }
}

export const EMPTY_STATE = emptyState()

/**
 * Load `client.js`, run `apply`, and return what the module registered.
 * @param {{
 *   baseUri?: string,
 *   fetchImpl?: (url: string, init?: object) => Promise<Response>,
 *   responses?: Array<{ status?: number, body?: unknown }>,
 *   services?: Record<string, unknown>,
 * }} [options] - loader and fetch knobs.
 * @returns {Promise<{ service: object, ctx: object, requests: Array<object>, dictionaries: object, provided: object, registrations: Array<object>, dispose: () => void }>} the loaded module.
 */
export async function loadClient(options = {}) {
  const responses = [...options.responses ?? []]
  const requests = []
  const dictionaries = {}
  const provided = {}
  const registrations = []
  const effects = []

  globalThis.document = { baseURI: options.baseUri ?? 'http://127.0.0.1:3080/', activeElement: null }
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'en' }, configurable: true })

  if (options.fetchImpl !== undefined) {
    globalThis.fetch = options.fetchImpl
  } else {
    globalThis.fetch = async (url, init = {}) => {
      requests.push({ url, init })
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

  const services = options.services ?? {}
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
      inject(name, callback) {
        const dispose = callback()
        effects.push(typeof dispose === 'function' ? dispose : () => {})
        return () => {}
      },
      register(options_, component) {
        registrations.push({ options: options_, component })
        return () => {}
      },
    },
    get(name) {
      return services[name]
    },
  }
  moduleExports.apply(ctx)

  return {
    service: provided.workbenches,
    ctx,
    requests,
    dictionaries,
    provided,
    registrations,
    dispose() {
      for (const effect of effects.reverse()) effect?.()
    },
  }
}

/** A minimal business panel a test can register. */
export function samplePanel(label = 'demo-panel') {
  const Panel = props => ReactStub.createElement('div', { 'data-panel': label }, `${label}:${props.workbench.id}`)
  return Panel
}
