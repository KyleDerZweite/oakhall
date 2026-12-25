import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ArrowLeftRight, ArrowRight, Check, Link2, Search, Trash2, X } from 'lucide-react'
import { batch as runBatch, type Batch, type Side } from '@oakhall/simulator'
import {
  ability, chance, compare, emptyQuery, entries, fights, find, isLoot, items, kindName, kinds, kindPath, label, mentions, named, number, packs, pathOf, perks, pool, rarities, related, rollChance, search, seenChance, siblings, stars, version,
  shopOdds, shopRarities, shopSize, slots, statIcon, statKeys, statsOf, tags, unit, upper, type Entry, type Item, type Kind, type Query, type Verdict
} from './data'
import { actions, keyOf, meetDays, recorded, rival, runs, shareLink, sideName, slotName, summary, useCombat, type Result, type Spot, type Tower } from './combat'
import { Scroll } from './scroll'
import { Choice, Picker, Slider, Stepper } from './ui'

export const Pips = ({ star }: { star: number }) => <span className="pips" aria-label={stars(star)}>{[1, 2, 3].map(n => <i key={n} data-on={n <= star || undefined} />)}</span>
export const starOptions = [0, 1, 2, 3].map(value => ({ value, name: <>{value}<i className="star" /></>, title: stars(value) }))

/* Combat */
let dragged: Spot | string | null = null
export function SlotButton({ side, slot }: Spot) {
  const state = useCombat()
  const own = side === 'player' ? state.player : rival(state)
  const fixed = side === 'opponent' && state.mode === 'oak'
  const placed = own.items[slot]
  const entry = placed && find(placed.id)!.item!
  const kind = own.kinds[slot]
  const chosen = !fixed && state.spot.side === side && state.spot.slot === slot
  const [over, setOver] = useState(false)
  const stats = placed && { ...entry!.star_stats[placed.star], ...placed.stats }
  const drop = (event: React.DragEvent) => {
    event.preventDefault()
    setOver(false)
    if (typeof dragged === 'string') actions.place(dragged, { side, slot })
    else if (dragged) actions.move(dragged, { side, slot })
    dragged = null
  }
  return <button type="button" className="slot" disabled={fixed} data-side={side} data-slot={slot} data-rarity={entry?.rarity} data-empty={!placed || undefined} data-over={over || undefined} data-kind={kind === 'normal' ? undefined : kind}
    aria-pressed={chosen} aria-label={`Slot ${slot + 1}: ${entry ? `${entry.display_name}, ${stars(placed!.star)}` : 'empty'}${kind === 'normal' ? '' : ', ' + slotName(kind)}`}
    draggable={!!placed && !fixed} onDragStart={event => { dragged = { side, slot }; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', placed!.id) }}
    onDragOver={event => { if (dragged && !fixed) { event.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={drop} onDragEnd={() => { dragged = null }}
    onClick={() => actions.select({ side, slot })}
    onKeyDown={event => {
      if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); actions.remove({ side, slot }) }
      if (/^[0-3]$/.test(event.key) && placed) actions.edit({ side, slot }, { star: +event.key, stats: {} })
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[event.key]
      const next = slot + (step ?? 0)
      if (!step || next < 0 || next > 5 || Math.abs(step) === 1 && next >> 1 !== slot >> 1) return
      event.preventDefault()
      actions.select({ side, slot: next })
      document.querySelector<HTMLElement>(`.slot[data-side=${side}][data-slot="${next}"]`)?.focus()
    }}>
    {entry ? <><img src={entry.image} alt="" draggable={false} /><Pips star={placed!.star} /><span className="slot-stat">{stats!.damage ? number(stats!.damage) : stats!.cooldown ? stats!.cooldown + ' s' : ''}</span></> : <span className="slot-empty">{slot + 1}</span>}
    {kind !== 'normal' && <img className="slot-kind" src={`/sprites/slots/${kind}.webp`} alt="" />}
  </button>
}

const hpStep = (value: number) => value < 2000 ? 50 : value < 10000 ? 250 : 1000
export function TowerStats({ side }: { side: Side }) {
  const state = useCombat()
  const own = state[side]
  const put = (change: Partial<Tower>) => actions.tower(side, () => change)
  return <div className="tower-stats"><Stepper label="HP" icon={statIcon('health')} value={own.hp} min={1} max={9_999_999} step={hpStep} onChange={hp => put({ hp })} />
    <Stepper label="Level" icon={statIcon('level')} value={own.level} min={1} max={60} onChange={level => put({ level })} />
    <Stepper label="Shock damage" icon={statIcon('shock')} value={own.shock} max={9999} step={5} onChange={shock => put({ shock })} /></div>
}

/** Perk and encounters of a run. The perk reaches the simulator, encounters are only noted. */
export function Journey({ side }: { side: Side }) {
  const state = useCombat()
  const own = state[side]
  const perk = perks.find(entry => entry.id === own.perk)
  const options = entries.filter(entry => entry.kind === 'perk').map(entry => ({ value: entry.id, name: entry.name, image: entry.image, note: entry.text }))
  return <div className="journey" role="group" aria-label={`Run of ${sideName(side, state.mode).toLowerCase()}`}>
    <span aria-hidden>Day</span><Picker label="Day 1 perk" none="No perk" value={own.perk} options={options} onChange={value => actions.tower(side, () => ({ perk: value }))} className="stop">
      <small>1</small>{perk ? <img src={perk.image!} alt="" /> : <span className="stop-empty" />}</Picker>
    {meetDays.map(day => {
      const met = own.meets[day]
      const entry = met && find(met.id)
      const choices = entries.filter(entry => entry.kind === 'encounter' && (day === 'M' ? entry.day == null : entry.day === +day)).flatMap(entry =>
        entry.text.replace(/^Choose between |\.$/g, '').split(' or ').map((option, n) => ({ value: entry.id + ':' + n, name: `${entry.name}: ${option}`, image: entry.image })))
      return <div key={day} data-later={day !== 'M' && +day > state.day || undefined}><Picker label={day === 'M' ? 'Encounter after your first death' : `Encounter on day ${day}`} none="No encounter" className="stop" value={met ? met.id + ':' + met.option : null} options={choices}
        onChange={value => actions.tower(side, ({ meets }) => {
          const { [day]: _, ...rest } = meets
          return { meets: value ? { ...rest, [day]: { id: value.split(':')[0], option: +value.split(':')[1] } } : rest }
        })}><small>{day === 'M' ? <img src="/sprites/ui/skull.webp" alt="" /> : day}</small>{entry?.image ? <img src={entry.image} alt="" /> : <span className="stop-empty" />}</Picker></div>
    })}
  </div>
}

const slotOptions = slots.map(slot => ({ value: slot.id, name: slot.display_name, image: slot.image, note: `${slot.effect}${slot.scaling === 'None' ? '' : ', ' + slot.scaling}` }))
/** Everything about the selected slot: star level, slot type and changed stats. */
export function Inspector() {
  const state = useCombat()
  const { spot } = state
  const own = state[spot.side]
  const placed = own.items[spot.slot]
  const entry = placed && find(placed.id)!.item!
  const stats = placed ? entry!.star_stats[placed.star] : {}
  const keys = placed ? statKeys.filter(key => key !== 'cost' && (stats[key] !== undefined || placed.stats[key] !== undefined)) : []
  const kind = <Picker label="Slot type" none="Plain slot" value={own.kinds[spot.slot] === 'normal' ? null : own.kinds[spot.slot]} options={slotOptions} onChange={value => actions.kind(spot, value ?? 'normal')} />
  return <section className="inspector" aria-label="Selected slot">
    <header>{entry && <img src={entry.image} alt="" />}<div><small>{sideName(spot.side, state.mode)}, slot {spot.slot + 1}</small><h3>{entry ? <a href={pathOf(entry)}>{entry.display_name}</a> : 'Empty slot'}</h3></div>
      {placed && <button type="button" className="quiet" aria-label="Remove item" onClick={() => actions.remove(spot)}><Trash2 /></button>}</header>
    {placed ? <><p>{ability(entry!, placed.star)}</p>
      <div className="inspector-row"><Choice label="Star level" className="stars" value={placed.star} options={starOptions} onChange={star => actions.edit(spot, { star, stats: {} })} />{kind}</div>
      <div className="tweaks">{keys.map(key => {
        const value = placed.stats[key] ?? stats[key] ?? 0
        return <div key={key} data-changed={placed.stats[key] !== undefined || undefined}><Stepper label={upper(label(key))} icon={statIcon(key, entry!.damage_type)} value={value} max={999_999} unit={unit(key)} digits={2} step={key === 'cooldown' ? .1 : value >= 200 ? 25 : value >= 40 ? 5 : 1}
          onChange={next => actions.edit(spot, { stats: { ...placed.stats, [key]: next } })} /></div>
      })}</div>
      {Object.keys(placed.stats).length > 0 && <button type="button" className="quiet reset" onClick={() => actions.edit(spot, { stats: {} })}>Reset to catalog values</button>}</>
      : <><p>Pick an item below or drag one here. It goes into slot {spot.slot + 1}.</p><div className="inspector-row">{kind}</div></>}
  </section>
}

const rarityOptions = rarities.map(value => ({ value, name: value }))
const packOptions = packs.map(pack => ({ value: pack.display_name, name: pack.display_name, image: pack.image, note: `${pack.items.length} items` }))
const tagOptions = tags.map(value => ({ value, name: value, note: `${items.filter(entry => entry.tags.includes(value)).length} items` }))
const statOptions = statKeys.filter(key => key !== 'cost').map(value => ({ value, name: upper(label(value)), image: statIcon(value) }))
const typeOptions = ['Melee', 'Ranged'].map(value => ({ value, name: value }))
export function Filters({ query, onChange, bare }: { query: Query; onChange: (query: Query) => void; bare?: boolean }) {
  const put = (change: Partial<Query>) => onChange({ ...query, ...change })
  const active = query.rarity || query.pack || query.tag || query.stat || query.type
  const itemsOnly = query.kind === 'item' || query.kind === null
  return <div className="filters">
    <Picker label="Rarity" none="Any" value={query.rarity} options={rarityOptions} onChange={rarity => put({ rarity })} />
    <Picker label="Pack" none="Any" value={query.pack} options={packOptions} onChange={pack => put({ pack })} />
    {itemsOnly && <><Picker label="Tag" none="Any" value={query.tag} options={tagOptions} onChange={tag => put({ tag })} />
      <Picker label="Stat" none="Any" value={query.stat} options={statOptions} onChange={stat => put({ stat })} />
      {!bare && <Picker label="Type" none="Any" value={query.type} options={typeOptions} onChange={type => put({ type })} />}</>}
    {!bare && <Picker label="Sort by" value={query.sort} options={[{ value: 'name', name: 'Name' }, { value: 'rarity', name: 'Rarity' }, { value: 'cost', name: 'Cost' }, ...(itemsOnly ? statOptions : [])]} onChange={sort => put({ sort: sort ?? 'name' })} />}
    {active && <button type="button" className="quiet" onClick={() => put({ rarity: null, pack: null, tag: null, stat: null, type: null })}><X />Clear filters</button>}
  </div>
}
export const Field = ({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) =>
  <div className="field" data-search><Search /><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} />
    {value ? <button type="button" aria-label="Clear search" onClick={() => onChange('')}><X /></button> : <kbd>/</kbd>}</div>

/** All items to pick from. The card shows the item under the pointer or with focus. */
export function Palette() {
  const [query, setQuery] = useState<Query>({ ...emptyQuery, sort: 'rarity' })
  const [seen, see] = useState<Item | null>(null)
  const state = useCombat()
  const found = useMemo(() => search(query), [query])
  const used = state[state.spot.side].items.map(placed => placed?.id)
  return <section className="palette" aria-label="Items">
    <div className="palette-bar"><Field value={query.text} onChange={text => setQuery({ ...query, text })} placeholder="Search items" /><Filters bare query={query} onChange={setQuery} /><small className="total">{found.length} of {items.length}</small></div>
    <div className="palette-body"><Scroll className="palette-grid" onPointerLeave={() => see(null)}>{found.map(entry => <button type="button" key={entry.id} data-rarity={entry.rarity} data-used={used.includes(entry.id) || undefined} draggable aria-label={entry.name}
      onPointerEnter={() => see(entry.item!)} onFocus={() => see(entry.item!)} onDragStart={event => { dragged = entry.id; event.dataTransfer.effectAllowed = 'copy'; event.dataTransfer.setData('text/plain', entry.id) }} onDragEnd={() => { dragged = null }}
      onClick={() => actions.place(entry.id)}><img src={entry.image!} alt="" loading="lazy" draggable={false} /></button>)}
      {!found.length && <p>No item matches. Clear a filter or search for a tag like Bow.</p>}</Scroll>
      <aside className="palette-card" aria-live="polite">{seen ? <><header><img src={seen.image} alt="" /><div><small data-rarity={seen.rarity}>{seen.rarity}{seen.tags.length ? ', ' + seen.tags.join(', ') : ''}</small><h3>{seen.display_name}</h3></div></header>
        <p>{ability(seen, 0) ?? 'No ability text on record.'}</p><StatRow item={seen} star={0} /></> : <p className="hint">Point at an item to read it. Click to put it into slot {state.spot.slot + 1} of {sideName(state.spot.side, state.mode).toLowerCase()}, or drag it to any slot.</p>}</aside></div>
  </section>
}
export const StatRow = ({ item, star }: { item: Item; star: number }) => <dl className="stat-row">{statsOf(item, star).map(([key, value]) =>
  <div key={key}><dt><img src={statIcon(key, item.damage_type)} alt="" />{upper(label(key))}</dt><dd>{number(value, 2)}{unit(key)}</dd></div>)}</dl>

export function ModeSwitch() {
  const { mode } = useCombat()
  return <Choice label="Opponent" className="mode" value={mode} options={[{ value: 'duel', name: 'Against a rival' }, { value: 'oak', name: 'Against the Oak' }]} onChange={actions.mode} />
}
export function RunButton({ children }: { children?: ReactNode }) {
  const state = useCombat()
  const same = state.result?.key === keyOf(state)
  return <button type="button" className="run" disabled={state.running} onClick={actions.run}>{children}<span>{state.running ? 'Fighting' : same ? 'Fight again' : 'Fight'}</span></button>
}
export function Tools() {
  const state = useCombat()
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  const options = fights.map(({ id, fixture }) => ({ value: id, name: `Fight ${id}`, note: `${number(fixture.player.start_hp)} against ${number(fixture.opponent.start_hp)} HP` }))
  const copy = async () => {
    try { await navigator.clipboard.writeText(shareLink()); setCopied('yes') } catch { setCopied('no') }
    setTimeout(() => setCopied(null), 2500)
  }
  return <div className="tools"><Picker label="Recorded fight" none="Your own build" value={state.fight} options={options} onChange={id => id && actions.load(id)} />
    <Stepper label="Day" value={state.day} min={1} max={99} onChange={actions.day} />
    {state.mode === 'duel' && <button type="button" className="quiet" onClick={actions.flip}><ArrowLeftRight />Swap sides</button>}
    <button type="button" className="quiet" onClick={copy}>{copied === 'yes' ? <Check /> : <Link2 />}{copied === 'yes' ? 'Link copied' : copied === 'no' ? 'Copying was blocked' : 'Copy link'}</button></div>
}
/** The result of the current towers. Null until the first run, and marked as old once a tower changes. */
export function useResult() {
  const state = useCombat()
  const result = state.result?.mode === state.mode ? state.result : null
  return { state, result, old: !!result && result.key !== keyOf(state), sum: useMemo(() => result && summary(result), [result]) }
}
/** Runs the default fight once, so that the page never opens without a result. */
export function useFirstRun() {
  useEffect(() => { const timer = setTimeout(() => actions.run(), 350); return () => clearTimeout(timer) }, [])
}
export function Damage({ result, side }: { result: Result; side: Side }) {
  const { rows, best } = useMemo(() => summary(result), [result])
  const list = rows.filter(row => row.side === side).sort((a, b) => b.damage - a.damage)
  const total = list.reduce((sum, row) => sum + row.damage, 0)
  return <div className="damage" data-side={side}><h3>{sideName(side, result.mode)}<small>{number(total)} damage</small></h3>
    {list.length ? <ul>{list.map(row => <li key={row.id} style={{ '--share': row.damage / best } as React.CSSProperties}><img src={row.item.image} alt="" /><a href={pathOf(row.item)}>{row.item.display_name}</a><small>{row.triggers} {row.triggers === 1 ? 'trigger' : 'triggers'}</small><b>{number(row.damage)}</b><i /></li>)}</ul> : <p>No items in this tower.</p>}</div>
}
/** Facts below the headline: how the runs ended, plus the recording if this is one. */
export function Ending({ result }: { result: Result }) {
  const state = useCombat()
  const sum = summary(result)
  const real = result.mode === 'duel' ? recorded(state.fight) : undefined
  const { batch } = result
  return <table className="ending"><thead><tr><th /><th>Simulated, {batch.fights} fights</th>{real && <th>Recorded in game</th>}</tr></thead><tbody>
    {result.mode === 'oak' ? <><tr><th>Damage per second</th><td>{number(sum.dps)}</td></tr><tr><th>You survive</th><td>{number(sum.seconds, 1)} s</td></tr><tr><th>Total damage</th><td>{number(sum.dealt)}</td></tr></>
      : <><tr><th>Your HP left</th><td>{number(batch.playerHp.mean)} <small>± {number(batch.playerHp.stdDev)}</small></td>{real && <td>{number(real.player.end_hp)}</td>}</tr>
        <tr><th>Rival HP left</th><td>{number(batch.opponentHp.mean)} <small>± {number(batch.opponentHp.stdDev)}</small></td>{real && <td>{number(real.opponent.end_hp)}</td>}</tr>
        <tr><th>Length</th><td>{number(batch.seconds.mean, 1)} s</td>{real && <td>{real.duration_sec ? number(real.duration_sec, 1) + ' s' : 'Unknown'}</td>}</tr></>}
  </tbody></table>
}
export const Notes = () => <small className="notes">Averages come from {runs} simulated fights, damage per item from one of them. In the simulator, perks only affect healing and shield crits. Encounters are saved with your build but have no effect.</small>

/* Wiki */
const kept = new Map<Kind | null, Query>()
/** Search and filters of one kind, or of everything with null. They stay while the player reads an entry and comes back. */
export function useWiki(kind: Kind | null) {
  const [query, setQuery] = useState<Query>(() => kept.get(kind) ?? { ...emptyQuery, kind })
  const found = useMemo(() => search(query), [query])
  const put = (next: Query) => { kept.set(kind, next); setQuery(next) }
  return { query, found, put, setText: (text: string) => put({ ...query, text }) }
}
/** The way back from an entry: wiki, then its kind. */
export const Crumbs = ({ entry }: { entry: Entry }) => <nav className="crumbs" aria-label="Breadcrumb"><a href="/wiki/">Wiki</a><a href={kindPath(entry.kind)}>{kinds[entry.kind]}</a></nav>
/** Every match in the whole wiki, grouped by kind. `counts` also covers groups cut to `limit`. */
export function useEverything(limit = 6) {
  const wiki = useWiki(null)
  const groups = (Object.keys(kinds) as Kind[]).map(kind => { const all = wiki.found.filter(entry => entry.kind === kind); return { kind, name: kinds[kind], path: kindPath(kind), count: all.length, list: all.slice(0, limit) } }).filter(group => group.count)
  return { ...wiki, groups, active: !!wiki.query.text.trim() }
}
/** Encounters by the day they first appear. Day 0 stands for the ones after the first death. */
export const encounterDays = [...new Set(entries.filter(entry => entry.kind === 'encounter').map(entry => entry.day ?? 0))].sort((a, b) => (a || 99) - (b || 99))
/** Ability texts per star level, without levels that repeat the one before. */
export const abilities = (entry: Item) => [0, 1, 2, 3].flatMap(star => entry.abilities[star] && entry.abilities[star] !== entry.abilities[star - 1] ? [{ star, text: entry.abilities[star]! }] : [])
export const Links = ({ list }: { list: Entry[] }) => <ul className="links">{list.map(entry => <li key={entry.id}><a href={pathOf(entry)} data-rarity={entry.rarity}>{entry.image && <img src={entry.image} alt="" loading="lazy" />}<span>{entry.name}</span></a></li>)}</ul>
export function Connections({ entry }: { entry: Entry }) {
  const members = entry.links.map(id => find(id)).filter(found => !!found)
  const near = related(entry)
  const naming = isLoot(entry) || entry.kind === 'encounter' || entry.kind === 'perk' || entry.kind === 'potion' ? [] : mentions(entry).slice(0, 12)
  const inText = named(entry)
  const others = siblings(entry)
  return <>{inText.length > 0 && <section><h2>Mentioned here</h2><Links list={inText} /></section>}{members.length > 0 && <section><h2>{entry.kind === 'pack' ? 'Items in this pack' : 'What can be inside'}</h2><Links list={members} /></section>}
    {naming.length > 0 && <section><h2>{entry.kind === 'item' ? 'Items that react to its tags or packs' : 'Items that use it'}</h2><Links list={naming} /></section>}
    {near.length > 0 && <section><h2>Similar items</h2><Links list={near} /></section>}{others.list.length > 0 && <section><h2>{others.title}</h2><Links list={others.list} /></section>}</>
}
export const useStar = () => { const [star, setStar] = useState(0); return { star, setStar, picker: <Choice label="Star level" className="stars" value={star} options={starOptions} onChange={setStar} /> } }
export const AddButton = ({ entry }: { entry: Item }) => <a className="add" href="/sim/combat/" onClick={() => actions.place(entry.id)}>Add to my tower <ArrowRight /></a>

/* Stats */
let odds = { level: 4, id: 'fire_orb', shops: 10 }
const oddsListeners = new Set<() => void>()
const putOdds = (change: Partial<typeof odds>) => { odds = { ...odds, ...change }; oddsListeners.forEach(listener => listener()) }
/** Shop level, wanted item and number of shops. All views of the odds share them, and ?item= in the URL sets the item. */
export function useOdds() {
  const now = useSyncExternalStore(listener => { oddsListeners.add(listener); return () => { oddsListeners.delete(listener) } }, () => odds, () => odds)
  useEffect(() => { const id = new URLSearchParams(location.search).get('item'); if (id && pool.flat().some(entry => entry.id === id)) putOdds({ id }) }, [])
  const entry = find(now.id)!.item!
  const roll = rollChance(entry, now.level)
  return { ...now, put: putOdds, entry, roll, seen: seenChance(roll, now.shops), wait: roll ? 1 / seenChance(roll, 1) : Infinity }
}
export type Odds = ReturnType<typeof useOdds>
const itemOptions = pool.flat().sort((a, b) => a.display_name.localeCompare(b.display_name)).map(entry => ({ value: entry.id, name: entry.display_name, image: entry.image, note: entry.rarity }))
export const ItemPicker = ({ odds }: { odds: Odds }) => <Picker label="Item" value={odds.id} options={itemOptions} onChange={id => id && odds.put({ id })} />
export const LevelPicker = ({ odds }: { odds: Odds }) => <Choice label="Shop level" className="levels" value={odds.level} options={shopOdds.map((_, n) => ({ value: n + 1, name: n + 1, title: `Shop level ${n + 1}` }))} onChange={level => odds.put({ level })} />
export const ShopSlider = ({ odds }: { odds: Odds }) => <Slider label="Shops you look at" value={odds.shops} min={1} max={60} text={String(odds.shops)} onChange={shops => odds.put({ shops })} />
export const waitText = (odds: Odds) => Number.isFinite(odds.wait) ? `Once every ${number(odds.wait, odds.wait < 10 ? 1 : 0)} shops on average` : `Never at shop level ${odds.level}`
export const rarityRows = (level: number) => shopRarities.map((rarity, n) => ({ rarity, percent: shopOdds[level - 1][n], size: pool[n].length, each: shopOdds[level - 1][n] / 100 / pool[n].length }))
export const OddsNote = () => <small className="notes">Rarity chances come from the game. The chance of one item is an estimate. It assumes {shopSize} items per shop, every pack in play and equal odds within a rarity.</small>
/** Chance to find one certain item in a chest or present, since every offer is a different candidate. */
export const lootRows = () => entries.filter(entry => isLoot(entry) && entry.links.length > 1).map(entry => {
  const offers = +entry.facts.find(([name]) => name === 'Offers')![1]
  return { entry, offers, size: entry.links.length, each: offers / entry.links.length }
}).sort((a, b) => b.each - a.each)
export type LootRow = ReturnType<typeof lootRows>[number]
/** Chests and presents, all of them or only those that can hold one wanted reward. */
export function useRewards() {
  const [wanted, want] = useState<string | null>(null)
  const all = useMemo(lootRows, [])
  const target = wanted ? find(wanted) : undefined
  const options = useMemo(() => [...new Set(all.flatMap(row => row.entry.links))].flatMap(id => find(id) ?? []).sort((a, b) => a.name.localeCompare(b.name)).map(entry => ({ value: entry.id, name: entry.name, image: entry.image, note: entry.rarity ?? kindName[entry.kind] })), [])
  return { target, want, rows: target ? all.filter(row => row.entry.links.includes(target.ref)) : all, picker: <Picker label="Reward" none="Any" value={wanted} options={options} onChange={want} /> }
}

export type Row = { id: string; n: number; batch?: Batch; result?: ReturnType<typeof compare> }
let finished: Record<string, Batch> = {}
/** Runs every recorded fight once per visit and compares the outcome with the recording. */
export function useAccuracy() {
  const [batches, setBatches] = useState(finished)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    for (const { id } of fights) if (!finished[id]) runBatch(id, 0, runs).then(result => { finished = { ...finished, [id]: result }; if (live) setBatches(finished) }, reason => live && setError(String(reason.message ?? reason)))
    return () => { live = false }
  }, [])
  const rows: Row[] = fights.map((fight, n) => ({ id: fight.id, n, batch: batches[fight.id], result: batches[fight.id] && compare(fight, batches[fight.id]) }))
  const count = (verdict: Verdict) => rows.filter(row => row.result?.verdict === verdict).length
  const done = rows.filter(row => row.result).length
  return { rows, count, done, total: fights.length, error, winners: done - count('winner') }
}
export type Accuracy = ReturnType<typeof useAccuracy>
export const FightLink = ({ id, children }: { id: string; children: ReactNode }) => <a href="/sim/combat/" onClick={() => actions.load(id)}>{children}</a>
/** What stands out about a recorded fight, for lists that lead into the simulator. */
export const fightCards = fights.map(({ id, fixture }) => {
  const { player, opponent, winner, duration_sec: seconds } = fixture
  const team = (side: Side) => fixture[side].slots.flatMap(slot => slot.item ? find(slot.item.slug) ?? [] : [])
  const left = winner === 'opponent' ? opponent : player
  return { id, winner, seconds, hp: [player.start_hp, opponent.start_hp] as const, end: [player.end_hp, opponent.end_hp] as const, player: team('player'), opponent: team('opponent'), margin: left.end_hp / left.start_hp }
})
export type FightCard = typeof fightCards[number]
/** Ways to start a fight. Each one prepares the towers, then the link opens the simulator. */
export const starts = [
  { id: 'keep', name: 'Continue your build', text: 'Both towers are still as you left them.', act: () => {} },
  { id: 'empty', name: 'Start with empty towers', text: 'Pick six items for each side.', act: () => { actions.mode('duel'); actions.clear('player'); actions.clear('opponent') } },
  { id: 'oak', name: 'Measure your damage', text: 'Six Logs that never fall. How long do you last?', act: () => actions.mode('oak') },
] as const
export const StartLink = ({ start, children, className }: { start: typeof starts[number]; children: ReactNode; className?: string }) => <a className={className} href="/sim/combat/" onClick={start.act}>{children}</a>

/** Numbers that say something on their own. Each one links to the page that explains it. */
export const findings = (() => {
  const top = (key: string, star: number, low = false) => items.filter(entry => entry.star_stats[star][key]).reduce((best, entry) => (entry.star_stats[star][key]! < best.star_stats[star][key]!) === low ? entry : best)
  const [hard, fast, loot] = [top('damage', 3), top('cooldown', 0, true), lootRows()[0]]
  const legendary = pool[3][0]
  return [
    { value: shopOdds[6][3] + '%', text: 'of the items in a level 7 shop are Legendary', path: '/stats/rolls/', image: legendary.image },
    { value: chance(seenChance(rollChance(legendary, 7), 1)), text: 'estimated chance that a level 7 shop shows the one Legendary you want', path: '/stats/rolls/?item=' + legendary.id, image: '/sprites/ui/gold.webp' },
    { value: number(hard.star_stats[3].damage!), text: `damage per hit from ${hard.display_name} at 3 stars, the most of any item`, path: '/stats/items/', image: hard.image },
    { value: number(fast.star_stats[0].cooldown!, 2) + ' s', text: `between two triggers of ${fast.display_name}, the shortest cooldown at 0 stars`, path: '/stats/items/', image: fast.image },
    { value: number(loot.each * 100) + '%', text: `estimated chance that ${loot.entry.name} offers one specific reward, the highest of all chests and presents`, path: '/stats/rewards/', image: loot.entry.image! },
  ]
})()
/** Method and limits of the site, for the about page. */
export const about = [
  { title: 'Where the data comes from', text: `Items, sprites, shop odds and recorded fights come from oakentower-rs, for game version ${version}. The simulator is the combat code of the same project, compiled for the browser.` },
  { title: 'How a fight is simulated', text: `Every click on Fight runs ${runs} fights with new seeds. Win counts and HP are averages over all of them. Damage per item and the HP chart come from one of these fights.` },
  { title: 'How we check it', text: `We replay ${fights.length} fights that were recorded in the game and compare the HP at the end. The accuracy page shows every one of them, including those the simulator gets wrong.` },
  { title: 'What the simulator leaves out', text: 'Perks only affect healing and shield crits. Encounters are saved with a build but do not change the fight. How fast Shards grow is missing from our data.' },
  { title: 'What we estimate', text: `Rarity chances per shop level come from the game. The chance of one item assumes ${shopSize} items per shop, every pack in play and equal odds within a rarity.` },
  { title: 'What you will not find here', text: 'No tier lists, no win rates and no player statistics. We have no data on what other players do.' },
]

/* Coming soon */
export const soon = {
  shop: { name: 'Shop', path: '/sim/shop/', text: 'Reroll a shop at your level and see how much gold it takes to finish a build.', points: ['Set shop level, Luck and the packs in play', 'Lock items and reroll', 'Track gold spent per copy'], image: '/sprites/ui/gold.webp' },
  chest: { name: 'Chest', path: '/sim/chest/', text: 'Open chests by merge level and compare the offers you would get.', points: ['Rare, Epic, Legendary, Cursed and Essence Chests', 'Four offers with the Treasure perk', 'Your picks go straight into a tower'], image: '/sprites/chest/legendary.webp' },
  present: { name: 'Present', path: '/sim/present/', text: 'Unwrap the presents of Nicholas and find out which color suits your build.', points: ['All eight presents with their real pools', 'Gold cost against expected value', 'Only the rewards your build can use'], image: '/sprites/presents/red_present.webp' },
} as const
export type SoonId = keyof typeof soon
const verdictShort: Record<Verdict, string> = { exact: 'exact', inside: 'within the simulated range', outside: 'outside the simulated range', winner: 'wrong winner' }
export const Verdicts = ({ data }: { data: Accuracy }) => <ul className="verdicts">{(['exact', 'inside', 'outside', 'winner'] as const).map(verdict => <li key={verdict} data-verdict={verdict}><i /><b>{data.count(verdict)}</b>{verdictShort[verdict]}</li>)}</ul>
/** The towers as plain pictures, for previews. */
export function MiniTower({ side }: { side: Side }) {
  const state = useCombat()
  return <div className="mini" data-side={side}>{rival(state) && (side === 'player' ? state.player : rival(state)).items.map((placed, n) => <span key={n}>{placed && <img src={find(placed.id)!.image!} alt="" />}</span>)}</div>
}
/** HP over time from one simulated fight, as shares of the larger tower. */
export function vitals(result: Result) {
  const peak = Math.max(...result.trace.vitals.flatMap(([, value]) => result.mode === 'oak' ? [value[0]] : [value[0], value[2]]), 1)
  return { peak, last: Math.max(result.trace.ticks, 1), list: result.trace.vitals }
}
