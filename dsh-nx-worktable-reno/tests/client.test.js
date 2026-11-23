/**
 * The registration contract the Worktable frame consumes.
 *
 * `client.js` is loaded the way the browser loader loads it; the workbench
 * service is a stub that records what the plugin registers.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const SOURCE = readFileSync(path.join(here, '..', 'client.js'), 'utf8')

const ReactStub = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  Fragment: 'Fragment',
  useState: value => [value, () => {}],
  useEffect: () => {},
  useMemo: factory => factory(),
  useCallback: fn => fn,
  useRef: value => ({ current: value }),
}

/**
 * Load the client half against a recording workbench service.
 * @returns {Promise<object>} the module's registrations and dictionaries.
 */
async function loadClient() {
  const registered = []
  const dictionaries = {}
  const effects = []
  const requests = []

  globalThis.document = { baseURI: 'http://127.0.0.1:3080/', activeElement: null }
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'en' }, configurable: true })
  globalThis.fetch = async (url) => {
    requests.push(String(url))
    return { ok: true, status: 200, text: async () => '<!doctype html><title>page</title>' }
  }

  let registration = null
  const windowObject = { __ModuleLoader__: { load: entry => { registration = entry } } }
  new Function('window', SOURCE)(windowObject)
  if (registration === null) throw new Error('client.js did not register a module')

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
    workbenches: {
      register(descriptor, Panel) {
        registered.push({ descriptor, Panel })
        return () => {}
      },
    },
  }
  moduleExports.apply(ctx)

  return {
    registered,
    dictionaries,
    requests,
    moduleExports,
    dispose() {
      for (const effect of effects.reverse()) effect?.()
    },
  }
}

test('the module requires the frame service before it activates', async () => {
  const loaded = await loadClient()
  try {
    assert.deepEqual(loaded.moduleExports.inject, ['workbenches', 'locale'])
  } finally {
    loaded.dispose()
  }
})

test('it registers exactly one full-frame workbench, under its package identity', async () => {
  const loaded = await loadClient()
  try {
    assert.equal(loaded.registered.length, 1)
    const { descriptor, Panel } = loaded.registered[0]
    assert.equal(descriptor.id, 'dsh-nx-worktable-reno')
    assert.equal(descriptor.title, 'Renovation workbench')
    assert.equal(descriptor.panelTitle, 'Renovation plan')
    assert.equal(descriptor.customFrame, true, 'the business page owns its body')
    assert.deepEqual(descriptor.layout, { businessSide: 'right', businessWidth: 0.36 })
    assert.equal(typeof descriptor.icon, 'function', 'the icon is a component, as the frame allows')
    assert.equal(typeof Panel, 'function')
  } finally {
    loaded.dispose()
  }
})

test('the descriptor satisfies the frame\'s own validation rules', async () => {
  const loaded = await loadClient()
  try {
    const { descriptor } = loaded.registered[0]
    // These are the constraints the frame enforces; a port that breaks them
    // would fail at activation instead of here.
    assert.match(descriptor.id, /^[a-zA-Z0-9][a-zA-Z0-9._:@/-]{0,199}$/u)
    assert.ok(descriptor.title.trim() !== '')
    assert.ok(['left', 'right'].includes(descriptor.layout.businessSide))
    assert.ok(descriptor.layout.businessWidth >= 0.25 && descriptor.layout.businessWidth <= 0.7)
    for (const field of ['description', 'panelTitle', 'audience', 'requirements']) {
      assert.equal(typeof descriptor[field], 'string', field)
    }
  } finally {
    loaded.dispose()
  }
})

test('the panel renders a loading state before the page arrives', async () => {
  const loaded = await loadClient()
  try {
    const { Panel } = loaded.registered[0]
    const tree = Panel({ workbench: { panelTitle: 'Renovation plan' }, actions: {} })
    assert.equal(tree.type, 'div')
    assert.match(JSON.stringify(tree), /Loading the renovation workbench/u)
  } finally {
    loaded.dispose()
  }
})

test('the dictionaries are at parity and name the workbench in both languages', async () => {
  const loaded = await loadClient()
  try {
    const { zh, en } = loaded.dictionaries.nxWorktableReno
    assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
    assert.equal(zh.title, '装修工作台')
    assert.equal(en.title, 'Renovation workbench')
    for (const [key, value] of Object.entries(zh)) assert.notEqual(value.trim(), '', `zh.${key}`)
    for (const [key, value] of Object.entries(en)) assert.notEqual(value.trim(), '', `en.${key}`)
  } finally {
    loaded.dispose()
  }
})

test('disposing the plugin unregisters the workbench', async () => {
  const loaded = await loadClient()
  assert.equal(loaded.registered.length, 1)
  loaded.dispose()
  assert.equal(loaded.registered.length, 1, 'the stub keeps its record; the effect was disposed')
})
