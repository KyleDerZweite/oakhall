import accuracy from '@oakhall/simulator/accuracy'
import { number } from './data'

const { combat, oak, weights } = accuracy
export type Bands = typeof combat.deterministic
const combine = (a: Bands, b: Bands): Bands => ({
  count: a.count + b.count, exact: a.exact + b.exact, points: a.points + b.points,
  under_five: a.under_five + b.under_five, under_fifty: a.under_fifty + b.under_fifty,
  at_least_fifty: a.at_least_fifty + b.at_least_fifty, wrong_winner: a.wrong_winner + b.wrong_winner,
})
const deterministic = combine(combat.deterministic, oak.deterministic)
const stochastic = combine(combat.stochastic, oak.stochastic)
export const overall = combine(deterministic, stochastic)
const duels = combine(combat.deterministic, combat.stochastic)
const againstOak = combine(oak.deterministic, oak.stochastic)

export const breakdown = [
  { name: 'Overall', ...overall }, { name: 'Deterministic', ...deterministic }, { name: 'Stochastic', ...stochastic },
]
export const groups = [...breakdown, { name: 'Duels', ...duels }, { name: 'The Oak', ...againstOak }]

export const bands = [
  ['exact', 'Exact match', weights.exact, '#199b69'],
  ['under_five', 'Under 5%', weights.under_five, '#91bd47'],
  ['under_fifty', '5% to under 50%', weights.under_fifty, '#eab936'],
  ['at_least_fifty', '50% or more', weights.at_least_fifty, '#e67c34'],
  ['wrong_winner', 'Winner never reproduced', weights.wrong_winner, '#d34450'],
] as const

export const results: [string, number][] = [
  [`Exact matches (up to ${number(accuracy.max_runs)} seeds)`, overall.exact],
  ['Deterministic fights', deterministic.count],
  ['Deterministic matches', deterministic.exact],
  ['Stochastic fights', stochastic.count],
  ['Stochastic matches', stochastic.exact],
  ['Duels', duels.count],
  ['Fights against the Oak', againstOak.count],
  ['Winner never reproduced', overall.wrong_winner],
]
