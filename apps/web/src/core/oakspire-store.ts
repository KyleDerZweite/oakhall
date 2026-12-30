import { useSyncExternalStore } from 'react'
import type { PlayerStats } from './oakspire'
import { mockStats } from './oakspire-mock'

/* Until there are real runs, the pages start with mock data. Clearing it lasts until a reload. */
let made: PlayerStats | undefined
let cleared = false
const listeners = new Set<() => void>()
const set = (next: boolean) => { cleared = next; listeners.forEach(listener => listener()) }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const read = () => cleared ? undefined : made ??= mockStats()
export const clearMock = () => set(true)
export const loadMock = () => set(false)
export function useOakspire() {
  const stats = useSyncExternalStore(subscribe, read, read)
  return { stats, mock: !!stats }
}
