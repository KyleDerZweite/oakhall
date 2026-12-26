import { test } from 'bun:test'
import { reorder } from '../combat'
import assert from 'node:assert/strict'
import { find, item, rollChance } from '../data'
import { bonuses, health, healthCheck } from './health'
import { chestLoot, draw, lootChances, open, openingsUntil, presentLoot, reward } from './loot'
import { Rng } from './rng'
import { rules } from './rules'
import { copiesChance, firstShop, luckyShops, pay, quantile, reroll, rerollCost, plan, search, shopPool, shopsFor, type Setup } from './shop'

const setup = (level: number, change: Partial<Setup> = {}): Setup => ({ level, size: 7, start: 3, luck: 0, pool: shopPool([]), ...change })
const none = { free: 0, cheap: 0, sure: 0 }
const close = (a: number, b: number, by: number, text?: string) => assert.ok(Math.abs(a - b) <= by, `${text ?? ''} ${a} is not close to ${b}`)

test('the generator gives the same numbers as the one in oakentower-rs', () => {
  // Reference values of crates/rng for seed 42.
  const words = Rng.seeded(42)
  const expected = [513189732, 1578891830, 2273723768, 3277979449, 3202350501, 3350917736, 3215504494, 3746839900, 2353495352, 2366096457, 2526486843, 260563182, 3024230204, 958321111, 1698105465, 1374022433, 1608421260, 1834492577, 2579490355, 947973327]
  assert.deepEqual(expected.map(() => words.next()), expected)
  const draws = Rng.seeded(42)
  assert.deepEqual([draws.inclusive(180, 575), draws.inclusive(1, 100), draws.inclusive(180, 575)], [572, 65, 405])
})

test('a copy of the generator goes on alone', () => {
  const rng = Rng.seeded(1)
  const copy = rng.copy()
  assert.equal(rng.next(), copy.next())
  rng.next()
  assert.notEqual(rng.next(), copy.next())
})

test('a draw never repeats an entry', () => {
  const rng = Rng.seeded(7)
  for (let n = 0; n < 200; n++) assert.equal(new Set(draw([1, 2, 3, 4, 5], 3, rng)).size, 3)
  assert.equal(draw([1, 2], 3, rng).length, 2)
})

test('rolled shops follow the odds of their level', () => {
  const [rng, runs] = [Rng.seeded(7), 20000]
  const count: Record<string, number> = {}
  const own = setup(3, { size: 8 })
  for (let n = 0; n < runs; n++) for (const { id } of firstShop(own, rng).offers) { const { rarity } = item(id); count[rarity] = (count[rarity] ?? 0) + 1 }
  for (const [rarity, percent] of [['Common', 54], ['Rare', 35], ['Epic', 10], ['Legendary', 1]] as const) close(count[rarity] / runs / 8, percent / 100, .005, rarity)
  assert.ok(firstShop(setup(1, { size: 200 }), rng).offers.every(({ id }) => ['Common', 'Rare'].includes(item(id).rarity)))
})

test('switched off packs leave the shop, Neutral items stay', () => {
  const pool = shopPool(['Storm']).flat()
  assert.ok(pool.length < shopPool([]).flat().length)
  assert.ok(pool.every(({ packs }) => packs.some(pack => pack !== 'Storm')))
  assert.ok(pool.some(({ packs }) => packs.includes('Neutral')))
})

test('the reroll price rises after 15 paid rerolls', () => {
  assert.deepEqual([0, 14, 15, 16].map(paid => rerollCost(paid)), [3, 3, 5, 7])
  assert.equal(rerollCost(15, 2), 4)
  assert.deepEqual(plan(18, 17, 3, none), { days: 1, rerolls: 17, gold: 45 + 5 + 7 })
})

test('every day starts with a free shop and the first price', () => {
  assert.deepEqual(plan(32, 15, 3, none), { days: 2, rerolls: 30, gold: 90 })
  assert.deepEqual(plan(33, 15, 3, none), { days: 3, rerolls: 30, gold: 90 })
  assert.deepEqual(plan(36, 17, 3, none), { days: 2, rerolls: 34, gold: 2 * 57 })
  assert.deepEqual(plan(5, 0, 3, none), { days: 5, rerolls: 0, gold: 0 })
})

test('free rerolls go first and do not raise the price', () => {
  assert.deepEqual(pay(0, 3, { free: 1, cheap: 1, sure: 1 }), { cost: 0, paid: 0, credits: none })
  assert.equal(pay(15, 3, { ...none, cheap: 1 }).cost, 2)
  assert.equal(plan(18, 17, 3, { ...none, free: 2 }).gold, 45)
})

test('Luck decides how many rerolls are Lucky Shops', () => {
  const rng = Rng.seeded(5)
  const share = (luck: number, sure = false) => { let hits = 0; for (let n = 0; n < 8000; n++) if (reroll(setup(4, { luck }), rng, sure, []).lucky) hits++; return hits / 8000 }
  assert.equal(share(0), 0)
  close(share(25), .25, .02)
  assert.equal(share(0, true), 1)
})

test('every Lucky Shop fills the shop with offers that exist', () => {
  const rng = Rng.seeded(9)
  const seen = new Set<string>()
  for (let n = 0; n < 20000; n++) {
    const { lucky, offers } = reroll(setup(4), rng, true, ['fire_orb'])
    seen.add(lucky!.id)
    assert.equal(offers.length, 7, lucky!.id)
    for (const { id, price } of offers) { assert.ok(reward(id).image, id); assert.ok(price !== undefined, `${lucky!.id}: ${id}`) }
    if (lucky!.id === 'roll2') assert.ok(offers.every(({ id }) => id === 'fire_orb'))
    if (lucky!.id === 'roll5') assert.equal(new Set(offers.map(({ id }) => id)).size, 1)
    if (lucky!.id === 'roll6') assert.equal(offers.filter(({ price }) => price === 0).length, 3)
    if (lucky!.id === 'roll26') assert.ok(offers.every(({ star }) => star === 1))
    if (lucky!.id === 'roll4') assert.ok(offers.every(({ id }) => find(id)!.tags.includes('Orb')))
  }
  assert.equal(seen.size, luckyShops.length)
  assert.equal(luckyShops.length, 36)
  // The Method page names this number.
  assert.ok(rules.some(({ text }) => text.includes(`For ${luckyShops.filter(({ known }) => !known).length} of them`)))
})

test('simulated searches match the formula, and a seed repeats them', () => {
  const orb = item('fire_orb')
  const run = (seed: number, luck = 0) => { const rng = Rng.seeded(seed); return Array.from({ length: 1500 }, () => search(setup(4, { luck }), none, orb.id, 3, 15, rng)).sort((a, b) => a - b) }
  const found = run(3)
  assert.deepEqual(found, run(3))
  const roll = rollChance(orb, 4)
  for (const part of [.25, .5, .75, .9]) { const formula = shopsFor(part, roll, 7, 3)!; close(quantile(found, part), formula, formula * .1, String(part)) }
  const shops = shopsFor(.5, roll, 7, 3)!
  assert.ok(copiesChance(roll, shops * 7, 3) >= .5 && copiesChance(roll, (shops - 1) * 7, 3) < .5)
  assert.equal(shopsFor(.5, 0, 7, 1), undefined)
  assert.ok(quantile(run(3, 25), .5) < quantile(found, .5), 'Luck helps to find an orb')
})

test('opened chests and presents match their estimated chances', () => {
  const rng = Rng.seeded(11)
  for (const loot of [...chestLoot, ...presentLoot]) {
    const chances = lootChances(loot, loot.offers)
    close([...chances.values()].reduce((sum, each) => sum + each, 0), loot.offers, 1e-9, loot.id)
    for (const id of chances.keys()) assert.ok(reward(id).name && reward(id).image, `${loot.id}: ${id}`)
    const count = new Map<string, number>()
    for (let n = 0; n < 8000; n++) for (const id of open(loot, loot.offers, rng)) count.set(id, (count.get(id) ?? 0) + 1)
    for (const [id, each] of chances) close((count.get(id) ?? 0) / 8000, each, .03, `${loot.id}: ${id}`)
    assert.ok([...count.keys()].every(id => chances.has(id)), loot.id)
  }
})

test('the wait for a reward fits its chance', () => {
  const [rng, loot] = [Rng.seeded(2), chestLoot[0]]
  const id = loot.pools[0].list[0][0]
  const waits = Array.from({ length: 3000 }, () => openingsUntil(loot, 3, id, rng))
  close(waits.reduce((sum, wait) => sum + wait, 0) / waits.length, loot.pools[0].list.length / 3, 1)
})

test('max HP follows the level-up formula', () => {
  assert.deepEqual(health(500, []).slice(0, 12).map(({ hp }) => hp), [500, 658, 916, 1338, 2030, 3158, 4955, 7715, 11087, 14806, 18635, 21213])
  // Above 20,000 HP, each level-up gives 75 less than the one before.
  assert.deepEqual(health(500, []).slice(12).map(({ gain }) => gain), [2000, 1925, 1850])
  const vitality = { id: 'cleric', name: 'Cleric', level: 5, add: bonuses[1].options[1].add }
  const touch = { id: 'priest', name: 'Priest', level: 3, add: bonuses[0].options[0].add }
  assert.equal(health(500, [touch])[2].hp, 1695)
  assert.equal(health(500, [touch, vitality])[4].bonus, 2500)
})

test('most recorded start HP fits the formula', () => {
  assert.ok(healthCheck.possible < 100)
  assert.ok(healthCheck.missed.length <= 4 && healthCheck.recorded.length >= 20, JSON.stringify(healthCheck))
})

test('a new order moves items and leaves empty slots empty', () => {
  const [a, b] = ['log', 'wand'].map(id => ({ id, star: 0, stats: {} }))
  assert.deepEqual(reorder([null, a, null, b, null, null], [4, 0]), [b, null, null, null, a, null])
})
