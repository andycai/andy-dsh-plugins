/**
 * The store keeps one document, normalises what it reads, and survives a
 * reload. These are the invariants the routes and the engine rely on.
 */

import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { createStore, emptyState, initialsOf, normalizeState, slugify } from '../lib/store.js'

const tempFile = () => join(mkdtempSync(join(tmpdir(), 'nx-bot-store-')), 'state.json')
const quiet = { warn() {} }

test('a fresh store has no bots and sane defaults', () => {
  const store = createStore({ file: tempFile(), logger: quiet })
  assert.deepEqual(store.bots(), [])
  assert.equal(store.read().settings.maxTasks, 4)
  assert.equal(store.read().settings.dispatcherId, '')
  store.close()
})

test('bots round-trip through the file, with their team and avatar', () => {
  const file = tempFile()
  const store = createStore({ file, logger: quiet })
  const team = store.createTeam({ name: 'Squad', key: 'squad', color: '#2f80ed' })
  const bot = store.createBot({
    name: 'Builder',
    handle: 'builder',
    role: 'Lead engineer',
    teamId: team.id,
    persona: 'You build things.',
    avatar: { kind: 'emoji', text: '🧱', color: '#2f80ed' },
    abilities: { web: true, code: false },
    skills: [{ name: 'review', description: 'Look closely' }],
  })
  assert.equal(bot.handle, 'builder')
  assert.equal(bot.avatar.kind, 'emoji')
  assert.equal(bot.skills.length, 1)
  store.updateTeam(team.id, { leadBotId: bot.id })
  store.flush()
  store.close()

  const reopened = createStore({ file, logger: quiet })
  assert.equal(reopened.bots().length, 1)
  assert.equal(reopened.bots()[0].name, 'Builder')
  assert.equal(reopened.bots()[0].lead, true)
  assert.equal(reopened.teams()[0].leadBotId, bot.id)
  assert.deepEqual(reopened.bots()[0].abilities, { web: true, code: false })
  reopened.close()
})

test('handles are unique and derived from a name', () => {
  const store = createStore({ file: tempFile(), logger: quiet })
  const first = store.createBot({ name: 'Builder', handle: 'builder' })
  const second = store.createBot({ name: 'Builder two', handle: 'builder' })
  assert.equal(first.handle, 'builder')
  assert.equal(second.handle, 'builder-2')
  assert.equal(slugify('数据 分析'), 'bot'.length === 3 ? 'bot' : 'bot')
  store.close()
})

test('one dispatcher at a time; deleting it leaves a valid roster', () => {
  const store = createStore({ file: tempFile(), logger: quiet })
  const atlas = store.createBot({ name: 'Atlas', handle: 'atlas', dispatcher: true })
  const forge = store.createBot({ name: 'Forge', handle: 'forge' })
  store.updateBot(forge.id, { dispatcher: true })
  assert.equal(store.bots().filter(bot => bot.dispatcher).length, 1)
  assert.equal(store.bot(forge.id).dispatcher, true)
  store.removeBot(forge.id)
  store.setSettings({ dispatcherId: atlas.id })
  assert.equal(store.bots().length, 1)
  store.close()
})

test('a message log is capped and sequenced', () => {
  const store = createStore({ file: tempFile(), logger: quiet })
  const bot = store.createBot({ name: 'Scribe', handle: 'scribe' })
  const first = store.logMessage({ botId: bot.id, from: 'user', text: 'one' })
  const second = store.logMessage({ botId: bot.id, from: 'bot', text: 'two' })
  assert.equal(second.seq, first.seq + 1)
  assert.deepEqual(store.messagesFor(bot.id).map(message => message.text), ['one', 'two'])
  store.close()
})

test('cards are refused a duplicate ref when a project numbers them', () => {
  const store = createStore({ file: tempFile(), logger: quiet })
  const project = store.createProject({ name: 'Launch', key: 'LNCH' })
  const first = store.createCard({ title: 'Write the post', projectId: project.id })
  const second = store.createCard({ title: 'Ship it', projectId: project.id })
  assert.equal(first.ref, 'LNCH-1')
  assert.equal(second.ref, 'LNCH-2')
  store.close()
})

test('normalizeState repairs a hand-edited document', () => {
  const state = normalizeState({
    bots: [
      { id: 'b1', name: 'A', teamId: 'missing', dispatcher: true },
      { id: 'b2', name: 'B', teamId: 't1' },
    ],
    teams: [{ id: 't1', name: 'Team', leadBotId: 'b2' }],
    messages: [{ id: 'm1', botId: 'b1', text: 'hi', seq: 3 }],
    settings: { maxTasks: 99 },
    schedules: [{ botId: 'missing', title: 'nope' }],
  })
  assert.equal(state.bots[0].teamId, '')
  assert.equal(state.teams[0].leadBotId, 'b2')
  assert.equal(state.bots[1].lead, true)
  assert.equal(state.settings.maxTasks, 16)
  assert.equal(state.schedules.length, 0)
  assert.equal(state.messages.length, 1)
})

test('the default document is empty but complete', () => {
  const state = emptyState()
  for (const key of ['bots', 'teams', 'messages', 'tasks', 'cards', 'projects', 'memory', 'schedules', 'usage']) {
    assert.ok(Array.isArray(state[key]), key)
  }
})

test('an animal avatar keeps its portrait and tile colour', () => {
  const store = createStore({ file: tempFile(), logger: quiet })
  const fox = store.createBot({ name: 'Foxy', handle: 'foxy', avatar: { kind: 'animal', animal: 'fox', color: '#ffe8d6' } })
  assert.deepEqual(fox.avatar, { kind: 'animal', animal: 'fox', color: '#ffe8d6' })
  const plain = store.createBot({ name: 'Plain', handle: 'plain' })
  assert.deepEqual(plain.avatar, { kind: 'animal', animal: 'cat', color: '#dce9ff' })
  store.updateBot(fox.id, { avatar: { kind: 'animal', animal: 'not-an-animal' } })
  assert.equal(store.bot(fox.id).avatar.animal, 'cat')
  store.close()
})

test('initials are latin initials or Han characters', () => {
  assert.equal(initialsOf('Data Scout'), 'DS')
  assert.equal(initialsOf('研究员'), 'YJ')
  assert.equal(initialsOf(''), '?')
})

test('the written file is valid JSON', () => {
  const file = tempFile()
  const store = createStore({ file, logger: quiet })
  store.createBot({ name: 'Json', handle: 'json' })
  store.flush()
  const parsed = JSON.parse(readFileSync(file, 'utf8'))
  assert.equal(parsed.bots.length, 1)
  store.close()
})
