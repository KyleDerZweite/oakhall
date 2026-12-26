import { useSyncExternalStore } from 'react';
import { call,SimulatorError,type Placement,type Rotation,type Side } from '@oakhall/simulator';
import { encounters,fights,item,items,number,perks,slots as slotTypes,slotSupport,support,type Item } from './data';
import { emptyTower,fromApi,fromRecord,placeItems,runBatch,runTrace,setupOf,toApi,type Batch,type Progress,type Trace } from './fight';
import { maxSeed } from './run/seed';

export const directions = ['up', 'right', 'down', 'left'] as const satisfies readonly Rotation[]
export type Placed = { rotation?: Rotation; /** Types the item gained during the run. */ types?: string[]; id: string; star: number; /** Changed values. Everything else comes from the catalog. */ stats: Record<string, number> }
export type Tower = {
  hp: number; /** Shield at the start of a fight. */ shield?: number; level: number; shock: number; perks: string[]; meets: Record<string, { id: string; option: number }>
  items: (Placed | null)[]; kinds: string[]
}
export type Mode = 'duel' | 'oak'
export type Spot = { side: Side; slot: number }
export type Result = { key: string; mode: Mode; trace: Trace; batch: Batch; /** The simulated fight on show: HP of both sides and seconds. */ shown: Batch['samples'][number]; team: Member[]; startHp: [number, number] }
export type Member = { id: number; side: Side; slot: number; star: number; item: Item }
/** Two orders of the player's items, with the fights each one wins against the current rival. */
export type Order = { items: (Placed | null)[]; burst: number; sustained: number; carry: number; wins: number }
export type State = {
  mode: Mode; day: number; /** Game speed. Some rules of the game differ between 1x and 2x. */ speed: 1 | 2; player: Tower; opponent: Tower; spot: Spot; fight: string | null
  result: Result | null; running: boolean; error: string
  orders: { key: string; now: Order; best: Order; tried: number; total: number } | null; ordering: Progress & { stopped: boolean } | null
}

export const sides = ['player', 'opponent'] as const
export const sideName = (side: Side, mode: Mode) => side === 'player' ? 'Your tower' : mode === 'oak' ? 'The Oak' : 'Rival tower'
export const runs = 40
const example = fights.find(fight => fight.id === '26')!

const initial = (): State => ({
  mode: 'duel', day: 10, speed: 2, player: fromRecord(example.fixture.player), opponent: fromRecord(example.fixture.opponent), spot: { side: 'player', slot: 0 }, fight: example.id,
  result: null, running: false, error: '', orders: null, ordering: null,
})
const storeKey = 'oakhall-combat'
let state: State = load()
const listeners = new Set<() => void>()

function load(): State {
  if (typeof location === 'undefined') return initial()
  const build = readBuild(location, () => localStorage.getItem(storeKey))
  return { ...initial(), ...build }
}

type Build = Pick<State, 'mode' | 'day' | 'speed' | 'player' | 'opponent' | 'fight'>
export function readBuild(url: Pick<Location, 'search' | 'hash'>, stored: () => string | null): Build | null {
  try {
    const shared = new URLSearchParams(url.hash.slice(1)).get('build') ?? new URLSearchParams(url.search).get('build')
    const raw = shared ? atob(shared.replaceAll('-', '+').replaceAll('_', '/')) : stored()
    if (!raw) return null
    const saved = JSON.parse(raw)
    // Older links stored a single perk on each tower.
    for (const tower of [saved.player, saved.opponent]) {
      if (tower.perks === undefined) tower.perks = tower.perk == null ? [] : [tower.perk]
      delete tower.perk
    }
    if (!valid(saved)) return null
    const { mode, day, speed, player, opponent, fight } = saved
    return { mode, day, speed: speed === 1 ? 1 : 2, player, opponent, fight: fights.some(entry => entry.id === fight) ? fight : null }
  } catch { return null }
}
/** Links come from other people, so check everything the interface and the simulator rely on. */
function valid(saved: any): saved is Build {
  const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
  const tower = (value: any) => value && finite(value.hp) && value.hp > 0 && finite(value.level) && finite(value.shock) && (value.shield === undefined || finite(value.shield)) && value.items?.length === 6 && value.kinds?.length === 6
    && Array.isArray(value.perks) && new Set(value.perks).size === value.perks.length
    && value.perks.every((id: string) => perks.some(entry => entry.id === id))
    && value.meets && typeof value.meets === 'object' && value.kinds.every((kind: string) => kind === 'normal' || slotTypes.some(slot => slot.id === kind))
    && value.items.every((placed: any) => placed === null || (placed.rotation === undefined || directions.includes(placed.rotation)) && (placed.types === undefined || Array.isArray(placed.types) && placed.types.every((type: unknown) => typeof type === 'string')) && items.some(entry => entry.id === placed.id) && [0, 1, 2, 3].includes(placed.star) && placed.stats && Object.values(placed.stats).every(finite))
  return saved && ['duel', 'oak'].includes(saved.mode) && finite(saved.day) && tower(saved.player) && tower(saved.opponent)
}
function serialize({ mode, day, speed, player, opponent, fight }: Build) {
  return JSON.stringify({ mode, day, speed, player, opponent, fight })
}
function set(change: Partial<State>) {
  state = { ...state, ...change }
  try { localStorage.setItem(storeKey, serialize(state)) } catch { /* Private windows can refuse storage. */ }
  listeners.forEach(listener => listener())
}
// Opening another build on the same page changes only the fragment.
if (typeof window !== 'undefined') addEventListener('hashchange', () => {
  if (location.hash.startsWith('#build=')) set(load())
})
export const useCombat = () => useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener) }, () => state, () => state)
export const shareLink = () => location.origin + buildPath(state)
export const buildPath = (build: Build) => `/sim/combat/#build=${btoa(serialize(build)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`

const tower = (side: Side, change: (tower: Tower) => Partial<Tower>) => set({ [side]: { ...state[side], ...change(state[side]) }, fight: null })
const swap = <T,>(list: T[], index: number, value: T) => list.map((entry, n) => n === index ? value : entry)

export const actions = {
  select: (spot: Spot) => set({ spot }),
  mode: (mode: Mode) => set({ mode, spot: { side: 'player', slot: state.spot.slot } }),
  day: (day: number) => set({ day, fight: null }),
  speed: (speed: 1 | 2) => set({ speed, fight: null }),
  tower,
  /** Puts an item into a slot, then moves on to the next empty slot of that tower. */
  place(id: string, spot: Spot = state.spot) {
    tower(spot.side, ({ items }) => ({ items: swap(items, spot.slot, { id, star: items[spot.slot]?.star ?? 0, stats: {} }) }))
    const next = state[spot.side].items.findIndex((placed, n) => !placed && n !== spot.slot)
    set({ spot: { side: spot.side, slot: next < 0 ? spot.slot : next } })
  },
  move(from: Spot, to: Spot) {
    const moved = state[from.side].items[from.slot]
    const other = state[to.side].items[to.slot]
    tower(from.side, ({ items }) => ({ items: swap(items, from.slot, other) }))
    tower(to.side, ({ items }) => ({ items: swap(items, to.slot, moved) }))
    set({ spot: to })
  },
  edit: ({ side, slot }: Spot, change: Partial<Placed>) => tower(side, ({ items }) => ({ items: swap(items, slot, items[slot] && { ...items[slot], ...change }) })),
  kind: ({ side, slot }: Spot, kind: string) => tower(side, ({ kinds }) => ({ kinds: swap(kinds, slot, kind) })),
  remove: ({ side, slot }: Spot) => tower(side, ({ items }) => ({ items: swap(items, slot, null) })),
  clear: (side: Side) => tower(side, () => ({ items: Array(6).fill(null), kinds: Array(6).fill('normal') })),
  flip: () => set({ player: state.opponent, opponent: state.player, fight: null }),
  load(id: string) {
    const { player, opponent } = fights.find(fight => fight.id === id)!.fixture
    set({ mode: 'duel', speed: 2, player: fromRecord(player), opponent: fromRecord(opponent), fight: id, result: null })
  },
  /** Replaces a tower with the one from a build code of the game. Returns what the code leaves open. */
  async readCode(side: Side, code: string) {
    const read = await call('build_code.decode', { code })
    tower(side, () => ({ shield: undefined, ...fromApi(read.tower) }))
    return read.warnings
  },
  /** The build code of a tower, as the game writes it. */
  async writeCode(side: Side) {
    const now = new Date()
    return (await call('build_code.encode', { tower: toApi(state[side]), date: { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() } })).code
  },
  /** Tries every order of the player's items. The simulator scores the damage, then both orders fight the rival with the same seeds. */
  async findOrder() {
    if (state.ordering) return
    const now = state
    set({ ordering: { done: 0, total: 0, finishing: false, stopped: false }, error: '' })
    try {
      const { current, best, done, total } = await placeItems(now.day, now.player, progress => {
        const stopped = !!state.ordering?.stopped
        set({ ordering: { ...progress, stopped } })
        return !stopped
      })
      const start = now.result?.batch.start ?? 0
      const play = async ({ items: places, score }: Placement): Promise<Order> => {
        const items = reorder(now.player.items, places)
        const { wins } = await runBatch(setupOf({ ...now, player: { ...now.player, items } }), start, runs)
        return { items, burst: score.burst_dps, sustained: score.sustained_dps, carry: score.carry_gain, wins }
      }
      set({ orders: { key: keyOf(now), now: await play(current), best: await play(best), tried: done, total }, ordering: null })
    } catch (error) {
      set({ ordering: null, error: failure(error) })
    }
  },
  /** Ends the search after the current block. The orders tried so far still count. */
  stopOrder: () => state.ordering && set({ ordering: { ...state.ordering, stopped: true } }),
  /** Moves the items to the best order found and repeats the fights with the same seeds. */
  useOrder(order: Order) {
    const start = state.result?.batch.start ?? 0
    tower('player', () => ({ items: order.items }))
    return actions.runFrom(start)
  },
  /** Every click uses new seeds, so repeated runs show how much luck decides. */
  run: () => actions.runFrom(state.result?.key === keyOf(state) ? state.result.batch.start + runs : 0),
  /** Runs the fights with this seed and the ones after it. */
  async runFrom(from: number) {
    if (state.running) return
    const start = Math.min(from, maxSeed - runs)
    const now = state
    const key = keyOf(now)
    set({ running: true, error: '' })
    try {
      const setup = setupOf(now)
      const many = await runBatch(setup, start, runs)
      const index = middle(many, now.mode)
      const one = await runTrace(setup, start + index)
      set({ running: false, result: { key, mode: now.mode, trace: one, batch: many, shown: many.samples[index], team: team(now), startHp: [now.player.hp, now.mode === 'oak' ? 0 : now.opponent.hp] } })
    } catch (error) {
      set({ running: false, error: failure(error) })
    }
  },
}

const failure = (error: unknown) => 'The simulator stopped: ' + (error instanceof SimulatorError ? error.message : String(error))
/** Moves items to new slots. `places` follows the filled slots from the first to the last. */
export function reorder(items: (Placed | null)[], places: Pick<Placement['items'][number], 'slot' | 'rotation'>[]) {
  const next: (Placed | null)[] = Array(6).fill(null)
  items.filter(placed => placed).forEach((placed, n) => { const { slot, rotation } = places[n]; next[slot] = { ...placed!, ...(rotation && { rotation }) } })
  return next
}
export const keyOf = ({ mode, day, speed, player, opponent }: State) => JSON.stringify([mode, day, speed, player, mode === 'duel' && opponent])
/** The Oak has no items. It takes damage until the player falls. */
const oak: Tower = emptyTower(0)
export const rival = (now: State) => now.mode === 'oak' ? oak : now.opponent

/** Runs the current fight again without one quirk at a time, with the same seeds. Calls back after each one. */
export async function quirkEffects(slugs: string[], now: State, found: (slug: string, lead: { with: number; without: number }) => void) {
  const setup = setupOf(now)
  const lead = ({ playerHp, opponentHp }: Batch) => playerHp.mean - opponentHp.mean
  const base = lead(await runBatch(setup, 0, runs))
  for (const slug of slugs) found(slug, { with: base, without: lead(await runBatch({ ...setup, disabled_quirks: [slug] }, 0, runs)) })
}

/** Items in the order the simulator numbers them, starting at 1. */
export function team(now: State): Member[] {
  let id = 0
  return sides.flatMap(side => (side === 'player' ? now.player : rival(now)).items.flatMap((placed, slot) => placed ? [{ id: ++id, side, slot, star: placed.star, item: item(placed.id) }] : []))
}

/** Heavy Armor starts a fight with Shield. How much is up to the player to enter. */
const givesShield = ({ id, option }: Tower['meets'][string]) => !!encounters.find(entry => entry.id === id)?.options[option]?.effects.some(effect => effect.rule === 'fight_shield')
/** Abilities and slots in this fight that the simulator leaves out. */
export const missing = (now: State) => [...new Set([now.player, rival(now)].flatMap(({ items, kinds, meets, shield }) => [...shield ? [] : Object.values(meets).filter(givesShield).map(() => 'the Shield of Heavy Armor'), ...items.flatMap((placed, n) => !placed ? [] : [
  ...(support(item(placed.id), placed.star) === 'missing' ? [item(placed.id).display_name] : []), ...(slotSupport(kinds[n]) === 'missing' ? [slotName(kinds[n])] : []),
])]))]

/** The fight to show: the one with the median HP lead, or the median length against the Oak. Sample n used seed start + n. */
export function middle({ samples }: Pick<Batch, 'samples'>, mode: Mode) {
  const rank = samples.map(([player, opponent, seconds], index) => ({ index, value: mode === 'oak' ? seconds : player - opponent })).sort((a, b) => a.value - b.value)
  return rank[rank.length >> 1].index
}
/** What the player reads after a run. */
export function summary({ mode, batch, shown, trace, team, startHp }: Result) {
  const opponentStart = startHp[1]
  const seconds = batch.seconds.mean
  const rows = team.map(member => {
    const damage = trace.damage[member.side].find(entry => entry.id === member.id)
    return { ...member, damage: damage?.total ?? 0, direct: damage?.direct ?? 0, triggers: trace.triggers.filter(({ id }) => id === member.id).length }
  })
  const dealt = opponentStart - batch.opponentHp.mean
  const wins = batch.wins
  const [left, rivalLeft, length] = shown
  const headline = mode === 'oak' ? `${number(opponentStart - rivalLeft)} damage` : left > rivalLeft ? 'You win' : left < rivalLeft ? 'You lose' : 'Draw'
  // Says how typical the fight on show is.
  const note = mode === 'oak' ? `Simulated: you last ${number(length, 1)} s at ${number((opponentStart - rivalLeft) / Math.max(length, .1))} damage per second.`
    : `One simulated fight, ${number(length, 1)} s long. You win ${wins} of ${batch.fights}.`
  return { rows, seconds, dealt, dps: dealt / Math.max(seconds, .1), headline, note, best: Math.max(...rows.map(row => row.damage), 1) }
}
export const recorded = (id: string | null) => fights.find(fight => fight.id === id)?.fixture
export const slotName = (id: string) => slotTypes.find(slot => slot.id === id)?.display_name ?? 'Plain slot'
