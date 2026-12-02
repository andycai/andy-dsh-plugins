/**
 * The browser half's contract: it registers one workbench under the package
 * name and its panel renders without a Host.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const SOURCE = readFileSync(path.join(here, '..', 'client.js'), 'utf8')
const NAME = 'dsh-nx-funds'

const React = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  Fragment: 'Fragment',
  useState: value => [typeof value === 'function' ? value() : value, () => {}],
  useEffect: () => {},
  useCallback: fn => fn,
  useMemo: factory => factory(),
  useRef: value => ({ current: value }),
}

function loadClient() {
  let entry = null
  globalThis.window = { __ModuleLoader__: { load: value => { entry = value } } }
  globalThis.document = { baseURI: 'http://127.0.0.1:3080/' }
  new Function('window', SOURCE)(globalThis.window)
  assert.ok(entry !== null, 'client.js registered a module')
  return entry
}

function applyWith(entry, store) {
  const dictionaries = {}
  const registered = []
  const moduleExports = entry.factory(name => {
    if (name === 'react') return React
    throw new Error('unexpected require: ' + name)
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
  return { dictionaries, registered }
}

test('the client half registers one workbench named Funds', () => {
  const entry = loadClient()
  assert.equal(entry.id, NAME)
  const { dictionaries, registered } = applyWith(entry)
  assert.equal(registered.length, 1)
  assert.equal(registered[0].descriptor.id, NAME)
  assert.equal(registered[0].descriptor.frame, 'body')
  assert.equal(registered[0].descriptor.title, 'Funds')
  assert.equal(registered[0].descriptor.panelTitle, 'Funds')
  assert.equal(dictionaries[NAME].en.title, 'Funds')
  assert.equal(dictionaries[NAME].zh.title, 'Funds')
})

test('the panel renders with the props the frame passes', () => {
  const entry = loadClient()
  const { registered } = applyWith(entry)
  const { Panel } = registered[0]
  const tree = Panel({
    workbench: { panelTitle: 'Funds', description: 'Funds' },
    sessionId: undefined,
    actions: { sessions: [], openSession: () => {}, startSession: () => {} },
  })
  assert.equal(tree.type, 'div')
  const serialised = JSON.stringify(tree)
  assert.match(serialised, /fx-app/u)
  assert.match(serialised, /fx-bottom/u)
  assert.match(serialised, /fx-side/u)
})

test('the client ships the responsive breakpoints it claims', () => {
  assert.match(SOURCE, /@container fdx \(max-width: 900px\)/u)
  assert.match(SOURCE, /@container fdx \(max-width: 560px\)/u)
  assert.match(SOURCE, /container-type: inline-size/u)
})
