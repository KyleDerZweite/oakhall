/** What is known about each rule. The simulator lists its own rules. Below are the ones that this site adds or leaves out. */
import engine from '@oakhall/simulator/rules'
import { items, slots, slotSupport, support, upper } from '../data'

export type Status = 'checked' | 'assumed' | 'missing'
export const statusText: Record<Status, string> = { checked: 'Checked', assumed: 'Assumed', missing: 'Not simulated' }
export type Rule = { name: string; page: string; path: string; status: Status; text: string }
const [shop, chest, health, combat] = ['Shop', 'Chest', 'Health', 'Combat'].map(page => ({ page, path: `/sim/${page.toLowerCase()}/` }))
const modules: Record<string, Pick<Rule, 'name' | 'page' | 'path'>> = {
  shop: { ...shop, name: 'Offers and prices' }, loot: { ...chest, name: 'Chests and presents' }, health: { ...health, name: 'Levels' },
  fight: { ...combat, name: 'Fights' }, placement: { ...combat, name: 'Best order' }, build_code: { ...combat, name: 'Build codes' },
}
const left = [...items.filter(entry => [0, 1, 2, 3].some(star => support(entry, star) === 'missing')), ...slots.filter(slot => slotSupport(slot.id) === 'missing')].map(entry => entry.display_name)
export const rules: Rule[] = [
  ...engine.modules.flatMap(({ module, rules }) => modules[module] ? rules.map(({ name, evidence }): Rule => ({ ...modules[module], status: evidence === 'confirmed' ? 'checked' : 'assumed', text: upper(name) + '.' })) : []),
  { ...shop, name: 'Search', status: 'assumed', text: 'Day, shop level, Luck and the item you own stay the same during a search. Rerolls left only lower the price.' },
  { ...chest, name: 'Packs', status: 'assumed', text: 'Every pack is in play when you open a chest or present.' },
  { ...health, name: 'Max HP from items', status: 'missing', text: 'Max HP that items give you during fights is left out.' },
  { page: 'Item rolls', path: '/stats/rolls/', name: 'Chance of one item', status: 'assumed', text: '7 items per shop, every pack in play and equal odds within a rarity. The rarity odds come from the game.' },
  { ...combat, name: 'Perks', status: 'checked', text: 'Only Chosen, Turtle and Electric change the fight itself. All others give you gold, items or slots before it, so add those to your tower. Electric raises Shock damage, so enter the higher value.' },
  { ...combat, name: 'Encounters', status: 'missing', text: 'They do not change your tower. Enter what they gave you, such as HP, Shield or item stats. Packing Lesson lets the search for the best order turn items.' },
  ...left.length ? [{ ...combat, name: 'Abilities', status: 'missing' as const, text: `Not simulated: ${left.join(', ')}. The Combat page says so when a tower uses one.` }] : [],
]
