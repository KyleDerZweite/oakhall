import { test, beforeEach } from 'bun:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { openDB } from 'idb'
import type { FightSetup } from '@oakhall/simulator'
import { cachedOrder, orderKey } from './order-cache'

const player = { max_hp: 500, slots: [{ item: { id: 1, item: 'log', star: 0 } }] }
const setup: FightSetup = { day: 1, speed: 2, player, opponent: { type: 'tower', tower: { max_hp: 200 } } }
const items = [{ id: 1, slot: 0, rotation: null }]
const order = { items, score: { total: 1, win_rate: 1, hp_lead: 10 } }
const duel = { current: order, best: order }
const running = () => false
let calls = 0
const search = async () => { calls++; return duel }
beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  calls = 0
})

test('reuse a completed search across connections, invalidate on inputs and code', async () => {
  const run = (input: FightSetup, pin = 'a') => cachedOrder(input, pin, search, running)
  await run(setup)
  assert.deepEqual(await run(structuredClone(setup)), duel)
  assert.equal(calls, 1)
  await run(setup, 'b')
  await run({ ...setup, speed: 1 })
  await run({ ...setup, opponent: { type: 'tower', tower: { max_hp: 201 } } })
  assert.equal(calls, 4)
  assert.notEqual(orderKey(setup, 'a', 'one'), orderKey(setup, 'a', 'two'))
})

test('keep both Oak goals', async () => {
  const current = { items, layout: 0, opening_damage: 1, total_damage: 2, unfinished: 0 }
  const oak = { current, best_opening: { ...current, layout: 1 }, best_total: { ...current, layout: 2 } }
  const input = { ...setup, opponent: { type: 'oak' } } as const
  await cachedOrder(input, 'a', async () => oak, running)
  assert.deepEqual(await cachedOrder(input, 'a', async () => null, running), oak)
})

test('evict the least recently used of 20 entries', async () => {
  const run = (day: number) => cachedOrder({ ...setup, day }, 'a', search, running)
  for (let day = 1; day <= 20; day++) await run(day)
  await run(1)
  await run(21)
  await run(1)
  assert.equal(calls, 21)
  await run(2)
  assert.equal(calls, 22)
})

test('discard failed, partial and stopped searches', async () => {
  await assert.rejects(cachedOrder(setup, 'a', async () => { throw Error('failed') }, running))
  await cachedOrder(setup, 'a', async () => null, running)
  let stopped = false
  await cachedOrder(setup, 'a', async () => { stopped = true; return duel }, () => stopped)
  await cachedOrder(setup, 'a', search, running)
  assert.equal(calls, 1)
})

test('ignore malformed entries and unavailable storage', async () => {
  await cachedOrder(setup, 'a', search, running)
  const db = await openDB('oakhall-orders')
  await db.put('searches', { request: orderKey(setup, 'a'), result: { best: null } }, 1)
  db.close()
  await cachedOrder(setup, 'a', search, running)
  assert.equal(calls, 2)
  const factory = globalThis.indexedDB
  try {
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get() { throw Error('denied') } })
    assert.deepEqual(await cachedOrder(setup, 'a', search, running), duel)
    assert.equal(calls, 3)
  } finally {
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, writable: true, value: factory })
  }
})

test('a failed write still returns the completed result', async () => {
  const add = IDBObjectStore.prototype.add
  try {
    IDBObjectStore.prototype.add = function () {
      this.transaction.abort()
      throw new DOMException('full', 'QuotaExceededError')
    }
    assert.deepEqual(await cachedOrder(setup, 'a', search, running), duel)
  } finally {
    IDBObjectStore.prototype.add = add
  }
  await cachedOrder(setup, 'a', search, running)
  assert.equal(calls, 2)
})
