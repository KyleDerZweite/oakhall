import { test } from 'bun:test'
import assert from 'node:assert/strict'
import type { Product, ShopSetup } from '@oakhall/simulator'
import { call } from '../../../test/simulator'
import { chests, item, presents, shopOdds, shopRarities } from '../data'
import { copiesChance, quantile, shopsFor, waits } from './chances'
import { bonuses, levelUp } from '@oakhall/simulator/health'
import { health } from '@oakhall/simulator/accuracy'
import { averageHalf, chestLoot, everyPack, halfPrice, keyOf, presentLoot, reward } from './loot'
import { rules } from './rules'
import { searchAll } from './use'

const none = { free: 0, half_price: 0, lucky: 0 }
const setup = (change: Partial<ShopSetup> = {}): ShopSetup => ({ level: 4, day: 9, packs: everyPack, luck: 0, credits: none, modifiers: { eight_offers: false, cheaper_rerolls: false }, owned: [], ...change })
const orb: Product = { kind: 'item', id: 'fire_orb' }
const close = (a: number, b: number, by: number, text = '') => assert.ok(Math.abs(a - b) <= by, `${text} ${a} is not close to ${b}`)
const enter = (own: ShopSetup) => call('shop.start', { setup: own, random: { from: 'seed', seed: 7 } })

test('every pack of the wiki except Neutral is a pack of the shop, and the odds follow the level', async () => {
  const { offers } = await call('shop.chances', { setup: setup() })
  shopRarities.forEach((rarity, n) => close(offers.filter(({ product }) => item(product.id).rarity === rarity).reduce((sum, { chance }) => sum + chance, 0), shopOdds[3][n] / 100, 1e-9, rarity))
  const without = await call('shop.chances', { setup: setup({ packs: everyPack.filter(id => id !== 'flame') }) })
  assert.ok(offers.some(({ product }) => product.id === orb.id) && !without.offers.some(({ product }) => product.id === orb.id))
})

test('the reroll price rises after 15 paid rerolls, as the page says', async () => {
  const plan = (rerolls_per_day: number, credits = none, cheaper_rerolls = false) => call('shop.plan', { shops: rerolls_per_day + 1, rerolls_per_day, credits, cheaper_rerolls })
  assert.deepEqual(await plan(15), { days: 1, rerolls: 15, gold: 45 })
  assert.deepEqual(await plan(17), { days: 1, rerolls: 17, gold: 45 + 5 + 7 })
  assert.equal((await plan(15, none, true)).gold, 30)
  assert.equal((await plan(17, { ...none, free: 2 })).gold, 45)
})

test('Luck without an owned item stops with empty_pool, and an owned item lets the same shop go on', async () => {
  const lucky = setup({ luck: 25 })
  const search = { product: orb, copies: 1, rerolls_per_day: 15, limit: 2000, block: { seed: 1, offset: 0, count: 5 } }
  await assert.rejects(call('shop.search', { setup: lucky, ...search }), { code: 'empty_pool' })
  assert.equal((await call('shop.search', { setup: { ...lucky, owned: [{ item: 'hook' }] }, ...search })).shops.length, 5)

  // Guaranteed Lucky Shops reach the one that sells owned items sooner or later.
  let { saved } = await enter(setup({ credits: { ...none, lucky: 5000 } }))
  const reroll = () => call('shop.apply', { saved, action: { type: 'reroll' } })
  let failed: unknown
  for (let n = 0; n < 5000 && !failed; n++) try { saved = (await reroll()).saved } catch (error) { failed = error }
  assert.equal((failed as { code: string }).code, 'empty_pool')
  await assert.rejects(reroll(), { code: 'empty_pool' })
  saved = { ...saved, state: { ...saved.state, setup: { ...saved.state.setup, owned: [{ item: 'hook' }] } } }
  const { event, saved: after } = await reroll()
  assert.equal(event.type, 'rerolled')
  assert.ok(after.state.shop.offers.every(({ product }) => product.id === 'hook'))
})

test('a bought item is owned and leaves the shop, and a new day has the first price', async () => {
  const start = await enter(setup())
  const { index, product } = start.saved.state.shop.offers[2]
  const { saved } = await call('shop.apply', { saved: start.saved, action: { type: 'buy', index } })
  assert.deepEqual(saved.state.setup.owned, [{ item: product.id, star: 0 }])
  assert.equal(saved.state.shop.offers.length, 6)
  const next = await call('shop.apply', { saved, action: { type: 'next_day' } })
  assert.equal(next.saved.state.setup.day, 10)
  assert.equal(next.prices.reroll.price, 3)
})

test('simulated searches match the formula without Luck', async () => {
  const roll = (await call('shop.chances', { setup: setup() })).offers.find(({ product }) => product.id === orb.id)!.chance
  const { shops } = await call('shop.search', { setup: setup(), product: orb, copies: 3, rerolls_per_day: 15, limit: 2000, block: { seed: 3, offset: 0, count: 1500 } })
  const found = shops.map(each => each ?? Infinity).sort((a, b) => a - b)
  for (const part of [.25, .5, .75, .9]) { const formula = shopsFor(part, roll, 7, 3)!; close(quantile(found, part), formula, formula * .1, String(part)) }
  const half = shopsFor(.5, roll, 7, 3)!
  assert.ok(copiesChance(roll, half * 7, 3) >= .5 && copiesChance(roll, (half - 1) * 7, 3) < .5)
  assert.equal(shopsFor(.5, 0, 7, 1), undefined)
}, 15_000)

test('every chest and present opens, and all rewards have a name and a picture', async () => {
  assert.equal(presentLoot.length, presents.length)
  assert.equal(chestLoot.length, chests.filter(({ offers }) => offers).length)
  for (const { container, id, offers } of [...chestLoot, ...presentLoot]) {
    const request = { container, setup: { packs: everyPack } }
    const chances = await call('loot.chances', request)
    assert.equal(chances.offers, offers, id)
    for (const { product } of chances.rewards) assert.ok(reward(product).name && reward(product).image && reward(product).text, `${id}: ${product.id}`)
    const tally = await call('loot.batch', { ...request, block: { seed: 1, offset: 0, count: 4000 } })
    const seen = new Map(tally.rewards.map(({ product, openings }) => [keyOf(product), openings / 4000]))
    for (const { product, chance } of chances.rewards) close(seen.get(keyOf(product))!, chance, .04, `${id}: ${product.id}`)
  }
})

test('the average half price counts a rare reward by its chance', async () => {
  assert.equal(halfPrice({ kind: 'potion', id: 'crownforge_brew' }), 100)
  assert.equal(halfPrice({ kind: 'item', id: 'fire_orb' }), Math.ceil(item('fire_orb').star_stats[0].cost! / 2))
  assert.equal(averageHalf([{ product: { kind: 'potion', id: 'crownforge_brew' }, expected: 1 }, { product: orb, expected: 3 }]), (100 + 3 * halfPrice(orb)) / 4)
  for (const { container, id } of [...chestLoot, ...presentLoot]) {
    const { rewards } = await call('loot.chances', { container, setup: { packs: everyPack } })
    assert.ok(averageHalf(rewards) > 0, id)
  }
  const red = await call('loot.chances', { container: { kind: 'present', id: 'red_present' }, setup: { packs: everyPack } })
  assert.ok(red.rewards.some(({ product }) => product.id === 'crownforge_brew'))
  assert.ok(averageHalf(red.rewards) > averageHalf(red.rewards.filter(({ product }) => product.id !== 'crownforge_brew')))
})

test('one opening is the same sample as in a batch', async () => {
  const request = { container: chestLoot[0].container, setup: { packs: everyPack } }
  const { saved } = await call('loot.open', { ...request, random: { from: 'seed', seed: 5, index: 9 } })
  const { rewards } = await call('loot.batch', { ...request, block: { seed: 5, offset: 9, count: 1 } })
  assert.deepEqual(rewards.filter(({ openings }) => openings).map(({ product }) => keyOf(product)).sort(), saved.state.offers.map(keyOf).sort())
})

test('the estimated wait fits the chance', () => {
  const list = waits(.2, 1000)
  close(list.reduce((sum, wait) => sum + wait, 0) / list.length, 5, .1)
  assert.equal(quantile(list, .5), 4)
  assert.deepEqual(waits(1, 3), [1, 1, 1])
})

test('rewards raise max HP, and most recorded towers start with HP that fits the levels', async () => {
  const { levels } = await call('health.table', { start_max_hp: 500, to_level: 15, rewards: [bonuses[0].options[0].at(3), bonuses[1].options[1].at(5)] })
  assert.equal(levels[2].max_hp, 1695)
  assert.equal(levels[4].reward_gain, 2500)
  assert.ok(health.matched > health.count * .8 && health.count >= 1000)
})

test('the level-up formula on the Health page gives the same HP as the simulator', async () => {
  for (const start_max_hp of [1, 400, 500, 3000, 9000, 15000, 19000, 20000, 60000]) {
    const { levels } = await call('health.table', { start_max_hp, to_level: 40, rewards: [bonuses[0].options[0].at(3)] })
    let count = 0
    for (const [n, row] of levels.entries()) if (n) {
      const { stage, gain } = levelUp(levels[n - 1].max_hp, row.level, count)
      count = stage === 'past' ? count + 1 : 0
      assert.equal(gain, row.level_gain, `${start_max_hp} HP, level ${row.level}`)
    }
  }
})

test('the list of rules has one entry for each rule', () => {
  assert.equal(new Set(rules.map(({ name, text }) => name + text)).size, rules.length)
  assert.ok(rules.some(({ status }) => status === 'checked') && rules.some(({ status }) => status === 'assumed'))
})

test('several workers find the same as one', async () => {
  const request = { setup: setup(), product: orb, copies: 1, rerolls_per_day: 15, limit: 60 }
  const seen: number[] = []
  const alone = await searchAll(request, 7, [call], () => true, done => seen.push(done))
  assert.equal(alone.length, 1000)
  assert.equal(seen.at(-1), 1000)
  assert.deepEqual(await searchAll(request, 7, [call, call, call], () => true, () => {}), alone)
  // A search that is no longer needed stops.
  assert.deepEqual(await searchAll(request, 7, [call], () => false, () => {}), [])
})
