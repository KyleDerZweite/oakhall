import type { Placed } from './combat'

export const oakspire = {
  name: 'Oakspire',
  about: 'Oakspire is an AI research project that plays Oaken Tower with permission from Bocary, the developer. The goal is to see which builds and strategies it finds.',
  purpose: 'The bot is private. It is not shared, sold or used to boost accounts.',
  contact: 'For more info, message @kylederzweite on Discord.',
  steam: 'https://steamcommunity.com/id/oakspire/',
  image: '/oakspire.webp',
  empty: 'No data',
}
/** The page behind the Download bot button. There is no download. */
export const download = {
  path: '/oakspire/download/',
  title: 'Download bot',
  result: 'Nice try!',
  text: 'Botting and AI play are not allowed in Oaken Tower without permission and can get you banned.',
  joke: 'So there is no download here. You have to lose your own runs.',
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
