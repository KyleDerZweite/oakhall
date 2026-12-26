/** Formulas for the chance to find something. The chance of one offer or opening comes from the simulator. */
import { seenChance } from '../data'

/** The value that this share of a sorted list does not exceed. */
export const quantile = (sorted: number[], part: number) => sorted[Math.max(0, Math.ceil(part * sorted.length) - 1)]

/** Chance for at least this many copies in a number of offers, without Lucky Shops. */
export function copiesChance(roll: number, offers: number, copies: number) {
  if (copies === 1) return seenChance(roll, 1, offers)
  let [some, fewer] = [(1 - roll) ** offers, 0]
  for (let k = 0; k < copies; k++) { fewer += some; some *= (offers - k) / (k + 1) * roll / (1 - roll) }
  return Math.max(0, 1 - fewer)
}
/** Shops until the chance for all copies is this high, without Lucky Shops. */
export function shopsFor(wanted: number, roll: number, size: number, copies: number) {
  if (roll <= 0) return undefined
  let [low, high] = [0, 1]
  while (copiesChance(roll, high * size, copies) < wanted) high *= 2
  while (high - low > 1) { const middle = low + high >> 1; if (copiesChance(roll, middle * size, copies) < wanted) low = middle; else high = middle }
  return high
}
/** How long a number of equally spread searches take if every try has the same chance, sorted. */
export const waits = (chance: number, count: number) => Array.from({ length: count }, (_, n) => chance >= 1 ? 1 : Math.max(1, Math.ceil(Math.log(1 - (n + .5) / count) / Math.log(1 - chance))))
