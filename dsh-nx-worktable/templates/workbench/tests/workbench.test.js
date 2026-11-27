/**
 * The template's own check: the browser module registers exactly one workbench,
 * and its panel renders. Replace these with tests for the real workbench.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const SOURCE = readFileSync(path.join(here, '..', 'client.js'), 'utf8')
const NAME = '__WORKBENCH_NAME__'

// Only what loading and rendering the panel touches. `useEffect` is a no-op:
// the panel's fetch is a side effect, and a test that rendered it would need a
// server, which is what the Host route test is for.
const React = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  Fragment: 'Fragment',
  useState: value => [value, () => {}],
  useEffect: () => {},
  useCallback: fn => fn,
  useMemo: factory => factory(),
}

test('the client half registers one workbench under its package name', () => {
  const registered = []
  const dictionaries = {}
  globalThis.document = { baseURI: 'http://127.0.0.1:3080/' }
  let entry = null
  new Function('window', SOURCE)({ __ModuleLoader__: { load: value => { entry = value } } })
  assert.ok(entry !== null, 'client.js registered a module')
  assert.equal(entry.id, NAME)

  const moduleExports = entry.factory(name => {
    if (name === 'react') return React
    throw new Error(`unexpected require: ${name}`)
  })
  assert.deepEqual(moduleExports.inject, ['workbenches', 'locale'])
  moduleExports.apply({
    effect: factory => factory(),
    locale: {
      register: (namespace, values) => { dictionaries[namespace] = values; return () => {} },
      bind: namespace => key => dictionaries[namespace]?.en?.[key] ?? key,
    },
    workbenches: { register: (descriptor, Panel) => { registered.push({ descriptor, Panel }); return () => {} } },
  })

  assert.equal(registered.length, 1)
  assert.equal(registered[0].descriptor.id, NAME)
  assert.equal(registered[0].descriptor.frame, 'body')
})

test('the panel renders with the props the frame passes', () => {
  const registered = []
  globalThis.document = { baseURI: 'http://127.0.0.1:3080/' }
  let entry = null
  new Function('window', SOURCE)({ __ModuleLoader__: { load: value => { entry = value } } })
  const moduleExports = entry.factory(() => React)
  const dictionaries = {}
  moduleExports.apply({
    effect: factory => factory(),
    locale: {
      register: (namespace, values) => { dictionaries[namespace] = values; return () => {} },
      bind: namespace => key => dictionaries[namespace]?.en?.[key] ?? key,
    },
    workbenches: { register: (descriptor, Panel) => { registered.push({ descriptor, Panel }); return () => {} } },
  })

  const { Panel } = registered[0]
  const tree = Panel({
    workbench: { panelTitle: 'Plan', description: 'desc' },
    sessionId: undefined,
    actions: { sessions: [], openSession: () => {}, startSession: () => {} },
  })
  assert.equal(tree.type, 'div')
  assert.match(JSON.stringify(tree), /wb-root/u)
})
