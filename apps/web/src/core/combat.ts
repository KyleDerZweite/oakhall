import { cachedOrder } from './order-cache'
import { useSyncExternalStore } from 'react';
import { call,SimulatorError,type Api,type OakPlacement,type Placement,type Rotation,type Side } from '@oakhall/simulator';
import { revision,encounters,item,items,number,packs as catalogPacks,perks,slots as slotTypes,slotSupport,support,type Item } from './data';
import { emptyTower,fromApi,placeAgainstOak,placeItems,runBatch,runTrace,setupOf,toApi,type Batch,type Progress,type Trace } from './fight';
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
export type Order = { items: (Placed | null)[]; score: Placement['score'] }
export type Goal = 'opening' | 'total'
/** One order against the Oak. `best` lists the goals it wins, `key` is the build that uses it. */
export type OakOrder = { id: 'now' | 'both' | Goal; best: Goal[]; key: string; items: (Placed | null)[]; opening: number; total: number; unfinished: number }
export type State = {
  mode: Mode; day: number; estimated?: boolean; packs?: string[]; /** Game speed. Some rules of the game differ between 1x and 2x. */ speed: 1 | 2; player: Tower; opponent: Tower; spot: Spot
  result: Result | null; running: boolean; error: string
  orders: { key: string; now: Order; best: Order } | null; oakOrders: OakOrder[] | null; ordering: Progress & { stopped: boolean } | null
}

export const sides = ['player', 'opponent'] as const
export const sideName = (side: Side, mode: Mode) => side === 'player' ? 'Your tower' : mode === 'oak' ? 'The Oak' : 'Rival tower'
export const runs = 40
function starter(id: string): Tower {
  const tower = emptyTower()
  tower.items[0] = { id, star: 0, stats: {} }
  return tower
}

const initial = (): State => ({
  mode: 'duel', day: 10, speed: 2, player: starter('novice_blade'), opponent: starter('bone_club'), spot: { side: 'player', slot: 0 },
  result: null, running: false, error: '', orders: null, oakOrders: null, ordering: null,
})
const storeKey = 'oakhall-combat'
let state: State = load()
const listeners = new Set<() => void>()

function load(): State {
  if (typeof location === 'undefined') return initial()
  const build = readBuild(location, () => localStorage.getItem(storeKey))
  return { ...initial(), ...build }
}

type Build = Pick<State, 'mode' | 'day' | 'estimated' | 'packs' | 'speed' | 'player' | 'opponent'>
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
    const { mode, day, speed, player, opponent } = saved
    return { mode, day, ...(saved.estimated === true && { estimated: true }), ...(saved.packs && { packs: saved.packs }), speed: speed === 1 ? 1 : 2, player, opponent }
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
  return saved && (saved.packs === undefined || Array.isArray(saved.packs) && new Set(saved.packs).size === saved.packs.length
    && saved.packs.every((id: string) => catalogPacks.some(pack => pack.id === id && id !== 'neutral'))) && ['duel', 'oak'].includes(saved.mode) && finite(saved.day) && tower(saved.player) && tower(saved.opponent)
}
function serialize({ mode, day, estimated, packs, speed, player, opponent }: Build) {
  return JSON.stringify({ mode, day, estimated, packs, speed, player, opponent })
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
export const combatSnapshot = () => state
export const useCombat = () => useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener) }, combatSnapshot, combatSnapshot)
export const shareLink = () => location.origin + buildPath(state)
export const buildPath = (build: Build) => `/sim/combat/#build=${btoa(serialize(build)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`

const tower = (side: Side, change: (tower: Tower) => Partial<Tower>) => set({ [side]: { ...state[side], ...change(state[side]) } })
const swap = <T,>(list: T[], index: number, value: T) => list.map((entry, n) => n === index ? value : entry)

export const actions = {
  select: (spot: Spot) => set({ spot }),
  mode: (mode: Mode) => set({ mode, spot: { side: 'player', slot: state.spot.slot } }),
  day: (day: number) => set({ day, estimated: false }),
  packs: (packs: string[]) => set({ packs }),
  speed: (speed: 1 | 2) => set({ speed }),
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
  /** Brings back towers and settings from an earlier state. */
  restore: ({ mode, day, estimated, packs, speed, player, opponent, spot }: State) => set({ mode, day, estimated, packs, speed, player, opponent, spot }),
  flip: () => set({ player: state.opponent, opponent: state.player }),
  /** Replaces a tower with the one from a build code of the game. Returns what the code leaves open. */
  async readCode(side: Side, code: string) {
    const read = await call('build_code.decode', { code })
    tower(side, () => ({ shield: undefined, ...fromApi(read.tower) }))
    if (read.estimated_day !== null) set({ day: read.estimated_day, estimated: true })
    return read
  },
  /** The build code of a tower, as the game writes it. */
  async writeCode(side: Side) {
    const now = new Date()
    return (await call('build_code.encode', { tower: toApi(state[side]), date: { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() } })).code
  },
  async findOrder() {
    if (state.ordering) return
    const now = state
    set({ ordering: { done: 0, total: 0, finishing: false, stopped: false }, error: '' })
    try {
      const report = (progress: Progress) => {
        if (!state.ordering || state.ordering.stopped) return false
        set({ ordering: { ...progress, stopped: false } })
        return true
      }
      const setup = setupOf(now)
      const stopped = () => !state.ordering || state.ordering.stopped
      if (now.mode === 'oak') {
        const found = await cachedOrder(setup, revision, () => placeAgainstOak(setup, report), stopped)
        return set({ ordering: null, ...(found && !combatSnapshot().ordering?.stopped && { oakOrders: compareOak(now, found) }) })
      }
      const result = await cachedOrder(setup, revision, () => placeItems(setup, report), stopped)
      if (!result || combatSnapshot().ordering?.stopped) return set({ ordering: null })
      const order = ({ items, score }: Placement): Order => ({ items: reorder(now.player.items, items), score })
      set({ orders: { key: keyOf(now), now: order(result.current), best: order(result.best) }, ordering: null })
    } catch (error) {
      set({ ordering: null, error: failure(error) })
    }
  },
  /** Ends the search after the current block. */
  stopOrder: () => state.ordering && set({ ordering: { ...state.ordering, stopped: true } }),
  /** Moves the items to an order from the search and repeats the fights with the same seeds. */
  useOrder(order: Pick<Order, 'items'>) {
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
export const keyOf = ({ mode, day, speed, packs, player, opponent }: State) => JSON.stringify([mode, day, speed, packs, player, mode === 'duel' && opponent])
/** The orders to compare against the Oak, the current one first. An order that wins both goals appears once. */
export function compareOak(now: State, { current, best_opening, best_total }: Pick<Api['placement.oak_finish'][1], 'current' | 'best_opening' | 'best_total'>): OakOrder[] {
  const row = (id: OakOrder['id'], { layout, opening_damage, total_damage, unfinished }: OakPlacement, items: OakOrder['items']): OakOrder => ({
    id, items, unfinished, opening: opening_damage, total: total_damage, key: keyOf({ ...now, player: { ...now.player, items } }),
    best: [...best_opening.layout === layout ? ['opening' as const] : [], ...best_total.layout === layout ? ['total' as const] : []],
  })
  const better = (id: OakOrder['id'], order: OakPlacement) => order.layout === current.layout ? [] : [row(id, order, reorder(now.player.items, order.items))]
  return [row('now', current, now.player.items), ...best_opening.layout === best_total.layout ? better('both', best_total) : [...better('opening', best_opening), ...better('total', best_total)]]
}
/** The order in the tower. Without one, the build changed since the search. */
export const oakOrderInUse = (now: State) => now.oakOrders?.find(({ key }) => key === keyOf(now))
/** Difference in percent, with more digits for tiny ones. */
export function difference(value: number, base: number) {
  if (!base) return ''
  const percent = (value / base - 1) * 100
  const text = number(percent, Math.abs(percent) < .1 ? 2 : 1)
  return `${percent > 0 && text !== '0' ? '+' : ''}${text === '-0' ? '0' : text}%`
}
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
export const missing = (now: State) => [...new Set([now.player, rival(now)].flatMap(({ items, kinds, meets, shield }) => [...shield ? [] : Object.values(meets).filter(givesShield).map(() => 'Shield from Heavy Armor'), ...items.flatMap((placed, n) => !placed ? [] : [
  ...((placed.id === 'wild_magic' ? !now.packs?.length : support(item(placed.id), placed.star) === 'missing') ? [item(placed.id).display_name] : []), ...(slotSupport(kinds[n]) === 'missing' ? [slotName(kinds[n])] : []),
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
  const [left, rivalLeft, length] = shown
  const headline = mode === 'oak' ? `${number(opponentStart - rivalLeft)} damage` : { player: 'You win', opponent: 'You lose', draw: 'Draw' }[trace.winner]
  // Says how typical the fight on show is.
  const note = mode === 'oak' ? `Simulated: you last ${number(length, 1)} s at ${number((opponentStart - rivalLeft) / Math.max(length, .1))} damage per second.`
    : `One simulated fight, ${number(length, 1)} s long.${left <= 0 && rivalLeft <= 0 && trace.winner === 'player' ? ' Both towers fell at once, which counts as your win.' : ''}`
  return { rows, seconds, dealt, dps: dealt / Math.max(seconds, .1), headline, note, best: Math.max(...rows.map(row => row.damage), 1) }
}
export const slotName = (id: string) => slotTypes.find(slot => slot.id === id)?.display_name ?? 'Plain slot'
