import catalog from '@oakhall/data'
import { find, items, seenChance, shopOdds, shopRarities, type Item } from '../data'
import type { Rng } from './rng'

/** Items the shop can show with these packs switched off, one list per rarity. Neutral items are always in. */
export const shopPool = (off: readonly string[]) => shopRarities.map(rarity => items.filter(item => item.availability === 'shop_pool' && item.rarity === rarity && item.packs.some(pack => !off.includes(pack))))
const everything = shopPool([])

/* Prices */
/** Paid rerolls a day at the first price. Each one after that costs 2 gold more than the last. The price resets every day. */
export const cheapRerolls = 15
export const rerollCost = (paid: number, start = 3) => start + 2 * Math.max(0, paid - cheapRerolls + 1)
/** Rerolls the player has left that are free, cost half or always give a Lucky Shop. */
export type Credits = { free: number; cheap: number; sure: number }
/** What the next reroll costs. A free one also uses up a cheap one, and does not count towards the price rise. */
export function pay(paid: number, start: number, credits: Credits) {
  const full = rerollCost(paid, start)
  const cost = credits.free ? 0 : credits.cheap ? Math.floor(full / 2) : full
  return { cost, paid: paid + (cost ? 1 : 0), credits: { free: Math.max(0, credits.free - 1), cheap: Math.max(0, credits.cheap - 1), sure: Math.max(0, credits.sure - 1) } }
}
/** Days, rerolls and gold for a number of shops. Every day starts with a free shop and the first price. */
export function plan(shops: number, perDay: number, start: number, credits: Credits) {
  const days = Math.ceil(shops / (perDay + 1))
  let gold = 0
  for (let day = 1, left = shops; day <= days; day++, left -= perDay + 1) for (let n = 1, paid = 0; n < Math.min(left, perDay + 1); n++) { const now = pay(paid, start, credits); gold += now.cost; paid = now.paid; credits = now.credits }
  return { days, rerolls: shops - days, gold }
}

/* Offers */
export type Goods = { id: string; star: number; /** Missing if the catalog has none. */ price?: number }
const priceOf = (id: string, star = 0) => {
  const entry = find(id)
  return entry ? entry.item ? entry.item.star_stats[star]?.cost : entry.cost : catalog.candy.find(each => each.id === id)?.cost
}
const goods = (id: string, star = 0): Goods => ({ id, star, price: priceOf(id, star) })
export type Setup = { level: number; size: number; start: number; luck: number; pool: Item[][] }
const roll = ({ level }: Setup, pool: Item[][], rng: Rng) => {
  let at = rng.inclusive(1, 100)
  return rng.pick(pool[shopOdds[level - 1].findIndex(percent => (at -= percent) <= 0)])
}
const normal = (setup: Setup, pool: Item[][], rng: Rng, star = 0) => Array.from({ length: setup.size }, () => goods(roll(setup, pool, rng).id, star))

/* Lucky Shops */
type Fill = (setup: Setup, rng: Rng, owned: string[]) => Goods[]
const only = (ids: string[]): Fill => ({ size }, rng) => Array.from({ length: size }, () => goods(rng.pick(ids)))
/** One offer of a normal shop makes room for a special one. */
const swap = (ids: string[]): Fill => (setup, rng) => { const list = normal(setup, everything, rng); list[rng.inclusive(0, list.length - 1)] = goods(rng.pick(ids)); return list }
const plain: Fill = (setup, rng) => normal(setup, everything, rng)
const inShop = everything.flat()
const tagged = (tag: string) => inShop.filter(item => item.tags.includes(tag)).map(item => item.id)
const ofRarity = (rarity: string) => items.filter(item => item.rarity === rarity).map(item => item.id)
const potions = (test: (kind: string) => boolean) => catalog.potions.filter(potion => potion.cost && test(potion.consumable_class)).map(potion => potion.id)
const fills: Record<string, Fill> = {
  roll2: (setup, rng, owned) => owned.length ? only(owned)(setup, rng, owned) : plain(setup, rng, owned),
  roll3: only(everything[3].map(item => item.id)),
  roll4: only(tagged('Orb')),
  roll5: ({ size }, rng) => { const { id } = rng.pick(inShop); return Array.from({ length: size }, () => goods(id)) },
  roll6: (setup, rng) => {
    const list = normal(setup, everything, rng)
    const left = list.map((_, n) => n)
    for (let n = 0; n < 3; n++) list[left.splice(rng.inclusive(0, left.length - 1), 1)[0]].price = 0
    return list
  },
  roll7: only(potions(kind => !['Essence', 'Special Potion'].includes(kind))),
  roll8: swap(ofRarity('Forged')),
  roll9: only(tagged('Spell')),
  roll11: only(tagged('Amulet')),
  roll13: swap(['mirror_elixir']),
  roll14: swap(['phantom_brew']),
  roll15: swap(ofRarity('Cursed')),
  roll16: only(potions(kind => kind === 'Essence')),
  roll18: swap(['crownforge_brew']),
  roll19: only(catalog.candy.map(candy => candy.id)),
  roll20: only(catalog.presents.map(present => present.id)),
  roll21: swap(['mimic_rod']),
  roll22: swap(['potion_of_appearance']),
  roll26: (setup, rng) => normal(setup, everything, rng, 1),
  roll27: swap(['starlight_potion']),
  roll29: plain, roll30: plain, roll31: plain, roll32: plain, roll33: plain,
  roll34: swap(['pandoras_box']),
  roll35: only(items.filter(item => item.tags.includes('Card')).map(item => item.id)),
  roll100: swap(['log']),
}
/** Every Lucky Shop the game has a text for. Without `known`, we show normal offers in its place. */
export const luckyShops = catalog.luckyRolls.map(({ id, text }) => ({ id, text, known: id in fills }))
export type Lucky = typeof luckyShops[number]
const hidden = luckyShops.find(({ id }) => id === 'roll100')!
const drawn = luckyShops.filter(shop => shop !== hidden)

export type Shop = { offers: Goods[]; lucky: Lucky | null }
export const firstShop = (setup: Setup, rng: Rng): Shop => ({ offers: normal(setup, setup.pool, rng), lucky: null })
/** `sure` is a guaranteed Lucky Shop. It skips the Luck roll. */
export function reroll(setup: Setup, rng: Rng, sure: boolean, owned: string[]): Shop {
  if (!sure && !(setup.luck && rng.inclusive(1, 100) <= setup.luck)) return firstShop(setup, rng)
  const lucky = rng.inclusive(1, 1000) === 1 ? hidden : rng.pick(drawn)
  return { offers: (fills[lucky.id] ?? plain)(setup, rng, owned), lucky }
}

/* Looking for an item */
/** Copies one offer is worth. Three make 1 star, six make 2 stars. */
const worth = [1, 3, 6, 6]
/** Shops until enough copies were on offer, with this many rerolls a day. Infinity if the limit comes first. */
export function search(setup: Setup, credits: Credits, id: string, copies: number, perDay: number, rng: Rng, limit = 2000) {
  let [have, sure] = [0, credits.sure]
  for (let count = 1; count <= limit; count++) {
    const { offers } = (count - 1) % (perDay + 1) ? reroll(setup, rng, sure-- > 0, have ? [id] : []) : firstShop(setup, rng)
    for (const offer of offers) if (offer.id === id) have += worth[offer.star]
    if (have >= copies) return count
  }
  return Infinity
}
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
