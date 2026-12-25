import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import activate, { createHandler, deactivate, jump } from '../main.mjs'

const mac = readFileSync(new URL('../mac.js', import.meta.url), 'utf8')
const findTarget = runInNewContext(mac + '\nfindTarget')
const ax = { role: n => n.role, label: n => n.label, children: n => n.children || [] }
const group = (...children) => ({ role: 'AXGroup', children })
const rail = (...children) => ({ role: 'AXToolbar', label: 'Your messages', children })
const mark = label => ({ role: 'AXButton', label })

test('registers the command without moving the chat on activation', () => {
  const commands = new Map()
  activate({ commands: { register: (name, fn) => commands.set(name, fn) } })
  assert.deepEqual([...commands.keys()], ['jump'])
  assert.equal(typeof commands.get('jump'), 'function')
})

test('the native helper passes its self-test without interacting with a window', async () => {
  try {
    assert.equal(await jump('--test'), ['darwin', 'win32'].includes(process.platform) ? 0 : 8)
  } finally {
    await deactivate()
  }
})

test('finds the last marker in sampled English and Russian threads', () => {
  const last = mark('Message 123 of 123: Hi')
  const sampled = rail(mark('Message 1 of 123: first'), group(last), mark('Filter your messages'))
  assert.equal(findTarget(group(sampled), ax).target, last)
  const ru = { role: 'AXPopUpButton', label: 'Сообщение 12 из 12: Да' }
  const russian = { ...group(ru), label: 'Ваши сообщения' }
  assert.equal(findTarget(group(russian), ax).target, ru)
})

test('rejects a partial marker, an unrelated control or text embedded in a prompt', () => {
  assert.equal(findTarget(group(mark('Message 1 of 1: a')), ax).code, 2)
  assert.equal(findTarget(rail(mark('Message 1 of 10: Message 10 of 10: b')), ax).code, 4)
  assert.equal(findTarget(rail(mark('Сообщение 2 из 12: в')), ax).code, 4)
  assert.equal(findTarget(rail({ role: 'AXStaticText', label: 'Message 2 of 2: b' }), ax).code, 4)
})

test('refuses multiple visible chats or duplicate targets', () => {
  const last = mark('Message 3 of 3: x')
  assert.equal(findTarget(group(rail(last), rail(last)), ax).code, 3)
  assert.equal(findTarget(rail(last, last), ax).code, 3)
})

test('ignores repeated keydown while running and stays silent on success', async () => {
  let count = 0
  const run = createHandler({}, async () => { count++; return 0 })
  await Promise.all([run(), run()])
  assert.equal(count, 1)
  await run()
  assert.equal(count, 2)
})

test('reports permission and ambiguity problems and recovers after failure', async () => {
  const messages = []
  const orca = { host: { call(method, params) {
    assert.equal(method, 'notifications.show')
    messages.push(params.body)
  } } }
  const run = createHandler(orca, async () => {
    if (!messages.length) throw Error('private data')
    return messages.length === 1 ? 7 : 3
  })
  await run()
  await run()
  await run()
  assert.doesNotMatch(messages[0], /private data/)
  assert.match(messages[1], /Accessibility/)
  assert.match(messages[2], /Multiple/)
})
