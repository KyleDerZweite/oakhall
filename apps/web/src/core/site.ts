import { entries,kindPath,kinds,quirks,type Kind } from './data';

export type SectionId = 'sim' | 'wiki' | 'stats' | 'oakspire' | 'exchange' | 'faq'
export type Link = { name: string; path: string; text: string; image: string; count?: number; /** A shorter name for the browser tab. */ tab?: string }
/** A section of the site. Its path is a start page of its own, the links are the pages below it. A section without links is a single page. */
export type Section = { id: SectionId; name: string; path: string; text: string; image: string; links: Link[]; /** Name of the start page in the tabs. */ start?: string }

const kindInfo: Record<Kind, [text: string, image: string]> = {
  item: ['Abilities and numbers at every star level', '/sprites/ui/melee_damage.webp'],
  potion: ['What each one does and costs', '/sprites/potions/wrath_potion.webp'],
  perk: ['Your choice on day 1', entries.find(entry => entry.kind === 'perk')!.image!],
  encounter: ['Who appears on which day', entries.find(entry => entry.kind === 'encounter')!.image!],
  slot: ['Special places in the tower', entries.find(entry => entry.kind === 'slot' && entry.ref === 'frog')!.image!],
  effect: ['Burn, Bleed, Poison and more', '/sprites/ui/burn.webp'],
  pack: ['Items that belong together', '/pack.svg'],
  chest: ['What can be inside', '/sprites/chest/legendary.webp'],
  present: ['Rewards for each color', '/sprites/presents/red_present.webp'],
}
export const sections: Section[] = [
  { id: 'sim', name: 'Simulator', path: '/sim/', text: 'Try it here before you try it in a run.', image: '/sprites/ui/melee_damage.webp', links: [
    { name: 'Combat', path: '/sim/combat/', text: 'Two towers, one fight', image: '/sprites/ui/melee_damage.webp' },
    { name: 'Shop', path: '/sim/shop/', text: 'Reroll and count the gold', image: '/sprites/ui/gold.webp' },
    { name: 'Chest', path: '/sim/chest/', text: 'What a merge can give you', image: '/sprites/chest/legendary.webp' },
    { name: 'Present', path: '/sim/present/', text: 'Unwrap all eight presents', image: '/sprites/presents/red_present.webp' },
    { name: 'Health', path: '/sim/health/', text: 'Max HP at every level', image: '/sprites/ui/health.webp' },
    { name: 'Leveling', path: '/sim/leveling/', text: 'When to buy XP', image: '/sprites/ui/level.webp' },
  ] },
  { id: 'wiki', name: 'Wiki', path: '/wiki/', text: 'Everything in the game, with its numbers.', image: '/sprites/potions/wrath_potion.webp', links:
    (Object.keys(kinds) as Kind[]).map(kind => ({ name: kinds[kind], path: kindPath(kind), text: kindInfo[kind][0], image: kindInfo[kind][1], count: entries.filter(entry => entry.kind === kind).length })) },
  { id: 'stats', name: 'Stats', path: '/stats/', text: 'Odds, comparisons and simulator accuracy.', image: '/sprites/ui/crit.webp', links: [
    { name: 'Item rolls', tab: 'Rolls', path: '/stats/rolls/', text: 'Estimated chance to see an item', image: '/sprites/ui/gold.webp' },
    { name: 'Item comparison', tab: 'Compare', path: '/stats/items/', text: `Top items by any stat`, image: '/sprites/ui/cooldown.webp' },
    { name: 'Packs and rarities', tab: 'Packs', path: '/stats/packs/', text: 'What each pack is good at', image: '/pack.svg' },
    { name: 'Rewards', path: '/stats/rewards/', text: 'Which chest or present holds it', image: '/sprites/presents/red_present.webp' },
    { name: 'Simulator accuracy', tab: 'Accuracy', path: '/stats/accuracy/', text: `How closely the simulator reproduces recorded fights`, image: '/sprites/ui/crit.webp' },
    { name: 'Game quirks', tab: 'Quirks', path: '/stats/quirks/', text: `${quirks.length} things the game probably does by mistake`, image: '/sprites/ui/skull.webp' },
    { name: 'Method and limits', tab: 'Method', path: '/about/', text: 'Where the numbers come from', image: '/sprites/ui/level.webp' },
  ] },
  { id: 'oakspire', name: 'Oakspire', path: '/oakspire/', text: 'Player stats', image: '/sprites/encounters/chronomancer.webp', links: [
    { name: 'Picked items', tab: 'Items', path: '/oakspire/items/', text: 'Bought on day 1 or kept to the end', image: '/sprites/ui/melee_damage.webp' },
    { name: 'Picked packs', tab: 'Packs', path: '/oakspire/packs/', text: 'How often, and how often they win', image: '/pack.svg' },
    { name: 'Averages by run day', tab: 'Run days', path: '/oakspire/days/', text: 'Fights, levels, HP and gold', image: '/sprites/ui/level.webp' },
    { name: 'Progress', path: '/oakspire/progress/', text: 'How results change by date', image: '/sprites/ui/income.webp' },
    { name: 'Latest runs', tab: 'Runs', path: '/oakspire/runs/', text: 'Casual and Ranked, with the final tower', image: '/sprites/ui/health.webp' },
  ] },
  { id: 'exchange', name: 'Exchange', path: '/exchange/', text: 'Custom 1v1 without copying build codes. Coming soon.', image: '/sprites/encounters/salesman.webp', links: [] },
  { id: 'faq', name: 'FAQ', path: '/faq/', text: 'Short answers to common questions.', image: '/sprites/ui/star_tier_3.webp', start: 'Questions', links: [
    { name: 'Controls', path: '/faq/controls/', text: 'Mouse and keyboard shortcuts', image: '/sprites/ui/charge.webp' },
    { name: 'Status effects', tab: 'Status', path: '/faq/status/', text: 'Burn, Shield and type buffs compared', image: '/sprites/ui/burn.webp' },
    { name: 'Ranked rating', tab: 'Rating', path: '/faq/rating/', text: 'Points for each result by rank', image: '/sprites/ui/rank_gold_flag.webp' },
    { name: 'Troubleshooting', path: '/faq/help/', text: 'Crashes, saves and other systems', image: '/sprites/ui/skull.webp' },
    { name: 'Fine details', tab: 'Details', path: '/faq/details/', text: 'Sudden Death, ties and FPS', image: '/sprites/ui/cooldown.webp' },
  ] },
]
/** Other sites about the game. None of them belongs to Oakhall. */
export const elsewhere = [
  { name: 'Oaken Tower Discord', url: 'https://discord.gg/ahwc23Nj9n', text: 'Official Discord server', image: '/links/discord.svg' },
  { name: 'oaken.gg', url: 'https://www.oaken.gg', text: 'Community builds', image: '/links/oaken-gg.png' },
  { name: 'Oaken Tower Wiki', url: 'https://oakentower.wiki.gg', text: 'Items and mechanics', image: '/links/wiki-gg.svg' },
  { name: 'Oakdle', url: 'https://www.oakdle.com', text: 'Daily guessing game', image: '/links/oakdle.png' },
]
/** Pages of the studio that makes the game. */
export const developer = [
  { name: 'Website', url: 'https://www.bocarystudios.com/', image: '/links/bocary-studios.png' },
  { name: 'Steam', url: 'https://store.steampowered.com/developer/bocarystudios', image: '/links/steam.svg' },
  { name: 'YouTube', url: 'https://www.youtube.com/@Bocary_', image: '/links/youtube.svg' },
  { name: 'X', url: 'https://x.com/BocaryStudios', image: '/links/x.svg' },
  { name: 'itch.io', url: 'https://bocary.itch.io/', image: '/links/itch-io.svg' },
]
/** Legal pages of the operator. They cover the subdomains too and are in German. */
export const legal = [
  { name: 'Impressum', url: 'https://kylehub.dev/impressum/' },
  { name: 'Privacy', url: 'https://kylehub.dev/datenschutz/' },
  { name: 'Terms', url: 'https://kylehub.dev/agb/' },
]
export const repositoryUrl = 'https://github.com/KyleDerZweite/oakhall'
export const elsewhereTitle = 'More Oaken Tower'
export const tabTitle = (name: string) => name === 'Oakhall' ? name : name + ' · Oakhall'
export const section = (id: SectionId) => sections.find(each => each.id === id)!
