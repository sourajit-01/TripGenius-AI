import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tripInput, tripPayload, guidePlan } from '../server/planning.js'
import { comparisonMetrics } from '../src/routeMetrics.js'

const input = {
  origin: 'Mumbai', destination: 'Kyoto → Osaka → Kyoto', start: '2027-01-02', end: '2027-01-07',
  travelers: 2, budget: 1400, style: 'Culture', activities: 'Local markets',
  stops: [
    { city: 'Kyoto', nights: 2, transfer: { hours: 8, cost: 300 } },
    { city: 'Osaka', nights: 1 },
    { city: 'Kyoto', nights: 2, transfer: { hours: 0.5, cost: 12 } }
  ]
}

test('multi-city generation keeps route order, dates, transfers, nights, and editable days', () => {
  const itinerary = guidePlan(tripInput.parse(input))
  assert.deepEqual(itinerary.route.cities.map(({ city, nights, checkin, checkout }) => [city, nights, checkin, checkout]), [
    ['Kyoto', 2, '2027-01-02', '2027-01-04'], ['Osaka', 1, '2027-01-04', '2027-01-05'], ['Kyoto', 2, '2027-01-05', '2027-01-07']
  ])
  assert.deepEqual(itinerary.days.map(({ kind }) => kind), ['arrival','stay','transfer','transfer','stay','departure'])
  assert.equal(itinerary.route.fullDays, 2)
  assert.deepEqual(itinerary.route.legs[1].estimate, {})
  const budget = guidePlan({ ...input, stops: input.stops.map(({ city, nights }) => ({ city, nights })) }).estimated
  assert.ok(itinerary.estimated.Transport >= 312)
  assert.ok(budget.Transport > 0)
  const roundTripped = tripPayload.parse(JSON.parse(JSON.stringify({ input, itinerary })))
  assert.deepEqual(roundTripped.itinerary, itinerary)
  assert.deepEqual(roundTripped.input.stops, input.stops)
  const tools = { bookings: [{ id:'aside', day: 7, type:'Hotel', name:'Lodging' }] }
  assert.equal(tripPayload.safeParse({ input, itinerary, tools }).success, false)
})

test('routing input rejects inconsistent nights, duplicate neighbors and invalid estimates', () => {
  assert.equal(tripInput.safeParse({ ...input, end: '2027-01-06' }).success, false)
  assert.equal(tripInput.safeParse({ ...input, destination: 'Osaka → Osaka', stops: [{ city:'Osaka', nights: 2 }, { city:'Osaka', nights: 3 }] }).success, false)
  assert.equal(tripInput.safeParse({ ...input, stops: [{ city:'Kyoto', nights: 4, transfer: { cost: -1 } }, { city:'Osaka', nights: 1 }] }).success, false)
})

test('comparison distinguishes partial or unknown travel data from a zero-hour arrival', () => {
  const multi = comparisonMetrics({ input, itinerary: guidePlan(input) })
  assert.equal(multi.hours, 8.5)
  assert.equal(multi.hoursEntered, 2)
  assert.equal(multi.legCount, 3)
  assert.equal(multi.hasMissingFare, true)
  assert.equal(multi.fullDays, 2)
  const single = { ...input, destination: 'Kyoto', stops: undefined }
  const base = comparisonMetrics({ input: single, itinerary: guidePlan(single) })
  assert.equal(base.hours, null)
  assert.equal(base.fullDays, 4)
  const arrival = { ...single, arrival: { hours: 0, cost: 10 } }
  const entered = comparisonMetrics({ input: arrival, itinerary: guidePlan(arrival) })
  assert.equal(entered.hours, 0)
  assert.equal(entered.estimated, base.estimated + 10)
  assert.equal(entered.hasMissingFare, false)
})

test('multi-city itinerary survives HTTP save/reload and public links never reveal private trip tools', async t => {
  const { createServer } = await import('node:net')
  const { once } = await import('node:events')
  const { spawn } = await import('node:child_process')
  const { mkdtemp, rm } = await import('node:fs/promises')
  const { join } = await import('node:path')
  const { tmpdir } = await import('node:os')
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const { port } = listener.address()
  await new Promise(resolve => listener.close(resolve))
  const folder = await mkdtemp(join(tmpdir(), 'tripgenius-route-http-'))
  const base = 'http://127.0.0.1:' + port
  const server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(port), HOST:'127.0.0.1', NODE_ENV:'test', APP_URL:base, DATABASE_URL:'', DEMO_DB_PATH:join(folder,'test.sqlite'), JWT_SECRET:'route-specific-test-value-not-for-production', GEMINI_API_KEY:'' } })
  const exited = once(server, 'exit')
  t.after(async () => { server.kill(); await exited; await rm(folder, { recursive:true,force:true }) })
  const healthy = await (async () => {
    for (let i = 0; i < 40; i++) {
      if (await fetch(base + '/api/health').then(r => r.ok).catch(() => false)) return true
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    return false
  })()
  assert.ok(healthy)
  let cookie = ''
  async function request(path, payload) {
    const r = await fetch(base + '/api' + path, { method:payload ? 'POST' : 'GET', headers: { Cookie: cookie, ...(payload ? { 'Content-Type':'application/json' } : {}) }, ...(payload ? { body:JSON.stringify(payload) } : {}) })
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
    return { status:r.status, body:await r.json() }
  }
  const localDates = { ...input, start:new Date(Date.now()+86400000*30).toISOString().slice(0,10), end:new Date(Date.now()+86400000*35).toISOString().slice(0,10) }
  const signup = await request('/auth/register',{ name:'Route Owner', email:'route-owner@example.test', password:'test-route-password' })
  assert.equal(signup.status,201)
  const generated = await request('/plan',localDates)
  assert.equal(generated.status,200)
  assert.equal(generated.body.route.legs.length,3)
  const tools = {
    bookings:[{ id:'private', day:2, type:'Hotel', name:'Private lodging', reference:'PRIVATE-BOOKING' }],
    people:[{ id:'owner', name:'Private person' }], expenses:[{ id:'dinner', name:'PRIVATE-EXPENSE', amountMinor:1200, payer:'owner', participants:['owner'] }]
  }
  const saved = await request('/trips',{ input:localDates, itinerary:generated.body, tools })
  assert.equal(saved.status,201)
  const path = '/trips/' + saved.body.id
  const { body:reloaded } = await request(path)
  assert.equal(reloaded.itinerary.route.legs[0].estimate.hours,8)
  assert.equal(reloaded.tools.bookings[0].reference,'PRIVATE-BOOKING')
  const share = await request(path + '/share',{})
  const token = new URL(share.body.url).searchParams.get('trip')
  cookie = ''
  const { body:shared } = await request('/shared/' + token)
  assert.equal(shared.readOnly,true)
  assert.equal(shared.itinerary.route.cities.length,3)
  assert.equal(shared.tools,undefined)
  assert.doesNotMatch(JSON.stringify(shared),/PRIVATE-BOOKING|PRIVATE-EXPENSE|Private person/)
})
