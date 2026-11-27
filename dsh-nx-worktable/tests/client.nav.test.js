/**
 * Navigating from a workbench: which conversation opens, and where a new one
 * starts.
 *
 * `nav` is the frame's own UI plumbing rather than part of the public panel
 * API, but it is where two promises live: opening a workbench returns to its
 * last conversation, and a workbench with a project folder creates new
 * conversations there instead of asking again. Both are invisible until a user
 * notices their work landed somewhere else.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { EMPTY_STATE, loadClient, samplePanel } from './load-client.mjs'

const WS = 'demo.workbench'

/** The `nav` object the page was registered with. */
function navOf(loaded) {
  const main = loaded.registrations.find(entry => entry.options.name === 'main')
  return main.options.inject().nav
}

/** Replace the Host services navigation reads, recording what it asked for. */
function hostServices(loaded, options = {}) {
  const seen = { connected: [], opened: [], created: [], picked: 0 }
  loaded.ctx.get = name => {
    if (name === 'uiWorkspace') {
      return {
        openSession: id => { seen.opened.push(id) },
        connectWorkspace: async workspaceId => {
          seen.connected.push(workspaceId)
          return options.sessionId ?? 'sess-new'
        },
        pickDirectory: async () => {
          seen.picked += 1
          if (options.pickerThrows === true) throw new Error('picker unavailable')
          // `null` is a real answer — the user cancelled — so it must not be
          // confused with "no preference configured".
          return 'picked' in options ? options.picked : '/tmp/chosen'
        },
      }
    }
    if (name === 'workspaces') {
      return {
        create: async ({ path }) => {
          seen.created.push(path)
          return { workspaceId: 'ws:' + path }
        },
      }
    }
    return undefined
  }
  return seen
}

test('a workbench with a folder starts a conversation there without asking again', async () => {
  const state = { ...EMPTY_STATE, added: [WS], active: WS, folders: { [WS]: '/tmp/project' } }
  const loaded = await loadClient({
    responses: [
      { body: { ok: true, state } },
      { body: { ok: true, state: { ...state, sessionBindings: { 'sess-new': WS } } } },
    ],
  })
  try {
    await loaded.service.load()
    loaded.service.register({ id: WS, title: 'Demo' }, samplePanel())
    const seen = hostServices(loaded)
    const sessionId = await navOf(loaded).startWorkbenchSession(loaded.service.provider(WS), {})
    assert.equal(sessionId, 'sess-new')
    assert.equal(seen.picked, 0, 'the picker is not used when a folder is set')
    assert.deepEqual(seen.created, ['/tmp/project'])
    assert.deepEqual(seen.connected, ['ws:/tmp/project'])
    assert.deepEqual(seen.opened, ['sess-new'])
  } finally {
    loaded.dispose()
  }
})

test('without a folder it asks once, binds first, then adopts the choice', async () => {
  const state = { ...EMPTY_STATE, added: [WS], active: WS }
  const loaded = await loadClient({
    responses: [
      { body: { ok: true, state } },
      { body: { ok: true, state: { ...state, sessionBindings: { 'sess-new': WS } } } },
      { body: { ok: true, state: { ...state, sessionBindings: { 'sess-new': WS }, folders: { [WS]: '/tmp/chosen' } } } },
    ],
  })
  try {
    await loaded.service.load()
    loaded.service.register({ id: WS, title: 'Demo' }, samplePanel())
    const seen = hostServices(loaded)
    await navOf(loaded).startWorkbenchSession(loaded.service.provider(WS), {})
    assert.equal(seen.picked, 1)
    assert.deepEqual(seen.connected, ['ws:/tmp/chosen'])
    // Binding comes before adopting: a failed claim must not leave a folder
    // behind for a conversation that was never created.
    const urls = loaded.requests.map(request => request.url)
    assert.match(urls[1], /\/sessions\/bind$/u)
    assert.match(urls[2], /\/workbenches\/demo\.workbench\/folder$/u)
    assert.deepEqual(JSON.parse(loaded.requests[2].init.body), { folder: '/tmp/chosen' })
  } finally {
    loaded.dispose()
  }
})

test('picking another folder is explicit, and an existing one is not overwritten', async () => {
  const state = { ...EMPTY_STATE, added: [WS], active: WS, folders: { [WS]: '/tmp/project' } }
  const loaded = await loadClient({
    responses: [
      { body: { ok: true, state } },
      { body: { ok: true, state: state } },
    ],
  })
  try {
    await loaded.service.load()
    loaded.service.register({ id: WS, title: 'Demo' }, samplePanel())
    const seen = hostServices(loaded, { picked: '/tmp/elsewhere' })
    await navOf(loaded).startWorkbenchSession(loaded.service.provider(WS), { pick: true })
    assert.equal(seen.picked, 1, 'pick: true asks even when a folder is set')
    assert.deepEqual(seen.created, ['/tmp/elsewhere'])
    // The folder is already set, so it is *not* silently replaced.
    assert.equal(loaded.requests.length, 2, 'no folder write happened')
  } finally {
    loaded.dispose()
  }
})

test('a cancelled picker creates nothing at all', async () => {
  const state = { ...EMPTY_STATE, added: [WS], active: WS }
  const loaded = await loadClient({ responses: [{ body: { ok: true, state } }] })
  try {
    await loaded.service.load()
    loaded.service.register({ id: WS, title: 'Demo' }, samplePanel())
    const seen = hostServices(loaded, { picked: null })
    assert.equal(await navOf(loaded).startWorkbenchSession(loaded.service.provider(WS), {}), 'cancelled')
    assert.equal(seen.created.length, 0, 'no workspace was registered')
    assert.equal(seen.connected.length, 0, 'no conversation was created')
    assert.equal(loaded.requests.length, 1, 'no request beyond the initial load')
  } finally {
    loaded.dispose()
  }
})
