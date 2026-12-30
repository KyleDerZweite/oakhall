import { entries, type Entry } from './data'

/** The game version the answers are for. Change it only after going through them again. */
export const writtenFor = 'v0.6.5.6'

/** `[Ink]` links to the wiki entry with that name, and a backtick pair marks a key. */
export type Part = string | { key: string } | { entry: Entry }
export function parts(text: string): Part[] {
  return text.split(/(\[[^\]]+\]|`[^`]+`)/).filter(Boolean).map(part => {
    if (part[0] === '`') return { key: part.slice(1, -1) }
    if (part[0] !== '[') return part
    const name = part.slice(1, -1), entry = entries.find(entry => entry.name === name)
    return entry ? { entry } : name
  })
}
export const plain = (text: string) => text.replace(/[[\]`]/g, '')

/** `list` holds the points below the answer. `also` holds words that players use for it. */
export type Question = { id: string; topic: string; question: string; answer: string; list?: string[]; also?: string }
export const topics = ['Runs and shops', 'Combat', 'Items and perks']
export const questions: Question[] = [
  { id: 'run', topic: topics[0], question: 'How does a run work?', answer: 'Buy items, place them in your 6 tower slots, and fight a build that another player had on the same day.', list: ['10 trophies win the run. You can keep going in Endless.', 'Losing a fight costs lives.'], also: 'beginner start win endless asynchronous' },
  { id: 'stars', topic: topics[0], question: 'What do stars do?', answer: 'Merging copies upgrades an item, up to 2 stars. It keeps the bonus stats of every copy. Upgrading to 3 stars takes a special method.', also: 'merge duplicate upgrade' },
  { id: 'packs', topic: topics[0], question: 'Why should I focus on one or two packs?', answer: 'From level 2, the shop offers more items from packs you already own. Items in your tower and Pouch count, and items with stars count more.', also: 'item bias odds' },
  { id: 'levels', topic: topics[0], question: 'What do I get from a level?', answer: 'Better odds for rare items, more max HP and more gold. You get 40 + 5 × level gold per day, so 70 at level 6.', also: 'xp leveling income' },
  { id: 'pouch', topic: topics[0], question: 'Do items in my inventory or Pouch fight?', answer: 'No. Only items in your tower are active in combat.', also: 'bench' },
  { id: 'lucky-shop', topic: topics[0], question: 'What does Luck do?', answer: 'It raises the chance that a reroll opens a Lucky Shop, up to 25%. It does not change rarity odds.', list: ['You gain 1% on day 3, 2% on days 8 and 11, and 5% on days 16 and 20.'], also: 'lucky shop reroll' },
  { id: 'friends', topic: topics[0], question: 'How do I fight a friend?', answer: 'Turn on Custom Mode under Settings > Gameplay. Then share your build codes.', also: '1v1 custom mode build code' },
  { id: 'permanently', topic: topics[0], question: 'What does the * in Permanently* mean?', answer: 'The bonus usually lasts for the rest of the run. The asterisk marks limits in some modes or events.', also: 'asterisk buff' },

  { id: 'ink', topic: topics[1], question: 'What is Ink for?', answer: '[Ink] sets the cooldown of an item to 100 seconds. This gives its Start of Combat or scaling effects time to build up.', list: ['Ink [Nightfall], scale it with [Dark Necklace], then use a 3-star [Dream Catcher] to set its cooldown to 1 second. [Dark Orb] can trigger it too.', 'On an empty slot, Ink removes the slot buff.'], also: 'cooldown 100' },
  { id: 'multicast', topic: topics[1], question: 'How does Multicast work?', answer: 'Each trigger casts 1 + Multicast times. There is no luck involved and no cap.', list: ['Casts follow each other every 0.1 s, or every 0.05 s at 2x.', 'The number of casts is set when the item triggers. Its cooldown keeps running.', 'An item stops immediately when its charges run out.'], also: 'queue casts' },
  { id: 'soc', topic: topics[1], question: 'What is SoC?', answer: 'Start of Combat. These effects trigger once when a fight begins.', list: ['A [Night Slot] triggers them twice, and [Nightquill] adds 1, 2, 3 or 6 more triggers at 0 to 3 stars.', '[Dark Necklace] triggers them again during the fight.'], also: 'start of combat' },
  { id: 'cooldown', topic: topics[1], question: 'Why did I lose with a faster cooldown?', answer: 'Bows and other ranged items shoot projectiles that need time to land. Melee and Magic hit instantly.', also: 'projectile bow ranged' },
  { id: 'crit', topic: topics[1], question: 'What does Crit over 100% do?', answer: 'Every hit is already a Crit at 100%, but some items still use the extra Crit.', list: ['[Warhorn] turns it into bonus damage for the fight: 1, 2, 4 or 6 times the Crit chance at 0 to 3 stars.', "[M'Arrow] gains 1, 2, 3 or 3 Multicast per full 50% Crit chance.", '[Dragonbone] and [Draconic Spear] use it too.'], also: 'critical cap' },

  { id: '3-star', topic: topics[2], question: 'How do I get a 3-star item?', answer: 'There are three ways to upgrade a 2-star item.', list: [
    '[Crownforge Brew]: use it on the item. Of all Lucky Shops, 4% offer it before day 8, about 3% on days 8 to 11, and about 6% from day 12. A random potion is this brew in 1 of 500 cases.',
    '[Celestia] on day 9: choose Wish for a 2-star item, and it upgrades on day 11. Selling the item before then loses the Wish.',
    '[Merge]: from day 7, this perk turns two 2-star copies into one 3-star item, once per run.',
    '[Enchanter], [Master Alderos], [Starlight Potion], [Mirror Elixir], [Morph Potion] and [Wild Magic] do not upgrade an item to 3 stars.'], also: 'three stars crownforge wish 3star' },
  { id: 'frozen-jaw', topic: topics[2], question: 'Does Frozen Jaw stack?', answer: 'No. Only your [Frozen Jaw] with the most stars counts. Crits deal 2.5, 3, 3.5 or 6 times the damage at 0 to 3 stars.', list: ['It works for all item types and gives no Crit chance itself.', 'A second copy still triggers, which helps Frosty items.'], also: 'crit multiplier' },
  { id: 'unlocks', topic: topics[2], question: 'How do I unlock perks?', answer: 'Casual and Endless count for most perks and achievements. Players often ask about these:', list: [
    '[Gambit]: earn 10 trophies while buying only Epic items. Free items are fine. Potions, candies and other rarities are not, and stealing counts as buying.',
    '[Merge]: earn the 10th trophy with a 3-star item, twice.',
    '[Power]: deal 10,000 damage with one Crit. Endless is the easiest place.',
    '[Electric]: reach 300 Shock Damage in one run.',
    "[Midas' Regards]: pick Random Blessing from [King Midas] on day 9."], also: 'achievement unlock' },
]

export type Control = { group: 'Mouse' | 'Keyboard'; keys: string; on?: string; does: string }
export const controls: Control[] = [
  { group: 'Mouse', keys: '`Right click`', on: 'Item', does: 'Moves it to your tower.' },
  { group: 'Mouse', keys: '`Right click`', on: 'Potion or candy', does: 'Uses it on the last item that got one.' },
  { group: 'Mouse', keys: '`Right click`', on: 'Level up', does: 'Buys exactly the XP for the next level.' },
  { group: 'Mouse', keys: '`Right click`', on: 'Concede', does: 'Turns Auto Concede on or off. The fight plays out and counts as a loss.' },
  { group: 'Mouse', keys: '`Right click` twice', on: 'Reroll', does: 'Rerolls until the next Lucky Shop.' },
  { group: 'Mouse', keys: '`S` + `Right click`', on: 'Item or chest', does: 'Sells it.' },
  { group: 'Mouse', keys: '`S` + `Left click`', on: 'Potion', does: 'Deletes it. You get no gold back.' },
  { group: 'Mouse', keys: '`Scroll` or `Shift` + `Scroll`', on: 'Item', does: 'Shows it with more stars.' },
  { group: 'Keyboard', keys: '`Space`', does: 'Continues, toggles 2x speed, or enters and leaves the shop.' },
  { group: 'Keyboard', keys: '`R`', does: 'Rerolls the shop.' },
  { group: 'Keyboard', keys: '`F`', does: 'Freezes the shop. A reroll still replaces frozen offers.' },
  { group: 'Keyboard', keys: '`Ctrl`', does: 'Sorts your inventory, but not the Pouch.' },
  { group: 'Keyboard', keys: '`T`', does: 'Trains.' },
  { group: 'Keyboard', keys: '`Shift` + `T`', does: 'Quick-trains.' },
]

export type Status = { name: string; icon?: string; path?: string; does: string; normal: string; double: string; shield: string; stacks: string }
export const statuses: Status[] = [
  { name: 'Poison', icon: 'poison', path: '/wiki/effect/poison/', does: 'Deals damage equal to its stacks.', normal: 'Every 1 s', double: 'Every 0.5 s', shield: 'Ignores it', stacks: 'Stay' },
  { name: 'Burn', icon: 'burn', path: '/wiki/effect/burn/', does: 'Deals damage equal to its stacks.', normal: 'Every 0.5 s', double: 'Every 0.25 s', shield: 'Blocked', stacks: 'Lose 1 per tick' },
  { name: 'Bleed', icon: 'bleed', path: '/wiki/effect/bleed/', does: 'Adds its stacks to every hit that deals damage.', normal: 'On hit', double: 'On hit', shield: 'Blocked', stacks: 'Stay' },
  { name: 'Shock', icon: 'shock', path: '/wiki/effect/shock/', does: 'Deals your Shock Damage, which starts at 20.', normal: 'Every 1 s', double: 'Every 0.5 s', shield: 'Blocked', stacks: 'Lose 1 per tick' },
  { name: 'Freeze', does: 'Pauses the cooldown of an item. Cannot be cleansed.', normal: 'For 2 s', double: 'For 2 s, or 1 s if already frozen', shield: 'No effect', stacks: 'Restarts, does not stack' },
  { name: 'Shield', icon: 'block', does: 'Takes damage before HP.', normal: '', double: '', shield: '', stacks: 'Stays, no cap' },
  { name: 'Lifesteal', icon: 'lifesteal', path: '/wiki/effect/lifesteal/', does: 'Heals half of the damage of a hit, Bleed included, rounded up.', normal: 'On hit', double: 'On hit', shield: '', stacks: '' },
  { name: 'Cleanse', does: 'Removes Burn first, then Poison, Bleed and Shock.', normal: '', double: '', shield: '', stacks: '' },
]
/** What Frog Idol gives an item for each of its types. */
export const typeBuffs: { pack: string; buff: string; fight?: string }[] = [
  { pack: 'Arcane', buff: '+1 of a random status effect' }, { pack: 'Witch', buff: '+1 of a random status effect' },
  { pack: 'Crystal', buff: '+1 Bleed' }, { pack: 'Elven', buff: '+1 Poison' }, { pack: 'Flame', buff: '+1 Burn' }, { pack: 'Storm', buff: '+1 Shock' },
  { pack: 'Holy', buff: '+5 Heal' }, { pack: 'Fairy', buff: '+2 Heal' },
  { pack: 'Dark', buff: '+8 damage' }, { pack: 'Goblin', buff: '+8 damage' }, { pack: 'Dragon', buff: '+3 damage and +5% Crit' }, { pack: 'Frosty', buff: '+12% Crit' },
  { pack: 'Vampire', buff: '+1 damage', fight: 'Lifesteal' }, { pack: 'Moon', buff: '', fight: '+1 Multicast' },
]

/** Rating change by trophies at the end of a ranked run, from 0 to 10. */
export const ranks: { name: string; icon: string; from: number; change: number[] }[] = [
  { name: 'Bronze', icon: 'rank_bronze_flag', from: 0, change: [-100, -68, -46, -5, 4, 13, 30, 48, 66, 83, 100] },
  { name: 'Silver', icon: 'rank_silver_flag', from: 1000, change: [-100, -71, -47, -28, -13, 0, 18, 36, 53, 70, 88] },
  { name: 'Gold', icon: 'rank_gold_flag', from: 2000, change: [-100, -75, -54, -36, -22, -9, 7, 22, 38, 56, 75] },
  { name: 'Emerald', icon: 'rank_emerald_flag', from: 3000, change: [-100, -76, -57, -40, -26, -14, 0, 13, 27, 43, 62] },
  { name: 'Diamond', icon: 'rank_diamond_flag', from: 4000, change: [-100, -79, -61, -45, -31, -19, -7, 7, 20, 35, 53] },
  { name: 'Master', icon: 'rank_master_flag', from: 5000, change: [-100, -81, -65, -50, -37, -25, -14, 0, 10, 27, 41] },
  { name: 'Grandmaster', icon: 'rank_grandmaster_flag', from: 6000, change: [-100, -83, -69, -58, -45, -34, -24, -12, 6, 14, 23] },
]

export type Note = { title: string; text: string }
export const modifiers: Note[] = [
  { title: 'Random packs', text: '+20%.' },
  { title: 'Random perks', text: '+20%. You need to unlock the perks first.' },
  { title: 'Stronger enemies', text: 'If their average rating is 500 or more above yours, you gain 20% more and lose 20% less.' },
  { title: 'Weaker enemies', text: 'If their average rating is 500 or more below yours, you gain 20% less and lose 20% more.' },
]
export const problems: Note[] = [
  { title: 'Connection errors', text: 'Update Steam, try it without a VPN or proxy, and allow Oaken Tower.exe in your firewall.' },
  { title: 'Progress is not saved', text: 'Controlled Folder Access in Windows Defender can block the save folder. Allow Oaken Tower.exe there.' },
  { title: 'New PC or Steam Cloud conflict', text: 'Windows keeps the saves in %localappdata%. Back them up before you switch PCs. This also helps with sync conflicts and "Unknown User".' },
  { title: 'Black screen', text: 'Press `Alt` + `Enter` for windowed mode. Then update your graphics driver and verify the game files in Steam.' },
  { title: 'Crash during a run', text: 'The game cannot fully restore a run after a crash. Very high Multicast and late Endless days can freeze it. If it keeps crashing, verify the files under Properties > Installed Files in Steam.' },
  { title: 'Steam Deck and Linux', text: 'Force Proton under Properties > Compatibility. The Steam Deck runs at up to 90 FPS.' },
  { title: 'macOS', text: 'There is no Mac version. Some players use CrossOver.' },
  { title: 'iOS and Android', text: 'There is no mobile version yet, but one is planned. Until then, you can stream from your PC with Steam Link.' },
]
export const details: Note[] = [
  { title: 'Sudden Death', text: 'The first damage comes after about 28 s, or 15 s at 2x and 60 FPS. It starts at 2 and doubles after every 4 hits. Shield blocks it, and the enemy is hit first.' },
  { title: 'Both towers fall at once', text: 'You win, unless Auto Concede is on. The game checks the enemy first. No one can win in the first 0.25 s.' },
  { title: 'Shortest cooldown', text: '1 s, or 0.5 s at 2x. [Astral Hammer] can reach half of that: at 1 star with at least 4 Maces, or at 2 stars.' },
  { title: 'Arrows at 2x', text: 'Cooldowns run twice as fast, but arrows do not fly faster. Their flight time is counted in frames, so speed and FPS can decide a close fight between bows.' },
  { title: 'Multicast at 90 FPS', text: 'At 2x, long Multicast chains should be up to 12.5% faster than at 60 or 120 FPS: 22.5 instead of 20 casts per second. This is not confirmed in a real fight yet.' },
  { title: 'Sudden Death at 120 FPS', text: 'At 2x, it starts about 0.5 s earlier than at 60 FPS, because the pause before the first hit has a fixed number of frames.' },
]
