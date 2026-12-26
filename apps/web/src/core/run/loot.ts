import catalog from '@oakhall/data'
import type { Product } from '@oakhall/simulator'
import { chests, find, packs, pathOf, presents } from '../data'

/** Packs that a run can have. Neutral items are always in the shop, so the simulator does not take that pack. */
export const choosable = packs.filter(pack => pack.id !== 'neutral')
/** Chests and presents open with every pack in play. */
export const everyPack = choosable.map(pack => pack.id)

export type Loot = { id: string; container: Product; name: string; image: string; offers: number; price?: number; note: string }
const mergeNote = (level?: { min?: number; max?: number }) => !level ? '' : level.min && level.max ? `Merge at level ${level.min} to ${level.max}.` : level.min ? `Merge at level ${level.min} or higher.` : `Merge at level ${level.max} or lower.`
export const chestLoot: Loot[] = ['rare', 'epic', 'legendary', 'cursed', 'essence', 'backpack'].map(id => {
  const chest = chests.find(each => each.id === id)!
  return { id, container: { kind: 'chest', id }, name: chest.display_name, image: chest.image!, offers: chest.offers, note: mergeNote(chest.merge_level) }
})
export const presentLoot: Loot[] = presents.map(({ id, display_name, image, offers, price, text }) => ({ id, container: { kind: 'present', id }, name: display_name, image, offers, price, note: text }))

export const keyOf = ({ kind, id }: Product) => `${kind}/${id}`
/** A product as the pages show it. Candies have no wiki page. */
export function reward({ kind, id }: Product): { id: string; name: string; image: string; text: string; rarity?: string; path?: string; kind: string } {
  const entry = find(kind === 'chest' || kind === 'slot' ? `${id}-${kind}` : id)
  if (entry) return { id, name: entry.name, image: entry.image!, text: entry.text, rarity: entry.rarity, path: pathOf(entry), kind }
  const candy = catalog.candy.find(each => each.id === id)!
  return { id, name: candy.display_name, image: candy.image!, text: candy.description, kind }
}
