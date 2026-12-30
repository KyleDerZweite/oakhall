import { useEffect, useState } from 'react'
import { call, helpers, SimulatorError, type Call, type Api, type Entry, type ShopSearch } from '@oakhall/simulator'
import { averageHalf, chestLoot, everyPack, presentLoot } from './loot'

/** Loads something from the simulator. The last value stays until the new one is there, marked as old. */
export function useAsync<T>(key: string | null, load: () => Promise<T>) {
  const [state, set] = useState<{ key: string | null; value?: T; error?: SimulatorError }>({ key: null })
  useEffect(() => {
    if (key === null) return
    let live = true
    load().then(value => live && set({ key, value }), error => live && set({ key, error }))
    return () => { live = false }
  }, [key])
  return { value: state.value, error: state.key === key ? state.error : undefined, old: state.key !== key }
}
export const useCall = <E extends Entry>(entry: E, request: Api[E][0]) => useAsync(entry + JSON.stringify(request), () => call(entry, request))

/** Average half price of an offer in each chest and present, by the ID of its wiki entry. */
export const useHalves = () => useAsync('halves', async () => new Map(await Promise.all([...chestLoot, ...presentLoot].map(async ({ id, container }) => {
  const { rewards } = await call('loot.chances', { container, setup: { packs: everyPack, treasure_perk: false } })
  return [container.kind === 'chest' ? `${id}-chest` : id, averageHalf(rewards)] as const
}))))

export const tries = 1000
const block = 50
/** True once `active` has lasted a moment, so that quick work shows no spinner. */
export function useSlow(active: boolean) {
  const [slow, set] = useState(false)
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => set(true), 200)
    return () => { clearTimeout(timer); set(false) }
  }, [active])
  return active && slow
}

/** Splits the searches into blocks and gives each worker the next one when it is free. The seed decides the results, not the split. */
export async function searchAll(request: ShopSearch, seed: number, workers: Call[], live: () => boolean, onDone: (done: number) => void) {
  const found: number[] = []
  let offset = 0
  await Promise.all(workers.map(async call => {
    while (live() && offset < tries) {
      const from = offset
      offset += block
      const { shops } = await call('shop.search', { ...request, block: { seed, offset: from, count: block } })
      found.push(...shops.map(each => each ?? Infinity))
      onDone(found.length)
    }
  }))
  return found.sort((a, b) => a - b)
}

/** Runs a search many times. After a change, the workers only finish their current block. The last result stays until the new one is done. */
export function useSearches(request: ShopSearch | null, seed: number) {
  const key = JSON.stringify([request, seed])
  const [state, set] = useState<{ key: string; sorted: number[] | null; error?: SimulatorError }>({ key: '', sorted: null })
  const [progress, advance] = useState({ key: '', done: 0 })
  useEffect(() => {
    if (!request) return
    let live = true
    const run = async () => {
      const sorted = await searchAll(request, seed, helpers, () => live, done => live && advance({ key, done }))
      if (live) set({ key, sorted })
    }
    // Waits a moment, because holding a button changes the setup many times.
    const timer = setTimeout(() => run().catch(error => live && set({ key, sorted: null, error })), 60)
    return () => { live = false; clearTimeout(timer) }
  }, [key])
  const old = !!request && state.key !== key
  return { sorted: state.sorted, error: state.key === key ? state.error : undefined, old, slow: useSlow(old), done: progress.key === key ? progress.done : 0 }
}
