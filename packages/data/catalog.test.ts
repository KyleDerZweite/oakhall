import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import catalog from './generated/catalog.json'

test('every wiki page has a unique ID and its sprite', () => {
  assert.equal(catalog.items.length, 206)
  assert.equal(catalog.effects.length, 5)
  assert.equal(catalog.encounters.length, 30)
  assert.equal(catalog.perks.length, 32)
  assert.equal(catalog.potions.length, 69)
  assert.equal(catalog.slots.length, 21)
  const entries = [...catalog.items, ...catalog.effects, ...catalog.encounters, ...catalog.perks, ...catalog.potions, ...catalog.presents]
  assert.equal(new Set(entries.map(entry => entry.id)).size, entries.length)
  for (const { id, image } of entries) {
    if (image) assert.ok(existsSync(join(import.meta.dirname, '../../apps/web/public', image)), id)
  }
})

test('Voidspike retains separate base and two-star damage', () => {
  const item = catalog.items.find(entry => entry.id === 'voidspike')!
  assert.equal(item.star_stats[0].damage, 18)
  assert.equal(item.star_stats[2].damage, 72)
})
