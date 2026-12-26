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
/** What a tower keeps after a fight. Items without a gain are left out. */
export type Gains = { items: { id: number; stats: Record<string, number> }[]; maxHp: number; shockDamage: number }
export type Trace = Ridge & { ticksPerSecond: number; events: SimEvent[]; damage: Record<Side, Damage[]>; gains: Record<Side, Gains> }
export type Estimate = { mean: number; stdDev: number }
export type Batch = {
  start: number
  fights: number
  /** Player HP, opponent HP and seconds for each seed. */
  samples: [number, number, number][]
  playerWinRate: number
  opponentWinRate: number
  /** Damage per second of the items, on average. */
  playerDps: number
  opponentDps: number
  playerHp: Estimate
  opponentHp: Estimate
  seconds: Estimate
}
/** One order of the items: the new slot of each one, and its damage per second against a target that never falls. */
export type Layout = { slots: number[]; burst: number; sustained: number; /** Damage per second that this fight adds to the next one. */ carry: number; total: number }
export type Quirk = { slug: string; current: string; intended: string; confirmedIn: string }

/** A recorded fight by ID, or a fixture as JSON text for a tower the player built. */
type FightRequest = { fight: string; without?: string[] }
export type Request =
  | FightRequest & { type: 'arrange' }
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

export const trace = (fight: string, seed: number, without: string[] = []) =>
  call<Trace>({ type: 'trace', fight, seed, without })
export const ridges = (fight: string, start: number, fights: number) =>
  call<Ridge[]>({ type: 'ridges', fight, start, fights })
export const batch = (fight: string, start: number, fights: number, without: string[] = []) =>
  call<Batch>({ type: 'batch', fight, start, fights, without })
/** The best order of the player's items. Takes a few seconds. */
export const arrange = (fight: string) => call<{ current: Layout; best: Layout }>({ type: 'arrange', fight })
