import type { Placed } from './combat'

export const oakspire = {
  name: 'Oakspire',
  about: 'A side project. For more info, message @kylederzweite on Discord.',
  steam: 'https://steamcommunity.com/id/oakspire/',
  stats: 'Player stats',
  empty: 'No data',
}

export type LabsMode = 'casual' | 'ranked'
/** Runs that share something, such as an item, and how many of them were won. */
export type Share = { id: string; runs: number; wins: number }
/** Averages over all runs that reached this day. `won` counts fights. */
export type DayStats = { day: number; runs: number; won: number; level: number; hp: number; spent: number; rerolls: number; bought: number }
export type EndBuild = { id: string; /** Unix time in ms. */ ended: number; trophies: number; day: number; level: number; hp: number; packs: string[]; items: (Placed | null)[] }
/** Everything the Labs page shows for one mode. The server is meant to answer in this shape. */
export type LabsStats = {
  runs: number; wins: number; finalDay: number; rank: { name: string; rating: number } | null
  /** How many runs ended with 0, 1, 2 and up to 10 trophies. */
  trophies: number[]
  /** Items bought on day 1. */
  firstDay: Share[]
  /** Items in the tower at the end of a run. */
  finalItems: Share[]
  packs: Share[]
  days: DayStats[]
  /** Latest first. */
  builds: EndBuild[]
}
export const maxTrophies = 10
export const averageTrophies = ({ runs, trophies }: Pick<LabsStats, 'runs' | 'trophies'>) => runs ? trophies.reduce((sum, count, n) => sum + count * n, 0) / runs : 0
