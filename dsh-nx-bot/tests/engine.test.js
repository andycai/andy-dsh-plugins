/**
 * The engine end to end, with a fake session controller: real store, real
 * routing, real event capture, no Harness.
 */

import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { createEngine, isScheduleDue, nextRunAt, textOf, excerpt } from '../lib/engine.js'
import { createStore } from '../lib/store.js'
import { personaText } from '../lib/teams.js'

function harness() {
  const dir = mkdtempSync(join(tmpdir(), 'nx-bot-engine-'))
  const store = createStore({ file: join(dir, 'state.json'), logger: { warn() {} } })
  const controller = {
    created: [],
    prompts: [],
    async create(request) { this.created.push(request); return { sessionId: request.sessionId } },
    async prompt(request) { this.prompts.push(request); return { accepted: true } },
    async resolveAgent() { return { error: new Error('cold') } },
    async modelCatalog() { return { default: null, groups: [] } },
  }
  const handlers = {}
  const ctx = {
    get: name => (name === 'sessionController' ? controller : name === 'agents' ? { get: () => undefined, list: () => [] } : undefined),
    on: (event, handler) => { handlers[event] = handler },
    effect(fn) { fn() },
    logger: { info() {}, warn() {} },
  }
  const engine = createEngine({ ctx, store, logger: { warn() {} } })
  return { engine, store, controller, dir }
}

const tick = (ms = 40) => new Promise(resolve => setTimeout(resolve, ms))

test('hiring a team creates the dispatcher, the lead and localised personas', () => {
  const { engine, store } = harness()
  const hired = engine.hireTeam('squad', 'zh')
  assert.ok(hired.dispatcher)
  assert.equal(hired.dispatcher.handle, 'atlas')
  assert.equal(store.bots().filter(bot => bot.dispatcher).length, 1)
  assert.equal(hired.bots.length, 3)
  assert.equal(store.team(hired.team.id).leadBotId, hired.bots[0].id)
  assert.equal(hired.dispatcher.avatar.kind, 'animal')
  assert.equal(hired.dispatcher.avatar.animal, 'octopus')
  assert.equal(hired.bots[0].avatar.animal, 'bear')
  assert.match(hired.bots[0].persona, /Builder/)
  assert.equal(store.read().settings.language, 'zh')
  engine.dispose()
})

test('a direct message creates a session, delivers the prompt and logs the answer', async () => {
  const { engine, store, controller } = harness()
  const bot = store.createBot({ name: 'Solo', handle: 'solo', persona: 'You are Solo.' })
  await engine.sendMessage({ botId: bot.id, text: 'Hello' })
  await tick()
  assert.equal(controller.created.length, 1)
  assert.equal(controller.prompts.length, 1)
  assert.match(controller.prompts[0].content[0].text, /Hello/)
  const sessionId = store.bot(bot.id).sessionId
  engine.onSessionEvent({ id: sessionId }, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'Hi there.' }], usage: { inputTokens: 12, outputTokens: 3 } } } })
  engine.onSessionEvent({ id: sessionId }, { type: 'turn/end', data: { reason: { kind: 'completed' } } })
  const messages = store.messagesFor(bot.id)
  assert.deepEqual(messages.map(message => message.from + ':' + message.text), ['user:Hello', 'bot:Hi there.'])
  assert.equal(store.usage().length, 1)
  assert.equal(store.usage()[0].input, 12)
  assert.equal(engine.liveState()[sessionId].status, 'idle')
  engine.dispose()
})

test('the dispatcher hands a named teammate the work and relays the report', async () => {
  const { engine, store, controller } = harness()
  const hired = engine.hireTeam('squad', 'en')
  await engine.sendMessage({ botId: hired.dispatcher.id, text: 'Let Tester reproduce the login bug' })
  await tick(80)
  const tasks = store.tasks()
  assert.equal(tasks.length, 1)
  assert.equal(store.bot(tasks[0].botId).handle, 'tester')
  assert.equal(tasks[0].status, 'working')
  assert.match(controller.prompts.at(-1).content[0].text, /Task/)
  const task = tasks[0]
  engine.onSessionEvent({ id: task.sessionId }, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'Reproduced: always.' }] } } })
  engine.onSessionEvent({ id: task.sessionId }, { type: 'turn/end', data: { reason: { kind: 'completed' } } })
  assert.equal(store.task(task.id).status, 'done')
  const chat = store.messagesFor(hired.dispatcher.id)
  assert.ok(chat.some(message => message.kind === 'handoff'))
  assert.ok(chat.some(message => message.kind === 'report' && message.text === 'Reproduced: always.'))
  assert.ok(chat.some(message => message.senderBotId === task.botId))
  engine.dispose()
})

test('tasks run up to the limit and the next one starts when a turn ends', async () => {
  const { engine, store } = harness()
  const hired = engine.hireTeam('squad', 'en')
  store.setSettings({ maxTasks: 1 })
  const first = store.createTask({ botId: hired.bots[0].id, title: 'One', text: 'One', status: 'queued' })
  const second = store.createTask({ botId: hired.bots[1].id, title: 'Two', text: 'Two', status: 'queued' })
  await engine.pump()
  assert.equal(store.task(first.id).status, 'working')
  assert.equal(store.task(second.id).status, 'queued')
  engine.onSessionEvent({ id: store.task(first.id).sessionId }, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'done' }] } } })
  engine.onSessionEvent({ id: store.task(first.id).sessionId }, { type: 'turn/end', data: { reason: { kind: 'completed' } } })
  await tick(80)
  assert.equal(store.task(second.id).status, 'working')
  engine.dispose()
})

test('a board card opens a task and moves to done with the result', async () => {
  const { engine, store } = harness()
  const hired = engine.hireTeam('squad', 'en')
  const project = store.createProject({ name: 'Launch', key: 'LNCH' })
  const card = store.createCard({ title: 'Write the post', projectId: project.id, botId: hired.bots[2].id })
  const task = await engine.startCard(card.id)
  await tick(60)
  assert.equal(store.card(card.id).status, 'doing')
  assert.equal(store.card(card.id).taskId, task.id)
  engine.onSessionEvent({ id: task.sessionId }, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'Draft in docs/post.md' }] } } })
  engine.onSessionEvent({ id: task.sessionId }, { type: 'turn/end', data: { reason: { kind: 'completed' } } })
  assert.equal(store.card(card.id).status, 'done')
  assert.equal(store.task(task.id).status, 'done')
  engine.dispose()
})

test('a user message typed in Harness shows in the panel too', async () => {
  const { engine, store } = harness()
  const bot = store.createBot({ name: 'Solo', handle: 'solo' })
  await engine.sendMessage({ botId: bot.id, text: 'from the panel' })
  await tick()
  const sessionId = store.bot(bot.id).sessionId
  engine.onSessionEvent({ id: sessionId }, { type: 'user/message', data: { id: 'm-other', source: { kind: 'user' }, content: [{ type: 'text', text: 'typed in Harness' }] } })
  const texts = store.messagesFor(bot.id).map(message => message.text)
  assert.ok(texts.includes('typed in Harness'))
  assert.equal(texts.filter(text => text === 'from the panel').length, 1)
  engine.dispose()
})

test('schedules fire once per occurrence and open a task', async () => {
  const { engine, store } = harness()
  const bot = store.createBot({ name: 'Routine', handle: 'routine' })
  const schedule = store.createSchedule({ botId: bot.id, title: 'Daily', prompt: 'Do it', kind: 'interval', everyMinutes: 1, enabled: true })
  engine.tick()
  assert.equal(store.tasks().length, 1)
  assert.ok(store.schedules()[0].lastRunAt > 0)
  engine.tick()
  assert.equal(store.tasks().length, 1, 'not due twice')
  assert.equal(isScheduleDue(store.schedule(schedule.id), Date.now()), false)
  engine.dispose()
})

test('nextRunAt is in the future for a daily schedule', () => {
  const schedule = { enabled: true, kind: 'daily', time: '09:00', lastRunAt: 0 }
  const next = nextRunAt(schedule)
  assert.ok(next > Date.now())
  assert.ok(next - Date.now() <= 25 * 3_600_000)
})

test('the persona carries the team, memory and the task brief', () => {
  const { engine, store } = harness()
  const hired = engine.hireTeam('opc', 'en')
  store.addNote({ scope: 'shared', text: 'The company is called Northwind.' })
  store.addNote({ scope: 'bot', ownerId: hired.bots[0].id, text: 'Ship on Wednesdays.' })
  const task = store.createTask({ botId: hired.bots[0].id, title: 'Plan the week', text: 'Plan it', status: 'queued' })
  const text = personaText(store.bot(hired.bots[0].id), store.read(), { lang: 'en', task })
  assert.match(text, /Compass/)
  assert.match(text, /One-person company/)
  assert.match(text, /Northwind/)
  assert.match(text, /Wednesdays/)
  assert.match(text, /Plan the week/)
  engine.dispose()
})

test('a stopped task does not accept its late report as done', async () => {
  const { engine, store } = harness()
  const bot = store.createBot({ name: 'Late', handle: 'late' })
  const task = store.createTask({ botId: bot.id, title: 'Slow', text: 'Slow', status: 'queued' })
  await engine.pump()
  assert.equal(store.task(task.id).status, 'working')
  engine.stopTask(task.id)
  assert.equal(store.task(task.id).status, 'stopped')
  engine.onSessionEvent({ id: store.task(task.id).sessionId }, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'too late' }] } } })
  engine.onSessionEvent({ id: store.task(task.id).sessionId }, { type: 'turn/end', data: { reason: { kind: 'completed' } } })
  assert.equal(store.task(task.id).status, 'stopped')
  engine.dispose()
})

test('small helpers behave', () => {
  assert.equal(textOf([{ type: 'text', text: 'a' }, { type: 'tool-call', name: 'bash' }, { type: 'text', text: 'b' }]), 'a\nb')
  assert.equal(excerpt('  one   two  ', 5), 'one …')
})
