import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { item, rollChance } from './data'
import { bonuses, chestLoot, copiesChance, draw, health, healthCheck, lootChances, open, presentLoot, rerollCost, rerollTotal, rerollsFor, reward, rollShop, shopPool } from './roll'

/** The same numbers on every run. */
function fixed(seed = 7) {
  return () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32 }
}
const close = (a: number, b: number, by: number, text?: string) => assert.ok(Math.abs(a - b) <= by, `${text ?? ''} ${a} is not close to ${b}`)

test('a draw never repeats an entry', () => {
  const random = fixed()
  for (let n = 0; n < 200; n++) assert.equal(new Set(draw([1, 2, 3, 4, 5], 3, random)).size, 3)
  assert.equal(draw([1, 2], 3, random).length, 2)
})

test('rolled shops follow the odds of their level', () => {
  const [random, all, runs] = [fixed(), shopPool([]), 20000]
  const count: Record<string, number> = {}
  for (let n = 0; n < runs; n++) for (const { rarity } of rollShop(3, 8, all, random)) count[rarity] = (count[rarity] ?? 0) + 1
  for (const [rarity, percent] of [['Common', 54], ['Rare', 35], ['Epic', 10], ['Legendary', 1]] as const) close(count[rarity] / runs / 8, percent / 100, .005, rarity)
  assert.ok(rollShop(1, 100, all, random).every(({ rarity }) => ['Common', 'Rare'].includes(rarity)))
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
  assert.equal(rerollTotal(17), 45 + 5 + 7)
})

test('the chance for several copies matches simulated shops', () => {
  const [random, all, orb] = [fixed(3), shopPool([]), item('fire_orb')]
  const roll = rollChance(orb, 4)
  let hits = 0
  for (let n = 0; n < 4000; n++) { let seen = 0; for (let shop = 0; shop < 30; shop++) seen += rollShop(4, 7, all, random).filter(({ id }) => id === orb.id).length; if (seen >= 3) hits++ }
  close(hits / 4000, copiesChance(roll, 210, 3), .03)
  const rerolls = rerollsFor(.5, roll, 7, 3)!
  assert.ok(copiesChance(roll, (rerolls + 1) * 7, 3) >= .5 && copiesChance(roll, rerolls * 7, 3) < .5)
  assert.equal(rerollsFor(.5, 0, 7, 1), undefined)
})

test('opened chests and presents match their estimated chances', () => {
  const random = fixed(11)
  for (const loot of [...chestLoot, ...presentLoot]) {
    const chances = lootChances(loot, loot.offers)
    close([...chances.values()].reduce((sum, each) => sum + each, 0), loot.offers, 1e-9, loot.id)
    for (const id of chances.keys()) assert.ok(reward(id).name && reward(id).image, `${loot.id}: ${id}`)
    const count = new Map<string, number>()
    for (let n = 0; n < 8000; n++) for (const id of open(loot, loot.offers, random)) count.set(id, (count.get(id) ?? 0) + 1)
    for (const [id, each] of chances) close((count.get(id) ?? 0) / 8000, each, .03, `${loot.id}: ${id}`)
    assert.ok([...count.keys()].every(id => chances.has(id)), loot.id)
  }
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
