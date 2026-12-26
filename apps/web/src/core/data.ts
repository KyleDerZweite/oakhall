import catalog from '@oakhall/data';
import type { Side } from '@oakhall/simulator';
import engine from '@oakhall/simulator/rules';
import type { Batch } from './fight';

export type Stats = Record<string, number | undefined>
export type Item = {
  id: string; display_name: string; image: string; rarity: string; damage_type?: string; tags: string[]; packs: string[]
  aliases?: string[]; availability: string; abilities: Record<string, string | undefined>; star_stats: Record<string, Stats>
}
type FightSlot = { slot_index: number; slot_kind?: string; item?: FightItem | null }
export type FightItem = { slug: string; tier: number; cooldown?: number; damage?: number; crit_percent?: number; debuffs?: Record<string, number> }
export type FightSide = { start_hp: number; end_hp: number; slots: FightSlot[] }
export type Fight = {
  id: string
  fixture: { winner?: Side | 'draw'; duration_sec?: number; player: FightSide; opponent: FightSide }
}

export const { version, revision } = catalog
export const sourceUrl = 'https://github.com/KyleDerZweite/oakentower-rs/tree/' + revision
export const items = catalog.items as unknown as Item[]
// Shards give an amount the catalog does not know. Their text has a placeholder for it.
for (const { abilities } of items) for (const star in abilities) abilities[star] = abilities[star]?.replace('+{stat} ', '')
// Items and potions call the Frost pack Frosty. The site uses the name of the pack itself.
const packNames: Record<string, string> = { Frosty: 'Frost' }
for (const entry of [...items, ...catalog.potions]) entry.packs = entry.packs.map(pack => packNames[pack] ?? pack)
export const fights = catalog.fights as unknown as Fight[]
export const packs = catalog.packs as { id: string; display_name: string; image: string | null; items: string[] }[]
export const perks = catalog.perks
export const slots = catalog.slots
export const chests = catalog.chests
export const presents = catalog.presents as unknown as { id: string; display_name: string; price: number; offers: number; text: string; image: string; pool: string[] }[]
export const encounters = catalog.encounters as unknown as { id: string; first_day: number | null; options: { locale_key: string; effects: { kind: string; rule?: string }[] }[] }[]
export const item = (id: string) => items.find(entry => entry.id === id) ?? items[0]

export const kinds = {
  item: 'Items', potion: 'Potions', perk: 'Perks', encounter: 'Encounters', slot: 'Slots', effect: 'Effects', pack: 'Packs', chest: 'Chests', present: 'Presents',
} as const
export type Kind = keyof typeof kinds
export const isKind = (kind: string): kind is Kind => kind in kinds
/** Singular names, as used for one entry. */
export const kindName: Record<Kind, string> = { item: 'Item', potion: 'Potion', perk: 'Perk', encounter: 'Encounter', slot: 'Slot', effect: 'Effect', pack: 'Pack', chest: 'Chest', present: 'Present' }
/** One wiki page. Slots, packs and chests share IDs with other records, so their ID here has a suffix. The URL uses `ref`. */
export type Entry = {
  id: string; ref: string; kind: Kind; name: string; image: string | null
  /** What it does, in one or two sentences. */
  text: string
  /** Short facts next to the name, such as rarity or cost. */
  facts: [string, string][]
  rarity?: string; tags: string[]; packs: string[]; cost?: number; day?: number | null; item?: Item; links: string[]
}

/** Drops the sentence that only repeats what the page is about. */
const trim = (name: string, text: string) => {
  const rest = text.replace(/^.*? is an? (perk|encounter) in Oaken Tower(, first appearing on day \d+)?\.\s*/, '')
    .replace(/^Seasonal encounter appearing on day \d+\.\s*/, '')
  return rest || name
}
export const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
export const label = (key: string) => key.replaceAll('_', ' ')
export const number = (value: number, digits = 0) => value.toLocaleString('en', { maximumFractionDigits: digits })
export const chance = (value: number) => value === 0 ? '0%' : value < .001 ? '<0.1%' : number(value * 100, value < .1 ? 2 : 1) + '%'

const base = { tags: [] as string[], packs: [] as string[], links: [] as string[] }
const range = (level?: { min?: number; max?: number }) => !level ? undefined : level.min && level.max ? `${level.min} to ${level.max}` : level.min ? `${level.min} and up` : `up to ${level.max}`

export const entries: Entry[] = [
  ...items.map((entry): Entry => ({
    id: entry.id, ref: entry.id, kind: 'item', name: entry.display_name, image: entry.image, item: entry, rarity: entry.rarity,
    text: ability(entry, 0) ?? 'No ability text on record.', tags: entry.tags, packs: entry.packs, cost: entry.star_stats[0].cost, links: [],
    facts: [['Rarity', entry.rarity], ['Type', entry.damage_type ?? 'Unknown'], ['Tags', entry.tags.join(', ') || 'None'], ['Packs', entry.packs.join(', ') || 'None'], ['Found in', upper(label(entry.availability))]],
  })),
  ...catalog.potions.map((entry): Entry => ({
    ...base, id: entry.id, ref: entry.id, kind: 'potion', name: entry.display_name, image: entry.image, text: entry.ability, cost: entry.cost, packs: entry.packs,
    facts: [['Class', entry.consumable_class], ['Cost', entry.cost + ' gold'], ['Packs', entry.packs.join(', ') || 'None'], ['Kind', entry.type.replace('-', ' ')]],
  })),
  ...[...perks].sort((a, b) => +a.id.slice(4) - +b.id.slice(4)).map((entry): Entry => ({
    ...base, id: entry.id, ref: entry.id, kind: 'perk', name: entry.display_name.split(' ').map(word => word[0] + word.slice(1).toLowerCase()).join(' '),
    image: entry.image, text: trim(entry.display_name, entry.description), facts: [['Chosen', 'Day 1']],
  })),
  ...[...catalog.encounters].sort((a, b) => (a.first_day ?? 99) - (b.first_day ?? 99)).map((entry): Entry => ({
    ...base, id: entry.id, ref: entry.id, kind: 'encounter', name: entry.display_name, image: entry.image, text: trim(entry.display_name, entry.description), day: entry.first_day,
    facts: [['First day', entry.first_day ? 'Day ' + entry.first_day : 'After your first death']],
  })),
  ...slots.map((entry): Entry => ({
    ...base, id: entry.id + '-slot', ref: entry.id, kind: 'slot', name: entry.display_name, image: entry.image, text: entry.effect + '.',
    facts: [['Applies to', entry.applies_to], ['Scaling', entry.scaling], ['Category', entry.category]],
  })),
  ...catalog.effects.map((entry): Entry => ({ ...base, id: entry.id, ref: entry.id, kind: 'effect', name: entry.display_name, image: entry.image, text: entry.description, facts: [] })),
  ...packs.map((entry): Entry => ({
    ...base, id: entry.id + '-pack', ref: entry.id, kind: 'pack', name: entry.display_name, image: entry.image, text: `${entry.items.length} items belong to this pack.`,
    facts: [['Items', String(entry.items.length)]], links: entry.items,
  })),
  ...chests.map((entry): Entry => ({
    ...base, id: entry.id + '-chest', ref: entry.id, kind: 'chest', name: entry.display_name, image: entry.image, rarity: entry.rarity,
    text: entry.offers ? `Shows ${entry.offers} of ${entry.candidates?.length} candidates. You keep ${entry.selections}.` : `An item that pays out when sold. ${entry.on_sale?.[0] ?? ''}`,
    facts: [...(range(entry.merge_level) ? [['Merge at level', range(entry.merge_level)!] as [string, string]] : []), ['Offers', String(entry.offers)]],
    links: entry.candidates ?? (entry.linked_item ? [entry.linked_item] : []),
  })),
  ...presents.map((entry): Entry => ({
    ...base, id: entry.id, ref: entry.id, kind: 'present', name: entry.display_name, image: entry.image, cost: entry.price,
    text: `${entry.text} Shows ${entry.offers} rewards. You keep one.`, facts: [['Cost', entry.price + ' gold'], ['Offers', String(entry.offers)]],
    links: [...new Set(entry.pool)],
  })),
]
const byId = new Map(entries.map(entry => [entry.id, entry]))
export const find = (id: string) => byId.get(id)
/** The page of an entry, such as /wiki/item/fire_orb/. The index of a kind is its parent, /wiki/item/. */
export const pathOf = ({ id }: { id: string }) => { const entry = byId.get(id)!; return `/wiki/${entry.kind}/${entry.ref}/` }
export const kindPath = (kind: Kind) => `/wiki/${kind}/`
export const findPage = (kind: string, ref: string) => entries.find(entry => entry.kind === kind && entry.ref === ref)
/** Entries that hold other entries and hand some of them out. */
export const isLoot = (entry: Entry) => entry.kind === 'chest' || entry.kind === 'present'

/** The latest description at or below a star level. An ability that only starts at a higher level says so. */
export function ability(entry: Item, star: number) {
  for (let level = star; level >= 0; level--) if (entry.abilities[level]) return entry.abilities[level]
  const first = [1, 2, 3].find(level => entry.abilities[level])
  return first === undefined ? undefined : `From ${stars(first)}: ${entry.abilities[first]}`
}

export const rarities = ['Common', 'Rare', 'Epic', 'Legendary', 'Special', 'Forged', 'Cursed', 'Unobtainable']
export const statKeys = ['damage', 'cooldown', 'multicast', 'crit', 'charges', 'shield', 'heal', 'burn', 'bleed', 'poison', 'shock', 'cost']
const icons: Record<string, string> = { cooldown: 'cooldown', multicast: 'multicast', crit: 'crit', charges: 'charge', shield: 'block', heal: 'heal', burn: 'burn', bleed: 'bleed', poison: 'poison', shock: 'shock', cost: 'gold', health: 'health', level: 'level' }
export const statIcon = (key: string, type?: string) => `/sprites/ui/${key === 'damage' ? (type === 'Ranged' ? 'ranged_damage' : 'melee_damage') : icons[key] ?? 'level'}.webp`
/** Stats an item has at a star level, in a fixed order. */
export const statsOf = (entry: Item, star: number) => statKeys.flatMap(key => {
  const value = entry.star_stats[star]?.[key]
  return value === undefined ? [] : [[key, value] as [string, number]]
})
export function stars(star: number) { return `${star} ${star === 1 ? 'star' : 'stars'}` }
export const unit = (key: string) => key === 'cooldown' ? ' s' : key === 'crit' ? '%' : ''

/** Damage per second. Items with charges stop after a few triggers, so they have a burst instead. */
export const rate = (item: Item, star: number) => { const { damage, cooldown, charges } = item.star_stats[star]; return damage && cooldown && !charges ? damage / cooldown : undefined }
/** All the damage an item with charges deals before they run out. */
export const burst = (item: Item, star: number) => { const { damage, charges } = item.star_stats[star]; return damage && charges ? damage * charges : undefined }

/** Items that share the most with this one: packs first, then tags. */
export function related(entry: Entry, count = 8) {
  if (!entry.item) return []
  const score = (other: Item) => other.packs.filter(pack => pack !== 'Neutral' && entry.packs.includes(pack)).length * 2 + other.tags.filter(tag => entry.tags.includes(tag)).length
  return items.filter(other => other.id !== entry.id && score(other)).sort((a, b) => score(b) - score(a)).slice(0, count).map(other => find(other.id)!)
}
/** Items whose ability text names this entry, one of its packs or tags. */
export function mentions(entry: Entry) {
  const words = entry.kind === 'item' ? [...entry.packs.filter(pack => pack !== 'Neutral'), ...entry.tags] : [entry.kind === 'slot' ? upper(entry.ref) : entry.name]
  const test = new RegExp(`\\b(${words.map(word => word.replace(/[^\w ]/g, '.')).join('|')})s?\\b`)
  return words.length ? items.filter(other => other.id !== entry.id && test.test(Object.values(other.abilities).join(' '))).map(other => find(other.id)!) : []
}
/** Entries that the text of a perk, encounter or potion names, such as the item a perk starts with. */
export const named = (entry: Entry) => entry.item || isLoot(entry) ? [] : entries.filter(other => other.id !== entry.id && ['item', 'slot', 'effect', 'potion'].includes(other.kind) && new RegExp(`\\b${other.name.replace(/[^\w ]/g, '.')}\\b`).test(entry.text))
/** Records of the same kind that compete with this one: encounters of the same day, potions and slots of the same class. */
export function siblings(entry: Entry) {
  const [key, value] = entry.facts.find(([name]) => ['First day', 'Class', 'Category'].includes(name)) ?? []
  const list = key ? entries.filter(other => other.id !== entry.id && other.kind === entry.kind && other.facts.some(([name, same]) => name === key && same === value))
    : entry.kind === 'effect' ? entries.filter(other => other.kind === 'effect' && other.id !== entry.id) : []
  const title = key === 'First day' ? (entry.day ? `Also from day ${entry.day}` : 'After your first death') : key === 'Class' ? `Also in the class ${value}` : key === 'Category' ? `Other slots: ${value}` : 'Other effects'
  return { title, list }
}

/** Chests and presents that can hold an item or potion. */
export const holders = (entry: Entry) => entry.kind !== 'item' && entry.kind !== 'potion' ? [] : entries.filter(other => isLoot(other) && other.links.includes(entry.ref))

export type Sort = 'name' | 'cost' | 'rarity' | (string & {})
export type Query = { text: string; kind: Kind | null; rarity: string | null; pack: string | null; tag: string | null; stat: string | null; type: string | null; sort: Sort; /** What the list is grouped by. */ group: string | null }
export const emptyQuery: Query = { text: '', kind: 'item', rarity: null, pack: null, tag: null, stat: null, type: null, sort: 'name', group: null }
export const tags = [...new Set(items.flatMap(entry => entry.tags))].sort()

export function search(query: Query) {
  const words = query.text.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const wanted = query.text.trim().toLowerCase()
  const found = entries.filter(entry => {
    if (query.kind && entry.kind !== query.kind) return false
    if (query.rarity && entry.rarity !== query.rarity) return false
    if (query.pack && !entry.packs.includes(query.pack)) return false
    if (query.tag && !entry.tags.includes(query.tag)) return false
    if (query.type && entry.item?.damage_type !== query.type) return false
    if (query.stat && !(entry.item?.star_stats[0][query.stat])) return false
    const text = [entry.name, entry.text, entry.rarity, ...entry.tags, ...entry.packs, ...entry.item?.aliases ?? []].join(' ').toLowerCase()
    return words.every(word => text.includes(word))
  })
  const { sort } = query
  // Name matches come before matches in tags, packs or the ability text.
  const rank = (entry: Entry) => !wanted ? 0 : entry.name.toLowerCase().startsWith(wanted) ? 0 : entry.name.toLowerCase().includes(wanted) ? 1 : 2
  const value = (entry: Entry) => sort === 'cost' ? entry.cost ?? -1 : sort === 'rarity' ? -rarities.indexOf(entry.rarity ?? '') : entry.item?.star_stats[0][sort] ?? -1
  return found.sort((a, b) => rank(a) - rank(b) || (sort === 'name' ? 0 : sort === 'cooldown' ? (value(a) < 0 ? 1e9 : value(a)) - (value(b) < 0 ? 1e9 : value(b)) : value(b) - value(a)))
}

/* Shop odds */
/** Percentages from the shop crate of oakentower-rs: Common, Rare, Epic, Legendary for levels 1 to 7. */
export const shopOdds = engine.shop_odds.map(({ common, rare, epic, legendary }) => [common, rare, epic, legendary])
/** Luck a run has from each day on, without rewards that add more. */
export const luckByDay = engine.luck.days.map(({ day, total }) => ({ day, luck: total }))
export const maxLuck = engine.luck.max
export const shopRarities = rarities.slice(0, 4)
export const shopSize = 7
export const pool = shopRarities.map(rarity => items.filter(entry => entry.availability === 'shop_pool' && entry.rarity === rarity))
/** Chance that one shop position holds this item. Assumes that all items of a rarity are equally likely. */
export function rollChance(entry: Item, level: number) {
  const row = shopRarities.indexOf(entry.rarity)
  return entry.availability !== 'shop_pool' || row < 0 ? 0 : shopOdds[level - 1][row] / 100 / pool[row].length
}
/** Chance to see it at least once in a number of shops. */
export const seenChance = (roll: number, shops: number, size = shopSize) => 1 - (1 - roll) ** (shops * size)

/* What the simulator covers */
export type Support = 'simulated' | 'outside' | 'missing'
const coverage: Record<string, Support> = { no_ability: 'simulated', simulated: 'simulated', out_of_combat: 'outside', unsupported: 'missing' }
const itemRules = new Map(engine.items.map(({ id, stars }) => [id, stars]))
const slotRules = new Map(engine.slots.map(slot => [slot.id, slot]))
/** Whether a fight includes the ability. `outside` means that it only does something between fights. */
export const support = (entry: Item, star: number) => coverage[itemRules.get(entry.id)![star].support]
export const slotSupport = (id: string) => coverage[slotRules.get(id)?.support ?? 'simulated']
/** The day picker ends here. */
const lastDay = 99
/** Bonus of a slot for each day from day 1 on, if it grows during a run. */
export const slotGrowth = (id: string) => {
  const values = slotRules.get(id)?.values ?? []
  return values.length > 1 ? Array.from({ length: lastDay }, (_, n) => values.findLast(({ from_day }) => from_day <= n + 1)?.value ?? 0) : null
}
/** The effect of a slot with its value on one day. */
export const slotEffect = (id: string, day: number) => { const { effect } = slots.find(slot => slot.id === id)!; const value = slotGrowth(id)?.[day - 1]; return value ? effect.replace(/\d+/, String(value)) + ` on day ${day}` : effect }

/** Behavior of the game that looks unintended. The simulator repeats all of it. */
export const quirks = engine.quirks

/* Simulator accuracy */
export type Verdict = 'exact' | 'inside' | 'outside' | 'winner'
export const verdictText: Record<Verdict, string> = {
  exact: 'Exact HP in every simulated fight', inside: 'Recorded HP is within the simulated range', outside: 'Right winner, but the HP is off', winner: 'Wrong winner',
}
/** Compares the HP lead of the player with the recording, as a share of the larger tower. */
export function compare({ fixture }: Fight, batch: Batch) {
  const scale = Math.max(fixture.player.start_hp, fixture.opponent.start_hp)
  const recorded = fixture.player.end_hp - fixture.opponent.end_hp
  const leads = batch.samples.map(([player, opponent]) => player - opponent)
  const mean = leads.reduce((sum, lead) => sum + lead, 0) / leads.length
  const low = Math.min(...leads)
  const high = Math.max(...leads)
  const same = batch.samples.every(([player, opponent]) => Math.round(player) === fixture.player.end_hp && Math.round(opponent) === fixture.opponent.end_hp)
  const rate = fixture.winner === 'player' ? batch.wins / batch.fights : fixture.winner === 'opponent' ? batch.losses / batch.fights : 1
  const verdict: Verdict = same ? 'exact' : rate < .5 ? 'winner' : low <= recorded && recorded <= high ? 'inside' : 'outside'
  return { verdict, recorded, mean, low, high, residual: (mean - recorded) / scale, from: (low - recorded) / scale, to: (high - recorded) / scale }
}
