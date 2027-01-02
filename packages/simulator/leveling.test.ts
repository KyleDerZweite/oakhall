import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { initSync, Simulator } from './generated/oakentower_wasm.js'
import { toError } from './client'
import { levelPlan, planTotals } from './leveling'

const read = (name: string) => readFileSync(join(import.meta.dirname, 'generated', name))
initSync({ module: read('oakentower_wasm_bg.wasm') })
const simulator = new Simulator(read('bundle.json').toString())
const call = (entry: string, request: unknown) => JSON.parse(simulator.call(entry, JSON.stringify(request)))

test('a plan has the same gold, XP, level and max HP as the progression economy', () => {
  for (const [stop, won] of [[1, () => false], [4, day => day % 2 === 0], [12, day => day < 8]] as [number, (day: number) => boolean][]) {
    let { state } = call('progression.start', {})
    const apply = (action: object) => {
      const result = call('progression.apply', { state, action })
      state = result.state
      return result.report
    }
    for (const day of levelPlan({ days: 15, stop, items: 0, won })) {
      const before = state.gold
      let spent = 0
      while (state.level < stop) {
        try {
          spent += apply({ type: 'buy_level' }).gold_spent
        } catch (error) {
          assert.equal(toError(error).code, 'not_enough_gold')
          break
        }
      }
      assert.equal(before - state.gold, spent)
      assert.deepEqual(
        { day: state.day, level: state.level, xp: state.xp, hp: state.max_hp, gold: state.gold, bought: spent },
        { day: day.day, level: day.level, xp: day.xp, hp: day.hp, gold: day.gold, bought: day.bought },
      )
      apply({ type: 'next_day', won: won(day.day) })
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
