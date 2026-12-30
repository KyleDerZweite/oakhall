/** Translates between the towers of the site and those of the simulator. */
import { call, type ApiTower, type FightSetup, type LayoutScore, type OakScore, type Side, type Winner } from '@oakhall/simulator'
import { encounters, item } from './data'
import type { Placed, State, Tower } from './combat'

const encounterOptions = encounters.flatMap(({ id, first_day, options }) => options.map(({ locale_key }, option) => ({ key: locale_key, id, option, day: first_day })))
/** Encounters appear on these days. M is Miriel, who comes after the first death. */
export const meetDays = ['3', '4', '6', '8', '9', '11', '18', 'M']
/** Number stats a fight reads. The site calls the price `cost`, like the catalog. */
const statNames = ['cooldown', 'base_cooldown', 'damage', 'crit', 'shield', 'heal', 'bleed', 'burn', 'poison', 'shock', 'multicast', 'lifesteal', 'charges', 'max_charges', 'price', 'stacks', 'projectile_speed', 'projectile_scale', 'activation_priority']

export const emptyTower = (hp = 500): Tower => ({ hp, level: 1, shock: 20, perks: [], meets: {}, items: Array(6).fill(null), kinds: Array(6).fill('normal') })

/** Items get their IDs in slot order. IDs that go on in the second tower keep every item of a fight apart. */
export function toApi({ hp, shield, level, shock, perks, meets, items, kinds }: Tower, firstId = 1): ApiTower {
  let id = firstId
  const met = Object.entries(meets).flatMap(([day, { id, option }]) => {
    const found = encounterOptions.find(each => each.id === id && each.option === option)
    return found ? [{ id: found.key, ...(day !== 'M' && { day: +day }) }] : []
  })
  return {
    max_hp: hp, start_shield: shield ?? 0, level, shock_damage: shock, perks, encounters: met,
    slots: items.map((placed, n) => {
      if (!placed) return { kind: kinds[n] }
      const { cost, ...own } = placed.stats
      const stats = Object.fromEntries(Object.entries({ price: cost ?? item(placed.id).star_stats[placed.star].cost, ...own }).filter(([key, value]) => value !== undefined && statNames.includes(key))) as Record<string, number>
      return { kind: kinds[n], item: { id: id++, item: placed.id, star: placed.star, rotation: placed.rotation, types: placed.types, stats } }
    }),
  }
}
/** Stats that differ from the catalog. */
function changed(id: string, star: number, recorded: Record<string, unknown>) {
  const known = item(id).star_stats[star]
  const stats: Record<string, number> = {}
  for (const [key, value] of Object.entries(recorded)) if (typeof value === 'number' && Math.abs(value - (known[key] ?? 0)) > 1e-6) stats[key] = Math.round(value * 1000) / 1000
  return stats
}
/** A tower from a build code. Such a code never contains the day of the run. */
export function fromApi({ max_hp, start_shield, level, shock_damage, perks = [], encounters: met = [], slots = [] }: ApiTower): Tower {
  const tower = emptyTower(max_hp)
  for (const { id, day } of met) {
    const found = encounterOptions.find(each => each.key === id)
    if (found) tower.meets[day && meetDays.includes(String(day)) ? day : found.day ?? 'M'] = { id: found.id, option: found.option }
  }
  return {
    ...tower, level: level ?? 1, shock: shock_damage ?? 20, perks, ...(start_shield && { shield: start_shield }),
    kinds: tower.kinds.map((kind, n) => slots[n]?.kind ?? kind),
    items: tower.items.map((_, n): Placed | null => {
      const placed = slots[n]?.item
      if (!placed) return null
      const { price, base_cooldown, ...stats } = placed.stats ?? {}
      return {
        id: placed.item, star: placed.star, ...(placed.rotation && { rotation: placed.rotation }), ...(placed.types?.length && { types: placed.types }),
        stats: changed(placed.item, placed.star, { ...stats, cost: price, ...(base_cooldown !== stats.cooldown && { base_cooldown }) }),
      }
    }),
  }
}
const count = (tower: Tower) => tower.items.filter(Boolean).length
export const setupOf = ({ mode, day, speed, player, opponent, packs }: Pick<State, 'mode' | 'day' | 'speed' | 'packs' | 'player' | 'opponent'>): FightSetup => ({
  day, speed, packs, player: toApi(player), opponent: mode === 'oak' ? { type: 'oak' } : { type: 'tower', tower: toApi(opponent, count(player) + 1) },
})
/* Results */
export type Estimate = { mean: number; stdDev: number }
export type Batch = {
  start: number; fights: number; wins: number; losses: number
  /** Player HP, opponent HP and seconds for each fight. A fallen tower has 0 HP. The HP of the Oak are the damage it took, as a negative number. */
  samples: [number, number, number][]
  playerHp: Estimate; opponentHp: Estimate; seconds: Estimate
}
export type Trace = {
  seed: number; ticks: number; /** The game gives you the win if both towers fall at once. */ winner: Winner
  /** Tick, then the HP of the player and the opponent. */
  vitals: [number, [number, number]][]
  triggers: { tick: number; side: Side; id: number }[]
  damage: Record<Side, { id: number; direct: number; total: number }[]>
  gains: Record<Side, { maxHp: number; shockDamage: number; items: { id: number; stats: Record<string, number> }[] }>
}
function estimate(values: number[]): Estimate {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return { mean, stdDev: Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, values.length - 1)) }
}
/** All fights use samples of this seed. The number that the site shows as a seed is the index of the sample. */
const seed = 0
const batches = new Map<string, Promise<Batch>>()
/** Runs fights in a row. The same fights only run once per visit. */
export function runBatch(setup: FightSetup, start: number, fights: number): Promise<Batch> {
  const key = JSON.stringify([setup, start, fights])
  const known = batches.get(key)
  if (known) return known
  const oak = setup.opponent.type === 'oak'
  const result = call('fight.batch', { setup, block: { seed, offset: start, count: fights } }).then(({ wins, losses, samples: list }): Batch => {
    const samples = list.map(({ ticks, player, opponent }): Batch['samples'][number] => [Math.max(0, player.hp), oak ? opponent.hp : Math.max(0, opponent.hp), ticks / 60])
    const of = (n: number) => estimate(samples.map(sample => sample[n]))
    return { start, fights, wins, losses, samples, playerHp: of(0), opponentHp: of(1), seconds: of(2) }
  })
  batches.set(key, result)
  result.catch(() => batches.delete(key))
  return result
}
export async function runTrace(setup: FightSetup, index: number): Promise<Trace> {
  const fight = await call('fight.run', { setup, random: { from: 'seed', seed, index } })
  const both = <T,>(read: (side: Side) => T): Record<Side, T> => ({ player: read('player'), opponent: read('opponent') })
  return {
    seed: index, ticks: fight.ticks, winner: fight.winner, vitals: fight.vitals.map(({ tick, player, opponent }) => [tick, [player.hp, opponent.hp]]),
    triggers: fight.events.flatMap(({ type, tick, side, item }) => type === 'triggered' ? [{ tick, side: side!, id: item! }] : []),
    damage: both(side => fight[side].items.map(({ id, damage }) => ({ id, direct: damage.direct, total: Object.values(damage).reduce((sum, value) => sum + value, 0) }))),
    gains: both(side => ({
      maxHp: fight[side].max_hp_gain, shockDamage: fight[side].shock_damage_gain,
      items: fight[side].items.map(({ id, gains }) => ({ id, stats: Object.fromEntries(Object.entries(gains).filter(([, value]) => value)) })),
    })),
  }
}

/** Few enough orders for a steady progress display. */
const layoutsPerBlock = 24
export type Progress = { done: number; total: number; finishing: boolean }

/** Stop between worker calls, including the longer simulations of the finalists. */
export async function placeItems(fight: FightSetup, report: (progress: Progress) => boolean) {
  const { day, speed, player: tower, opponent, packs } = fight
  const setup = { day, speed, tower, packs, rival: opponent.type === 'tower' ? opponent.tower : undefined }
  const candidates: LayoutScore[] = []
  let done = 0
  while (true) {
    const block = await call('placement.score', { setup, block: { offset: done, count: layoutsPerBlock } })
    candidates.push(...block.candidates)
    done += block.scored
    if (!report({ done, total: block.layouts, finishing: false })) return null
    if (done >= block.layouts) break
  }

  let winner: LayoutScore | undefined
  let offset = 0
  while (true) {
    const { finalists, compared } = await call('placement.compare', { setup, candidates, block: { offset, count: 1 } })
    for (const entry of compared) if (!winner || entry.score > winner.score) winner = entry
    offset += compared.length
    if (!report({ done: offset, total: finalists, finishing: true })) return null
    if (offset >= finalists) break
  }
  // Ask for the full metrics and slots of just the winner and the current layout.
  return call('placement.finish', { setup, candidates: winner ? [winner] : [] })
}

/** Milliseconds per block. Short enough for a steady progress display and a quick stop. */
const blockTime = 250
/** Ties go to the other goal, then to the layout that comes first. */
function bestFor(goal: 'opening_damage' | 'total_damage', scores: OakScore[]) {
  const other = goal === 'opening_damage' ? 'total_damage' : 'opening_damage'
  return [...scores].sort((a, b) => b[goal] - a[goal] || b[other] - a[other] || a.layout - b.layout)[0]
}

/** Finds the orders with the most damage to the Oak in the first 30 s and in total. Tests replace `ask`. */
export async function placeAgainstOak(setup: FightSetup, report: (progress: Progress) => boolean, ask: typeof call = call) {
  const candidates: OakScore[] = []
  let done = 0
  let count = layoutsPerBlock
  while (true) {
    const start = performance.now()
    const block = await ask('placement.oak_score', { setup, block: { offset: done, count } })
    candidates.push(...block.candidates)
    done += block.scored
    if (!report({ done, total: block.layouts, finishing: false })) return null
    if (done >= block.layouts) break
    // Every call lists all layouts again, so make blocks as large as the time allows. Their size does not change the result.
    count = Math.max(1, Math.min(count * 2, Math.round(count * blockTime / (performance.now() - start))))
  }

  const scores: OakScore[] = []
  let offset = 0
  while (true) {
    const { finalists, compared } = await ask('placement.oak_compare', { setup, candidates, block: { offset, count: 1 } })
    scores.push(...compared)
    offset += compared.length
    if (!report({ done: offset, total: finalists, finishing: true })) return null
    if (offset >= finalists) break
  }
  // The simulator always adds the current layout. One order can win both goals.
  const rest = scores.filter(({ layout }) => layout)
  const winners = rest.length ? [...new Set([bestFor('opening_damage', rest), bestFor('total_damage', rest)])] : []
  return ask('placement.oak_finish', { setup, candidates: winners })
}
