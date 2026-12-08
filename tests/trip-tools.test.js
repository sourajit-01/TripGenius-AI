import test from 'node:test'
import assert from 'node:assert/strict'
import { tripToolsSchema } from '../server/tripTools.js'
import { parseMinor, settleExpenses, makeOfflineItinerary } from '../src/tripToolsData.js'

const group = ['a', 'b', 'c', 'd'].map(id => ({ id, name: id.toUpperCase() }))
const expense = { id: 'dinner', name: 'Dinner', amountMinor: 1000, payer: 'd', participants: ['c', 'b', 'a'] }
const hotel = { id: 'h1', type: 'Hotel', day: 1, name: 'Hotel Sakura', address: '123 Main', reference: 'SECRET-CODE', notes: 'SECRET NOTES' }
const rainyDay = { id: 'r1', day: 1, title: '<script>rainy plan</script>', morning: 'Museum', afternoon: 'Visit shops', evening: 'Get drinks', active: true }
const trip = {
  input: { origin: 'Delhi', destination: 'Osaka', start: '2026-12-08', end: '2026-12-08' },
  itinerary: { days: [{ title: 'Original', morning: 'Beach', afternoon: 'Sunbathe', evening: 'Swim' }] },
  tools: { bookings: [hotel], backups: [rainyDay], people: group, expenses: [expense] }, journal: 'SECRET JOURNAL'
}
test('money parsing is exact and follows the currency precision', () => {
  assert.equal(parseMinor('10.01', 'USD'), 1001)
  assert.equal(parseMinor('0.29', 'INR'), 29)
  assert.equal(parseMinor('10.013', 'USD'), null)
  assert.equal(parseMinor('200', 'JPY'), 200)
  assert.equal(parseMinor('200.01', 'JPY'), null)
  assert.equal(parseMinor('1.123', 'KWD'), 1123)
  for (const bad of ['0', '-1', '1e2', 'Infinity', 'NaN', '9999999999']) assert.equal(parseMinor(bad, 'USD'), null)
})
test('settlement allocates the entire remainder, with payer excluded here', () => {
  const { balances, transfers } = settleExpenses(group, [expense])
  assert.deepEqual([...balances.values()], [-334, -333, -333, 1000])
  assert.deepEqual(transfers, [
    { from: 'a', to: 'd', amountMinor: 334 },
    { from: 'b', to: 'd', amountMinor: 333 },
    { from: 'c', to: 'd', amountMinor: 333 }
  ])
  const netted = settleExpenses(group, [expense, { ...expense, id: 'ride', amountMinor: 334, payer: 'a', participants: ['d'] }])
  assert.equal(netted.balances.get('a'), 0)
  assert.equal(netted.transfers.length, 2)
})
test('offline export escapes input, omits secrets by default, and includes opted-in booking references only', () => {
  const standard = makeOfflineItinerary(trip)
  assert.equal(standard.filename, 'osaka-itinerary.html')
  assert.match(standard.html, /Hotel Sakura · 123 Main/)
  assert.match(standard.html, /&lt;script&gt;rainy plan&lt;\/script&gt;/)
  assert.match(standard.html, /default-src 'none'/)
  assert.doesNotMatch(standard.html, /<script|SECRET|Beach|Dinner/)
  const optedIn = makeOfflineItinerary(trip, { includeReferences: true }).html
  assert.match(optedIn, /Reference: SECRET-CODE/)
  assert.doesNotMatch(optedIn, /SECRET NOTES|SECRET JOURNAL|Dinner/)
})
test('persisted trip tool validation restricts payer, participants and active plans', () => {
  const tools = trip.tools
  assert.ok(tripToolsSchema.safeParse(tools).success)
  assert.equal(tripToolsSchema.safeParse({ ...tools, expenses: [{ ...expense, payer: 'ghost' }] }).success, false)
  assert.equal(tripToolsSchema.safeParse({ ...tools, expenses: [{ ...expense, participants: ['a', 'a'] }] }).success, false)
  assert.equal(tripToolsSchema.safeParse({ ...tools, backups: [rainyDay, { ...rainyDay, id: 'r2' }] }).success, false)
})

test('saved trip tools reach the owner but not its public share', async t => {
  const { spawn } = await import('node:child_process')
  const { once } = await import('node:events')
  const { createServer } = await import('node:net')
  const { mkdtemp, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const { port } = listener.address()
  await new Promise(resolve => listener.close(resolve))
  const tmp = await mkdtemp(join(tmpdir(), 'tripgenius-tools-'))
  const site = 'http://127.0.0.1:' + port
  const child = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, HOST: '127.0.0.1', NODE_ENV: 'test', PORT: String(port), APP_URL: site, DEMO_DB_PATH: join(tmp, 'test.sqlite'), DATABASE_URL: '', GEMINI_API_KEY: '' }, stdio: 'ignore' })
  const exited = once(child, 'exit')
  t.after(async () => { child.kill(); await exited; await rm(tmp, { recursive: true, force: true }) })
  let ready = false
  for (let i = 0; i < 80 && !ready && child.exitCode === null; i++) {
    ready = await fetch(site + '/api/health').then(response => response.ok).catch(() => false)
    if (!ready) await new Promise(resolve => setTimeout(resolve, 50))
  }
  assert.ok(ready, 'API server is up')
  let cookie = ''
  const call = (path, method = 'GET', data, withSession = true) => fetch(site + '/api/' + path, {
    method, headers: { Origin: site, ...(withSession && cookie && { Cookie: cookie }), ...(data !== undefined && { 'Content-Type': 'application/json' }) }, body: data === undefined ? undefined : JSON.stringify(data)
  })
  const account = await call('auth/register', 'POST', { email: 'tools@example.test', password: 'private-tests-only', name: 'Tester' })
  assert.equal(account.status, 201)
  cookie = account.headers.get('set-cookie').split(';')[0]
  const input = { ...trip.input, travelers: 4, budget: 500, style: 'Any style', activities: '' }
  const { guidePlan } = await import('../server/planning.js')
  const body = { input, itinerary: guidePlan(input), tools: trip.tools }
  const saved = await call('trips', 'POST', body)
  assert.equal(saved.status, 201)
  const ownerTrip = await saved.json()
  const path = 'trips/' + ownerTrip.id
  assert.equal(ownerTrip.tools.bookings[0].reference, 'SECRET-CODE')
  const edited = await call(path, 'PATCH', { rev: ownerTrip.rev, trip: { ...body, tools: { ...body.tools, bookings: [{ ...hotel, reference: 'NEW-SECRET-CODE' }] } } })
  assert.equal(edited.status, 200)
  assert.equal((await (await call(path)).json()).tools.bookings[0].reference, 'NEW-SECRET-CODE')
  const share = await call(path + '/share', 'POST', {})
  assert.equal(share.status, 200)
  const token = new URL((await share.json()).url).searchParams.get('trip')
  const publicResponse = await call('shared/' + token, 'GET', undefined, false)
  assert.equal(publicResponse.status, 200)
  const publicTrip = await publicResponse.json()
  assert.equal(publicTrip.tools, undefined)
  assert.doesNotMatch(JSON.stringify(publicTrip), /SECRET|rainy plan|Hotel Sakura/)
})
