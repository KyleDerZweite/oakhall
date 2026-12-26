/**
 * Rules we stand in for until oakentower-rs has them. Each one names the file that a crate can replace.
 * When a rule moves, delete its code here and its entry, and the Method page follows.
 */
import { items, slots, slotSupport, support } from '../data'

export type Status = 'checked' | 'older' | 'assumed' | 'missing'
export const statusText: Record<Status, string> = { checked: 'Checked', older: 'From an older game version', assumed: 'Our assumption', missing: 'Not simulated' }
export type Rule = { name: string; page: string; path: string; status: Status; text: string; file?: string }
const [shop, chest, present, health, combat] = ['Shop', 'Chest', 'Present', 'Health', 'Combat'].map(page => ({ page, path: `/sim/${page.toLowerCase()}/` }))
const left = [...items.filter(entry => [0, 1, 2, 3].some(star => support(entry, star) === 'missing')), ...slots.filter(slot => slotSupport(slot.id) === 'missing')].map(entry => entry.display_name)
export const rules: Rule[] = [
  { ...shop, name: 'Random numbers', status: 'checked', file: 'rng.ts', text: 'Same generator as in the game. It gives the same numbers as the one in oakentower-rs.' },
  { ...shop, name: 'Order of the rolls', status: 'assumed', file: 'shop.ts', text: 'We do not know in which order a reroll uses its random numbers. The game also takes some of them for visual effects. So a seed repeats a result here, but cannot predict your game.' },
  { ...shop, name: 'Reroll price', status: 'checked', file: 'shop.ts', text: 'It rises after 15 paid rerolls and resets every day.' },
  { ...shop, name: 'First shop of a day', status: 'assumed', file: 'shop.ts', text: 'It is free and never a Lucky Shop.' },
  { ...shop, name: 'Luck', status: 'older', file: 'shop.ts', text: 'Luck is the chance that a reroll gives a Lucky Shop. 1 in 1,000 Lucky Shops is the hidden one.' },
  { ...shop, name: 'Kinds of Lucky Shops', status: 'assumed', file: 'shop.ts', text: 'All 35 are equally likely, and so is every item that fits the text. We do not know the real odds.' },
  { ...shop, name: 'Unknown Lucky Shops', status: 'missing', file: 'shop.ts', text: 'For 8 of them we do not know the offers or prices. They show normal offers and say so.' },
  { ...shop, name: 'Search over many days', status: 'assumed', file: 'shop.ts', text: 'Shop level and Luck stay the same every day.' },
  { ...shop, name: 'Copies per star', status: 'checked', file: 'shop.ts', text: 'Three copies make 1 star, six make 2 stars.' },
  { ...chest, name: 'Odds inside chests', status: 'assumed', file: 'loot.ts', text: 'Every reward of a chest is equally likely.' },
  { ...present, name: 'Odds inside presents', status: 'assumed', file: 'loot.ts', text: 'Every reward of a present is equally likely. The Leftover Package picks one of four rarities first, each equally likely. Some presents hold certain rewards only part of the time.' },
  { ...health, name: 'Max HP per level', status: 'checked', file: 'health.ts', text: 'Compared with the start HP of the recorded fights. The Health page shows the result. Growth slows down above 20,000 HP.' },
  { ...health, name: 'Max HP from items', status: 'missing', text: 'Max HP that items give you during fights is left out.' },
  { ...health, name: 'Income', status: 'older', file: 'health.ts', text: '45 gold at level 1, and 5 more for each level.' },
  { page: 'Item rolls', path: '/stats/rolls/', name: 'Chance of one item', status: 'assumed', text: '7 items per shop, every pack in play and equal odds within a rarity. The rarity odds come from the game.' },
  { ...combat, name: 'Shards', status: 'missing', text: 'We do not know how fast they grow.' },
  { ...combat, name: 'Perks', status: 'checked', text: 'Only Chosen and Turtle change the fight itself. All others give you gold, items or slots before it, so add those to your tower.' },
  { ...combat, name: 'Encounters', status: 'missing', text: 'They are saved with a build, but do not change the fight. Enter what they gave you, such as HP or item stats.' },
  { ...combat, name: 'Abilities', status: 'missing', text: `Not simulated: ${left.join(', ')}. The Combat page says so when a tower uses one.` },
  { ...combat, name: 'Direction of items', status: 'assumed', text: 'Items that face another item always face their usual direction.' },
  { ...combat, name: 'Best order', status: 'assumed', text: 'Every order fights a target that never falls, at 1x speed. The score is half the damage per second of the first 10 seconds, half that of the 20 seconds after, plus a quarter of what permanent gains add to the next fight. The search leaves out changed Shock damage, Midas\' Goblet and Moon Knife at 3 stars.' },
]
