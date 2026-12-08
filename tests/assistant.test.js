import test from 'node:test'
import assert from 'node:assert/strict'
import { guideReply } from '../server/assistantGuide.js'
import { answer } from '../server/planning.js'

const user = text => ({ role:'user', text })
const baliHistory = [user('Give me Bali suggestions'), { role:'assistant', text:'Bali, Kyoto, and Cappadocia are possible.' }]
const baliTrip = { input:{ destination:'Bali' }, days:[] }

test('switches from Bali to the latest named city despite prior recommendations or an attached trip', () => {
  const kyoto = guideReply([...baliHistory, user('Ideas for 3 days in Kyoto')], baliTrip)
  assert.match(kyoto, /3-day outline for Kyoto/)
  assert.match(kyoto, /Day 3: Nishiki Market/)
  assert.doesNotMatch(kyoto, /Bali/)
  for (const [question, city] of [['What about Tokyo?', 'Tokyo'], ['What about restaurants in Paris?', 'Paris'], ['Train options in Osaka?', 'Osaka'], ['I want to go to Singapore', 'Singapore']]) {
    const reply = guideReply([...baliHistory, user(question)], baliTrip)
    assert.match(reply, new RegExp(city))
    assert.doesNotMatch(reply, /Bali|Kyoto/)
  }
})

test('topic changes do not recycle suggestions, but explicit follow-ups keep the right context', () => {
  assert.match(guideReply([...baliHistory,user('What about restaurants there?')]), /Nusantara/)
  assert.match(guideReply([...baliHistory,user('Budget trip ideas')]), /accommodation/)
  assert.doesNotMatch(guideReply([...baliHistory,user('Budget trip ideas')]), /Bali/)
  assert.doesNotMatch(guideReply([{role:'assistant',text:'Bali is great.'},user('Tell me a joke')]), /Bali/)
  const compare = guideReply([...baliHistory,user('Compare budget for Bali vs Kyoto')])
  assert.match(compare, /Bali: ~\$65/)
  assert.match(compare, /Kyoto: ~\$110/)
})

test('a Gemini outage returns a labeled response for the latest user message', async t => {
  const key = process.env.GEMINI_API_KEY
  process.env.GEMINI_API_KEY = 'unit-test-not-a-real-key'
  t.after(() => key === undefined ? delete process.env.GEMINI_API_KEY : process.env.GEMINI_API_KEY = key)
  t.mock.method(globalThis, 'fetch', async () => new Response('', {status: 503}))
  t.mock.method(console, 'error', () => {})
  const reply = await answer([...baliHistory,user('Food in Kyoto')])
  assert.equal(reply.source, 'guide')
  assert.match(reply.notice, /temporarily unavailable/)
  assert.match(reply.text, /Honke Owariya/)
})

test('handles the reported live conversation without recommending a rejected place', () => {
  assert.match(guideReply([...baliHistory, user('where is india')]), /South Asia/)
  assert.match(guideReply([...baliHistory, user('good place')]), /What kind of trip/)
  const other = guideReply([...baliHistory, user('not bali other place')])
  assert.match(other, /Santorini/)
  assert.doesNotMatch(other, /Bali/)
  assert.match(guideReply([...baliHistory, user('hi')]), /^Hi!/)
})
