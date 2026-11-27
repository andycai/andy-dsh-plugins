/**
 * The drawer's layout contract with the Host's shell.
 *
 * These are not style tests. Each one pins a rule that already shipped broken,
 * and each failure mode is silent: the stylesheet is valid, the component
 * renders, and the drawer simply looks wrong inside the real sidebar.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const SOURCE = readFileSync(path.join(here, '..', 'client.js'), 'utf8')

/** The stylesheet the module injects, as text. */
const STYLES = (() => {
  const marker = 'const STYLES = ' + String.fromCharCode(96)
  const start = SOURCE.indexOf(marker) + marker.length
  return SOURCE.slice(start, SOURCE.indexOf(String.fromCharCode(96), start))
})()

test('the drawer never establishes a size container', () => {
  // The Host's footer is a flex ROW, and inline-size containment makes a flex
  // item ignore its own content when sizing: the drawer collapsed to 0px and
  // every width query inside it matched the narrow branch. The result was a
  // vertical rail inside a WIDE sidebar — the exact bug this pins.
  // Comments mention the property on purpose, so look for declarations only.
  const withoutComments = STYLES.replace(/\/\*[\s\S]*?\*\//gu, '')
  assert.ok(!/container-type\s*:/u.test(withoutComments), 'no container-type declaration')
  assert.ok(!/@container/u.test(withoutComments), 'no container queries keyed off our own box')
})

test('the drawer claims its width inside the Host flex row', () => {
  // A flex item sizes to its content on the main axis, so width: auto is not
  // the full sidebar here.
  const rule = STYLES.match(/[.]nxw-drawer [{]([^}]*)[}]/u)
  assert.ok(rule !== null, 'the drawer rule exists')
  assert.match(rule[1], /flex:\s*1 1 auto/u)
  assert.match(rule[1], /width:\s*100%/u)
})

test('the rail layout is keyed off the Host collapsed attribute', () => {
  // Not a width query: the Host already decides this and publishes it. Asking
  // our own box duplicated the decision and got it wrong.
  assert.match(STYLES, /\[data-sidebar-collapsed\][^{]*[.]nxw-drawer-head/u)
  assert.match(STYLES, /\[data-sidebar-collapsed\][^{]*[.]nxw-iconbtn/u)
})

test('the rail uses the Host own control geometry', () => {
  // 36x36 boxes on a 12px rhythm with the md radius is what the Host's rail
  // controls are; anything else reads as a foreign column inside the rail.
  const icon = STYLES.match(/\[data-sidebar-collapsed\][^{]*[.]nxw-iconbtn [{]([^}]*)[}]/u)
  assert.ok(icon !== null, 'collapsed icon rule exists')
  assert.match(icon[1], /width:\s*36px/u)
  assert.match(icon[1], /height:\s*36px/u)
  assert.match(icon[1], /radius-md/u)
  const actions = STYLES.match(/\[data-sidebar-collapsed\][^{]*[.]nxw-drawer-actions [{]([^}]*)[}]/u)
  assert.ok(actions !== null, 'collapsed actions rule exists')
  assert.match(actions[1], /gap:\s*12px/u)
})

test('a collapsed rule never hides the heading outside the rail', () => {
  // The heading is only dropped on the rail, where 36px cannot hold a word.
  // Everywhere else it is visible and ellipsises.
  const hiding = [...STYLES.matchAll(/([^{}]*)[.]nxw-drawer-title\s*[{][^}]*display:\s*none/gu)]
  for (const match of hiding) {
    assert.match(match[1], /data-sidebar-collapsed/u, 'the title is only hidden on the rail')
  }
  const base = STYLES.match(/[.]nxw-drawer-title [{]([^}]*)[}]/u)
  assert.ok(base !== null)
  assert.match(base[1], /text-overflow:\s*ellipsis/u)
  assert.ok(!/display:\s*none/u.test(base[1]), 'the heading is visible by default')
})