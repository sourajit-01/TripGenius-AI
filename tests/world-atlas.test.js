import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { findCountries, palette } from '../src/worldAtlas.js'
const data = JSON.parse(readFileSync(new URL('../src/world-countries.json',import.meta.url)))
test('the bundled atlas contains searchable, uniquely identified countries and territories with coordinates', () => {
  const features = data.features
  assert.ok(features.length > 230)
  assert.equal(new Set(features.map(f=>f.properties.id)).size,features.length)
  for (const {properties:p,geometry:g} of features) {
    assert.ok(p.name && p.region && p.center.length === 2)
    assert.ok(Math.abs(p.center[0]) <= 90 && Math.abs(p.center[1]) <= 180)
    assert.ok(['Polygon','MultiPolygon'].includes(g.type) && g.coordinates.length)
  }
  assert.ok(new Set(palette).size > 8)
  for(const [q,id] of [['India','IND'],['bharat','IND'],['USA','USA'],['turkiye','TUR'],['Singap','SGP']]) {
    assert.equal(findCountries(features,q)[0]?.id,id)
  }
  assert.deepEqual(findCountries(features,'not-real-000'),[])
})
