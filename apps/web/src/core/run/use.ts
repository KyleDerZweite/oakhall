import { useEffect, useState } from 'react'
import { call, SimulatorError, type Api, type Entry, type ShopSearch } from '@oakhall/simulator'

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

/** Runs a search many times. Small blocks keep the worker free for clicks. The last result stays until the new one is done. */
export function useSearches(request: ShopSearch | null, seed: number) {
  const key = JSON.stringify([request, seed])
  const [state, set] = useState<{ key: string; sorted: number[] | null; error?: SimulatorError }>({ key: '', sorted: null })
  const [progress, advance] = useState({ key: '', done: 0 })
  useEffect(() => {
    if (!request) return
    let live = true
    const run = async () => {
      const found: number[] = []
      while (live && found.length < tries) {
        const { shops } = await call('shop.search', { ...request, block: { seed, offset: found.length, count: block } })
        found.push(...shops.map(each => each ?? Infinity))
        if (live) advance({ key, done: found.length })
      }
      if (live) set({ key, sorted: found.sort((a, b) => a - b) })
    }
    // Waits a moment, because holding a button changes the setup many times.
    const timer = setTimeout(() => run().catch(error => live && set({ key, sorted: null, error })), 60)
    return () => { live = false; clearTimeout(timer) }
  }, [key])
  const old = !!request && state.key !== key
  return { sorted: state.sorted, error: state.key === key ? state.error : undefined, old, slow: useSlow(old), done: progress.key === key ? progress.done : 0 }
}
