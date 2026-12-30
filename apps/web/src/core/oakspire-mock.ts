import { items, packs, shopRarities, version } from './data'
import { maxTrophies, recentRuns, startRank, type DayStats, type EndBuild, type ModeTotals, type Outcome, type PlayerStats, type RunMode, type Share } from './oakspire'

/* Invented runs that show what the Oakspire pages will look like. The rules are rough and not those of the game. */

const lives = 5
type Run = { end: EndBuild; first: string[]; days: Omit<DayStats, 'runs' | 'endedWon' | 'endedLost'>[] }

/** The same seed always gives the same numbers (mulberry32). */
function dice(seed: number) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32
  }
}

type Who = Pick<EndBuild, 'id' | 'game' | 'version' | 'mode' | 'ended'>
/** A few invented favorites, so that some items have many runs and most have few. */
const liking = (id: string) => { const n = [...id].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0) | 0, 7) >>> 0; return n % 9 ? 1 : 12 }
function play(who: Who, luck: number, roll: () => number): Run {
  const whole = (from: number, to: number) => from + Math.floor(roll() * (to - from + 1))
  const some = <T,>(list: T[], count: number, weight: (value: T) => number = () => 1) => list.map(value => ({ value, at: -Math.log(1 - roll()) / weight(value) })).sort((a, b) => a.at - b.at).slice(0, count).map(({ value }) => value)
  const own = some(packs.filter(({ id }) => id !== 'neutral'), 8)
  const shop = items.filter(({ availability, rarity, id }) => availability === 'shop_pool' && shopRarities.includes(rarity) && own.some(pack => pack.items.includes(id)))
  const first = some(shop.filter(({ rarity }) => rarity === 'Common'), whole(1, 2), ({ id }) => liking(id)).map(({ id }) => id)
  const days: Run['days'] = []
  // The first item helps or hurts a little.
  luck += first[0].length % 5 * .03 - .06
  let trophies = 0, lost = 0
  while (trophies < maxTrophies && lost < lives) {
    const day = days.length + 1, won = roll() < luck
    if (won) trophies++; else lost++
    days.push({ day, won: +won, level: Math.min(12, 1 + Math.floor(day * .8)), hp: Math.round(500 * 1.27 ** (day - 1) * (.9 + roll() * .2)), spent: 40 + day * 9 + whole(0, 20), rerolls: day < 4 ? 0 : whole(0, 8), bought: day === 1 ? first.length : whole(0, 3) })
  }
  const { day, level, hp } = days.at(-1)!
  const tower = [...first.slice(0, 1), ...some(shop.filter(({ id }) => id !== first[0]), 5, ({ id }) => liking(id)).map(({ id }) => id)]
  return { first, days, end: { ...who, source: 'live', trophies, day, level, hp, packs: own.map(({ id }) => id), items: tower.map(id => ({ id, star: roll() < .3 ? 1 : 0, stats: {} })) } }
}

const mean = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
const won = ({ end }: Run) => end.trophies === maxTrophies
const outcome = (runs: Run[]): Outcome => ({ runs: runs.length, wins: runs.filter(won).length, trophies: mean(runs.map(({ end }) => end.trophies)), squares: mean(runs.map(({ end }) => end.trophies ** 2)) })
const totals = (runs: Run[]): ModeTotals => ({ ...outcome(runs), finalDay: mean(runs.map(({ end }) => end.day)) })
function shares(runs: Run[], of: (run: Run) => string[]): Share[] {
  const all = new Map<string, Run[]>()
  for (const run of runs) for (const id of new Set(of(run))) all.set(id, [...all.get(id) ?? [], run])
  return [...all].map(([id, own]) => ({ id, ...outcome(own) })).sort((a, b) => b.runs - a.runs || b.wins - a.wins)
}

/** Answers like the server will. */
export function mockStats(): PlayerStats {
  const roll = dice(1), runs: Run[] = [], progress: PlayerStats['progress'] = []
  let rating = 0
  // Four weeks in which the player gets a little better every day.
  for (let n = 0; n < 28; n++) {
    const date = Date.UTC(2026, 0, 1 + n)
    for (const mode of ['casual', 'ranked'] as const) {
      const own = Array.from({ length: mode === 'casual' ? 20 : 1 }, (_, k) => play({ id: `mock-${mode}-${n}-${k}`, game: version, version: `mock ${n + 1}`, mode, ended: date + (mode === 'casual' ? 2 + k : 23) * 3600_000 }, (mode === 'casual' ? .6 : .56) + n * .006, roll))
      if (mode === 'ranked') rating += Math.round((own[0].end.trophies - 5) * 8)
      runs.push(...own)
      progress.push({ ...totals(own), date, mode, rating: mode === 'ranked' ? rating : null })
    }
  }
  // The fake rating ends at the real one, so that the profile is right with mock data too.
  for (const day of progress) if (day.rating !== null) day.rating += startRank.rating - rating
  runs.sort((a, b) => b.end.ended - a.end.ended)
  const casual = runs.filter(({ end }) => end.mode === 'casual'), ranked = runs.filter(({ end }) => end.mode === 'ranked')
  return {
    source: 'live', updated: runs[0].end.ended, game: version, rank: startRank,
    totals: { casual: totals(casual), ranked: totals(ranked) }, recent: totals(casual.slice(0, recentRuns)),
    trophies: Array.from({ length: maxTrophies + 1 }, (_, n) => runs.filter(({ end }) => end.trophies === n).length),
    firstDay: shares(runs, run => run.first), finalItems: shares(runs, ({ end }) => end.items.flatMap(placed => placed?.id ?? [])), packs: shares(runs, ({ end }) => end.packs),
    days: Array.from({ length: Math.max(...runs.map(({ days }) => days.length)) }, (_, n) => {
      const own = runs.flatMap(({ days }) => days[n] ?? []), of = (key: keyof typeof own[number]) => mean(own.map(day => day[key])), ended = runs.filter(({ end }) => end.day === n + 1)
      return { day: n + 1, runs: own.length, won: own.filter(({ won }) => won).length, endedWon: ended.filter(won).length, endedLost: ended.filter(run => !won(run)).length, level: of('level'), hp: of('hp'), spent: of('spent'), rerolls: of('rerolls'), bought: of('bought') }
    }),
    progress, runs: runs.map(({ end }) => end),
  }
}
