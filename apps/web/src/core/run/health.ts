import type { Api, HpReward } from '@oakhall/simulator'
import { fights } from '../data'

const percent = (level: number): HpReward => ({ type: 'percent', level, percent: 85 })
const add = (amount: number) => (level: number): HpReward => ({ type: 'add', level, amount })
export type Bonus = { id: string; name: string; reward: HpReward }
export const bonuses = [
  { id: 'priest', name: 'Priest', day: 3, level: 3, options: [{ name: 'Healing Touch', note: '+85%', at: percent }, { name: 'Blessing', note: '+300', at: add(300) }] },
  { id: 'cleric', name: 'Cleric', day: 8, level: 5, options: [{ name: 'Lifesurge', note: '+2,000', at: add(2000) }, { name: 'Vitality', note: '+2,500', at: add(2500) }] },
  { id: 'bishop', name: 'Bishop', day: 11, level: 6, options: [{ name: 'Exaltation', note: '+7,000', at: add(7000) }, { name: 'Benediction', note: '+6,500', at: add(6500) }] },
] as const

type Table = (request: Api['health.table'][0]) => Promise<Api['health.table'][1]>
export type HealthCheck = { below: number; possible: number; recorded: number[]; missed: number[] }
/** Compares the levels with the HP at the start of the recorded fights. Only low values, where few results are possible. */
export async function healthCheck(table: Table): Promise<HealthCheck> {
  const below = 5000
  const rewards = [[], ...bonuses[0].options.flatMap(({ at }) => [1, 2, 3, 4].map(level => [at(level)]))]
  const tables = await Promise.all([500, 400].flatMap(start_max_hp => rewards.map(rewards => table({ start_max_hp, to_level: 8, rewards }))))
  // A recording can be from before or after the reward of its level.
  const possible = new Set(tables.flatMap(({ levels }) => levels.flatMap(({ max_hp, reward_gain }) => [max_hp, max_hp - reward_gain])))
  const recorded = [...new Set(fights.flatMap(({ fixture }) => [fixture.player.start_hp, fixture.opponent.start_hp]))].filter(hp => hp < below).sort((a, b) => a - b)
  return { below, possible: [...possible].filter(hp => hp < below).length, recorded, missed: recorded.filter(hp => !possible.has(hp)) }
}
