import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('registration, itinerary, budget, reviews, and sharing preserve trip access', async t => {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  await new Promise(resolve => socket.close(resolve))
  const database = await mkdtemp(join(tmpdir(), 'tripgenius-test-'))
  const dbFile = join(database, 'test.sqlite')
  const base = 'http://127.0.0.1:' + port
  const child = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', APP_URL: base, JWT_SECRET: 'test-key-for-local-integration-testing', DEMO_DB_PATH: dbFile, NODE_ENV: 'test', GEMINI_API_KEY: '', SMTP_URL: '', DATABASE_URL: '' } })
  const exited = once(child, 'exit')
  t.after(async () => { child.kill(); await exited; await rm(database, { recursive: true, force: true }) })
  const wait = () => new Promise(resolve => setTimeout(resolve, 50))
  let healthy = false
  for (let n = 0; n < 80 && !healthy; n++) {
    healthy = await fetch(base + '/api/health').then(res => res.ok).catch(() => false)
    if (!healthy) await wait()
  }
  assert.ok(healthy, 'API starts')
  const request = async (path, method = 'GET', data, cookie) => {
    const response = await fetch(base + '/api' + path, {
      method,
      headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
      ...(data ? { body: JSON.stringify(data) } : {})
    })
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] }
  }
  const account = (email, name) => ({ email, name, password: 'valid-test-password' })
  const user = await request('/auth/register', 'POST', account('owner@example.test', 'Trip Owner'))
  const stranger = await request('/auth/register', 'POST', account('guest@example.test', 'Trip Guest'))
  assert.equal(user.status, 201)
  assert.equal(stranger.status, 201)
  assert.equal((await request('/auth/login', 'POST', { email: user.data.email, password: 'wrong-password' })).status, 401)
  assert.equal((await request('/auth/login', 'POST', account(user.data.email, 'Trip Owner'))).status, 200)
  assert.equal((await request('/auth/me', 'GET', undefined, user.cookie)).data.id, user.data.id)
  const date = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)
  const input = { origin: 'Mumbai', destination: 'Kyoto', start: date(20), end: date(23), travelers: 2, budget: 1600, style: 'Culture', activities: 'Gardens' }
  assert.equal((await request('/plan', 'POST', { ...input, end: date(40) })).status, 400)
  const generated = await request('/plan', 'POST', input)
  assert.equal(generated.status, 200)
  assert.equal(generated.data.source, 'guide')
  assert.equal(generated.data.days.length, 4)
  const payload = { input, itinerary: generated.data, actual: { Food: 123.45 }, journal: 'Personal note' }
  const saved = await request('/trips', 'POST', payload, user.cookie)
  assert.equal(saved.status, 201)
  const path = '/trips/' + saved.data.id
  assert.equal((await request('/trips', 'GET', undefined, user.cookie)).data.length, 1)
  assert.equal((await request(path, 'GET', undefined, stranger.cookie)).status, 404)
  assert.equal((await request(path + '/share', 'POST', {}, stranger.cookie)).status, 404)
  const updated = await request(path, 'PATCH', { rev: 1, trip: payload }, user.cookie)
  assert.equal(updated.data.rev, 2)
  assert.equal((await request(path, 'PATCH', { rev: 1, trip: payload }, user.cookie)).status, 409)

  const share = await request(path + '/share', 'POST', {}, user.cookie)
  const token = new URL(share.data.url).searchParams.get('trip')
  const shared = await request('/shared/' + token)
  assert.equal(shared.data.itinerary.days.length, 4)
  assert.equal(shared.data.actual, undefined)
  assert.equal(shared.data.journal, undefined)
  assert.equal((await request(path + '/share', 'DELETE', undefined, user.cookie)).status, 200)
  assert.equal((await request('/shared/' + token)).status, 404)

  const invite = await request(path + '/collaborators', 'POST', { email: stranger.data.email }, user.cookie)
  assert.equal(invite.status, 200)
  const invitation = new URL(invite.data.inviteUrl).searchParams.get('invite')
  assert.equal((await request(path, 'GET', undefined, stranger.cookie)).status, 404)
  assert.equal((await request('/invites', 'POST', { token: invitation }, user.cookie)).status, 403)
  assert.equal((await request('/invites', 'POST', { token: invitation }, stranger.cookie)).data.id, saved.data.id)
  assert.equal((await request('/invites', 'POST', { token: invitation }, stranger.cookie)).status, 404)
  assert.equal((await request(path, 'GET', undefined, stranger.cookie)).status, 200)
  assert.equal((await request(path, 'PATCH', { rev: 2, trip: payload }, stranger.cookie)).data.rev, 3)
  assert.equal((await request(path + '/collaborators?key=' + encodeURIComponent(stranger.data.email), 'DELETE', undefined, user.cookie)).status, 200)
  assert.equal((await request(path, 'GET', undefined, stranger.cookie)).status, 404)

  assert.equal((await request('/wishlist/kyoto', 'PUT', { saved: true }, user.cookie)).status, 200)
  assert.deepEqual((await request('/wishlist', 'GET', undefined, user.cookie)).data, ['kyoto'])
  assert.equal((await request('/reviews/kyoto', 'PUT', { rating: 5, body: 'Sample review for this test.' }, user.cookie)).status, 200)
  assert.equal((await request('/reviews/kyoto')).data[0].rating, 5)
  const history = [{ role: 'user', text: 'I am visiting Kyoto' }, { role: 'assistant', text: 'How can I help?' }, { role: 'user', text: 'What about restaurants?' }]
  const chat = await request('/chat', 'POST', { messages: history })
  assert.equal(chat.status, 200)
  assert.match(chat.data.text, /Honke Owariya/)
  assert.equal((await request(path, 'DELETE', undefined, user.cookie)).status, 200)
  assert.deepEqual((await request('/trips', 'GET', undefined, user.cookie)).data, [])
})

