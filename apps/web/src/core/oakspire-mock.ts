import { items, packs, shopRarities } from './data'
import { maxTrophies, type DayStats, type EndBuild, type RunMode, type ModeTotals, type PlayerStats, type Share } from './oakspire'

/* Invented runs that show what the Oakspire pages will look like. The rules are rough and not those of the game. */

const lives = 5
type Run = { end: EndBuild; first: string[]; days: Omit<DayStats, 'runs'>[] }

/** The same seed always gives the same numbers (mulberry32). */
function dice(seed: number) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32
  }
}

function play(id: string, mode: RunMode, ended: number, luck: number, roll: () => number): Run {
  const whole = (from: number, to: number) => from + Math.floor(roll() * (to - from + 1))
  const some = <T,>(list: T[], count: number) => list.map(value => ({ value, at: roll() })).sort((a, b) => a.at - b.at).slice(0, count).map(({ value }) => value)
  const own = some(packs.filter(({ id }) => id !== 'neutral'), 8)
  const shop = items.filter(({ availability, rarity, id }) => availability === 'shop_pool' && shopRarities.includes(rarity) && own.some(pack => pack.items.includes(id)))
  const first = some(shop.filter(({ rarity }) => rarity === 'Common'), whole(1, 2)).map(({ id }) => id)
  const days: Run['days'] = []
  let trophies = 0, lost = 0
  while (trophies < maxTrophies && lost < lives) {
    const day = days.length + 1, won = roll() < luck
    if (won) trophies++; else lost++
    days.push({ day, won: +won, level: Math.min(12, 1 + Math.floor(day * .8)), hp: Math.round(500 * 1.27 ** (day - 1) * (.9 + roll() * .2)), spent: 40 + day * 9 + whole(0, 20), rerolls: day < 4 ? 0 : whole(0, 8), bought: day === 1 ? first.length : whole(0, 3) })
  }
  const { day, level, hp } = days.at(-1)!
  const tower = [...first.slice(0, 1), ...some(shop.filter(({ id }) => id !== first[0]), 5).map(({ id }) => id)]
  return { first, days, end: { id, mode, ended, trophies, day, level, hp, packs: own.map(({ id }) => id), items: tower.map(id => ({ id, star: roll() < .3 ? 1 : 0, stats: {} })) } }
}

function shares(runs: Run[], of: (run: Run) => string[]): Share[] {
  const all = new Map<string, Share>()
  for (const run of runs) for (const id of new Set(of(run))) {
    const share = all.get(id) ?? { id, runs: 0, wins: 0 }
    all.set(id, { id, runs: share.runs + 1, wins: share.wins + +(run.end.trophies === maxTrophies) })
  }
  return [...all.values()].sort((a, b) => b.runs - a.runs || b.wins - a.wins)
}

const mean = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
const totals = (runs: Run[]): ModeTotals => ({ runs: runs.length, wins: runs.filter(({ end }) => end.trophies === maxTrophies).length, trophies: mean(runs.map(({ end }) => end.trophies)), finalDay: mean(runs.map(({ end }) => end.day)) })

export function mockStats(): PlayerStats {
  const roll = dice(1), runs: Run[] = [], progress: PlayerStats['progress'] = []
  let rating = 2000
  // Four weeks with a better version each week.
  for (let n = 0; n < 28; n++) {
    const date = Date.UTC(2026, 0, 1 + n), week = Math.floor(n / 7)
    for (const mode of ['casual', 'ranked'] as const) {
      const own = Array.from({ length: mode === 'casual' ? 3 : 1 }, (_, k) => play(`mock-${mode}-${n}-${k}`, mode, date + (mode === 'casual' ? 8 + k * 4 : 21) * 3600_000, (mode === 'casual' ? .66 : .58) + week * .04, roll))
      if (mode === 'ranked') rating += Math.round((own[0].end.trophies - 5) * 8)
      runs.push(...own)
      progress.push({ ...totals(own), date, mode, version: `mock ${week + 1}`, rating: mode === 'ranked' ? rating : null })
    }
  }
  return {
    totals: { casual: totals(runs.filter(({ end }) => end.mode === 'casual')), ranked: totals(runs.filter(({ end }) => end.mode === 'ranked')) }, rank: { name: 'Gold', rating },
    trophies: Array.from({ length: maxTrophies + 1 }, (_, n) => runs.filter(({ end }) => end.trophies === n).length),
    firstDay: shares(runs, run => run.first), finalItems: shares(runs, ({ end }) => end.items.flatMap(placed => placed?.id ?? [])), packs: shares(runs, ({ end }) => end.packs),
    days: Array.from({ length: Math.max(...runs.map(({ days }) => days.length)) }, (_, n) => {
      const own = runs.flatMap(({ days }) => days[n] ?? []), of = (key: keyof typeof own[number]) => mean(own.map(day => day[key]))
      return { day: n + 1, runs: own.length, won: own.filter(({ won }) => won).length, level: of('level'), hp: of('hp'), spent: of('spent'), rerolls: of('rerolls'), bought: of('bought') }
    }),
    progress, runs: runs.map(({ end }) => end).sort((a, b) => b.ended - a.ended),
  }
}
