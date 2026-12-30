/** Gold and XP of a run by day. The numbers are those of `economy.rs` in oakentower-rs. A test plays the same plans in its run simulator. */
import { levelUp } from './health'

export const start = { gold: 55, income: 45, hp: 500 }
export const daily = { xp: 4, win: 8, loss: 4 }
export const incomePerLevel = 5
/** XP costs 1 gold each and is sold in packs. */
export const xpPack = 4
export const xpNeeded = (level: number) => 48 + 4 * level

export type LevelPlan = { /** Last day. */ days: number; /** Buys no XP from this level on. */ stop: number; /** Gold that stays for items each day. */ items: number; /** Result of the fight of each day. */ won: (day: number) => boolean }
export type LevelDay = { day: number; income: number; free: number; bought: number; level: number; xp: number; hp: number; /** Gold left after the XP. The part for items is still in it. */ gold: number }
/**
 * Buys each level on the first day it is affordable without touching the gold for items.
 * XP and unspent gold both carry over, so no other order reaches any level sooner with the same gold for items.
 */
export function levelPlan({ days, stop, items, won }: LevelPlan) {
  let { gold: saved, income, hp } = start
  let [level, xp, count] = [1, 0, 0]
  const gain = (amount: number) => {
    xp += amount
    while (xp >= xpNeeded(level)) {
      xp -= xpNeeded(level++)
      const { stage, gain } = levelUp(hp, level, count)
      count = stage === 'past' ? count + 1 : 0
      hp += gain
      income += incomePerLevel
    }
  }
  const list: LevelDay[] = []
  for (let day = 1; day <= days; day++) {
    const paid = day > 1 ? income : 0
    const free = day > 1 ? daily.xp + (won(day - 1) ? daily.win : daily.loss) : 0
    saved += paid
    gain(free)
    const own = Math.min(items, saved)
    let [left, bought] = [saved - own, 0]
    while (level < stop) {
      const price = Math.ceil((xpNeeded(level) - xp) / xpPack) * xpPack
      if (price > left) break
      left -= price
      bought += price
      gain(price)
    }
    list.push({ day, income: day > 1 ? paid : saved, free, bought, level, xp, hp, gold: left + own })
    saved = left
  }
  return list
}
export function planTotals(list: LevelDay[]) {
  const bought = list.reduce((sum, { bought }) => sum + bought, 0)
  const income = list.reduce((sum, { income }) => sum + income, 0)
  return { bought, income, rest: income - bought, last: list.at(-1)! }
}
