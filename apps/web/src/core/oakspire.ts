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

/** Every 1000 points are a rank. */
export const rankOf = (rating: number) => ['Bronze', 'Silver', 'Gold', 'Emerald', 'Diamond', 'Master', 'Grandmaster'][Math.min(6, Math.floor(rating / 1000))]
/** Rank of the account today. The profile shows it until there are Ranked runs. */
export const startRank = { name: rankOf(500), rating: 500, change: 0 }

export type RunMode = 'casual' | 'ranked'
/** Live runs were played in the game, simulated ones in oakentower-rs. The two are never added up. */
export type Source = 'live' | 'simulated'
/** `trophies` is an average, `squares` the average of the squared trophies. Together they give the spread, also after adding up groups. */
export type Outcome = { runs: number; wins: number; trophies: number; squares: number }
/** Runs that share something, such as an item. */
export type Share = Outcome & { id: string }
/** Averages over all runs that reached this day. `won` counts fights, `endedWon` and `endedLost` count runs that ended on this day. */
export type DayStats = { day: number; runs: number; won: number; endedWon: number; endedLost: number; level: number; hp: number; spent: number; rerolls: number; bought: number }
export type EndBuild = { id: string; source: Source; /** Game version. */ game: string; /** Version of the player. It can change several times a day, so the pages do not show it. */ version: string; mode: RunMode; /** Unix time in ms. */ ended: number; trophies: number; day: number; level: number; hp: number; packs: string[]; items: (Placed | null)[] }
export type ModeTotals = Outcome & { /** Average. */ finalDay: number }
/** The runs of one mode that ended on one calendar day (UTC). It shows how the player itself changes. */
export type Progress = ModeTotals & { /** Unix time in ms. */ date: number; mode: RunMode; /** Rating after the last Ranked run. */ rating: number | null }
/**
 * Everything the Oakspire pages show. `apps/api` answers in this shape, for one source.
 * It covers only the current game version, because other versions have other rules.
 * It plays the same way in both modes, so only totals, progress and single runs tell them apart.
 */
export type PlayerStats = {
  source: Source
  /** Unix time in ms of the last run. */
  updated: number
  /** The game version of all runs. */
  game: string
  rank: { name: string; rating: number; /** Over the last 7 days. */ change: number }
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
  /** Oldest first. */
  progress: Progress[]
  /** Latest first, without the oldest if there are very many. */
  runs: EndBuild[]
}
/** The answer of `GET /api/oakspire`. `mock` marks fake runs, and `stats` is empty without runs in the current game version. */
export type Answer = { mock: boolean; stats: PlayerStats | null }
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
export function winRange({ runs, wins }: Pick<Outcome, 'runs' | 'wins'>): [number, number] | undefined {
  if (runs <= 0) return
  const z = 1.96, rate = Math.max(0, Math.min(1, wins / runs)), whole = 1 + z * z / runs
  const middle = (rate + z * z / (2 * runs)) / whole, off = z / whole * Math.sqrt(rate * (1 - rate) / runs + z * z / (4 * runs * runs))
  return [Math.max(0, middle - off), Math.min(1, middle + off)]
}
/** 1 if a group is clearly better than the average, -1 if it is clearly worse, 0 if it could be chance. */
export function verdict(group: Outcome, average: number) {
  const range = trophyRange(group)
  return !range || group.runs < fewRuns ? 0 : range[0] > average ? 1 : range[1] < average ? -1 : 0
}

const fmt = (value: number, digits = 0) => value.toLocaleString('en', { maximumFractionDigits: digits })
/** Marks formula-bar text when the numbers come from fake runs. */
export const mockText = (mock: boolean, text: string) => (mock ? 'Mock data. ' : '') + text
/** Short caveat for small samples where an average can easily be chance. */
export const sampleNote = (runs: number) => runs <= 0 ? '' : runs === 1 ? 'One run says very little.' : runs < fewRuns ? 'Only a few runs, so this can be chance.' : ''
/** What an average trophy count can be worth, for the formula bar. */
export const trophyNote = (group: Outcome) => {
  const range = trophyRange(group)
  if (!range) return sampleNote(group.runs)
  return `${group.runs < fewRuns ? 'Only a few runs, so this can be chance. ' : ''}The true average is probably between ${fmt(range[0], 1)} and ${fmt(range[1], 1)}.`
}
/** What a win rate can be worth, for the formula bar. */
export const winNote = (group: Pick<Outcome, 'runs' | 'wins'>) => {
  const range = winRange(group)
  if (!range) return ''
  const note = sampleNote(group.runs)
  return `${note ? `${note} ` : ''}The true rate is probably between ${fmt(range[0] * 100)}% and ${fmt(range[1] * 100)}%.`
}

const week = 7 * 86400_000
/** The runs of the last seven calendar days for every row. Expects one mode, oldest first. */
export const lastWeek = (list: Progress[]) => list.map(({ date }) => together(list.filter(other => other.date > date - week && other.date <= date)))
