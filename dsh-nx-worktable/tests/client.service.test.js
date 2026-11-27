/**
 * The workbench service other plugins register through (`ctx.workbenches`).
 *
 * The module is loaded the way the browser loader loads it; a scripted `fetch`
 * stands in for the Host, so these tests describe the service's own contract.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { EMPTY_STATE, loadClient, samplePanel } from './load-client.mjs'

const WS = 'demo.workbench'
const ADDED = { ...EMPTY_STATE, added: [WS], active: WS }

test('load() publishes the Host document and notifies subscribers', async () => {
  const loaded = await loadClient({ responses: [{ body: { ok: true, state: ADDED } }] })
  try {
    let notifications = 0
    const stop = loaded.service.subscribe(() => { notifications += 1 })
    assert.equal(loaded.service.state, null)
    await loaded.service.load()
    assert.deepEqual(loaded.service.state.added, [WS])
    assert.ok(notifications >= 1)
    stop()
    const before = notifications
    await loaded.service.load()
    assert.equal(notifications, before, 'an unsubscribed listener is not called')
    assert.match(loaded.requests[0].url, /_nx-worktable\/api\/state$/u)
    assert.equal(loaded.requests[0].init.credentials, 'same-origin')
  } finally {
    loaded.dispose()
  }
})

test('concurrent loads share one request, and a retry after failure starts fresh', async () => {
  const loaded = await loadClient({
    responses: [{ body: { ok: true, state: EMPTY_STATE } }, { status: 500, body: null }, { body: { ok: true, state: EMPTY_STATE } }],
  })
  try {
    await Promise.all([loaded.service.load(), loaded.service.load(), loaded.service.load()])
    assert.equal(loaded.requests.length, 1)
    await assert.rejects(loaded.service.load())
    assert.equal(loaded.requests.length, 2)
    await loaded.service.load()
    assert.equal(loaded.requests.length, 3)
    assert.equal(loaded.service.failure, null, 'a later success clears the failure')
  } finally {
    loaded.dispose()
  }
})

test('register() validates the descriptor and refuses a duplicate identity', async () => {
  const loaded = await loadClient()
  try {
    const service = loaded.service
    assert.throws(() => service.register(null, samplePanel()), /descriptor is required/u)
    assert.throws(() => service.register({ title: 'No id' }, samplePanel()), /descriptor\.id/u)
    assert.throws(() => service.register({ id: 'bad id', title: 'X' }, samplePanel()), /descriptor\.id/u)
    assert.throws(() => service.register({ id: 'a' }, samplePanel()), /descriptor\.title/u)
    assert.throws(() => service.register({ id: 'a', title: 'X' }, null), /panel component/u)
    assert.throws(() => service.register({ id: 'a', title: 'X', layout: { businessSide: 'up' } }, samplePanel()), /businessSide/u)
    assert.throws(() => service.register({ id: 'a', title: 'X', layout: { businessWidth: 0.9 } }, samplePanel()), /businessWidth/u)
    assert.throws(() => service.register({ id: 'a', title: 'X', customFrame: 'yes' }, samplePanel()), /customFrame/u)
    assert.throws(() => service.register({ id: 'a', title: 'X', frame: 'fullscreen' }, samplePanel()), /descriptor\.frame/u)
    assert.throws(() => service.register({ id: 'a', title: 'X', icon: 42 }, samplePanel()), /icon/u)
    assert.throws(() => service.register({ id: 'a', title: 'X', description: 1 }, samplePanel()), /description/u)

    service.register({ id: 'a', title: 'Alpha' }, samplePanel())
    assert.throws(() => service.register({ id: 'a', title: 'Again' }, samplePanel()), /already registered/u)
    assert.equal(service.providers.length, 1)
  } finally {
    loaded.dispose()
  }
})

test('a descriptor is normalised and its defaults mirror the reference', async () => {
  const loaded = await loadClient({ responses: [{ body: { ok: true, state: ADDED } }] })
  try {
    const Panel = samplePanel()
    const dispose = loaded.service.register({ id: WS, title: '  Demo  ', description: 'does things', icon: 'book' }, Panel)
    const [entry] = loaded.service.providers
    assert.equal(entry.title, 'Demo')
    assert.equal(entry.panelTitle, 'Demo', 'panelTitle defaults to the title')
    assert.equal(entry.description, 'does things')
    assert.equal(entry.icon, 'book')
    assert.equal(entry.layout.businessSide, 'right')
    assert.equal(entry.layout.businessWidth, 0.36)
    assert.equal(entry.frame, 'card', 'a panel is a card by default')
    assert.equal(entry.Panel, Panel)

    const framed = loaded.service.register({ id: 'x', title: 'X', frame: 'none', layout: { businessSide: 'left', businessWidth: 0.6 } }, Panel)
    const second = loaded.service.providers[1]
    assert.equal(second.frame, 'none')

    // The boolean this API shipped with still means "own the body", so a plugin
    // written against it keeps its layout instead of silently becoming a card.
    const legacy = loaded.service.register({ id: 'legacy', title: 'L', customFrame: true }, Panel)
    assert.equal(loaded.service.providers.find(entry => entry.id === 'legacy').frame, 'body')
    legacy()
    assert.equal(second.layout.businessSide, 'left')
    assert.equal(second.layout.businessWidth, 0.6)

    dispose()
    framed()
    assert.equal(loaded.service.providers.length, 0)
  } finally {
    loaded.dispose()
  }
})

test('addedWorkbenches() puts pinned ones first and drops unloaded providers', async () => {
  const state = {
    ...EMPTY_STATE,
    added: ['b', 'a', 'gone'],
    pinned: ['a'],
    favorites: ['b'],
    active: 'b',
    notes: { a: 'note-a' },
    hiddenWorkspaces: { a: ['ws-1'] },
    recentSessions: { a: 'sess-a' },
  }
  const loaded = await loadClient({ responses: [{ body: { ok: true, state } }] })
  try {
    loaded.service.register({ id: 'a', title: 'Alpha' }, samplePanel())
    loaded.service.register({ id: 'b', title: 'Beta' }, samplePanel())
    await loaded.service.load()
    const added = loaded.service.addedWorkbenches()
    assert.deepEqual(added.map(entry => entry.id), ['a', 'b'], 'pinned first, then add order')
    assert.equal(added[0].pinned, true)
    assert.equal(added[0].note, 'note-a')
    assert.deepEqual(added[0].hiddenWorkspaces, ['ws-1'])
    assert.equal(added[0].recentSessionId, 'sess-a')
    assert.equal(added[1].favorite, true)
    assert.equal(loaded.service.active.id, 'b')
  } finally {
    loaded.dispose()
  }
})

test('active and workbenchOf resolve through the registry, not the document alone', async () => {
  const state = {
    ...EMPTY_STATE,
    added: ['a'],
    active: 'a',
    sessionBindings: { 'sess-1': 'a', 'sess-2': 'unloaded' },
  }
  const loaded = await loadClient({ responses: [{ body: { ok: true, state } }] })
  try {
    await loaded.service.load()
    assert.equal(loaded.service.active, undefined, 'an unloaded provider is not active')
    assert.equal(loaded.service.workbenchOf('sess-1'), undefined)
    const dispose = loaded.service.register({ id: 'a', title: 'Alpha' }, samplePanel())
    assert.equal(loaded.service.active.id, 'a')
    assert.equal(loaded.service.workbenchOf('sess-1').id, 'a')
    assert.equal(loaded.service.workbenchOf('sess-2'), undefined, 'an unloaded owner stays unresolved')
    assert.equal(loaded.service.workbenchOf('sess-none'), undefined)
    dispose()
    assert.equal(loaded.service.active, undefined)
  } finally {
    loaded.dispose()
  }
})

test('sessionsOf() lists owned conversations with the recent one first', async () => {
  const state = {
    ...EMPTY_STATE,
    added: ['a', 'b'],
    sessionBindings: { 's-1': 'a', 's-2': 'a', 's-3': 'b' },
    recentSessions: { a: 's-2' },
  }
  const loaded = await loadClient({ responses: [{ body: { ok: true, state } }] })
  try {
    await loaded.service.load()
    assert.deepEqual(loaded.service.sessionsOf('a'), ['s-2', 's-1'])
    assert.deepEqual(loaded.service.sessionsOf('b'), ['s-3'])
    assert.deepEqual(loaded.service.sessionsOf('none'), [])
  } finally {
    loaded.dispose()
  }
})

test('every action reaches its own path with its own method', async () => {
  const loaded = await loadClient({ responses: Array.from({ length: 11 }, () => ({ body: { ok: true, state: EMPTY_STATE } })) })
  try {
    const service = loaded.service
    await service.add('a b', { pinned: true })
    await service.remove('a b')
    await service.setPinned('a b', true)
    await service.setFavorite('a b', true)
    await service.activate('a b')
    await service.activate(null)
    await service.bindSession('sess-1', 'a b')
    await service.setRecentSession('a b', 'sess-1')
    await service.setNote('a b', 'text')
    await service.setWorkspaceHidden('a b', 'ws 1', true)
    await service.setWorkspaceHidden('a b', 'ws 1', false)
    const seen = loaded.requests.map(request => `${request.init.method ?? 'GET'} ${request.url.replace('http://127.0.0.1:3080/_nx-worktable/api', '')}`)
    assert.deepEqual(seen, [
      'POST /workbenches/a%20b',
      'POST /workbenches/a%20b/remove',
      'POST /workbenches/a%20b/pin',
      'POST /workbenches/a%20b/favorite',
      'POST /workbenches/a%20b/activate',
      'POST /active',
      'POST /sessions/bind',
      'POST /workbenches/a%20b/recent',
      'POST /workbenches/a%20b/note',
      'POST /workbenches/a%20b/workspaces',
      'POST /workbenches/a%20b/workspaces',
    ])
    const bind = JSON.parse(loaded.requests[6].init.body)
    assert.deepEqual(bind, { sessionId: 'sess-1', workbenchId: 'a b' })
  } finally {
    loaded.dispose()
  }
})

test('a Host refusal keeps its code and the previous snapshot', async () => {
  const loaded = await loadClient({
    responses: [
      { body: { ok: true, state: ADDED } },
      { status: 409, body: { ok: false, error: { code: 'ownership-immutable', message: 'session already belongs to alpha' } } },
    ],
  })
  try {
    await loaded.service.load()
    await assert.rejects(loaded.service.bindSession('sess-1', 'beta'), error => {
      assert.equal(error.code, 'ownership-immutable')
      assert.equal(error.status, 409)
      return true
    })
    assert.deepEqual(loaded.service.state.added, [WS])
    assert.equal(loaded.service.pending, false)
  } finally {
    loaded.dispose()
  }
})

test('an unreadable response body still reports the HTTP status', async () => {
  const loaded = await loadClient({ responses: [{ status: 500, body: null }] })
  try {
    await assert.rejects(loaded.service.load(), error => {
      assert.equal(error.status, 500)
      assert.match(error.message, /HTTP 500/u)
      return true
    })
  } finally {
    loaded.dispose()
  }
})

test('the sockets the module registers match the surfaces it draws', async () => {
  const loaded = await loadClient({ services: { sidebarRightTabs: { register: () => () => {} } } })
  try {
    const names = loaded.registrations.map(entry => entry.options.name ?? entry.options.key).filter(Boolean)
    // Two pages, not one: the workbench list and making a workbench are
    // different activities, and each is its own main-slot key.
    const keys = loaded.registrations.filter(entry => entry.options.name === 'main').map(entry => entry.options.key)
    assert.deepEqual(keys.sort(), ['nx-worktable', 'nx-worktable-author'])
    // The drawer, the ownership mark and the docked seat.
    assert.ok(names.includes('sidebar.footer.action'), 'drawer')
    assert.ok(names.includes('sidebar.session.row.trailing'), 'ownership mark')
    assert.ok(names.includes('sidebar.right.pane.tab'), 'docked surface')
    // No entry in the sidebar's panel list: these pages are reached from the
    // drawer beside the workbenches they are about, and a third navigation for
    // the same two destinations was exactly the clutter this removed.
    assert.ok(!names.includes('sidebar.panellist'), 'no panel-list entry')
    const tab = loaded.registrations.find(entry => entry.options.name === 'sidebar.right.pane.tab')
    assert.equal(tab.options.key, 'nx-worktable')
  } finally {
    loaded.dispose()
  }
})

test('without a right-Sidebar service the docked surface is skipped, not fatal', async () => {
  const loaded = await loadClient()
  const names = loaded.registrations.map(entry => entry.options.name).filter(Boolean)
  assert.ok(names.includes('main'))
  assert.ok(!names.includes('sidebar.right.pane.tab'))
  loaded.dispose()
})

test('disposing the plugin removes the provided service and dictionaries', async () => {
  const loaded = await loadClient()
  assert.ok(loaded.service !== undefined)
  assert.ok(loaded.dictionaries.nxWorktable.en.panel !== undefined)
  loaded.dispose()
  assert.equal(loaded.provided.workbenches, undefined)
})

test('the locale dictionaries cover both languages with the same keys', async () => {
  const loaded = await loadClient()
  try {
    const { zh, en } = loaded.dictionaries.nxWorktable
    assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
    for (const [key, value] of Object.entries(zh)) {
      assert.equal(typeof value, 'string', `zh.${key}`)
      assert.notEqual(value.trim(), '', `zh.${key} is empty`)
    }
    for (const [key, value] of Object.entries(en)) {
      assert.notEqual(value.trim(), '', `en.${key} is empty`)
    }
  } finally {
    loaded.dispose()
  }
})

test('a refused registration is recorded with its reason and still thrown', async () => {
  const loaded = await loadClient()
  try {
    const service = loaded.service
    assert.equal(service.diagnostics.length, 0)

    assert.throws(() => service.register({ id: 'bad id', title: 'X' }, samplePanel()), /descriptor\.id/u)
    assert.deepEqual(service.diagnostics.map(entry => [entry.id, entry.stage]), [['bad id', 'register']])
    assert.match(service.diagnostics[0].reason, /descriptor\.id/u)

    assert.throws(() => service.register(null, samplePanel()), /descriptor is required/u)
    assert.equal(service.diagnostics.length, 2, 'the attempt without an id is recorded too')

    service.register({ id: 'ok.workbench', title: 'OK' }, samplePanel())
    assert.throws(() => service.register({ id: 'ok.workbench', title: 'Again' }, samplePanel()), /already registered/u)
    assert.ok(service.diagnostics.some(entry => entry.id === 'ok.workbench' && /already registered/u.test(entry.reason)))

    service.clearDiagnostic('ok.workbench')
    assert.ok(!service.diagnostics.some(entry => entry.id === 'ok.workbench'))
    assert.equal(service.diagnostics.length, 2, 'other workbenches keep theirs')
  } finally {
    loaded.dispose()
  }
})

test('a render failure can be recorded and cleared by id', async () => {
  const loaded = await loadClient()
  try {
    const service = loaded.service
    let notified = 0
    service.subscribe(() => { notified += 1 })
    service.recordDiagnostic('demo.workbench', 'render', 'panel threw')
    assert.deepEqual(service.diagnostics.map(entry => entry.stage), ['render'])
    assert.ok(notified >= 1)
    service.clearDiagnostic('demo.workbench')
    assert.deepEqual(service.diagnostics, [])
  } finally {
    loaded.dispose()
  }
})

test('bundle facts are read once and reconciled by package name', async () => {
  const loaded = await loadClient({
    responses: [{
      body: {
        ok: true,
        available: true,
        bundles: [
          { name: 'demo.workbench', version: '1.2.3', enabled: true, installed: true, availability: 'profile' },
          { name: 'other', version: '0.1.0', enabled: false, installed: true, availability: 'profile', error: { code: 'x', message: 'y' } },
        ],
      },
    }],
  })
  try {
    const service = loaded.service
    assert.equal(service.bundles.available, false, 'nothing read yet')
    const facts = await service.loadBundles()
    assert.equal(facts.available, true)
    assert.equal(service.bundleOf('demo.workbench').version, '1.2.3')
    assert.equal(service.bundleOf('other').error.message, 'y')
    assert.equal(service.bundleOf('absent'), undefined)
    assert.match(loaded.requests.at(-1).url, /_nx-worktable\/api\/bundles$/u)
  } finally {
    loaded.dispose()
  }
})

test('an unreadable bundle list degrades to unavailable', async () => {
  const loaded = await loadClient({ responses: [{ status: 500, body: null }] })
  try {
    const facts = await loaded.service.loadBundles()
    assert.equal(facts.available, false)
    assert.deepEqual(facts.bundles, [])
    assert.equal(typeof facts.error, 'string')
  } finally {
    loaded.dispose()
  }
})
