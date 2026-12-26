import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import catalog from '@oakhall/data'
import { SimulatorError, toError } from './client'
import { gameVersion, initSync, Simulator } from './generated/oakentower_wasm.js'
import rules from './generated/rules.json'

const read = (name: string) => readFileSync(join(import.meta.dirname, 'generated', name))
initSync({ module: read('oakentower_wasm_bg.wasm') })
const simulator = new Simulator(read('bundle.json').toString())
const call = (entry: string, request: unknown) => JSON.parse(simulator.call(entry, JSON.stringify(request)))
const failure = (entry: string, request: unknown) => { try { call(entry, request) } catch (error) { return toError(error) } }

test('the simulator, its rules and the catalog have the same game version', () => {
  assert.equal(gameVersion(), catalog.version)
  assert.equal(rules.game_version, catalog.version)
  assert.deepEqual(JSON.parse(simulator.staticRules()), rules)
})

test('every item and slot of the catalog has rules', () => {
  assert.deepEqual(rules.items.map(({ id }) => id).sort(), catalog.items.map(({ id }) => id).sort())
  assert.deepEqual(rules.slots.map(({ id }) => id).filter(id => id !== 'normal').sort(), catalog.slots.map(({ id }) => id).sort())
})

test('a slot adds its bonus of the day to an item', () => {
  const tower = (item: string, kind: string) => ({ max_hp: 500, slots: [{ kind, item: { id: 1, item } }] })
  const hit = (kind: string) => call('fight.run', {
    setup: { day: 9, speed: 2, player: tower('voidspike', kind), opponent: { type: 'tower', tower: tower('log', 'normal') } }, random: { from: 'seed', seed: 0 },
  }).events.find((event: any) => event.type.endsWith('hit') && event.side === 'player').damage
  assert.equal(hit('normal'), 18)
  assert.equal(hit('damage'), 18 + rules.slots.find(({ id }) => id === 'damage')!.values.findLast(({ from_day }) => from_day <= 9)!.value)
})

test('errors keep their code', () => {
  const setup = { day: 1, player: { max_hp: 500 }, opponent: { type: 'oak' }, disabled_quirks: ['nope'] }
  const error = failure('fight.batch', { setup, block: { seed: 0, count: 1 } })
  assert.ok(error instanceof SimulatorError)
  assert.equal(error.code, 'unknown_quirk')
  assert.equal(failure('build_code.decode', { code: 'hello' })?.code, 'not_a_build_code')
  assert.equal(toError('plain text').code, 'failed')
})
