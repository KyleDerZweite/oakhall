import catalog from '@oakhall/data'
import { chests, fights, find, items, pathOf, presents, seenChance, shopOdds, shopRarities, type Item } from './data'

/** Gives a number from 0 up to 1. Tests pass a fixed sequence. */
export type Random = () => number
const from = <T>(list: readonly T[], random: Random) => list[Math.floor(random() * list.length)]
/** Takes different entries from a list. */
export function draw<T>(list: readonly T[], count: number, random: Random): T[] {
  const left = [...list]
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(random() * left.length), 1)[0])
}

/* Shop */
/** Items the shop can show with these packs switched off, one list per rarity. Neutral items are always in. */
export const shopPool = (off: readonly string[]) => shopRarities.map(rarity => items.filter(item => item.availability === 'shop_pool' && item.rarity === rarity && item.packs.some(pack => !off.includes(pack))))
export function rollShop(level: number, size: number, pool: Item[][], random: Random): Item[] {
  return Array.from({ length: size }, () => {
    let at = random() * 100
    const row = shopOdds[level - 1].findIndex(percent => (at -= percent) < 0)
    return from(pool[row], random)
  })
}
/** Rerolls at the first price. Each one after that costs 2 gold more than the last. */
export const cheapRerolls = 15
export const rerollCost = (paid: number, start = 3) => start + 2 * Math.max(0, paid - cheapRerolls + 1)
export const rerollTotal = (count: number, start = 3) => Array.from({ length: count }, (_, paid) => rerollCost(paid, start)).reduce((sum, cost) => sum + cost, 0)
/** Chance for at least this many copies in a number of offers. */
export function copiesChance(roll: number, offers: number, copies: number) {
  if (copies === 1) return seenChance(roll, 1, offers)
  let [some, fewer] = [(1 - roll) ** offers, 0]
  for (let k = 0; k < copies; k++) { fewer += some; some *= (offers - k) / (k + 1) * roll / (1 - roll) }
  return Math.max(0, 1 - fewer)
}
/** Rerolls until the chance for all copies is this high. The first shop needs none. */
export function rerollsFor(wanted: number, roll: number, size: number, copies: number) {
  if (roll <= 0) return undefined
  let [low, high] = [0, 1]
  while (copiesChance(roll, high * size, copies) < wanted) high *= 2
  while (high - low > 1) { const middle = low + high >> 1; if (copiesChance(roll, middle * size, copies) < wanted) low = middle; else high = middle }
  return high - 1
}

/* Chests and presents */
export type Loot = {
  id: string; name: string; image: string; offers: number; price?: number; note: string
  /** Pools the game can use, with their chance. Each pool entry gives one of its IDs. */
  pools: { chance: number; list: string[][] }[]
}
const mergeNote = (level?: { min?: number; max?: number }) => !level ? '' : level.min && level.max ? `Merge at level ${level.min} to ${level.max}.` : level.min ? `Merge at level ${level.min} or higher.` : `Merge at level ${level.max} or lower.`
export const chestLoot: Loot[] = ['rare', 'epic', 'legendary', 'cursed', 'essence'].map(id => {
  const chest = chests.find(each => each.id === id)!
  return { id, name: chest.display_name, image: chest.image!, offers: chest.offers, note: mergeNote(chest.merge_level), pools: [{ chance: 1, list: chest.candidates!.map(each => [each]) }] }
})
/** Extra rewards are in the pool only some of the time, so there is one pool for each combination. */
const withExtras = (present: typeof presents[number]) => present.extras.reduce<Loot['pools']>((pools, { percent, ids }) => pools.flatMap(pool => [
  { chance: pool.chance * percent / 100, list: [...pool.list, ids] }, { chance: pool.chance * (1 - percent / 100), list: pool.list },
]), [{ chance: 1, list: present.pool }])
export const presentLoot: Loot[] = presents.map(present => ({
  id: present.id, name: present.display_name, image: present.image, offers: present.offers, price: present.price, note: present.text,
  // The Leftover Package has no pool of its own. It picks a rarity, then shows shop items of it.
  pools: present.pool.length ? withExtras(present) : shopPool([]).map(list => ({ chance: 1 / shopRarities.length, list: list.map(item => [item.id]) })),
}))
export function open(loot: Loot, offers: number, random: Random): string[] {
  let at = random()
  const pool = loot.pools.find(({ chance }) => (at -= chance) < 0) ?? loot.pools.at(-1)!
  return draw(pool.list, offers, random).map(ids => from(ids, random))
}
/** Chance for each reward to be among the offers, if all entries of a pool are equally likely. */
export function lootChances(loot: Loot, offers: number) {
  const found = new Map<string, number>()
  for (const { chance, list } of loot.pools) for (const ids of list) for (const id of ids) found.set(id, (found.get(id) ?? 0) + chance * Math.min(1, offers / list.length) / ids.length)
  return found
}
/** A reward by its ID. Candies have no wiki page. */
export function reward(id: string): { id: string; name: string; image: string; rarity?: string; path?: string; kind: string } {
  const entry = find(id)
  if (entry) return { id, name: entry.name, image: entry.image!, rarity: entry.rarity, path: pathOf(entry), kind: entry.kind }
  const candy = catalog.candy.find(each => each.id === id)!
  return { id, name: candy.display_name, image: candy.image!, kind: 'candy' }
}

/* Health */
/** Rounds halves to the even neighbor, like the game. */
const round = (value: number) => { const low = Math.floor(value); const rest = value - low; return rest > .5 || rest === .5 && low % 2 ? low + 1 : low }
export type Bonus = { id: string; name: string; level: number; add: (hp: number) => number }
export type HealthRow = { level: number; gain: number; bonus: number; from: Bonus[]; hp: number; xp: number; income: number; text: string }
export const healthSteps = { limit: 20000, first: 2000, less: 75, least: 1200 }
export const bonuses = [
  { id: 'priest', name: 'Priest', day: 3, level: 3, options: [{ name: 'Healing Touch', note: '+85%', add: (hp: number) => round(hp * .85) }, { name: 'Blessing', note: '+300', add: () => 300 }] },
  { id: 'cleric', name: 'Cleric', day: 8, level: 5, options: [{ name: 'Lifesurge', note: '+2,000', add: () => 2000 }, { name: 'Vitality', note: '+2,500', add: () => 2500 }] },
  { id: 'bishop', name: 'Bishop', day: 11, level: 6, options: [{ name: 'Exaltation', note: '+7,000', add: () => 7000 }, { name: 'Benediction', note: '+6,500', add: () => 6500 }] },
] as const
/** Max HP at every level. Bonuses count from the level they are taken at, before the next level-up. */
export function health(start: number, own: Bonus[], levels = 15): HealthRow[] {
  const { limit, first, less, least } = healthSteps
  const rows: HealthRow[] = []
  let [hp, late] = [start, 0]
  for (let level = 1; level <= levels; level++) {
    let [gain, text] = [0, `Max HP at the start of a run.`]
    if (level > 1) {
      const part = Math.min(1, (level - 1) / 7)
      const [rate, fall] = [.2 + .72 * part, 4 - 1.7 * part]
      const base = round(20 + hp * rate * (limit / (limit + hp)) ** fall)
      const room = limit - hp
      text = `20 + ${hp} * ${rate.toFixed(3)} * (${limit} / ${limit + hp}) ^ ${fall.toFixed(3)} = ${base}`
      if (room <= 0) { const most = Math.max(least, first - less * late++); gain = Math.min(base, most); if (gain < base) text += `, at most ${most} above ${limit} HP` }
      else if (base > room) { gain = room + round((base - room) / 2); text += `, but only half counts above ${limit} HP: ${gain}` }
      else gain = base
    }
    hp += gain
    const taken = own.filter(each => each.level === level)
    const before = hp
    for (const each of taken) hp += each.add(hp)
    rows.push({ level, gain, bonus: hp - before, from: taken, hp, xp: 2 * (level - 1) ** 2 + 50 * (level - 1), income: 5 * level + 40, text })
  }
  return rows
}
/** Compares the formula with the HP at the start of the recorded fights. Only low values, where few results are possible. */
export const healthCheck = (() => {
  const below = 5000
  const possible = new Set<number>()
  for (const start of [500, 400]) for (const add of [null, ...bonuses[0].options.map(option => option.add)]) for (const level of [1, 2, 3, 4])
    for (const { hp, bonus } of health(start, add ? [{ id: 'priest', name: 'Priest', level, add }] : [], 8)) { possible.add(hp); if (bonus) possible.add(hp - bonus) }
  const recorded = [...new Set(fights.flatMap(({ fixture }) => [fixture.player.start_hp, fixture.opponent.start_hp]))].filter(hp => hp < below).sort((a, b) => a - b)
  return { below, possible: [...possible].filter(hp => hp < below).length, recorded, missed: recorded.filter(hp => !possible.has(hp)) }
})()
