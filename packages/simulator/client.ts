export type Side = 'player' | 'opponent'
export type Winner = Side | 'draw' | null
/** Tick, then HP and Shield of the player and the opponent. */
export type Vital = [number, [number, number, number, number]]
export type SimEvent = {
  kind: 'trigger' | 'hit' | 'apply' | 'tick' | 'heal' | 'shield' | 'sudden-death' | 'death'
  tick: number
  side: Side | 'both' | 'environment'
  source?: number | null
  target?: Side | 'both' | 'environment'
  status?: string
  amount?: number | null
  crit?: boolean | null
}
export type Damage = {
  id: number; slug: string; direct: number; bleed: number; burn: number; poison: number; shock: number; total: number
}
export type Ridge = { seed: number; winner: Winner; ticks: number; vitals: Vital[] }
export type Trace = Ridge & { ticksPerSecond: number; events: SimEvent[]; damage: Record<Side, Damage[]> }
export type Estimate = { mean: number; stdDev: number }
export type Batch = {
  start: number
  fights: number
  /** Player HP, opponent HP and seconds for each seed. */
  samples: [number, number, number][]
  playerWinRate: number
  opponentWinRate: number
  playerHp: Estimate
  opponentHp: Estimate
  seconds: Estimate
}
export type Quirk = { slug: string; current: string; intended: string; confirmedIn: string }

/** A recorded fight by ID, or a fixture as JSON text for a tower the player built. */
type FightRequest = { fight: string; without?: string[] }
export type Request =
  | { type: 'quirks' }
  | FightRequest & { type: 'trace'; seed: number }
  | FightRequest & { type: 'ridges'; start: number; fights: number }
  | FightRequest & { type: 'batch'; start: number; fights: number }

let worker: Worker | undefined
let next = 0
const waiting = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>()
const cache = new Map<string, Promise<unknown>>()

function call<T>(request: Request): Promise<T> {
  const key = JSON.stringify(request)
  const known = cache.get(key)
  if (known) return known as Promise<T>
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      const call = waiting.get(data.id)
      waiting.delete(data.id)
      if (data.error) call?.reject(new Error(data.error))
      else call?.resolve(data.result)
    }
    worker.onerror = () => {
      for (const { reject } of waiting.values()) reject(new Error('The simulator could not start.'))
      waiting.clear()
      worker?.terminate()
      worker = undefined
    }
  }
  const id = next++
  const result = new Promise<T>((resolve, reject) => {
    waiting.set(id, { resolve, reject })
    worker!.postMessage({ id, request })
  })
  cache.set(key, result)
  result.catch(() => cache.delete(key))
  return result
}

export const listQuirks = () => call<Quirk[]>({ type: 'quirks' })
export const trace = (fight: string, seed: number, without: string[] = []) =>
  call<Trace>({ type: 'trace', fight, seed, without })
export const ridges = (fight: string, start: number, fights: number) =>
  call<Ridge[]>({ type: 'ridges', fight, start, fights })
export const batch = (fight: string, start: number, fights: number) =>
  call<Batch>({ type: 'batch', fight, start, fights })
