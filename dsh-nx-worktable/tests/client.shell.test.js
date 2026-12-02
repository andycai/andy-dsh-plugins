/**
 * The full-screen surface's contract with the Host's shell.
 *
 * These are not style tests. Each one pins a rule that is silent when broken:
 * the stylesheet is valid, the component renders, and the surface simply looks
 * wrong inside the real frame.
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

test('the overlay never defines a click-blocking frame', () => {
  // The overlay layer is click-through by contract. Our root must keep that
  // property so the Host's conversation between the rail and the pane stays
  // interactive; only the rail, the pane and their controls opt back in.
  const withoutComments = STYLES.replace(/\/\*[\s\S]*?\*\//gu, '')
  assert.ok(!/container-type\s*:/u.test(withoutComments), 'no container-type declaration')
  assert.ok(!/@container/u.test(withoutComments), 'no container queries keyed off our own box')
  assert.match(withoutComments, /[.]nxw-shell [{][^}]*pointer-events:\s*none/u)
  assert.match(withoutComments, /[.]nxw-srail [{][^}]*pointer-events:\s*auto/u)
  assert.match(withoutComments, /[.]nxw-spane [{][^}]*pointer-events:\s*auto/u)
})

test('the rail owns the left column for the whole frame', () => {
  const rule = STYLES.match(/[.]nxw-srail [{]([^}]*)[}]/u)
  assert.ok(rule !== null, 'the rail rule exists')
  assert.match(rule[1], /position:\s*absolute/u)
  assert.match(rule[1], /left:\s*0/u)
  assert.match(rule[1], /top:\s*0/u)
  assert.match(rule[1], /bottom:\s*0/u)
})

test('the workbench list is pinned to the rail foot and scrolls on its own', () => {
  const foot = STYLES.match(/[.]nxw-srail-bottom [{]([^}]*)[}]/u)
  assert.ok(foot !== null, 'the bottom section exists')
  assert.match(foot[1], /flex:\s*0 1 auto/u)
  assert.match(foot[1], /max-height/u)
  assert.match(foot[1], /border-top/u)
  const list = STYLES.match(/[.]nxw-srail-list [{]([^}]*)[}]/u)
  assert.ok(list !== null, 'the list rule exists')
  assert.match(list[1], /overflow:\s*auto/u)
  assert.match(list[1], /min-height:\s*0/u)
})

test('the panel-list entry is the only front door', () => {
  // The footer drawer and the right-Sidebar tab were the same product in two
  // other places; neither registration may come back.
  assert.match(SOURCE, /ctx[.]slots[.]inject\('sidebar[.]panellist'/u)
  assert.match(SOURCE, /id:\s*PANEL_ID/u)
  assert.ok(!SOURCE.includes("ctx.slots.inject('sidebar.footer.action'"), 'no footer drawer')
  assert.ok(!SOURCE.includes("ctx.slots.inject('sidebar.right.pane.tab'"), 'no right dock')
})

test('the pane chrome is usable even for a frame that draws its own', () => {
  // A `frame: 'none'` workbench keeps no title bar, so the floating strip is
  // the only route to the session picker, the layout settings and the way out.
  assert.match(STYLES, /[.]nxw-spane-tools/u)
  assert.match(STYLES, /[.]nxw-spane--bare [.]nxw-spane-tools/u)
  assert.match(SOURCE, /className: 'nxw-spane-tools'/u)
  assert.match(SOURCE, /nav[.]toggleLayoutSettings/u)
  assert.match(SOURCE, /nav[.]backToDsh/u)
})
