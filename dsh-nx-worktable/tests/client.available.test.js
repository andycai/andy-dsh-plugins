/**
 * A workbench removed from the drawer must be addable again.
 *
 * This is a regression test for a reported bug, and the reason it is a test
 * rather than a note: the package stays installed and registered after removal,
 * so nothing forces the page to name it. Without an explicit list of
 * "registered but not added", the only surface that could add it back is one
 * that no longer mentions it — a one-way door that looks like normal behaviour.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { EMPTY_STATE, loadClient, samplePanel } from './load-client.mjs'

const A = 'alpha.workbench'
const B = 'beta.workbench'

/** Load the client with three registered workbenches and the given document. */
async function withPool(state) {
  const loaded = await loadClient({ responses: [{ body: { ok: true, state } }] })
  loaded.service.register({ id: A, title: 'Alpha' }, samplePanel())
  loaded.service.register({ id: B, title: 'Beta' }, samplePanel())
  await loaded.service.load()
  return loaded
}

test('a workbench that was never added is offered as available', async () => {
  const loaded = await withPool({ ...EMPTY_STATE, added: [A], active: A })
  try {
    assert.deepEqual(loaded.service.addedWorkbenches().map(entry => entry.id), [A])
    const available = loaded.service.availableWorkbenches()
    // The list is the escape hatch: everything registered that is not added.
    assert.deepEqual(available.map(entry => entry.id), [B])
    // It carries the descriptor, so the page can name and icon it without a
    // second lookup that could disagree.
    assert.equal(available[0].title, 'Beta')
    assert.equal(typeof available[0].Panel, 'function')
  } finally {
    loaded.dispose()
  }
})

test('removing a workbench moves it from added to available, not out of reach', async () => {
  const served = { ...EMPTY_STATE, added: [A], active: A }
  const loaded = await loadClient({
    responses: [
      { body: { ok: true, state: served } },
      { body: { ok: true, state: { ...served, added: [], active: null } } },
    ],
  })
  try {
    loaded.service.register({ id: A, title: 'Alpha' }, samplePanel())
    loaded.service.register({ id: B, title: 'Beta' }, samplePanel())
    await loaded.service.load()
    assert.deepEqual(loaded.service.availableWorkbenches().map(entry => entry.id), [B])

    await loaded.service.remove(A)
    // Removed — and immediately offered back.
    assert.deepEqual(loaded.service.addedWorkbenches(), [])
    assert.deepEqual(loaded.service.availableWorkbenches().map(entry => entry.id).sort(), [A, B])
  } finally {
    loaded.dispose()
  }
})

test('a workbench added again leaves the available list', async () => {
  const served = { ...EMPTY_STATE, added: [], active: null }
  const loaded = await loadClient({
    responses: [
      { body: { ok: true, state: served } },
      { body: { ok: true, state: { ...served, added: [A], active: A } } },
    ],
  })
  try {
    loaded.service.register({ id: A, title: 'Alpha' }, samplePanel())
    await loaded.service.load()
    assert.deepEqual(loaded.service.availableWorkbenches().map(entry => entry.id), [A])
    await loaded.service.add(A)
    assert.deepEqual(loaded.service.availableWorkbenches(), [])
  } finally {
    loaded.dispose()
  }
})

test('the available list says whether the package is still installed', async () => {
  const loaded = await loadClient({
    responses: [
      { body: { ok: true, state: { ...EMPTY_STATE, added: [], active: null } } },
      { body: { ok: true, available: true, bundles: [{ name: A, version: '1.0.0' }] } },
    ],
  })
  try {
    loaded.service.register({ id: A, title: 'Alpha' }, samplePanel())
    loaded.service.register({ id: B, title: 'Beta' }, samplePanel())
    await loaded.service.load()
    await loaded.service.loadBundles()
    const byId = Object.fromEntries(loaded.service.availableWorkbenches().map(entry => [entry.id, entry]))
    // A registered workbench whose package the profile does not hold is worth
    // showing: it is loaded, and the user may want it removed for good.
    assert.equal(byId[A].installed, true)
    assert.equal(byId[B].installed, false)
  } finally {
    loaded.dispose()
  }
})
