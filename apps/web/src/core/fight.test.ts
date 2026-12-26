import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { call } from '../../test/simulator'
import { actions, middle, missing, reorder, summary, team, type State, type Tower } from './combat'
import { compare, fights } from './data'
import { emptyTower, fromApi, fromRecord, placeItems, recordedSetup, runBatch, runTrace, setupOf, toApi } from './fight'

const fight = (id: string) => fights.find(each => each.id === id)!
const state = (change: Partial<State> = {}): State => ({
  mode: 'duel', day: 10, speed: 2, player: fromRecord(fight('03').fixture.player), opponent: fromRecord(fight('03').fixture.opponent), spot: { side: 'player', slot: 0 }, fight: null,
  result: null, running: false, error: '', orders: null, ordering: null, ...change,
})
const withItem = (id: string, change: Partial<Tower> = {}, placed = {}): Tower => ({ ...emptyTower(), items: [{ id, star: 0, stats: {}, ...placed }, null, null, null, null, null], ...change })

for (const id of ['11', '12', '14', '18', '19', '21', '22']) test(`fight ${id} ends as recorded`, async () => {
  const { fixture } = fight(id)
  const { ticks, vitals } = await runTrace(recordedSetup(fight(id)), 0)
  const [player, opponent] = vitals.at(-1)![1]
  assert.equal(ticks, Math.round(fixture.duration_sec! * 60))
  assert.equal(Math.max(0, player), fixture.player.end_hp)
  assert.equal(Math.max(0, opponent), fixture.opponent.end_hp)
})

test('most recorded fights have the right winner, and the wrong ones stay visible', async () => {
  const verdicts = await Promise.all(fights.map(async each => compare(each, await runBatch(recordedSetup(each), 0, 40)).verdict))
  const count = (verdict: string) => verdicts.filter(each => each === verdict).length
  assert.ok(count('winner') <= 2 && count('exact') >= 7, JSON.stringify(verdicts))
})

test('sample n of a batch is the fight with seed start + n', async () => {
  const setup = recordedSetup(fight('03'))
  const { samples } = await runBatch(setup, 7, 5)
  for (const [n, [player, opponent, seconds]] of samples.entries()) {
    const { vitals, ticks } = await runTrace(setup, 7 + n)
    assert.deepEqual([player, opponent, seconds], [...vitals.at(-1)![1].map(hp => Math.max(0, hp)), ticks / 60])
  }
})

test('the Oak counts damage and always loses', async () => {
  const now = state({ mode: 'oak' })
  const batch = await runBatch(setupOf(now), 0, 40)
  const index = middle(batch, 'oak')
  const trace = await runTrace(setupOf(now), index)
  const { headline, dealt, rows } = summary({ key: '', mode: 'oak', batch, trace, shown: batch.samples[index], team: team(now), startHp: [now.player.hp, 0] })
  assert.equal(batch.wins, 40)
  assert.ok(dealt > 0)
  assert.match(headline, /^[\d,]+ damage$/)
  assert.equal(rows.length, now.player.items.filter(Boolean).length)
})

test('a fight returns what the items keep, by the IDs of the team', async () => {
  const { gains } = await runTrace(recordedSetup(fight('26')), 0)
  assert.deepEqual(gains.player.items.filter(({ stats }) => Object.keys(stats).length), [{ id: 4, stats: { burn: 8 } }])
  const now = state()
  const trace = await runTrace(setupOf(now), 0)
  assert.deepEqual([...trace.damage.player, ...trace.damage.opponent].map(({ id }) => id), team(now).map(({ id }) => id))
})

test('perks, rotation, gained types and added stats reach the simulator', () => {
  const tower = withItem('recharge_rod', { perks: ['perk4', 'perk6'], shield: 50, meets: { 6: { id: 'backpack_girl', option: 1 }, M: { id: 'miriel', option: 0 } } }, { rotation: 'left', types: ['Storm'], stats: { lifesteal: 3, cost: 12, unknown: 1 } })
  const sent = toApi(tower)
  assert.deepEqual(sent.perks, ['perk4', 'perk6'])
  assert.equal(sent.start_shield, 50)
  assert.deepEqual(sent.encounters, [{ id: 'backpack_girl2', day: 6 }, { id: 'miriel1' }])
  assert.deepEqual(sent.slots![0].item, { id: 1, item: 'recharge_rod', star: 0, rotation: 'left', types: ['Storm'], stats: { price: 12, lifesteal: 3 } })
})

test('several perks at once and a turned item are valid in a fight', async () => {
  const now = state({ player: withItem('recharge_rod', { perks: ['perk4', 'perk6', 'perk24'] }, { rotation: 'down' }) })
  assert.equal((await runBatch(setupOf(now), 0, 2)).fights, 2)
})

test('a fight names what the simulator leaves out', () => {
  const armor: Tower['meets'] = { 4: { id: 'blacksmith', option: 0 } }
  assert.deepEqual(missing(state({ player: withItem('wild_magic', { meets: armor }), opponent: emptyTower() })), ['the Shield of Heavy Armor', 'Wild Magic'])
  assert.deepEqual(missing(state({ player: withItem('log', { meets: armor, shield: 50 }), opponent: emptyTower() })), [])
})

test('a build code keeps the whole tower', async () => {
  const tower = withItem('recharge_rod', { hp: 900, level: 4, shield: 90, perks: ['perk4'], kinds: ['poison', ...Array(5).fill('normal')], meets: { 3: { id: 'priest', option: 0 }, 4: { id: 'blacksmith', option: 0 } } }, { star: 1, rotation: 'left', types: ['Storm'], stats: { damage: 7, cost: 12 } })
  const { code } = await call('build_code.encode', { tower: toApi(tower), date: { year: 2026, month: 12, day: 27 } })
  assert.deepEqual(fromApi((await call('build_code.decode', { code })).tower), tower)
})

test('codes copied from the game are valid fights', async () => {
  // Public examples of oakentower-rs. The first one of each day comes from the game.
  const codes = ['01', '08', '12', '16'].map(day => JSON.parse(readFileSync(join(import.meta.dirname, `../../../../packages/simulator/target/source/data/build-codes/${day}.json`), 'utf8'))[0] as string)
  for (const code of codes) {
    const player = fromApi((await call('build_code.decode', { code })).tower)
    assert.equal((await runBatch(setupOf(state({ mode: 'oak', player })), 0, 1)).wins, 1)
  }
})

test('a code with two perks is not possible and says why', async () => {
  await assert.rejects(call('build_code.encode', { tower: toApi(withItem('log', { perks: ['perk4', 'perk6'] })), date: { year: 2026, month: 12, day: 27 } }), { code: 'unclear_day' })
})

test('the best order is never worse than the current one, and the last step is announced', async () => {
  const { player } = state()
  const steps: string[] = []
  const { current, best, done, total } = await placeItems(10, player, ({ done, total, finishing }) => { steps.push(finishing ? 'finish' : `${done}/${total}`); return true })
  assert.equal(done, total)
  assert.equal(steps.at(-1), 'finish')
  assert.equal(steps.filter(step => step === 'finish').length, 1)
  assert.ok(steps.length > 2)
  assert.deepEqual(reorder(player.items, current.items), player.items)
  assert.equal(new Set(best.items.map(({ slot }) => slot)).size, player.items.filter(Boolean).length)
  assert.ok(best.score.total >= current.score.total)
})

test('a stopped search compares the orders it has tried', async () => {
  const { done, total, best, current } = await placeItems(10, state().player, () => false)
  assert.ok(done < total)
  assert.ok(best.score.total >= current.score.total)
})

test('a new order moves items, turns them and leaves empty slots empty', () => {
  const [a, b] = ['log', 'wand'].map(id => ({ id, star: 0, stats: {} }))
  assert.deepEqual(reorder([null, a, null, b, null, null], [{ slot: 4, rotation: null }, { slot: 0, rotation: 'left' }]), [{ ...b, rotation: 'left' }, null, null, null, a, null])
})

test('a build code replaces one tower', async () => {
  const { code } = await call('build_code.encode', { tower: toApi(withItem('log', { hp: 777 })), date: { year: 2026, month: 12, day: 27 } })
  assert.deepEqual(await actions.readCode('opponent', ` ${code}\n`), [])
  const written = await actions.writeCode('opponent')
  assert.equal(fromApi((await call('build_code.decode', { code: written })).tower).hp, 777)
})
