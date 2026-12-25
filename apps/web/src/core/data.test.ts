import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { burst, emptyQuery, entries, find, item, packs, pool, rate, revision, rollChance, search, seenChance, shopOdds } from './data'

test('every wiki page has its own ID and links to pages that exist', () => {
  assert.equal(new Set(entries.map(entry => entry.id)).size, entries.length)
  for (const entry of entries) for (const id of entry.links) assert.ok(id.startsWith('candy_') || find(id), `${entry.id}: ${id}`)
})

test('shop odds match the shop crate of oakentower-rs', () => {
  const source = process.env.OAKENTOWER_RS ?? join(import.meta.dirname, '../../../../../oakentower-rs')
  const code = execFileSync('git', ['-C', source, 'show', revision + ':crates/shop/src/lib.rs'], { encoding: 'utf8' })
  const rows = [...code.matchAll(/\[(\d+), (\d+), (\d+), (\d+)\],\n/g)]
  assert.deepEqual(rows.map(row => row.slice(1).map(Number)), shopOdds)
})

test('the chances of all items at a shop level add up to one', () => {
  for (let level = 1; level <= 7; level++) {
    const total = pool.flat().reduce((sum, entry) => sum + rollChance(entry, level), 0)
    assert.ok(Math.abs(total - 1) < 1e-9, String(level))
  }
  assert.equal(rollChance(item('log'), 7), 0)
  assert.ok(Math.abs(seenChance(.5, 1, 2) - .75) < 1e-9)
})

test('search puts name matches first and applies filters', () => {
  assert.equal(search({ ...emptyQuery, text: 'fire' })[0].name.slice(0, 4), 'Fire')
  assert.equal(search({ ...emptyQuery, pack: 'Storm' }).length, 9)
  const fast = search({ ...emptyQuery, stat: 'damage', sort: 'cooldown' })
  assert.ok(fast[0].item!.star_stats[0].cooldown! <= fast[5].item!.star_stats[0].cooldown!)
})

test('every pack of an item or potion has a wiki page', () => {
  const names = new Set(packs.map(pack => pack.display_name))
  for (const entry of entries) for (const pack of entry.packs) assert.ok(names.has(pack), `${entry.id}: ${pack}`)
})

test('items with charges have a burst and no damage per second', () => {
  assert.equal(rate(item('cannon'), 0), undefined)
  assert.equal(burst(item('cannon'), 0), 250)
  assert.equal(burst(item('dragons_call'), 0), 210)
  assert.ok(rate(item('doom_guide'), 0))
  assert.equal(burst(item('doom_guide'), 0), undefined)
})
