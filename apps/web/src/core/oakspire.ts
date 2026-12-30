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
/** Runs that share something, such as an item, and how many of them were won. */
export type Share = { id: string; runs: number; wins: number }
/** Averages over all runs that reached this day. `won` counts fights. */
export type DayStats = { day: number; runs: number; won: number; level: number; hp: number; spent: number; rerolls: number; bought: number }
export type EndBuild = { id: string; mode: RunMode; /** Unix time in ms. */ ended: number; trophies: number; day: number; level: number; hp: number; packs: string[]; items: (Placed | null)[] }
export type ModeTotals = { runs: number; wins: number; /** Average. */ trophies: number; /** Average. */ finalDay: number }
/** The runs of one mode that ended on one calendar day (UTC). It shows how the player itself changes. */
export type Progress = ModeTotals & { /** Unix time in ms. */ date: number; mode: RunMode; /** Version of the player on that day. */ version: string; /** Rating after the last Ranked run. */ rating: number | null }
/**
 * Everything the Oakspire pages show. The server is meant to answer in this shape.
 * It plays the same way in both modes, so only totals, progress and single runs tell them apart.
 */
export type PlayerStats = {
  totals: Record<RunMode, ModeTotals>; rank: { name: string; rating: number } | null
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
  /** Latest first. */
  runs: EndBuild[]
}
export const maxTrophies = 10
/** Both modes together. */
export function allRuns({ casual, ranked }: PlayerStats['totals']): ModeTotals {
  const runs = casual.runs + ranked.runs
  const mean = (key: 'trophies' | 'finalDay') => runs ? (casual[key] * casual.runs + ranked[key] * ranked.runs) / runs : 0
  return { runs, wins: casual.wins + ranked.wins, trophies: mean('trophies'), finalDay: mean('finalDay') }
}
