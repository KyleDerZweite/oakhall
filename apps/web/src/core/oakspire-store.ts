import { useSyncExternalStore } from 'react'
import { oakspire, type Answer } from './oakspire'

export type StoreState = { answer?: Answer; failed?: boolean; /** Fake runs can be hidden until a reload. */ hidden?: boolean }
let state: StoreState = {}
let asked = false
const start = state
const listeners = new Set<() => void>()
const set = (next: StoreState) => { state = { ...state, ...next }; listeners.forEach(listener => listener()) }
/** Asks the server once, when the first page or menu needs the runs. */
async function ask() {
  asked = true
  try {
    const response = await fetch('/api/oakspire')
    if (!response.ok) throw Error(String(response.status))
    set({ answer: await response.json() })
  } catch { set({ failed: true }) }
}
const subscribe = (listener: () => void) => { listeners.add(listener); if (!asked) void ask(); return () => { listeners.delete(listener) } }
export const clearMock = () => set({ hidden: true })
export const loadMock = () => set({ hidden: false })
/** Derives view state from the latest API response. Hidden mock data never suppresses real live runs. */
export function oakspireState({ answer, failed, hidden }: StoreState) {
  const fake = !!answer?.mock && !!answer.stats
  const stats = !(hidden && fake) && answer?.stats || undefined
  return { stats, mock: !!stats && answer!.mock, /** There are fake runs, shown or not. */ fake, failed, empty: answer || failed ? oakspire.empty : 'Loading' }
}
export function useOakspire() {
  return oakspireState(useSyncExternalStore(subscribe, () => state, () => start))
}
