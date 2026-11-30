/**
 * The Host half as the Web server sees it: routes, actions and the state view.
 */

import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { apply, usageView, PREFIX } from '../index.js'

function harness() {
  const dir = mkdtempSync(join(tmpdir(), 'nx-bot-host-'))
  const controller = {
    created: [],
    prompts: [],
    async create(request) { this.created.push(request); return { sessionId: request.sessionId } },
    async prompt(request) { this.prompts.push(request); return { accepted: true } },
    async resolveAgent() { return { error: new Error('cold') } },
    async modelCatalog() { return { default: { provider: 'p', model: 'm' }, groups: [] } },
  }
  const routes = []
  const handlers = {}
  const ctx = {
    logger: { info() {}, warn() {} },
    webServer: { register(descriptor) { routes.push(descriptor); return () => {} } },
    effect(fn) { return fn() },
    on(event, handler) { handlers[event] = handler },
    inject(names, callback) { callback({ on() {}, agents: { list: () => [] } }) },
    get(name) { return name === 'sessionController' ? controller : undefined },
    webServerAvailable: true,
  }
  apply(ctx, { dataFile: join(dir, 'state.json'), maxTasks: 3 })
  assert.equal(routes.length, 1)
  const route = routes[0]
  assert.equal(route.kind, 'prefix')
  assert.equal(route.path, PREFIX)
  assert.equal(route.auth, 'required')
  const call = async (method, path, body) => {
    let status = 0
    let payload = null
    const request = { method, url: PREFIX + path }
    if (body !== undefined) {
      request[Symbol.asyncIterator] = async function* () { yield Buffer.from(JSON.stringify(body), 'utf8') }
    }
    const response = {
      writeHead(code) { status = code },
      end(value) { payload = JSON.parse(String(value)) },
    }
    await route.handler(request, response)
    return { status, payload }
  }
  return { call, controller, handlers, dir }
}

test('GET state is complete and needs no bot', async () => {
  const { call } = harness()
  const { status, payload } = await call('GET', '/state')
  assert.equal(status, 200)
  assert.equal(payload.ok, true)
  assert.deepEqual(payload.bots, [])
  assert.ok(Array.isArray(payload.abilities))
  assert.equal(payload.templates.length, 4)
  assert.ok(payload.storage.endsWith('state.json'))
  assert.equal(payload.settings.maxTasks, 3)
})

test('creating the first bot makes it the dispatcher', async () => {
  const { call } = harness()
  const created = await call('POST', '/action', { type: 'bot.create', name: 'Atlas', handle: 'atlas', role: 'Front desk' })
  assert.equal(created.status, 200)
  assert.equal(created.payload.value.dispatcher, true)
  const state = await call('GET', '/state')
  assert.equal(state.payload.settings.dispatcherId, created.payload.value.id)
})

test('hiring a team shows up in state and opens bot sessions on demand', async () => {
  const { call, controller } = harness()
  const hired = await call('POST', '/action', { type: 'team.hire', templateId: 'squad', lang: 'en' })
  assert.equal(hired.status, 200)
  assert.equal(hired.payload.value.bots.length, 3)
  const state = await call('GET', '/state')
  assert.equal(state.payload.teams.length, 1)
  assert.equal(state.payload.bots.length, 4)
  const builder = state.payload.bots.find(bot => bot.handle === 'builder')
  const sent = await call('POST', '/action', { type: 'message.send', botId: builder.id, text: 'Hello' })
  assert.equal(sent.status, 200)
  await new Promise(resolve => setTimeout(resolve, 40))
  assert.equal(controller.created.length, 1)
  assert.equal(controller.prompts.length, 1)
  const messages = await call('GET', '/messages?botId=' + builder.id)
  assert.equal(messages.status, 200)
  assert.equal(messages.payload.messages[0].text, 'Hello')
})

test('the poll carries report shape and the task route carries the text', async () => {
  const { call } = harness()
  const hired = await call('POST', '/action', { type: 'team.hire', templateId: 'squad', lang: 'en' })
  const dispatcher = hired.payload.value.dispatcher
  await call('POST', '/action', { type: 'message.send', botId: dispatcher.id, text: 'Ask Tester to reproduce the login bug' })
  await new Promise(resolve => setTimeout(resolve, 80))
  const state = await call('GET', '/state')
  const task = state.payload.tasks[0]
  assert.equal(task.reports.length, 0)
  assert.equal(task.reportCount, 0)
  const detail = await call('GET', '/task?id=' + task.id)
  assert.equal(detail.status, 200)
  assert.deepEqual(detail.payload.task.reports, [])
  const missing = await call('GET', '/task?id=nope')
  assert.equal(missing.status, 404)
})

test('unknown actions and unknown routes are refusals, not crashes', async () => {
  const { call } = harness()
  const action = await call('POST', '/action', { type: 'nope' })
  assert.equal(action.status, 400)
  assert.equal(action.payload.error.code, 'unknown-action')
  const route = await call('GET', '/nope')
  assert.equal(route.status, 404)
  const messages = await call('GET', '/messages?botId=missing')
  assert.equal(messages.status, 404)
})

test('models are proxied from the session controller', async () => {
  const { call } = harness()
  const { status, payload } = await call('GET', '/models')
  assert.equal(status, 200)
  assert.equal(payload.catalog.default.model, 'm')
})

test('usageView aggregates by bot and by day', () => {
  const now = Date.now()
  const rows = [
    { at: now, botId: 'b1', input: 10, output: 2 },
    { at: now, botId: 'b1', input: 5, output: 1, estimated: true },
    { at: now - 86_400_000, botId: 'b2', input: 7, output: 3 },
  ]
  const view = usageView(rows, [{ id: 'b1', name: 'One', handle: 'one' }, { id: 'b2', name: 'Two', handle: 'two' }])
  assert.equal(view.total.input, 22)
  assert.equal(view.total.output, 6)
  assert.equal(view.total.calls, 3)
  assert.equal(view.total.estimated, 1)
  assert.equal(view.byBot[0].name, 'One')
  assert.equal(view.byBot[0].input, 15)
  assert.equal(view.byDay.length, 2)
})
