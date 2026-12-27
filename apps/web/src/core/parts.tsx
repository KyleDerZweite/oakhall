import { useEffect,useMemo,useState,useSyncExternalStore,type ReactNode } from 'react'
import { ArrowLeftRight,ArrowRight,Check,Link2,Search,Trash2,X } from 'lucide-react'
import { SimulatorError,type Side } from '@oakhall/simulator'
import {
ability,chance,compare,emptyQuery,entries,fights,find,isLoot,items,kindName,kinds,kindPath,label,mentions,named,number,packs,pathOf,pool,quirks,rarities,related,rollChance,search,seenChance,siblings,stars,version,
shopOdds,shopRarities,slotEffect,slots,slotSupport,support,statIcon,statKeys,statsOf,tags,unit,upper,type Entry,type Item,type Kind,type Query,type Verdict
} from './data'
import { actions,directions,keyOf,quirkEffects,missing,recorded,rival,runs,shareLink,sideName,slotName,summary,useCombat,type Result,type Spot,type Tower } from './combat'
import { meetDays,recordedSetup,runBatch,type Batch } from './fight'
import { Scroll } from './scroll'
import { Choice,Face,Picker,Slider,Stepper } from './ui'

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
    <Stepper label="Start Shield" icon={statIcon('shield')} value={own.shield ?? 0} max={999_999} step={50} onChange={shield => put({ shield: shield || undefined })} />
    <Stepper label="Shock damage" icon={statIcon('shock')} value={own.shock} max={9999} step={5} onChange={shock => put({ shock })} /></div>
}

/** Problems a player can fix. The simulator describes the rest for developers. */
const codeProblems: Record<string, string> = {
  not_a_build_code: 'This is not a build code from the game.', damaged_build_code: 'This build code is incomplete. Copy it again.', build_code_too_large: 'This is not a build code from the game.',
  unclear_day: 'A build code holds one perk and one encounter per day.', missing_blessing: "A build code cannot hold Midas' Goblet without its blessing.",
}
const codeProblem = (error: unknown) => error instanceof SimulatorError ? codeProblems[error.code] ?? `This does not work as a build code: ${error.message}` : String(error)
/** Reads and writes the build codes that players copy from the game. */
export function GameCode({ side }: { side: Side }) {
  const [text, setText] = useState('')
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)
  const read = async () => {
    if (!text.trim()) return
    try {
      const { warnings, estimated_day } = await actions.readCode(side, text)
      setText('')
      setNote({ text: [estimated_day === null ? 'Loaded. Check the day above. The code gives no estimate.' : 'Loaded. Check the estimated day above.', ...warnings.map(({ message }) => upper(message) + '.')].join(' ') })
    } catch (error) { setNote({ text: codeProblem(error), bad: true }) }
  }
  const write = async () => {
    try {
      const code = await actions.writeCode(side)
      try { await navigator.clipboard.writeText(code); setNote({ text: 'Build code copied.' }) }
      catch { setText(code); setNote({ text: 'Copying was blocked. The code is in the field.', bad: true }) }
    } catch (error) { setNote({ text: codeProblem(error), bad: true }) }
  }
  return <form className="game-code" onSubmit={event => { event.preventDefault(); void read() }}>
    <div className="seed"><input aria-label="Build code from the game" placeholder="Build code from the game" autoComplete="off" spellCheck={false} value={text} onChange={event => setText(event.target.value)} />
      <button type="submit" className="quiet" disabled={!text.trim()}>Load</button><button type="button" className="quiet" onClick={write}>Copy code</button></div>
    <p className="dim" role={note?.bad ? 'alert' : 'status'}>{note?.text}</p></form>
}

/** Perks and encounters of a run. Encounters do not change the tower, except that one of them lets the search for the best order turn items. */
export function Journey({ side }: { side: Side }) {
  const state = useCombat()
  const own = state[side]
  const options = entries.filter(entry => entry.kind === 'perk').map(entry => ({ value: entry.id, name: entry.name, image: entry.image, note: entry.text }))
  const available = options.filter(option => !own.perks.includes(option.value))
  return <><div className="inspector-row" role="group" aria-label="Perks">
    {own.perks.map(id => <button key={id} type="button" className="quiet" aria-label={'Remove perk: ' + options.find(option => option.value === id)?.name}
      onClick={() => actions.tower(side, () => ({ perks: own.perks.filter(value => value !== id) }))}>{options.find(option => option.value === id)?.name} <X size={14} /></button>)}
    {available.length > 0 && <Picker label="Add perk" value={null} options={available} onChange={id => {
      if (id) actions.tower(side, () => ({ perks: [...own.perks, id] }))
    }}>Add perk</Picker>}
  </div><div className="journey" role="group" aria-label={`${sideName(side, state.mode)} encounters`}>
    <span aria-hidden>Day</span>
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
  </div></>
}

export const supportText = { simulated: '', outside: 'It does nothing during a fight.', missing: 'The simulator leaves it out.' }
/** Everything about the selected slot: star level, slot type and changed stats. */
export function Inspector() {
  const state = useCombat()
  const { spot, day } = state
  const own = state[spot.side]
  const slotOptions = useMemo(() => slots.map(slot => ({ value: slot.id, name: slot.display_name, image: slot.image, note: `${slotEffect(slot.id, day)}. ${supportText[slotSupport(slot.id)]}` })), [day])
  const placed = own.items[spot.slot]
  const entry = placed && find(placed.id)!.item!
  const stats = placed ? entry!.star_stats[placed.star] : {}
  const editable = [...statKeys, 'lifesteal']
  const keys = placed ? editable.filter(key => stats[key] !== undefined || placed.stats[key] !== undefined) : []
  const extra = editable.filter(key => !keys.includes(key)).map(value => ({ value, name: upper(label(value)) }))
  const kind = <Picker label="Slot type" none="Plain slot" value={own.kinds[spot.slot] === 'normal' ? null : own.kinds[spot.slot]} options={slotOptions} onChange={value => actions.kind(spot, value ?? 'normal')} />
  return <section className="inspector" aria-label="Selected slot">
    <header>{entry && <img src={entry.image} alt="" />}<div><small>{sideName(spot.side, state.mode)}, slot {spot.slot + 1}</small><h3>{entry ? <a href={pathOf(entry)}>{entry.display_name}</a> : 'Empty slot'}</h3></div>
      {placed && <button type="button" className="quiet" aria-label="Remove item" onClick={() => actions.remove(spot)}><Trash2 /></button>}</header>
    {placed ? <><p>{ability(entry!, placed.star)}{support(entry!, placed.star) !== 'simulated' && <small className="support" data-support={support(entry!, placed.star)}>{supportText[support(entry!, placed.star)]}</small>}</p>
      <div className="inspector-row"><Choice label="Star level" className="stars" value={placed.star} options={starOptions} onChange={star => actions.edit(spot, { star, stats: {} })} />{kind}</div>
      <div className="inspector-row">
        <Picker label="Rotation" none="Default" value={placed.rotation ?? null} options={directions.map(value => ({ value, name: upper(value) }))}
          onChange={value => actions.edit(spot, { rotation: directions.find(direction => direction === value) })} />
        {extra.length > 0 && <Picker label="Add stat" value={null} options={extra} onChange={key => {
          if (key) actions.edit(spot, { stats: { ...placed.stats, [key]: 0 } })
        }}>Add stat</Picker>}
      </div>
      {placed.types && <small>Gained types: {placed.types.join(', ')}</small>}
      <div className="tweaks">{keys.map(key => {
        const value = placed.stats[key] ?? stats[key] ?? 0
        return <div key={key} data-changed={placed.stats[key] !== undefined || undefined}><Stepper label={upper(label(key))} icon={statIcon(key, entry!.damage_type)} value={value} max={999_999} unit={unit(key)} digits={2} step={key === 'cooldown' ? .1 : value >= 200 ? 25 : value >= 40 ? 5 : 1}
          onChange={next => actions.edit(spot, { stats: { ...placed.stats, [key]: next } })} /></div>
      })}</div>
      {Object.keys(placed.stats).length > 0 && <button type="button" className="quiet reset" onClick={() => actions.edit(spot, { stats: {} })}>Reset to catalog values</button>}</>
      : <><p>Pick an item below or drag one here. It goes into slot {spot.slot + 1}.</p><div className="inspector-row">{kind}</div></>}
  </section>
}

const rarityOptions = rarities.map(value => ({ value, name: value, rarity: value }))
const packOptions = packs.map(pack => ({ value: pack.display_name, name: pack.display_name, pack: pack.display_name, note: `${pack.items.length} items` }))
const tagOptions = tags.map(value => ({ value, name: value, note: `${items.filter(entry => entry.tags.includes(value)).length} items` }))
const statOptions = statKeys.filter(key => key !== 'cost').map(value => ({ value, name: upper(label(value)), image: statIcon(value) }))
const typeOptions = ['Melee', 'Ranged'].map(value => ({ value, name: value }))
export function Filters({ query, onChange, bare }: { query: Query; onChange: (query: Query) => void; bare?: boolean }) {
  const put = (change: Partial<Query>) => onChange({ ...query, ...change })
  const active = query.rarity || query.pack || query.tag || query.stat || query.type
  const itemsOnly = query.kind === 'item' || query.kind === null
  return <div className="filters">
    {itemsOnly && <Picker label="Rarity" none="Any" value={query.rarity} options={rarityOptions} onChange={rarity => put({ rarity })} />}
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
  const wild = [state.player, rival(state)].some(tower => tower.items.some(item => item?.id === 'wild_magic'))
  const active = state.packs ?? []
  return <><div className="tools"><Picker label="Recorded fight" none="Your own build" value={state.fight} options={options} onChange={id => id && actions.load(id)} />
    <Stepper label={state.estimated ? 'Day (estimated)' : 'Day'} value={state.day} min={1} max={99} onChange={actions.day} />
    <Choice label="Game speed" value={state.speed} options={[{ value: 1, name: '1x', title: 'Normal game speed' }, { value: 2, name: '2x', title: 'Double game speed' }]} onChange={actions.speed} />
    {state.mode === 'duel' && <button type="button" className="quiet" onClick={actions.flip}><ArrowLeftRight />Swap sides</button>}
    <button type="button" className="quiet" onClick={copy}>{copied === 'yes' ? <Check /> : <Link2 />}{copied === 'yes' ? 'Link copied' : copied === 'no' ? 'Copying was blocked' : 'Copy link'}</button></div>
    {wild && <details><summary>Active packs for Wild Magic ({active.length})</summary>
      <p>Select the packs in this run. Without them, the simulator skips Wild Magic.</p>
      {packs.filter(pack => pack.id !== 'neutral').map(({ id, display_name }) => <label key={id}><input type="checkbox" checked={active.includes(id)}
        onChange={event => actions.packs(event.target.checked ? [...active, id] : active.filter(pack => pack !== id))} /> {display_name} </label>)}
    </details>}</>
}
/** The result of the current towers. Null until the first run, and marked as old once a tower changes. */
export function useResult() {
  const state = useCombat()
  const result = state.result?.mode === state.mode ? state.result : null
  return { state, result, old: !!result && result.key !== keyOf(state), sum: useMemo(() => result && summary(result), [result]), gaps: missing(state) }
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
  return <table className="ending"><thead><tr><th />{(result.mode === 'oak' ? ['Damage per second', 'You survive', 'Total damage'] : ['Your HP left', 'Rival HP left', 'Length']).map(name => <th key={name}>{name}</th>)}</tr></thead><tbody>
    <tr><th>Simulated, {batch.fights} fights</th>{result.mode === 'oak' ? <><td>{number(sum.dps)}</td><td>{number(sum.seconds, 1)} s</td><td>{number(sum.dealt)}</td></>
      : <><td>{number(batch.playerHp.mean)} <small>± {number(batch.playerHp.stdDev)}</small></td><td>{number(batch.opponentHp.mean)} <small>± {number(batch.opponentHp.stdDev)}</small></td><td>{number(batch.seconds.mean, 1)} s</td></>}</tr>
    {real && <tr><th>Recorded in game</th><td>{number(real.player.end_hp)}</td><td>{number(real.opponent.end_hp)}</td><td>{real.duration_sec ? number(real.duration_sec, 1) + ' s' : 'Unknown'}</td></tr>}
  </tbody></table>
}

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
/** Encounters by the day they first appear. Day 0 stands for the ones after the first death. */
export const encounterDays = [...new Set(entries.filter(entry => entry.kind === 'encounter').map(entry => entry.day ?? 0))].sort((a, b) => (a || 99) - (b || 99))
/** Ability texts per star level, without levels that repeat the one before. */
export const abilities = (entry: Item) => [0, 1, 2, 3].flatMap(star => entry.abilities[star] && entry.abilities[star] !== entry.abilities[star - 1] ? [{ star, text: entry.abilities[star]! }] : [])
export const Links = ({ list }: { list: Entry[] }) => <ul className="links">{list.map(entry => <li key={entry.id}><a href={pathOf(entry)} data-rarity={entry.rarity}><Face entry={entry} /><span>{entry.name}</span></a></li>)}</ul>
/** `listed` says that the page already shows what is inside, so it is not repeated here. */
export function Connections({ entry, listed }: { entry: Entry; listed?: boolean }) {
  const members = entry.links.map(id => find(id)).filter(found => !!found)
  const near = related(entry)
  const naming = isLoot(entry) || entry.kind === 'encounter' || entry.kind === 'perk' || entry.kind === 'potion' ? [] : mentions(entry).filter(other => !listed || !entry.links.includes(other.id)).slice(0, 12)
  const inText = named(entry)
  const others = siblings(entry)
  return <>{inText.length > 0 && <section><h2>Mentioned here</h2><Links list={inText} /></section>}{!listed && members.length > 0 && <section><h2>{'What can be inside'}</h2><Links list={members} /></section>}
    {naming.length > 0 && <section><h2>{entry.kind === 'item' ? 'Items that react to its tags or packs' : 'Items that mention it'}</h2><Links list={naming} /></section>}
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
    for (const fight of fights) if (!finished[fight.id]) runBatch(recordedSetup(fight), 0, runs).then(result => { finished = { ...finished, [fight.id]: result }; if (live) setBatches(finished) }, reason => live && setError(String(reason.message ?? reason)))
    return () => { live = false }
  }, [])
  const rows: Row[] = fights.map((fight, n) => ({ id: fight.id, n, batch: batches[fight.id], result: batches[fight.id] && compare(fight, batches[fight.id]) }))
  const count = (verdict: Verdict) => rows.filter(row => row.result?.verdict === verdict).length
  const done = rows.filter(row => row.result).length
  return { rows, count, done, total: fights.length, error, winners: done - count('winner') }
}
export type Accuracy = ReturnType<typeof useAccuracy>
/** What each game quirk changes in the fight that is set up on the Combat page. */
export function useQuirks() {
  const state = useCombat()
  const [effects, setEffects] = useState<Record<string, { with: number; without: number }>>({})
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    setEffects({})
    quirkEffects(quirks.map(quirk => quirk.id), state, (slug, lead) => live && setEffects(now => ({ ...now, [slug]: lead }))).catch(reason => live && setError(String(reason.message ?? reason)))
    return () => { live = false }
  }, [])
  return { effects, error, done: Object.keys(effects).length }
}
export const FightLink = ({ id, children }: { id: string; children: ReactNode }) => <a href="/sim/combat/" onClick={() => actions.load(id)}>{children}</a>
/** What stands out about a recorded fight, for lists that lead into the simulator. */
export const fightCards = fights.map(({ id, fixture }) => {
  const { player, opponent, winner, duration_sec: seconds } = fixture
  const team = (side: Side) => fixture[side].slots.flatMap(slot => slot.item ? find(slot.item.slug) ?? [] : [])
  const left = winner === 'opponent' ? opponent : player
  return { id, winner, seconds, hp: [player.start_hp, opponent.start_hp] as const, end: [player.end_hp, opponent.end_hp] as const, player: team('player'), opponent: team('opponent'), margin: left.end_hp / left.start_hp }
})
/** Ways to start a fight. Each one prepares the towers, then the link opens the simulator. */
export const starts = [
  { id: 'keep', name: 'Continue your build', text: 'Both towers are still as you left them.', act: () => {} },
  { id: 'empty', name: 'Start with empty towers', text: 'Pick six items for each side.', act: () => { actions.mode('duel'); actions.clear('player'); actions.clear('opponent') } },
  { id: 'oak', name: 'Measure your damage', text: 'The Oak never falls. How much damage do you deal?', act: () => actions.mode('oak') },
] as const
export const StartLink = ({ start, children, className }: { start: typeof starts[number]; children: ReactNode; className?: string }) => <a className={className} href="/sim/combat/" onClick={start.act}>{children}</a>

/** Numbers that say something on their own. Each one links to the page that explains it. */
export const findings = (() => {
  const top = (key: string, star: number, low = false) => items.filter(entry => entry.star_stats[star][key]).reduce((best, entry) => (entry.star_stats[star][key]! < best.star_stats[star][key]!) === low ? entry : best)
  const [hard, fast] = [top('damage', 3), top('cooldown', 0, true)]
  const legendary = pool[3][0]
  return [
    { value: chance(seenChance(rollChance(legendary, 7), 1)), text: 'estimated chance for one specific Legendary in a level 7 shop', path: '/stats/rolls/?item=' + legendary.id, image: '/sprites/ui/gold.webp' },
    { value: number(hard.star_stats[3].damage!), text: `most damage per hit: ${hard.display_name}, 3 stars`, path: '/stats/items/', image: hard.image },
    { value: number(fast.star_stats[0].cooldown!, 2) + ' s', text: `shortest cooldown: ${fast.display_name}, 0 stars`, path: '/stats/items/', image: fast.image },
  ]
})()
/** Method and limits of the site, for the about page. */
export const about = [
  { title: 'Data', text: `Items, sprites, shop odds, recorded fights and the combat code come from oakentower-rs, for game version ${version}.` },
  { title: 'Fights', text: `Each click on Fight runs ${runs} fights with new seeds. You see the one with the median HP lead, or the median length against the Oak. Win counts and averages cover all ${runs}.` },
  { title: 'Item order', text: 'At the selected speed, short simulations narrow the field. Longer simulations compare the finalists with your current order. Against a rival, win rate comes first and average HP lead breaks ties. Against the Oak, the score combines early damage, sustained damage and gains for the next fight.' },
  { title: 'Build codes', text: 'A code does not include the day. Check the estimate before you fight. Wild Magic needs the active packs for the run.' },
  { title: 'Accuracy', text: `We replay ${fights.length} recorded fights and compare the HP at the end. The accuracy page shows all of them, including the wrong ones.` },
  { title: 'Not here', text: 'No tier lists or player statistics. We have no data on other players.' },
]

export const verdictShort: Record<Verdict, string> = { exact: 'Exact HP', inside: 'HP in range', outside: 'HP off', winner: 'Wrong winner' }
export const Verdicts = ({ data }: { data: Accuracy }) => <ul className="verdicts">{(['exact', 'inside', 'outside', 'winner'] as const).map(verdict => <li key={verdict} data-verdict={verdict}><i /><b>{data.count(verdict)}</b>{verdictShort[verdict]}</li>)}</ul>
/** The towers as plain pictures, for previews. */
export function MiniTower({ side }: { side: Side }) {
  const state = useCombat()
  return <div className="mini" data-side={side}>{rival(state) && (side === 'player' ? state.player : rival(state)).items.map((placed, n) => <span key={n}>{placed && <img src={find(placed.id)!.image!} alt="" />}</span>)}</div>
}
/** HP over time from one simulated fight, as shares of the larger tower. */
export function vitals(result: Result) {
  const peak = Math.max(...result.trace.vitals.flatMap(([, value]) => result.mode === 'oak' ? [value[0]] : value), 1)
  return { peak, last: Math.max(result.trace.ticks, 1), list: result.trace.vitals }
}
