import { useSyncExternalStore } from 'react'
import { oakspire, type Answer } from './oakspire'

type State = { answer?: Answer; failed?: boolean; /** Fake runs can be hidden until a reload. */ hidden?: boolean }
let state: State = {}
let asked = false
const start = state
const listeners = new Set<() => void>()
const set = (next: State) => { state = { ...state, ...next }; listeners.forEach(listener => listener()) }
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
export function useOakspire() {
  const { answer, failed, hidden } = useSyncExternalStore(subscribe, () => state, () => start)
  const stats = !hidden && answer?.stats || undefined
  return { stats, mock: !!stats && answer!.mock, /** There are fake runs, shown or not. */ fake: !!answer?.mock, failed, empty: answer || failed ? oakspire.empty : 'Loading' }
}
