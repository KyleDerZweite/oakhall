import type { Api, HpReward } from './client'

const percent = (level: number): HpReward => ({ type: 'percent', level, percent: 85 })
const add = (amount: number) => (level: number): HpReward => ({ type: 'add', level, amount })
export type Bonus = { id: string; name: string; reward: HpReward }
export const bonuses = [
  { id: 'priest', name: 'Priest', day: 3, level: 3, options: [{ name: 'Healing Touch', note: '+85%', at: percent }, { name: 'Blessing', note: '+300', at: add(300) }] },
  { id: 'cleric', name: 'Cleric', day: 8, level: 5, options: [{ name: 'Lifesurge', note: '+2,000', at: add(2000) }, { name: 'Vitality', note: '+2,500', at: add(2500) }] },
  { id: 'bishop', name: 'Bishop', day: 11, level: 6, options: [{ name: 'Exaltation', note: '+7,000', at: add(7000) }, { name: 'Benediction', note: '+6,500', at: add(6500) }] },
] as const

type Table = (request: Api['health.table'][0]) => Promise<Api['health.table'][1]>
/**
 * Compares the levels with the HP at the start of the recorded fights. Only low values, where few results are possible.
 * Counts every recorded tower, so that a rare value does not weigh as much as a common one.
 */
export async function healthCheck(table: Table, starts: number[]) {
  const below = 5000
  const rewards = [[], ...bonuses[0].options.flatMap(({ at }) => [1, 2, 3, 4].map(level => [at(level)]))]
  const tables = await Promise.all([500, 400].flatMap(start_max_hp => rewards.map(rewards => table({ start_max_hp, to_level: 8, rewards }))))
  // A recording can be from before or after the reward of its level.
  const possible = new Set(tables.flatMap(({ levels }) => levels.flatMap(({ max_hp, reward_gain }) => [max_hp, max_hp - reward_gain])))
  const recorded = starts.filter(hp => hp < below)
  return { below, count: recorded.length, matched: recorded.filter(hp => possible.has(hp)).length }
}

/** The numbers in the level-up formula of oakentower-rs, for the text on the Health page. A test compares them with `health.table`. */
export const softCap = 20000
export const lastChange = 8
export const past = { limit: 2000, less: 75, least: 1200 }
/** How strong a level-up is. Both numbers stay the same from level 8 on. */
export function strength(level: number) {
  const progress = Math.min(1, (level - 1) / (lastChange - 1))
  return { share: .2 + .72 * progress, falloff: 4 - 1.7 * progress }
}
const round = (value: number) => { const low = Math.floor(value); return value - low === .5 ? low + low % 2 : Math.round(value) }
export type Stage = 'below' | 'crossing' | 'past'
/** One level-up from `hp`. `count` is how many level-ups in a row already started at 20,000 HP or more. */
export function levelUp(hp: number, level: number, count: number) {
  const { share, falloff } = strength(level)
  const full = round(20 + hp * share * (softCap / (softCap + hp)) ** falloff)
  if (hp >= softCap) return { stage: 'past' as Stage, full, limit: Math.max(past.least, past.limit - past.less * count), gain: Math.min(full, Math.max(past.least, past.limit - past.less * count)) }
  const room = softCap - hp
  return full > room ? { stage: 'crossing' as Stage, full, gain: room + round((full - room) / 2) } : { stage: 'below' as Stage, full, gain: full }
}
