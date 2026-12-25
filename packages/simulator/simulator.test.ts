import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import catalog from '@oakhall/data'
import { initSync, quirks, Simulator } from './generated/oakhall_simulator.js'

initSync({ module: readFileSync(join(import.meta.dirname, 'generated/oakhall_simulator_bg.wasm')) })
const simulator = new Simulator(JSON.stringify(catalog.items))
const fixture = (id: string) => catalog.fights.find(fight => fight.id === id)!.fixture

// oakentower-rs checks the same fights against their recordings.
for (const id of ['11', '12', '14', '18', '19', '21', '22']) test(`fight ${id} ends as recorded`, () => {
  const recorded = fixture(id)
  const run = JSON.parse(simulator.trace(JSON.stringify(recorded), 0, []))
  const [player, , opponent] = run.vitals.at(-1)[1]
  assert.equal(run.ticks, Math.round(recorded.duration_sec * 60))
  assert.equal(Math.max(0, player), recorded.player.end_hp)
  assert.equal(Math.max(0, opponent), recorded.opponent.end_hp)
  assert.equal(run.winner, recorded.winner)
})

test('a batch reproduces the CLI averages for fight 03', () => {
  const batch = JSON.parse(simulator.batch(JSON.stringify(fixture('03')), 0, 200, []))
  assert.equal(batch.playerHp.mean.toFixed(2), '1547.34')
  assert.equal(batch.playerHp.stdDev.toFixed(2), '8.65')
  assert.equal(batch.playerWinRate, 1)
})

test('sample n of a batch is the fight with seed start + n', () => {
  const json = JSON.stringify(fixture('03'))
  JSON.parse(simulator.batch(json, 7, 5, [])).samples.forEach(([player, opponent]: number[], n: number) => {
    const last = JSON.parse(simulator.trace(json, 7 + n, [])).vitals.at(-1)[1]
    assert.deepEqual([last[0], last[2]].map(value => Math.max(0, value)), [player, opponent].map(value => Math.max(0, value)))
  })
})

test('unknown quirks are rejected', () => {
  assert.ok(JSON.parse(quirks()).length)
  assert.throws(() => simulator.trace(JSON.stringify(fixture('03')), 0, ['nope']), /unknown quirk/)
})

test('a built tower uses catalog stats and its slot type', () => {
  const side = (slug: string, kind: string) => ({ start_hp: 500, end_hp: 0, level: 1, shock_damage: 20, perks: ['perk4'], slots: [{ slot_index: 0, slot_kind: kind, item: { slug, tier: 1, debuffs: {} } }] })
  const fight = (kind: string) => JSON.parse(simulator.trace(JSON.stringify({ schema_version: 1, meta: { game_version: catalog.version.slice(1), speedup: 2, day: 9, source: 'manual' }, player: side('voidspike', kind), opponent: side('log', 'normal') }), 0, []))
  const hit = (run: any) => run.events.find((event: any) => event.kind === 'hit' && event.side === 'player').amount
  assert.equal(hit(fight('normal')), 18)
  assert.equal(hit(fight('damage')), 18 + 8 + 3 * 3)
})
