import { useSyncExternalStore } from 'react';
import { batch,trace,type Batch,type Side,type Trace } from '@oakhall/simulator';
import { fights,item,items,number,slots as slotTypes,version,type Item } from './data';

export type Placed = { id: string; star: number; /** Changed values. Everything else comes from the catalog. */ stats: Record<string, number> }
export type Tower = {
  hp: number; level: number; shock: number; perk: string | null; meets: Record<string, { id: string; option: number }>
  items: (Placed | null)[]; kinds: string[]
}
export type Mode = 'duel' | 'oak'
export type Spot = { side: Side; slot: number }
export type Result = { key: string; mode: Mode; trace: Trace; batch: Batch; /** The simulated fight on show: HP of both sides and seconds. */ shown: Batch['samples'][number]; team: Member[]; startHp: [number, number] }
export type Member = { id: number; side: Side; slot: number; star: number; item: Item }
export type State = {
  mode: Mode; day: number; player: Tower; opponent: Tower; spot: Spot; fight: string | null
  result: Result | null; running: boolean; error: string
}

export const sides = ['player', 'opponent'] as const
export const sideName = (side: Side, mode: Mode) => side === 'player' ? 'Your tower' : mode === 'oak' ? 'The Oak' : 'Rival tower'
export const runs = 40
/** Encounters appear on these days. M is Miriel, who comes after the first death. */
export const meetDays = ['3', '4', '6', '8', '9', '11', '18', 'M']
const oakHp = 10_000_000

const empty = (hp = 500): Tower => ({ hp, level: 1, shock: 20, perk: null, meets: {}, items: Array(6).fill(null), kinds: Array(6).fill('normal') })
function fromFight(id: string, side: Side): Tower {
  const source = fights.find(fight => fight.id === id)!.fixture[side]
  const tower = empty(source.start_hp)
  for (const { slot_index, item: placed } of source.slots) {
    if (!placed) continue
    const star = Math.max(0, placed.tier - 1)
    const catalog = item(placed.slug).star_stats[star]
    const stats: Record<string, number> = {}
    const recorded = { cooldown: placed.cooldown, damage: placed.damage, crit: placed.crit_percent, ...placed.debuffs }
    for (const [key, value] of Object.entries(recorded)) if (value !== undefined && Math.abs(value - (catalog[key] ?? 0)) > 1e-6) stats[key] = Math.round(value * 1000) / 1000
    tower.items[slot_index] = { id: placed.slug, star, stats }
  }
  return tower
}

const initial = (): State => ({
  mode: 'duel', day: 10, player: fromFight('26', 'player'), opponent: fromFight('26', 'opponent'), spot: { side: 'player', slot: 0 }, fight: '26',
  result: null, running: false, error: '',
})
const storeKey = 'oakhall-combat'
let state: State = load()
const listeners = new Set<() => void>()

function load(): State {
  if (typeof location === 'undefined') return initial()
  try {
    const shared = new URLSearchParams(location.search).get('build')
    const saved = shared ? JSON.parse(atob(shared.replaceAll('-', '+').replaceAll('_', '/'))) : JSON.parse(localStorage.getItem(storeKey) ?? 'null')
    if (valid(saved)) return { ...initial(), mode: saved.mode, day: saved.day, player: saved.player, opponent: saved.opponent, fight: saved.fight }
  } catch { /* A damaged link or an old save falls back to the default towers. */ }
  return initial()
}
/** Links come from other people, so check everything the interface and the simulator rely on. */
function valid(saved: any): saved is State {
  const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
  const tower = (value: any) => value && finite(value.hp) && value.hp > 0 && finite(value.level) && finite(value.shock) && value.items?.length === 6 && value.kinds?.length === 6
    && value.meets && typeof value.meets === 'object' && value.kinds.every((kind: string) => kind === 'normal' || slotTypes.some(slot => slot.id === kind))
    && value.items.every((placed: any) => placed === null || items.some(entry => entry.id === placed.id) && [0, 1, 2, 3].includes(placed.star) && placed.stats && Object.values(placed.stats).every(finite))
  return saved && ['duel', 'oak'].includes(saved.mode) && finite(saved.day) && (saved.fight === null || fights.some(fight => fight.id === saved.fight)) && tower(saved.player) && tower(saved.opponent)
}
const saved = () => { const { mode, day, player, opponent, fight } = state; return JSON.stringify({ mode, day, player, opponent, fight }) }
function set(change: Partial<State>) {
  state = { ...state, ...change }
  try { localStorage.setItem(storeKey, saved()) } catch { /* Private windows can refuse storage. */ }
  listeners.forEach(listener => listener())
}
export const useCombat = () => useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener) }, () => state, () => state)
export const shareLink = () => `${location.origin}/sim/combat/?build=${btoa(saved()).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`

const tower = (side: Side, change: (tower: Tower) => Partial<Tower>) => set({ [side]: { ...state[side], ...change(state[side]) }, fight: null })
const swap = <T,>(list: T[], index: number, value: T) => list.map((entry, n) => n === index ? value : entry)

export const actions = {
  select: (spot: Spot) => set({ spot }),
  mode: (mode: Mode) => set({ mode, spot: { side: 'player', slot: state.spot.slot } }),
  day: (day: number) => set({ day, fight: null }),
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
  load: (id: string) => set({ mode: 'duel', player: fromFight(id, 'player'), opponent: fromFight(id, 'opponent'), fight: id, result: null }),
  /** Every click uses new seeds, so repeated runs show how much luck decides. */
  run: () => actions.runFrom(state.result?.key === keyOf(state) ? state.result.batch.start + runs : 0),
  /** Runs the fights with this seed and the ones after it. */
  async runFrom(start: number) {
    if (state.running) return
    const now = state
    const key = keyOf(now)
    set({ running: true, error: '' })
    try {
      const json = fixture(now)
      const many = await batch(json, start, runs)
      const index = middle(many, now.mode)
      const one = await trace(json, start + index)
      set({ running: false, result: { key, mode: now.mode, trace: one, batch: many, shown: many.samples[index], team: team(now), startHp: [now.player.hp, now.mode === 'oak' ? oakHp : now.opponent.hp] } })
    } catch (error) {
      set({ running: false, error: 'The simulator stopped: ' + String((error as Error).message ?? error) })
    }
  },
}

export const keyOf = ({ mode, day, player, opponent }: State) => JSON.stringify([mode, day, player, mode === 'duel' && opponent])
const oak: Tower = { ...empty(oakHp), items: Array.from({ length: 6 }, () => ({ id: 'log', star: 0, stats: {} })) }
export const rival = (now: State) => now.mode === 'oak' ? oak : now.opponent

function fixture(now: State) {
  const side = ({ hp, level, shock, perk, items, kinds }: Tower) => ({
    start_hp: hp, end_hp: 0, level, shock_damage: shock, perks: perk ? [perk] : [],
    slots: items.map((placed, n) => {
      const { cooldown, damage, crit, ...rest } = placed?.stats ?? {}
      return { slot_index: n, slot_kind: kinds[n], item: placed && { slug: placed.id, tier: placed.star + 1, cooldown, damage, crit_percent: crit, debuffs: rest } }
    }),
  })
  // Recorded fights ran at double speed. Some quirks only show at that speed.
  return JSON.stringify({ schema_version: 1, meta: { game_version: version.slice(1), speedup: 2, day: now.day, source: 'manual' }, player: side(now.player), opponent: side(rival(now)) })
}
/** Items in the order the simulator numbers them, starting at 1. */
export function team(now: State): Member[] {
  let id = 0
  return sides.flatMap(side => (side === 'player' ? now.player : rival(now)).items.flatMap((placed, slot) => placed ? [{ id: ++id, side, slot, star: placed.star, item: item(placed.id) }] : []))
}

/** The fight to show: the one with the median HP lead, or the median length against the Oak. Sample n used seed start + n. */
export function middle({ samples }: Pick<Batch, 'samples'>, mode: Mode) {
  const rank = samples.map(([player, opponent, seconds], index) => ({ index, value: mode === 'oak' ? seconds : Math.max(0, player) - Math.max(0, opponent) })).sort((a, b) => a.value - b.value)
  return rank[rank.length >> 1].index
}
/** What the player reads after a run. */
export function summary({ mode, batch, shown, trace, team, startHp }: Result) {
  const opponentStart = startHp[1]
  const seconds = batch.seconds.mean
  const rows = team.map(member => {
    const damage = trace.damage[member.side].find(entry => entry.id === member.id)
    return { ...member, damage: damage?.total ?? 0, direct: damage?.direct ?? 0, triggers: trace.events.filter(event => event.kind === 'trigger' && event.source === member.id).length }
  })
  const dealt = opponentStart - batch.opponentHp.mean
  const wins = Math.round(batch.playerWinRate * batch.fights)
  const [left, rivalLeft, length] = shown.map(value => Math.max(0, value))
  const headline = mode === 'oak' ? `${number(opponentStart - rivalLeft)} damage` : left > rivalLeft ? 'You win' : left < rivalLeft ? 'You lose' : 'Draw'
  // Says how typical the fight on show is.
  const note = mode === 'oak' ? `Simulated: you last ${number(length, 1)} s at ${number((opponentStart - rivalLeft) / Math.max(length, .1))} damage per second.`
    : `One simulated fight, ${number(length, 1)} s long. You win ${wins} of ${batch.fights}.`
  return { rows, seconds, dealt, dps: dealt / Math.max(seconds, .1), headline, note, best: Math.max(...rows.map(row => row.damage), 1) }
}
export const recorded = (id: string | null) => fights.find(fight => fight.id === id)?.fixture
export const slotName = (id: string) => slotTypes.find(slot => slot.id === id)?.display_name ?? 'Plain slot'
