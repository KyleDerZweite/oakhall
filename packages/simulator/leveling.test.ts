import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { initSync, Simulator } from './generated/oakentower_wasm.js'
import { levelPlan, planTotals } from './leveling'

const read = (name: string) => readFileSync(join(import.meta.dirname, 'generated', name))
initSync({ module: read('oakentower_wasm_bg.wasm') })
const simulator = new Simulator(read('bundle.json').toString())
const call = (entry: string, request: unknown) => JSON.parse(simulator.call(entry, JSON.stringify(request)))

test('a plan has the same gold, XP, level and max HP as the run simulator', () => {
  const packs = ['arcane', 'crystal', 'flame', 'elven', 'holy']
  for (const [stop, won] of [[1, () => false], [4, day => day % 2 === 0], [12, day => day < 8]] as [number, (day: number) => boolean][]) {
    let { saved } = call('run.start', { packs, random: { from: 'seed', seed: 3 } })
    const apply = (action: object) => { saved = call('run.apply', { saved, action }).saved }
    for (const day of levelPlan({ days: 5, stop, items: 0, won })) {
      // Encounters can block the shop. Take the first option each time and undo what it did to the numbers of the plan.
      const { gold, xp, level, max_hp, income } = saved.state.player
      for (let n = 0; n < 20; n++) {
        const { actions } = call('run.legal_actions', { saved })
        const open = actions.find(({ type }: { type: string }) => type === 'open_shop')
        apply(open ?? actions[0])
        if (open) break
      }
      Object.assign(saved.state.player, { gold, xp, level, max_hp, income })
      const before = saved.state.player.gold
      while (saved.state.player.level < stop) { try { apply({ type: 'buy_level' }) } catch { break } }
      const { player } = saved.state
      assert.deepEqual({ day: player.day, level: player.level, xp: player.xp, hp: player.max_hp, gold: player.gold, bought: before - player.gold }, { day: day.day, level: day.level, xp: day.xp, hp: day.hp, gold: day.gold, bought: day.bought })
      apply({ type: 'leave_shop' })
      apply({ type: 'settle_fight', result: { won: won(day.day) } })
    }
  }
})

test('gold for items stays untouched, and more of it never makes levels come sooner', () => {
  const won = () => true
  const plans = [0, 20, 40, 60].map(items => levelPlan({ days: 20, stop: 10, items, won }))
  plans.forEach((plan, n) => {
    for (const { day, gold } of plan) if (day > 1) assert.ok(gold >= Math.min([0, 20, 40, 60][n], 45))
    if (n) plan.forEach(({ level }, day) => assert.ok(level <= plans[n - 1][day].level))
  })
  const { bought, income, rest } = planTotals(plans[1])
  assert.equal(rest, income - bought)
})
