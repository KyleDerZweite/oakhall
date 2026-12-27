import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { call } from '../../test/simulator'
import type { OakPlacement, OakScore } from '@oakhall/simulator'
import { actions, combatSnapshot, compareOak, difference, keyOf, middle, missing, oakOrderInUse, reorder, summary, team, type State, type Tower } from './combat'
import { emptyTower, fromApi, placeAgainstOak, placeItems, runBatch, runTrace, setupOf, toApi } from './fight'

const state = (change: Partial<State> = {}): State => ({
  mode: 'duel', day: 10, speed: 2, player: withItem('novice_blade'), opponent: withItem('bone_club'), spot: { side: 'player', slot: 0 },
  result: null, running: false, error: '', orders: null, oakOrders: null, ordering: null, ...change,
})
const withItem = (id: string, change: Partial<Tower> = {}, placed = {}): Tower => ({ ...emptyTower(), items: [{ id, star: 0, stats: {}, ...placed }, null, null, null, null, null], ...change })

test('sample n of a batch is the fight with seed start + n', async () => {
  const setup = setupOf(state())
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

test('permanent gains use the item ID of the team', async () => {
  const { gains } = await runTrace(setupOf(state({ player: withItem('bat_wing') })), 0)
  assert.deepEqual(gains.player.items, [{ id: 1, stats: { multicast: 3 } }])
})

test('damage uses the IDs of the team', async () => {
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
  assert.deepEqual(missing(state({ player: withItem('wild_magic', { meets: armor }), opponent: emptyTower() })), ['Shield from Heavy Armor', 'Wild Magic'])
  assert.deepEqual(missing(state({ player: withItem('log', { meets: armor, shield: 50 }), opponent: emptyTower() })), [])
})

test('a build code keeps the whole tower', async () => {
  const tower = withItem('recharge_rod', { hp: 900, level: 4, shield: 90, perks: ['perk4'], kinds: ['poison', ...Array(5).fill('normal')], meets: { 3: { id: 'priest', option: 0 }, 4: { id: 'blacksmith', option: 0 } } }, { star: 1, rotation: 'left', types: ['Storm'], stats: { damage: 7, cost: 12 } })
  const { code } = await call('build_code.encode', { tower: toApi(tower), date: { year: 2026, month: 12, day: 27 } })
  assert.deepEqual(fromApi((await call('build_code.decode', { code })).tower), tower)
})

test('codes copied from the game are valid fights', async () => {
  // Public examples of oakentower-rs. The first one of each day comes from the game.
  const codes = ['01', '08', '12', '16'].map(day => JSON.parse(readFileSync(join(import.meta.dirname, `../../../../packages/simulator/generated/build-codes/${day}.json`), 'utf8'))[0] as string)
  for (const code of codes) {
    const player = fromApi((await call('build_code.decode', { code })).tower)
    assert.equal((await runBatch(setupOf(state({ mode: 'oak', player })), 0, 1)).wins, 1)
  }
})

test('a code with two perks is not possible and says why', async () => {
  await assert.rejects(call('build_code.encode', { tower: toApi(withItem('log', { perks: ['perk4', 'perk6'] })), date: { year: 2026, month: 12, day: 27 } }), { code: 'unclear_day' })
})

test('Multicast on the defender wins more fights than Multicast on the attacker', async () => {
  const club = (damage: number, shield = 0) => ({ id: 'bone_club', star: 0, stats: { damage, shield, cooldown: 3, base_cooldown: 3 } })
  const player = emptyTower(100)
  player.items[0] = club(20)
  player.items[1] = club(0, 40)
  player.kinds[5] = 'multicast'
  const opponent = emptyTower(300)
  opponent.items[0] = club(80)
  const damage = await placeItems(setupOf(state({ player, mode: 'oak' })), () => true)
  assert.ok(damage)
  assert.equal(damage.best.items[0].slot, 5)
  player.items = reorder(player.items, damage.best.items)
  const wins = await placeItems(setupOf(state({ player, opponent })), () => true)
  assert.ok(wins)
  assert.equal(wins.current.score.win_rate, 0)
  assert.equal(wins.best.score.win_rate, 1)
  assert.equal(reorder(player.items, wins.best.items)[5]?.stats.shield, 40)
  assert.ok(wins.best.score.hp_lead! > wins.current.score.hp_lead!)
})

test('Stop cancels screening and finalist comparisons between blocks', async () => {
  const setup = setupOf(state({ player: withItem('log'), speed: 1 }))
  for (const stage of [false, true]) {
    const steps: boolean[] = []
    const result = await placeItems(setup, ({ finishing }) => {
      steps.push(finishing)
      return finishing !== stage
    })
    assert.equal(result, null)
    assert.deepEqual(steps, stage ? [false, true] : [false])
  }
})

/** Answers the calls of the Oak search with these damages, as [first 30 s, total] for each layout. */
function oakSearch(damages: [number, number][]) {
  const score = (layout: number): OakScore => ({ layout, opening_damage: damages[layout][0], total_damage: damages[layout][1] })
  const calls: { entry: string; request: any }[] = []
  const ask = (async (entry: string, request: any) => {
    calls.push({ entry, request })
    const { offset, count } = request.block ?? {}
    if (entry === 'placement.oak_score') {
      const candidates = damages.map((_, layout) => score(layout)).slice(offset, offset + count)
      return { layouts: damages.length, scored: candidates.length, candidates }
    }
    const finalists = (request.candidates as OakScore[]).filter(({ layout }) => layout)
    if (entry === 'placement.oak_compare') return { finalists: finalists.length, compared: finalists.slice(offset, offset + count) }
    assert.equal(entry, 'placement.oak_finish')
    return { finished: finalists.map(({ layout }) => layout) }
  }) as unknown as typeof call
  return { ask, calls }
}
const oakSetup = () => setupOf(state({ mode: 'oak' }))

test('the Oak search finishes with only the winner of each goal', async () => {
  for (const [damages, winners] of [
    [[[10, 90], [30, 40], [20, 80], [5, 60]], [1, 2]],
    [[[10, 20], [30, 80], [20, 70]], [1]],
    // Ties go to the other goal, then to the first layout.
    [[[10, 20], [30, 40], [30, 50], [30, 50], [20, 60], [25, 60]], [2, 5]],
    [[[10, 20]], []],
  ] as [[number, number][], number[]][]) {
    const { ask, calls } = oakSearch(damages)
    assert.ok(await placeAgainstOak(oakSetup(), () => true, ask))
    assert.deepEqual(calls.at(-1)!.request.candidates.map(({ layout }: OakScore) => layout), winners)
  }
})

test('the Oak search covers every order once and compares one finalist at a time', async () => {
  const { ask, calls } = oakSearch(Array.from({ length: 1000 }, (_, n) => [n % 7, n % 11]))
  const steps: { done: number; total: number; finishing: boolean }[] = []
  await placeAgainstOak(oakSetup(), step => steps.push(step) > 0, ask)
  const blocks = calls.filter(({ entry }) => entry === 'placement.oak_score').map(({ request }) => request.block)
  let next = 0
  for (const { offset, count } of blocks) { assert.equal(offset, next); next += count }
  assert.ok(next >= 1000)
  // Fast blocks grow.
  assert.ok(blocks[1].count > blocks[0].count)
  assert.ok(calls.filter(({ entry }) => entry === 'placement.oak_compare').every(({ request }) => request.block.count === 1))
  assert.deepEqual(steps.at(-1), { done: 999, total: 999, finishing: true })
})

test('Stop cancels both phases of the Oak search without a result', async () => {
  for (const stage of [false, true]) {
    const { ask, calls } = oakSearch([[1, 1], [2, 2], [3, 3]])
    const steps: boolean[] = []
    assert.equal(await placeAgainstOak(oakSetup(), ({ finishing }) => { steps.push(finishing); return finishing !== stage }, ask), null)
    assert.deepEqual(steps, stage ? [false, true] : [false])
    assert.equal(calls.at(-1)!.entry, stage ? 'placement.oak_compare' : 'placement.oak_score')
  }
})

test('the Oak table lists each winner once and marks the current order if it wins', () => {
  const now = state({ mode: 'oak' })
  const order = (layout: number, slot = layout): OakPlacement => ({ layout, items: [{ id: 1, slot, rotation: null }], opening_damage: 100 + layout, total_damage: 200 - layout, unfinished: 0 })
  const rows = (opening: number, total: number) => compareOak(now, { current: order(0), best_opening: order(opening), best_total: order(total) }).map(({ id, best }) => [id, ...best])
  assert.deepEqual(rows(1, 2), [['now'], ['opening', 'opening'], ['total', 'total']])
  assert.deepEqual(rows(3, 3), [['now'], ['both', 'opening', 'total']])
  assert.deepEqual(rows(0, 2), [['now', 'opening'], ['total', 'total']])
  assert.deepEqual(rows(1, 0), [['now', 'total'], ['opening', 'opening']])
  assert.deepEqual(rows(0, 0), [['now', 'opening', 'total']])
})

test('differences from the current order keep tiny gains visible', () => {
  assert.deepEqual([[103.2, 100], [99.3, 100], [100.04, 100], [100, 100], [99.9999, 100], [5, 0]].map(([value, base]) => difference(value, base)), ['+3.2%', '-0.7%', '+0.04%', '0%', '0%', ''])
})

test('the Oak table stays while one of its orders is in use', () => {
  const tower = withItem('log')
  tower.items[1] = { id: 'fire_orb', star: 0, stats: { damage: 9 } }
  const start = state({ mode: 'oak', player: tower })
  const order = (layout: number, items: OakPlacement['items']): OakPlacement => ({ layout, items, opening_damage: 1, total_damage: 1, unfinished: 0 })
  // A turned item and swapped slots, so the item IDs of the next request differ from those of the search.
  const oakOrders = compareOak(start, {
    current: order(0, [{ id: 1, slot: 0, rotation: null }, { id: 2, slot: 1, rotation: null }]),
    best_opening: order(1, [{ id: 1, slot: 5, rotation: null }, { id: 2, slot: 0, rotation: 'left' }]),
    best_total: order(2, [{ id: 1, slot: 3, rotation: null }, { id: 2, slot: 2, rotation: null }]),
  })
  let now: State = { ...start, oakOrders }
  assert.equal(oakOrderInUse(now)?.id, 'now')
  const [log, orb] = tower.items
  for (const [id, items] of [
    ['opening', [{ ...orb, rotation: 'left' }, null, null, null, null, log]],
    ['total', [null, null, orb, log, null, null]],
    ['now', tower.items],
  ] as const) {
    now = { ...now, player: { ...now.player, items: oakOrders.find(row => row.id === id)!.items } }
    assert.deepEqual(now.player.items, items)
    assert.equal(oakOrderInUse(now)?.id, id)
  }
  for (const change of [{ day: 11 }, { speed: 1 as const }, { mode: 'duel' as const }, { player: { ...now.player, hp: 501 } }]) assert.equal(oakOrderInUse({ ...now, ...change }), undefined)
})

test('the page searches both goals, applies an order and keeps the table', async () => {
  actions.mode('oak')
  actions.clear('player')
  actions.place('bone_club', { side: 'player', slot: 3 })
  actions.kind({ side: 'player', slot: 5 }, 'multicast')
  await actions.findOrder()
  assert.equal(combatSnapshot().error, '')
  const rows = combatSnapshot().oakOrders!
  assert.equal(rows[0].key, keyOf(combatSnapshot()))
  assert.ok(rows.length > 1)
  const best = rows.at(-1)!
  assert.ok(best.total >= rows[0].total && best.opening <= best.total)
  await actions.useOrder(best)
  assert.deepEqual(combatSnapshot().player.items, best.items)
  assert.equal(combatSnapshot().oakOrders, rows)
  assert.equal(oakOrderInUse(combatSnapshot()), best)
  actions.mode('duel')
})

test('known packs enable Wild Magic', () => {
  const now = state({ player: withItem('wild_magic'), packs: ['flame'], mode: 'oak' })
  assert.deepEqual(missing(now), [])
  assert.deepEqual(setupOf(now).packs, ['flame'])
})

test('a loaded estimate can be edited', async () => {
  const [code] = JSON.parse(readFileSync(join(import.meta.dirname, '../../../../packages/simulator/generated/build-codes/08.json'), 'utf8'))
  const { estimated_day } = await actions.readCode('player', code)
  assert.ok(estimated_day)
  assert.equal(combatSnapshot().day, estimated_day)
  assert.equal(combatSnapshot().estimated, true)
  actions.day(3)
  assert.equal(combatSnapshot().day, 3)
  assert.equal(combatSnapshot().estimated, false)
})

test('a new order moves items, turns them and leaves empty slots empty', () => {
  const [a, b] = ['log', 'wand'].map(id => ({ id, star: 0, stats: {} }))
  assert.deepEqual(reorder([null, a, null, b, null, null], [{ slot: 4, rotation: null }, { slot: 0, rotation: 'left' }]), [{ ...b, rotation: 'left' }, null, null, null, a, null])
})

test('a build code replaces one tower', async () => {
  const { code } = await call('build_code.encode', { tower: toApi(withItem('log', { hp: 777, meets: { 3: { id: 'priest', option: 0 } } })), date: { year: 2026, month: 12, day: 27 } })
  actions.day(7)
  const read = await actions.readCode('opponent', ` ${code}\n`)
  assert.deepEqual(read.warnings, [])
  assert.equal(read.estimated_day, null)
  assert.equal(combatSnapshot().day, 7)
  const written = await actions.writeCode('opponent')
  assert.equal(fromApi((await call('build_code.decode', { code: written })).tower).hp, 777)
})

test('the pinned replay covers all duels and counts The Oak separately', async () => {
  const { default: report } = await import('@oakhall/simulator/accuracy')
  const { revision } = await import('@oakhall/data/source')
  const checkout = process.env.OAKENTOWER_RS ?? join(import.meta.dirname, '../../../../../oakentower-rs')
  const upstream = JSON.parse(execFileSync('git', ['-C', checkout, 'show', revision + ':data/accuracy.json'], { encoding: 'utf8' }))
  const { health, ...totals } = report
  assert.deepEqual(totals, upstream)
  assert.ok(health.matched <= health.count)
  for (const encounter of [totals.combat, totals.oak]) {
    for (const b of [encounter.deterministic, encounter.stochastic]) {
      assert.ok(Object.values(b).every(x => Number.isSafeInteger(x) && x >= 0))
      assert.equal(b.count, b.exact + b.under_five + b.under_fifty + b.at_least_fifty + b.wrong_winner)
      assert.equal(b.points, 100*b.exact + 75*b.under_five + 50*b.under_fifty + 25*b.at_least_fifty)
    }
  }
  assert.equal(totals.oak.deterministic.wrong_winner + totals.oak.stochastic.wrong_winner, 0)
  assert.ok(!('fights' in (await import('@oakhall/data')).default))
})
