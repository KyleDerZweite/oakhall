import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { fits } from './filter'

test('numbers understand single values, limits and ranges', () => {
  const list = [4, 8, 9, 10, 10468]
  const kept = (query: string) => list.filter(value => fits(value, query))
  assert.deepEqual(kept('10'), [10])
  assert.deepEqual(kept('>8'), [9, 10, 10468])
  assert.deepEqual(kept('>= 9'), [9, 10, 10468])
  assert.deepEqual(kept('<8'), [4])
  assert.deepEqual(kept('<=8'), [4, 8])
  assert.deepEqual(kept('8-10'), [8, 9, 10])
  assert.deepEqual(kept('>10,000'), [10468])
  for (const open of ['', ' ', '>', '<=']) assert.deepEqual(kept(open), list, open)
  assert.deepEqual(kept('9-'), [9, 10, 10468])
  assert.deepEqual(kept('abc'), [])
})

test('text has to contain every word in any order', () => {
  assert.ok(fits("Moon Knife, M'Arrow", 'arrow moon'))
  assert.ok(!fits('Moon Knife', 'moon axe'))
})
