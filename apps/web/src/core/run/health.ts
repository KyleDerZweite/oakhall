import { fights } from '../data'

/** Rounds halves to the even neighbor, like the game. */
const round = (value: number) => { const low = Math.floor(value); const rest = value - low; return rest > .5 || rest === .5 && low % 2 ? low + 1 : low }
export type Bonus = { id: string; name: string; level: number; add: (hp: number) => number }
export type HealthRow = { level: number; gain: number; bonus: number; from: Bonus[]; hp: number; xp: number; income: number; text: string }
export const healthSteps = { limit: 20000, first: 2000, less: 75, least: 1200 }
export const bonuses = [
  { id: 'priest', name: 'Priest', day: 3, level: 3, options: [{ name: 'Healing Touch', note: '+85%', add: (hp: number) => round(hp * .85) }, { name: 'Blessing', note: '+300', add: () => 300 }] },
  { id: 'cleric', name: 'Cleric', day: 8, level: 5, options: [{ name: 'Lifesurge', note: '+2,000', add: () => 2000 }, { name: 'Vitality', note: '+2,500', add: () => 2500 }] },
  { id: 'bishop', name: 'Bishop', day: 11, level: 6, options: [{ name: 'Exaltation', note: '+7,000', add: () => 7000 }, { name: 'Benediction', note: '+6,500', add: () => 6500 }] },
] as const
/** Max HP at every level. Bonuses count from the level they are taken at, before the next level-up. */
export function health(start: number, own: Bonus[], levels = 15): HealthRow[] {
  const { limit, first, less, least } = healthSteps
  const rows: HealthRow[] = []
  let [hp, late] = [start, 0]
  for (let level = 1; level <= levels; level++) {
    let [gain, text] = [0, `Max HP at the start of a run.`]
    if (level > 1) {
      const part = Math.min(1, (level - 1) / 7)
      const [rate, fall] = [.2 + .72 * part, 4 - 1.7 * part]
      const base = round(20 + hp * rate * (limit / (limit + hp)) ** fall)
      const room = limit - hp
      text = `20 + ${hp} * ${rate.toFixed(3)} * (${limit} / ${limit + hp}) ^ ${fall.toFixed(3)} = ${base}`
      if (room <= 0) { const most = Math.max(least, first - less * late++); gain = Math.min(base, most); if (gain < base) text += `, at most ${most} above ${limit} HP` }
      else if (base > room) { gain = room + round((base - room) / 2); text += `, but only half counts above ${limit} HP: ${gain}` }
      else gain = base
    }
    hp += gain
    const taken = own.filter(each => each.level === level)
    const before = hp
    for (const each of taken) hp += each.add(hp)
    rows.push({ level, gain, bonus: hp - before, from: taken, hp, xp: 2 * (level - 1) ** 2 + 50 * (level - 1), income: 5 * level + 40, text })
  }
  return rows
}
/** Compares the formula with the HP at the start of the recorded fights. Only low values, where few results are possible. */
export const healthCheck = (() => {
  const below = 5000
  const possible = new Set<number>()
  for (const start of [500, 400]) for (const add of [null, ...bonuses[0].options.map(option => option.add)]) for (const level of [1, 2, 3, 4])
    for (const { hp, bonus } of health(start, add ? [{ id: 'priest', name: 'Priest', level, add }] : [], 8)) { possible.add(hp); if (bonus) possible.add(hp - bonus) }
  const recorded = [...new Set(fights.flatMap(({ fixture }) => [fixture.player.start_hp, fixture.opponent.start_hp]))].filter(hp => hp < below).sort((a, b) => a - b)
  return { below, possible: [...possible].filter(hp => hp < below).length, recorded, missed: recorded.filter(hp => !possible.has(hp)) }
})()
