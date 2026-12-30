import { useSyncExternalStore } from 'react'
import type { PlayerStats, Scope } from './oakspire'
import { mockStats } from './oakspire-mock'

/* Until there are real runs, the pages start with mock data. Clearing it lasts until a reload. */
type State = { stats: PlayerStats | undefined; scope: Scope }
// The averages start with the newest game version, because older runs followed other rules.
const newest = (): State => { const scope = { game: mockStats({ game: null, version: null }).games[0], version: null }; return { stats: mockStats(scope), scope } }
let state: State | undefined
const listeners = new Set<() => void>()
const set = (next: State) => { state = next; listeners.forEach(listener => listener()) }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const read = () => state ??= newest()
export const clearMock = () => set({ stats: undefined, scope: { game: null, version: null } })
export const loadMock = () => set(newest())
export const setScope = (scope: Scope) => { if (read().stats) set({ stats: mockStats(scope), scope }) }
export function useOakspire() {
  const now = useSyncExternalStore(subscribe, read, read)
  return { ...now, mock: !!now.stats }
}
