/**
 * The browser half, rendered without a browser: the module registers under its
 * package name, and every page renders with the props the panel passes.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { ANIMALS as HOST_ANIMALS } from '../lib/store.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const SOURCE = readFileSync(path.join(here, '..', 'client.js'), 'utf8')
const NAME = 'dsh-nx-bot'

/** A tiny React: hooks work once per component render, effects do nothing. */
function load() {
  const slots = []
  let cursor = 0
  let current = null
  const Fragment = Symbol('Fragment')
  const withHooks = fn => {
    const previous = current
    current = { slots: [], index: 0 }
    try {
      return fn()
    } finally {
      current = previous
    }
  }
  const React = {
    Fragment,
    createElement(type, props, ...children) {
      const flat = children.flat(Infinity).filter(child => child !== undefined && child !== null && child !== false && child !== true)
      return { type, props: props || {}, children: flat }
    },
    useState(initial) {
      const context = current
      const index = context.index++
      if (!(index in context.slots)) context.slots[index] = typeof initial === 'function' ? initial() : initial
      return [context.slots[index], value => { context.slots[index] = typeof value === 'function' ? value(context.slots[index]) : value }]
    },
    useEffect() {},
    useMemo(factory) { return factory() },
    useCallback(fn) { return fn },
    useRef(value) {
      const context = current
      const index = context.index++
      if (!(index in context.slots)) context.slots[index] = { current: value }
      return context.slots[index]
    },
  }
  let entry = null
  new Function('window', SOURCE)({ __ModuleLoader__: { load: value => { entry = value } } })
  assert.ok(entry, 'client.js registered a module')
  const moduleExports = entry.factory(name => {
    if (name === 'react') return React
    throw new Error('unexpected require: ' + name)
  })
  const render = node => {
    if (node === null || node === undefined || node === false || node === true) return ''
    if (typeof node === 'string' || typeof node === 'number') return String(node) + ' '
    if (Array.isArray(node)) return node.map(render).join('')
    if (node.type === 'style') return ''
    if (node.type === Fragment) return render(node.children)
    if (typeof node.type === 'function') {
      return render(withHooks(() => node.type({ ...node.props, children: node.children })))
    }
    return render(node.children)
  }
  const findClass = (node, className) => {
    if (!node || typeof node !== 'object') return false
    if (Array.isArray(node)) return node.some(child => findClass(child, className))
    if (node.type === 'style') return false
    if (node.type === Fragment) return findClass(node.children, className)
    if (typeof node.type === 'function') {
      return findClass(withHooks(() => node.type({ ...node.props, children: node.children })), className)
    }
    if (String(node.props?.className || '').split(/\s+/).includes(className)) return true
    return findClass(node.children, className)
  }
  const mount = (component, props) => withHooks(() => component(props))
  return { moduleExports, entry, render, findClass, mount, React, withHooks, reset() { cursor = 0; slots.length = 0 } }
}

const t = (key, vars) => {
  if (!vars) return key
  return Object.entries(vars).reduce((text, [name, value]) => text.replace('{' + name + '}', String(value)), key)
}
const bot = (id, name, extra = {}) => ({
  id, name, handle: id, role: 'Engineer', teamId: '', dispatcher: false, lead: false,
  avatar: { kind: 'initials', color: '#7c5cff' }, persona: '', skills: [], abilities: {},
  model: null, folder: '', sessionId: 'session-' + id, createdAt: Date.now(), updatedAt: Date.now(),
  lastMessage: null, openTasks: 0, ...extra,
})
const message = (id, text, extra = {}) => ({
  id, botId: 'b1', threadId: null, replyTo: null, from: 'bot', senderBotId: 'b1',
  text, kind: 'text', at: Date.now(), status: 'sent', ...extra,
})

test('the client half registers one workbench under its package name', () => {
  const loaded = load()
  assert.equal(loaded.entry.id, NAME)
  assert.deepEqual(loaded.moduleExports.inject, ['workbenches', 'locale'])
  const registered = []
  loaded.moduleExports.apply({
    effect: factory => factory(),
    locale: {
      register: () => () => {},
      bind: () => t,
    },
    workbenches: { register: (descriptor, Panel) => { registered.push({ descriptor, Panel }); return () => {} } },
  })
  assert.equal(registered.length, 1)
  assert.equal(registered[0].descriptor.id, NAME)
  assert.equal(registered[0].descriptor.frame, 'body')
  assert.equal(typeof registered[0].Panel, 'function')
})

test('the panel renders its shell while the first state read runs', () => {
  const loaded = load()
  const tree = loaded.mount(loaded.moduleExports.__test.Panel, { workbench: {}, sessionId: undefined, actions: {}, t })
  assert.ok(loaded.findClass(tree, 'bx-root'))
  assert.ok(loaded.findClass(tree, 'bx-empty'))
})

test('the chat renders messages, a quoted reply, a thread count and the live bar', () => {
  const loaded = load()
  const botsById = { b1: bot('b1', 'Builder') }
  const messages = [
    message('root', 'First message'),
    message('reply', 'A reply', { threadId: 'root', from: 'user', senderBotId: null, replyTo: 'root' }),
  ]
  const tree = loaded.mount(loaded.moduleExports.__test.ChatPane, {
    bot: botsById.b1, botsById, messages, t, lang: 'en',
    live: { s1: { botId: 'b1', status: 'working', activity: 'Running bash', since: Date.now() } },
    busy: false, onSend: () => {}, onOpenThread: () => {}, threadId: null,
  })
  const text = loaded.render(tree)
  assert.match(text, /First message/)
  assert.match(text, /A reply/)
  assert.ok(loaded.findClass(tree, 'bx-livebar'))
  assert.ok(loaded.findClass(tree, 'bx-composer'))
})

test('animal portraits render as SVG and the picker lists every animal', () => {
  const loaded = load()
  const avatar = loaded.mount(loaded.moduleExports.__test.Avatar, {
    bot: { name: 'Foxy', avatar: { kind: 'animal', animal: 'fox', color: '#ffe8d6' } }, size: 32,
  })
  assert.equal(avatar.type, 'span')
  assert.equal(avatar.children[0].type, 'svg')
  assert.equal(avatar.props.style.background, '#ffe8d6')
  const animals = loaded.moduleExports.__test.ANIMALS
  assert.ok(animals.length >= 12)
  const picker = loaded.mount(loaded.moduleExports.__test.BotFields, {
    draft: {
      name: 'Snipper', handle: 'snipper', role: '', teamId: '', persona: '', skills: [], abilities: {},
      model: null, folder: '', avatar: { kind: 'animal', animal: 'fox', color: '#ffe8d6' },
    },
    setDraft: () => {}, t, lang: 'en', teams: [], abilities: [], catalog: { groups: [] }, folder: '',
  })
  const text = loaded.render(picker)
  assert.match(text, /Fox/)
  assert.match(text, /Octopus/)
  assert.ok(loaded.findClass(picker, 'bx-animal-grid'))
  const tiles = []
  const collect = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(collect); return }
    if (node.type === 'style') return
    if (typeof node.type === 'function') { collect(loaded.withHooks(() => node.type({ ...node.props, children: node.children }))); return }
    if (String(node.props?.className || '').split(/\s+/).includes('bx-animal-tile')) tiles.push(node)
    collect(node.children)
  }
  collect(picker)
  assert.equal(tiles.length, animals.length)
  assert.equal(tiles.filter(tile => tile.props['aria-pressed'] === true).length, 1)
})

test('teams render localised names and their members', () => {
  const loaded = load()
  const state = {
    teams: [{ id: 't1', name: '软件小队', description: 'Build, test, review', color: '#2f80ed', leadBotId: 'b1' }],
    bots: [bot('b1', 'Builder', { teamId: 't1' }), bot('b2', 'Tester', { teamId: 't1' })],
    templates: [{
      id: 'squad', color: '#2f80ed',
      name: { en: 'Software squad', zh: '软件小队' },
      description: { en: 'Build, test, review', zh: '构建、测试、评审' },
      members: [{ handle: 'builder', name: { en: 'Builder', zh: 'Builder' }, role: { en: 'Lead', zh: '负责人' }, color: '#2f80ed', animal: 'bear' }],
    }],
    projects: [], cards: [], settings: {}, memory: [], tasks: [], schedules: [], usage: {}, live: {},
  }
  const tree = loaded.mount(loaded.moduleExports.__test.TeamsPage, {
    state, t, lang: 'zh', busy: false,
    onHire: () => {}, onCreateTeam: () => {}, onUpdateTeam: () => {}, onDeleteTeam: () => {}, onAddBot: () => {}, onOpenBot: () => {},
  })
  const text = loaded.render(tree)
  assert.match(text, /软件小队/)
  assert.match(text, /Builder/)
  assert.match(text, /lead/)
})

test('the board renders columns and cards', () => {
  const loaded = load()
  const state = {
    cards: [
      { id: 'c1', ref: 'LNCH-1', title: 'Write the post', description: '', projectId: 'p1', status: 'todo', botId: 'b1', taskId: '', createdAt: 0, updatedAt: 0 },
      { id: 'c2', ref: 'LNCH-2', title: 'Ship it', description: '', projectId: 'p1', status: 'done', botId: '', taskId: '', createdAt: 0, updatedAt: 0 },
    ],
    projects: [{ id: 'p1', key: 'LNCH', name: 'Launch', description: '', dir: '', color: '#00a3a3' }],
    bots: [bot('b1', 'Builder')],
  }
  const tree = loaded.mount(loaded.moduleExports.__test.BoardPage, {
    state, t, lang: 'en', busy: false,
    onCreateCard: () => {}, onUpdateCard: () => {}, onDeleteCard: () => {}, onStartCard: () => {},
    onCreateProject: () => {}, onUpdateProject: () => {}, onDeleteProject: () => {}, onOpenTask: () => {},
  })
  const text = loaded.render(tree)
  assert.match(text, /Write the post/)
  assert.match(text, /Ship it/)
  assert.ok(loaded.findClass(tree, 'bx-board'))
})

test('tasks and the task drawer show reports', () => {
  const loaded = load()
  const botsById = { b1: bot('b1', 'Builder') }
  const task = {
    id: 'task-1', botId: 'b1', title: 'Fix the login bug', text: 'It fails on Safari.',
    status: 'done', createdAt: Date.now(), startedAt: Date.now(), endedAt: Date.now(),
    sessionId: 'session-task', requester: { kind: 'user', botId: '' }, projectId: '', cardId: '', cardRef: '',
    reports: [{ at: Date.now(), text: 'Fixed in auth.ts', status: 'done' }], error: '',
  }
  const list = loaded.mount(loaded.moduleExports.__test.TasksPage, { tasks: [task], botsById, t, lang: 'en', onOpenTask: () => {} })
  assert.match(loaded.render(list), /Fix the login bug/)
  const drawer = loaded.mount(loaded.moduleExports.__test.TaskDrawer, {
    task, botsById, t, lang: 'en', busy: false, onClose: () => {}, onOpenSession: () => {},
    onStop: () => {}, onRetry: () => {}, onMessage: () => {},
  })
  const text = loaded.render(drawer)
  assert.match(text, /Fixed in auth.ts/)
  assert.match(text, /It fails on Safari/)
})

test('usage, schedules and settings render their data', () => {
  const loaded = load()
  const state = {
    usage: {
      total: { input: 1200, output: 300, calls: 4, estimated: 1 },
      byBot: [{ botId: 'b1', name: 'Builder', handle: 'builder', input: 1200, output: 300, calls: 4 }],
      byDay: [{ day: '2026-11-27', input: 1200, output: 300, calls: 4 }],
    },
    schedules: [{ id: 's1', botId: 'b1', title: 'Morning brief', prompt: 'Brief me', kind: 'daily', time: '09:00', weekdays: [1], everyMinutes: 60, at: 0, enabled: true, lastRunAt: 0, createdAt: 0, nextRunAt: Date.now() + 3600_000 }],
    bots: [bot('b1', 'Builder')],
    teams: [], projects: [], memory: [],
    settings: { workdir: '/tmp/work', maxTasks: 4, language: 'en', chatMode: 'grouped' },
    storage: '/tmp/state.json',
  }
  const usage = loaded.render(loaded.mount(loaded.moduleExports.__test.UsagePage, { state, t, lang: 'en' }))
  assert.match(usage, /Builder/)
  assert.match(usage, /1.5k/)
  const schedules = loaded.render(loaded.mount(loaded.moduleExports.__test.SchedulesPage, { state, t, lang: 'en', busy: false, onCreate: () => {}, onUpdate: () => {}, onDelete: () => {} }))
  assert.match(schedules, /Morning brief/)
  assert.match(schedules, /09:00/)
  const settings = loaded.render(loaded.mount(loaded.moduleExports.__test.SettingsPage, { state, t, busy: false, onSave: () => {} }))
  assert.match(settings, /\/tmp\/state.json/)
})

test('model options flatten provider groups and their reasoning efforts', () => {
  const loaded = load()
  const options = loaded.mount(loaded.moduleExports.__test.modelOptions, {
    groups: [{
      id: 'magpie', name: 'Magpie',
      models: [{ id: 'flash', name: 'Flash', reasoning: { efforts: [{ id: 'low', name: 'Low' }] } }],
    }],
  })
  assert.equal(options.length, 2)
  assert.equal(options[0].value, 'magpie\u0000flash\u0000')
  assert.equal(options[1].value, 'magpie\u0000flash\u0000low')
  assert.match(options[1].label, /Low/)
})

test('the browser and the Host agree on the animal list', () => {
  const loaded = load()
  const client = loaded.moduleExports.__test.ANIMALS
  assert.deepEqual(client.map(animal => animal.id).sort(), HOST_ANIMALS.map(animal => animal.id).sort())
  for (const animal of client) {
    assert.match(animal.bg, /^#[0-9a-f]{6}$/u)
    assert.equal(typeof animal.name.en, 'string')
    assert.equal(typeof animal.name.zh, 'string')
    const parts = animal.render()
    assert.ok(Array.isArray(parts) && parts.length >= 6, animal.id + ' has a face')
  }
})

test('localized picks the requested language and falls back', () => {
  const loaded = load()
  assert.equal(loaded.moduleExports.__test.localized({ en: 'Team', zh: '团队' }, 'zh'), '团队')
  assert.equal(loaded.moduleExports.__test.localized('plain', 'zh'), 'plain')
  assert.equal(loaded.moduleExports.__test.localized(null, 'zh'), '')
})
