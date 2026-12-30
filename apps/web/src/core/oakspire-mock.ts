import { items, packs, shopRarities } from './data'
import { maxTrophies, recentRuns, type DayStats, type EndBuild, type ModeTotals, type Outcome, type PlayerStats, type RunMode, type Scope, type Share } from './oakspire'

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

let made: { runs: Run[]; progress: PlayerStats['progress']; rating: number } | undefined
function make() {
  const roll = dice(1), runs: Run[] = [], progress: PlayerStats['progress'] = []
  let rating = 2000
  // Four weeks with a better version each week and a new game version after two.
  for (let n = 0; n < 28; n++) {
    const date = Date.UTC(2026, 0, 1 + n), week = Math.floor(n / 7), version = `mock ${week + 1}`, game = `Mock patch ${n < 14 ? 1 : 2}`
    for (const mode of ['casual', 'ranked'] as const) {
      const own = Array.from({ length: mode === 'casual' ? 20 : 1 }, (_, k) => play({ id: `mock-${mode}-${n}-${k}`, game, version, mode, ended: date + (mode === 'casual' ? 2 + k : 23) * 3600_000 }, (mode === 'casual' ? .64 : .58) + week * .03, roll))
      if (mode === 'ranked') rating += Math.round((own[0].end.trophies - 5) * 8)
      runs.push(...own)
      progress.push({ ...totals(own), date, mode, game, version, rating: mode === 'ranked' ? rating : null })
    }
  }
  return { runs: runs.sort((a, b) => b.end.ended - a.end.ended), progress, rating }
}

/** Answers like the server will. The newest game version is the first one in `games`. */
export function mockStats({ game, version }: Scope): PlayerStats {
  const { runs: every, progress, rating } = made ??= make()
  const played = every.filter(({ end }) => !game || end.game === game), runs = played.filter(({ end }) => !version || end.version === version)
  const casual = runs.filter(({ end }) => end.mode === 'casual'), ranked = runs.filter(({ end }) => end.mode === 'ranked')
  return {
    source: 'live', updated: every[0].end.ended, games: [...new Set(every.map(({ end }) => end.game))], versions: [...new Set(played.map(({ end }) => end.version))],
    rank: { name: 'Gold', rating }, progress, runs: every.map(({ end }) => end),
    totals: { casual: totals(casual), ranked: totals(ranked) }, recent: totals(casual.slice(0, recentRuns)),
    trophies: Array.from({ length: maxTrophies + 1 }, (_, n) => runs.filter(({ end }) => end.trophies === n).length),
    firstDay: shares(runs, run => run.first), finalItems: shares(runs, ({ end }) => end.items.flatMap(placed => placed?.id ?? [])), packs: shares(runs, ({ end }) => end.packs),
    days: Array.from({ length: Math.max(0, ...runs.map(({ days }) => days.length)) }, (_, n) => {
      const own = runs.flatMap(({ days }) => days[n] ?? []), of = (key: keyof typeof own[number]) => mean(own.map(day => day[key])), ended = runs.filter(({ end }) => end.day === n + 1)
      return { day: n + 1, runs: own.length, won: own.filter(({ won }) => won).length, endedWon: ended.filter(won).length, endedLost: ended.filter(run => !won(run)).length, level: of('level'), hp: of('hp'), spent: of('spent'), rerolls: of('rerolls'), bought: of('bought') }
    }),
  }
}
