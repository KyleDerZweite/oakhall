import { openDB, type DBSchema } from 'idb'
import { oakFights, type Api, type FightSetup, type OakPlacement, type Placement } from '@oakhall/simulator'

type Duel = Api['placement.finish'][1]
type Oak = Pick<Api['placement.oak_finish'][1], 'current' | 'best_opening' | 'best_total'>
type Result = Duel | Oak
interface Orders extends DBSchema {
  searches: { key: number; value: { request: string; result: Result }; indexes: { request: string } }
}

declare const ORDER_SEARCH_HASH: string
export function orderKey(setup: FightSetup, revision: string, search = typeof ORDER_SEARCH_HASH === 'string' ? ORDER_SEARCH_HASH : 'test') {
  // Seed ranges are fixed by the pinned placement API.
  return JSON.stringify([revision, search, setup.opponent.type, setup])
}

function valid(result: Result, setup: FightSetup) {
  const ids = setup.player.slots?.flatMap(slot => slot.item ? [slot.item.id] : []) ?? []
  function layout({ items }: Placement | OakPlacement) {
    return Array.isArray(items) && items.length === ids.length &&
      new Set(items.map(item => item.slot)).size === ids.length &&
      items.every(({ id, slot, rotation }, i) => id === ids[i] && Number.isInteger(slot) && slot >= 0 && slot < 6 &&
        (rotation === null || ['up', 'right', 'down', 'left'].includes(rotation)))
  }
  function duel(order: Placement) {
    return layout(order) && [order.score.total, order.score.win_rate, order.score.hp_lead].every(Number.isFinite)
  }
  function oak(order: OakPlacement) {
    return layout(order) && Number.isSafeInteger(order.layout) && order.layout >= 0 &&
      Number.isInteger(order.unfinished) && order.unfinished >= 0 && order.unfinished <= oakFights &&
      [order.opening_damage, order.total_damage].every(Number.isFinite)
  }
  try {
    return setup.opponent.type === 'oak'
      ? 'best_opening' in result && oak(result.current) && result.current.layout === 0 && oak(result.best_opening) && oak(result.best_total)
      : 'best' in result && duel(result.current) && duel(result.best)
  } catch {
    return false
  }
}

// Auto-incremented keys put the least recently used entry first, even across tabs.
async function access(request: string, setup: FightSetup, stopped: () => boolean, save?: Result) {
  const db = await openDB<Orders>('oakhall-orders', 1, {
    upgrade(db) {
      db.createObjectStore('searches', { autoIncrement: true }).createIndex('request', 'request', { unique: true })
    },
  })
  try {
    const tx = db.transaction('searches', 'readwrite')
    // A failed request also rejects the transaction, including on quota exhaustion.
    void tx.done.catch(() => {})
    const store = tx.store
    const entry = await store.index('request').openCursor(request)
    if (stopped()) return
    const result = save ?? entry?.value.result
    if (entry) await entry.delete()
    if (result && valid(result, setup)) {
      await store.add({ request, result })
      if (await store.count() > 20) await (await store.openCursor())?.delete()
      await tx.done
      return result
    }
    await tx.done
  } finally {
    db.close()
  }
}

export async function cachedOrder<T extends Result>(setup: FightSetup, revision: string, search: () => Promise<T | null>, stopped: () => boolean) {
  const key = orderKey(setup, revision)
  const hit = await access(key, setup, stopped).catch(() => undefined)
  if (stopped()) return null
  if (hit) return hit as T
  const result = await search()
  if (!result || stopped()) return null
  await access(key, setup, stopped, result).catch(() => undefined)
  return result
}
