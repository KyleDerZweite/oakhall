import type { Placed } from './combat'

export const oakspire = {
  name: 'Oakspire',
  tagline: 'A side project',
  about: 'An AI that learns to play Oaken Tower, with permission from the developer.',
  contact: '@kylederzweite on Discord',
  steam: 'https://steamcommunity.com/id/oakspire/',
  image: '/oakspire.webp',
  empty: 'No data',
}
/** The page behind the question mark. Only Oakspire pages link to it. */
export const project = {
  path: '/oakspire/about/',
  title: 'About Oakspire',
  link: 'More about Oakspire',
  rows: <{ title: string; text: string; link?: { name: string; url: string } }[]>[
    { title: 'What is it?', text: 'A side project. Oakspire is an AI that learns to play Oaken Tower.' },
    { title: 'Why?', text: 'Research and curiosity. The goal is to see which builds and strategies an AI finds on its own, and how far they get against real builds.' },
    { title: 'Is this allowed?', text: 'Yes. Bocary, the developer of Oaken Tower, gave permission for this project. The limits for live play were set together with Bocary, who also gets progress updates.' },
    { title: 'How does it play?', text: 'Like a normal player, on its own Steam account and without exploits. Most of the training happens offline in a simulator. It will not play in the live lobbies of 1.0.' },
    { title: 'What is it not for?', text: 'Boosting accounts, selling runs or running many bots. The bot is private and will not be shared.' },
    { title: 'Can I run my own bot?', text: 'Please do not plan on it. Bocary gave permission only for Oakspire, and from 1.0 on, bots are not allowed in live lobbies at all. Please be considerate: Bocary works on the game alone, and if too many people ask, bots might be banned completely.' },
    { title: 'Can I contribute?', text: 'Yes. The simulator is open source, and every improvement to it helps. You can also message me on Discord. We might find something we can work on together.', link: { name: 'oakentower-rs on GitHub', url: 'https://github.com/KyleDerZweite/oakentower-rs' } },
  ],
}
/** The page behind the Download bot button. There is no download. */
export const download = {
  path: '/oakspire/download/',
  title: 'Download bot',
  result: 'Nice try!',
  text: 'Botting and AI play are not allowed in Oaken Tower without permission and can get you banned.',
  joke: 'So there is no download here. You have to lose your own runs.',
  permission: 'Oakspire is a research project and has permission from the developer.',
}
/** Name of the flag of a rank in the catalog, such as `rank_gold_flag`. */
export const rankIcon = (rank: string) => `rank_${rank.toLowerCase()}_flag`

export type RunMode = 'casual' | 'ranked'
/** Live runs were played in the game, simulated ones in oakentower-rs. The two are never added up. */
export type Source = 'live' | 'simulated'
/** `trophies` is an average, `squares` the average of the squared trophies. Together they give the spread, also after adding up groups. */
export type Outcome = { runs: number; wins: number; trophies: number; squares: number }
/** Runs that share something, such as an item. */
export type Share = Outcome & { id: string }
/** Averages over all runs that reached this day. `won` counts fights, `endedWon` and `endedLost` count runs that ended on this day. */
export type DayStats = { day: number; runs: number; won: number; endedWon: number; endedLost: number; level: number; hp: number; spent: number; rerolls: number; bought: number }
export type EndBuild = { id: string; source: Source; /** Game version. */ game: string; /** Version of the player. */ version: string; mode: RunMode; /** Unix time in ms. */ ended: number; trophies: number; day: number; level: number; hp: number; packs: string[]; items: (Placed | null)[] }
export type ModeTotals = Outcome & { /** Average. */ finalDay: number }
/** The runs of one mode and version that ended on one calendar day (UTC). It shows how the player itself changes. */
export type Progress = ModeTotals & { /** Unix time in ms. */ date: number; mode: RunMode; game: string; version: string; /** Rating after the last Ranked run. */ rating: number | null }
/** Which runs the averages cover. `null` covers all. */
export type Scope = { game: string | null; version: string | null }
/**
 * Everything the Oakspire pages show. The server is meant to answer in this shape, for one source and one scope.
 * It plays the same way in both modes, so only totals, progress and single runs tell them apart.
 */
export type PlayerStats = {
  source: Source
  /** Unix time in ms of the last run. */
  updated: number
  /** Newest first. `versions` are those that played the game version of the scope. */
  games: string[]; versions: string[]
  rank: { name: string; rating: number } | null
  /** Every scope has the same progress and runs. Progress is oldest first, runs are latest first. */
  progress: Progress[]
  runs: EndBuild[]

  /* Everything below covers only the runs of the scope. */
  totals: Record<RunMode, ModeTotals>
  /** The last Casual runs, at most `recentRuns`. */
  recent: ModeTotals
  /** How many runs ended with 0, 1, 2 and up to 10 trophies. */
  trophies: number[]
  /** Items bought on day 1. */
  firstDay: Share[]
  /** Items in the tower at the end of a run. */
  finalItems: Share[]
  packs: Share[]
  days: DayStats[]
}
export const maxTrophies = 10
export const recentRuns = 100
/** Below this many runs, an average says little. The tables dim it. */
export const fewRuns = 20

/** Adds up groups of runs. */
export function together(groups: ModeTotals[]): ModeTotals {
  const count = (key: 'runs' | 'wins') => groups.reduce((sum, group) => sum + group[key], 0), runs = count('runs')
  const mean = (key: 'trophies' | 'squares' | 'finalDay') => runs ? groups.reduce((sum, group) => sum + group[key] * group.runs, 0) / runs : 0
  return { runs, wins: count('wins'), trophies: mean('trophies'), squares: mean('squares'), finalDay: mean('finalDay') }
}
/** Both modes together. */
export const allRuns = ({ casual, ranked }: PlayerStats['totals']) => together([casual, ranked])

/** Where the true average is with a confidence of about 95%. One run has no spread, so it has no range. */
export function trophyRange({ runs, trophies, squares }: Outcome): [number, number] | undefined {
  if (runs < 2) return
  const off = 1.96 * Math.sqrt(Math.max(0, squares - trophies ** 2) / (runs - 1))
  return [Math.max(0, trophies - off), Math.min(maxTrophies, trophies + off)]
}
/** The same for the win rate, from 0 to 1 (Wilson score interval). */
export function winRange({ runs, wins }: Outcome): [number, number] | undefined {
  if (!runs) return
  const z = 1.96, rate = wins / runs, whole = 1 + z * z / runs
  const middle = (rate + z * z / (2 * runs)) / whole, off = z / whole * Math.sqrt(rate * (1 - rate) / runs + z * z / (4 * runs * runs))
  return [Math.max(0, middle - off), Math.min(1, middle + off)]
}
/** 1 if a group is clearly better than the average, -1 if it is clearly worse, 0 if it could be chance. */
export function verdict(group: Outcome, average: number) {
  const range = trophyRange(group)
  return !range || group.runs < fewRuns ? 0 : range[0] > average ? 1 : range[1] < average ? -1 : 0
}

const week = 7 * 86400_000
/** The runs of the last seven calendar days for every row. Expects one mode, oldest first. */
export const lastWeek = (list: Progress[]) => list.map(({ date }) => together(list.filter(other => other.date > date - week && other.date <= date)))
/** One row for each version and game version. The date is the first day, the rating the last one. */
export function byVersion(list: Progress[]): Progress[] {
  const groups = Map.groupBy(list, ({ version, game }) => version + ' ' + game)
  return [...groups.values()].map(own => ({ ...own[0], ...together(own), rating: own.at(-1)!.rating }))
}
