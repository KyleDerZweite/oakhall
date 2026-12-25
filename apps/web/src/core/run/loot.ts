import catalog from '@oakhall/data'
import { chests, find, pathOf, presents, shopRarities } from '../data'
import type { Rng } from './rng'
import { shopPool } from './shop'

/** Takes different entries from a list. */
export function draw<T>(list: readonly T[], count: number, rng: Rng): T[] {
  const left = [...list]
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(rng.inclusive(0, left.length - 1), 1)[0])
}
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
export function open(loot: Loot, offers: number, rng: Rng): string[] {
  let at = rng.unit()
  const pool = loot.pools.find(({ chance }) => (at -= chance) < 0) ?? loot.pools.at(-1)!
  return draw(pool.list, offers, rng).map(ids => rng.pick(ids))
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
/** Openings until a reward is offered for the first time. */
export function openingsUntil(loot: Loot, offers: number, id: string, rng: Rng, limit = 5000) {
  for (let count = 1; count <= limit; count++) if (open(loot, offers, rng).includes(id)) return count
  return Infinity
}
