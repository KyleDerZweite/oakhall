import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { emptyQuery, entries, find, item, luckByDay, packs, pool, rate, rollChance, search, seenChance, shopOdds, slotEffect, slotGrowth, slotSupport, support } from './data'

test('every wiki page has its own ID and links to pages that exist', () => {
  assert.equal(new Set(entries.map(entry => entry.id)).size, entries.length)
  for (const entry of entries) for (const id of entry.links) assert.ok(id.startsWith('candy_') || find(id), `${entry.id}: ${id}`)
})

test('shop odds and Luck come from oakentower-rs', () => {
  assert.equal(shopOdds.length, 7)
  assert.deepEqual(shopOdds[3], [50, 30, 15, 5])
  assert.deepEqual(luckByDay, [{ day: 3, luck: 1 }, { day: 8, luck: 3 }, { day: 11, luck: 5 }, { day: 16, luck: 10 }, { day: 20, luck: 15 }])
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

test('abilities outside of the simulator are named', () => {
  assert.equal(support(item('wild_magic'), 0), 'simulated')
  assert.equal(support(item('anvil'), 0), 'outside')
  assert.equal(support(item('banana'), 0), 'simulated')
  // The Combat page passes on the price and the level that these two need.
  assert.equal(support(item('midas_goblet'), 1), 'simulated')
  assert.equal(support(item('moon_knife'), 3), 'simulated')
  assert.equal(support(item('moon_knife'), 0), 'outside')
  assert.equal(slotSupport('frog'), 'simulated')
  assert.equal(slotSupport('hex'), 'outside')
  assert.equal(slotSupport('normal'), 'simulated')
})

test('slots show their bonus on the chosen day', () => {
  assert.equal(slotEffect('damage', 10), '+17 damage on day 10')
  assert.equal(slotEffect('crit', 10), '+25% crit chance')
  assert.equal(slotGrowth('crit'), null)
})

test('every pack of an item or potion has a wiki page', () => {
  const names = new Set(packs.map(pack => pack.display_name))
  for (const entry of entries) for (const pack of entry.packs) assert.ok(names.has(pack), `${entry.id}: ${pack}`)
})

test('items with charges have damage per second too', () => {
  assert.equal(rate(item('cannon'), 0), 250 / 3)
  assert.equal(item('cannon').star_stats[0].charges, 1)
  assert.ok(rate(item('doom_guide'), 0))
  assert.equal(item('doom_guide').star_stats[0].charges, undefined)
  assert.equal(rate(item('coffin'), 0), undefined)
})
