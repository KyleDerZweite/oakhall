import { items, packs, shopRarities, version } from '@oakhall/web/data'
import { maxTrophies, startRank, type EndBuild } from '@oakhall/web/oakspire'
import type { Run } from './db'

/* Invented runs that show what the Oakspire pages will look like. The rules are rough and not those of the game. */

const lives = 5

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
    days.push({ day, won, level: Math.min(12, 1 + Math.floor(day * .8)), hp: Math.round(500 * 1.27 ** (day - 1) * (.9 + roll() * .2)), spent: 40 + day * 9 + whole(0, 20), rerolls: day < 4 ? 0 : whole(0, 8), bought: day === 1 ? first.length : whole(0, 3) })
  }
  const { day, level, hp } = days.at(-1)!
  const tower = [...first.slice(0, 1), ...some(shop.filter(({ id }) => id !== first[0]), 5, ({ id }) => liking(id)).map(({ id }) => id)]
  return { ...who, source: 'live', rating: null, first, days, trophies, day, level, hp, packs: own.map(({ id }) => id), items: tower.map(id => ({ id, star: roll() < .3 ? 1 : 0, stats: {} })) }
}

/** Four weeks up to yesterday, in which the player gets a little better every day. */
export function mockRuns(now = Date.now()): Run[] {
  const roll = dice(1), runs: Run[] = [], today = Math.floor(now / 86400_000)
  let rating = 0
  for (let n = 0; n < 28; n++) {
    const date = (today - 28 + n) * 86400_000
    for (const mode of ['casual', 'ranked'] as const) for (let k = 0; k < (mode === 'casual' ? 20 : 1); k++) {
      const run = play({ id: `mock-${mode}-${n}-${k}`, game: version, version: `mock ${n + 1}`, mode, ended: date + (mode === 'casual' ? 2 + k : 23) * 3600_000 }, (mode === 'casual' ? .6 : .56) + n * .006, roll)
      if (mode === 'ranked') run.rating = rating += Math.round((run.trophies - 5) * 8)
      runs.push(run)
    }
  }
  // The fake rating ends at the real one, so that the profile is right with mock data too.
  for (const run of runs) if (run.rating !== null) run.rating += startRank.rating - rating
  return runs
}
