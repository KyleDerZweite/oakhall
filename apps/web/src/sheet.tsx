import '@fontsource/jersey-15/400.css'
import '@fontsource/carlito/400.css'
import '@fontsource/carlito/700.css'
import './sheet.css'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, Pause, Play } from 'lucide-react'
import { sideName, type Result } from './core/combat'
import { ability, chance, entries, fights, find, holders, items, kinds, label, number, packs, pathOf, rarities, rollChance, seenChance, shopOdds, shopRarities, shopSize, stars, statIcon, statKeys, unit, upper, verdictText, version, type Entry, type Item, type Kind } from './core/data'
import type { Design } from './core/design'
import {
  abilities, about, AddButton, Connections, Crumbs, encounterDays, Ending, Field, Filters, FightLink, fightCards, findings, Inspector, ItemPicker, Journey, LevelPicker, lootRows, MiniTower, ModeSwitch, Notes, OddsNote, Palette, RunButton,
  ShopSlider, SlotButton, soon, StartLink, starts, starOptions, Tools, TowerStats, useAccuracy, useFirstRun, useOdds, useResult, useRewards, useStar, useWiki, Verdicts, vitals, waitText, type Accuracy as Checked, type LootRow, type Row,
} from './core/parts'
import { Choice, Finder } from './core/ui'
import { Everything, Team } from './core/blocks'
import { Menu } from './core/menu'
import { section, sections } from './core/site'

/* Every number on the site can explain itself: `fx` marks it, the formula bar in the frame shows the text. */
const fx = (ref: string, text: string) => ({ 'data-ref': ref, 'data-fx': text })
const share = (value: number) => ({ '--share': Math.max(0, Math.min(1, value)) }) as CSSProperties
const letter = (n: number) => String.fromCharCode(65 + n)
const signed = (value: number) => (value > 0 ? '+' : '') + number(value)

type Col<T> = {
  key: string; head: ReactNode; title?: string; cell: (row: T) => ReactNode
  /** Numbers can be sorted and get a bar inside the cell. */
  value?: (row: T) => number | undefined; low?: boolean; bar?: boolean
  fx?: (row: T) => string; type?: string
}
/** A spreadsheet with column letters, row numbers, sortable numbers and bars inside the cells. */
function Cells<T>({ name, cols, rows, id, mark, first = null, rare }: { name: string; cols: Col<T>[]; rows: T[]; id: (row: T) => string; mark?: (row: T) => boolean; first?: string | null; rare?: (row: T) => string | undefined }) {
  const [sort, setSort] = useState<{ key: string; up: boolean } | null>(first ? { key: first, up: false } : null)
  const by = cols.find(col => col.key === sort?.key)
  const list = useMemo(() => !by?.value ? rows : [...rows].sort((a, b) => {
    const [x, y] = [by.value!(a), by.value!(b)]
    return x === undefined ? (y === undefined ? 0 : 1) : y === undefined ? -1 : sort!.up ? x - y : y - x
  }), [rows, cols, sort])
  const top = cols.map(col => col.bar ? Math.max(...rows.map(row => col.value!(row) ?? 0), 1e-9) : 0)
  const press = ({ key, low }: Col<T>) => setSort(sort?.key !== key ? { key, up: !!low } : sort.up === !!low ? { key, up: !low } : null)
  return <table className="cells" aria-label={name}><thead><tr className="letters" aria-hidden><td />{cols.map((col, n) => <td key={col.key} data-type={col.type} data-on={sort?.key === col.key || undefined}>{letter(n)}</td>)}</tr>
    <tr><td className="corner" />{cols.map(col => <th key={col.key} scope="col" {...(col.value && col.title ? fx(`${name}!${letter(cols.indexOf(col))}`, `${col.title}. Click to sort.`) : {})} data-type={col.type} data-num={col.value ? true : undefined} aria-sort={sort?.key === col.key ? (sort.up ? 'ascending' : 'descending') : undefined}>
      {col.value ? <button type="button" title={col.title} aria-label={col.title} onClick={() => press(col)}>{col.head}</button> : col.head}</th>)}</tr></thead>
    <tbody>{list.map((row, r) => <tr key={id(row)} data-mark={mark?.(row) || undefined} data-rarity={rare?.(row)}><td className="row-number" aria-hidden>{r + 1}</td>{cols.map((col, n) => {
      const value = col.value?.(row)
      return <td key={col.key} data-type={col.type} data-num={col.value ? true : undefined} data-bar={col.bar && value ? true : undefined} style={col.bar && value ? share(value / top[n]) : undefined}
        {...(col.fx && (!col.value || value !== undefined) ? { ...fx(`${name}!${letter(n)}${r + 1}`, col.fx(row)), tabIndex: r || n > cols.findIndex(each => each.fx) ? -1 : 0 } : {})}>{col.cell(row)}</td>
    })}</tr>)}</tbody></table>
}

/** Moves between cells with the arrow keys, like any spreadsheet. */
function walk(event: React.KeyboardEvent) {
  const cell = event.target as HTMLTableCellElement
  if (cell.tagName !== 'TD') return
  const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? [0, 0]
  if (!x && !y) return
  event.preventDefault()
  let next = cell as HTMLTableCellElement | null | undefined
  do {
    const row = next!.parentElement as HTMLTableRowElement
    next = (y ? (y > 0 ? row.nextElementSibling : row.previousElementSibling) as HTMLTableRowElement | null : row)?.cells[next!.cellIndex + x]
  } while (next && (!next.dataset.fx || !next.offsetWidth))
  next?.focus()
}

const Frame: Design['Frame'] = ({ page, path, children }) => {
  const [held, hold] = useState<{ ref: string; text: string } | null>(null)
  const [over, point] = useState<{ ref: string; text: string } | null>(null)
  useEffect(() => { hold(null); point(null) }, [path])
  const read = (target: EventTarget) => { const cell = (target as Element).closest<HTMLElement>('[data-fx]'); return cell && { ref: cell.dataset.ref!, text: cell.dataset.fx! } }
  const now = over ?? held
  const group = page === 'home' ? null : section(page === 'about' ? 'stats' : page)
  const tabs = group ? [{ name: 'Overview', path: group.path }, ...group.links] : [{ name: 'Home', path: '/' }, ...sections]
  const ownSearch = page === 'wiki' && path.split('/').length < 5
  return <>
    <header className="ribbon"><a className="logo" href="/"><img src="/logo.webp" alt="" />Oakhall</a><Menu page={page} path={path} />{!ownSearch && page !== 'home' && <Finder placeholder="Find an item, perk or encounter" />}</header>
    <div className="formula" aria-live="polite"><b>{now?.ref ?? 'A1'}</b><i aria-hidden>fx</i><span>{now?.text ?? 'Select a number to see where it comes from.'}</span></div>
    <main onPointerOver={event => event.pointerType === 'mouse' && point(read(event.target))} onPointerLeave={() => point(null)} onFocus={event => hold(read(event.target))}
      onClick={event => { const cell = read(event.target); if (cell) { hold(cell); const td = (event.target as Element).closest<HTMLElement>('td[data-fx]'); if (!(event.target as Element).closest('a,button')) td?.focus() } }} onKeyDown={walk}>{children}</main>
    <nav className="tabs" aria-label={group ? `Pages in ${group.name}` : 'Sections'}><div>{tabs.map(tab => <a key={tab.path} href={tab.path} aria-current={tab.path === path || group && path.startsWith(tab.path) && tab.path !== group.path ? 'page' : undefined}>{tab.name}{'soon' in tab && tab.soon && <small>soon</small>}</a>)}</div><span>Game {version}</span></nav>
  </>
}

/* Numbers derived from the catalog */
const rate = (item: Item, star: number) => { const { damage, cooldown } = item.star_stats[star]; return damage && cooldown ? damage / cooldown : undefined }
const rateText = (item: Item, star: number) => { const { damage, cooldown } = item.star_stats[star]; return `= damage / cooldown = ${number(damage!, 1)} / ${number(cooldown!, 2)} s. Without crits, multicast and effects.` }
const Stars = ({ star }: { star: number }) => <img className="badge" src={`/sprites/ui/star_tier_${star}.webp`} alt={stars(star)} />
const Icon = ({ stat, type }: { stat: string; type?: string }) => <img src={statIcon(stat, type)} alt="" />
const Name = ({ entry }: { entry: Entry }) => <a className="name" href={pathOf(entry)}>{entry.image && <img src={entry.image} alt="" loading="lazy" />}<span>{entry.name}</span></a>

/* Charts. All of them are plain bars or lines on a zero line. */
type Bar = { id: string; name: string; image?: string; href?: string; value: number; text: string; fx: string }
const Bars = ({ list, name }: { list: Bar[]; name: string }) => {
  const top = Math.max(...list.map(bar => bar.value))
  return <ol className="bars">{list.map((bar, n) => <li key={bar.id} style={share(bar.value / top)} {...fx(`${name}!B${n + 1}`, bar.fx)}><a href={bar.href}>{bar.image && <img src={bar.image} alt="" loading="lazy" />}<span>{bar.name}</span></a><i /><b>{bar.text}</b></li>)}</ol>
}
type Column = { id: number; value: number; name: string; text?: string; fx: string; on?: boolean }
const Columns = ({ list, name, onPick, unit: what }: { list: Column[]; name: string; onPick?: (id: number) => void; unit: string }) => {
  const top = Math.max(...list.map(each => each.value)) || 1
  return <div className="columns" data-many={list.length > 20 || undefined}>{list.map((each, n) => {
    const own = { style: share(each.value / top), 'data-on': each.on || undefined, ...fx(`${name}!B${n + 1}`, each.fx) }
    const body = <><b>{each.text}</b><i /><small>{each.name}</small></>
    return onPick ? <button type="button" key={each.id} aria-pressed={!!each.on} aria-label={`${what} ${each.id}: ${each.text || chance(each.value)}`} onClick={() => onPick(each.id)} {...own}>{body}</button> : <div key={each.id} {...own}>{body}</div>
  })}</div>
}
/** Rarities per shop level as one stacked bar each. */
const ShopBars = ({ level, onPick }: { level?: number; onPick?: (level: number) => void }) => <div className="shop-bars"><ul>{shopRarities.map(rarity => <li key={rarity} data-rarity={rarity}><i />{rarity}</li>)}</ul>
  {shopOdds.map((odds, n) => <button type="button" key={n} disabled={!onPick} aria-pressed={onPick ? level === n + 1 : undefined} onClick={() => onPick?.(n + 1)}><small>Level {n + 1}</small><span>{odds.map((value, k) => value > 0 &&
    <i key={k} data-rarity={shopRarities[k]} style={{ flexGrow: value }} {...fx(`Shop!${letter(k + 1)}${n + 1}`, `${value}% of the items in a level ${n + 1} shop are ${shopRarities[k]}. Read from the game.`)}>{value >= 5 ? value : ''}</i>)}</span></button>)}</div>

/** The HP lead at the end of every simulated fight, best run first. The zero line moves to where the data needs it. */
function Runs({ result }: { result: Result }) {
  const list = result.batch.samples.map(([player, rival]) => Math.max(0, player) - Math.max(0, rival)).sort((a, b) => b - a)
  const [up, down] = [Math.max(0, list[0]), Math.max(0, -list[list.length - 1])]
  const all = up + down || 1
  return <div className="runs" style={{ '--zero': down / all * 100 + '%' } as CSSProperties} role="img" aria-label="HP lead at the end of every simulated fight">{list.map((lead, n) => <span key={n} data-side={lead > 0 ? 'player' : lead < 0 ? 'opponent' : undefined} {...fx(`Runs!A${n + 1}`, `= your HP - rival HP = ${signed(lead)} at the end of this simulated fight.`)}><i style={{ height: Math.abs(lead) / all * 100 + '%' }} /></span>)}</div>
}
/** HP of both towers over one simulated fight. */
function Life({ result, at, onAt }: { result: Result; at: number | null; onAt: (at: number | null) => void }) {
  const { peak, last, list } = vitals(result)
  const path = (key: 0 | 2) => list.reduce((text, [tick, value], n) => `${text}${n ? `H${tick / last * 1000}V` : 'M0 '}${200 - Math.max(0, value[key]) / peak * 200}`, '') + 'H1000'
  const seconds = last / 60
  const step = [.5, 1, 2, 5, 10, 20, 50, 100].find(size => seconds / size <= 8) ?? 200
  return <div className="life"><div className="life-plot" onPointerMove={event => { const box = event.currentTarget.getBoundingClientRect(); onAt(Math.max(0, Math.min(last, Math.round((event.clientX - box.left) / box.width * last)))) }} onPointerLeave={() => onAt(null)}>
    <svg viewBox="0 0 1000 200" preserveAspectRatio="none" role="img" aria-label="HP of both towers during one simulated fight"><path d={path(0) + 'V200H0Z'} data-side="player" className="fill" />{result.mode === 'duel' && <path d={path(2)} data-side="opponent" />}<path d={path(0)} data-side="player" /></svg>
    {[1, .5].map(part => <small key={part} className="life-y" style={{ top: (1 - part) * 100 + '%' }}>{number(peak * part)}</small>)}
    {Array.from({ length: Math.floor(seconds / step) }, (_, n) => (n + 1) * step).filter(second => second < seconds * .97).map(second => <small key={second} className="life-x" style={{ left: second / seconds * 100 + '%' }}>{second} s</small>)}
    {at !== null && <u style={{ left: at / last * 100 + '%' }} />}</div></div>
}

const Panel = ({ title, href, more, children, className = '', side }: { title: ReactNode; href?: string; more?: string; children: ReactNode; className?: string; side?: ReactNode }) => <section className={`panel ${className}`}><header><h2>{title}</h2>{side}{href && <a href={href}>{more} <ArrowRight /></a>}</header>{children}</section>
const Head = ({ title, text, children }: { title: string; text?: ReactNode; children?: ReactNode }) => <header className="head"><div><h1>{title}</h1>{text && <p>{text}</p>}</div>{children}</header>

/** One square for every recorded fight, colored by how well the simulator does. */
const Squares = ({ data }: { data: Checked }) => <div className="squares">{data.rows.map(({ id, result }) => <FightLink key={id} id={id}><i data-verdict={result?.verdict} {...fx(`Accuracy!A${id}`, `Fight ${id}. ${result ? verdictText[result.verdict] + '.' : 'Running.'}`)}>{id}</i></FightLink>)}</div>

/** Every kind of entry as a picture. */
const KindLinks = () => <ul className="kind-links">{section('wiki').links.map(link => <li key={link.path}><a href={link.path}><img src={link.image} alt="" /><b>{link.name}</b><small>{link.count}</small></a></li>)}</ul>
function Home() {
  const [star, setStar] = useState(0)
  const { result, sum } = useResult()
  const data = useAccuracy()
  useFirstRun()
  const best = useMemo(() => items.filter(item => rate(item, star)).sort((a, b) => rate(b, star)! - rate(a, star)!).slice(0, 8), [star])
  return <><div className="lead"><h1>Look something up</h1><Finder placeholder="Item, perk, encounter, tag or effect" /><KindLinks /></div>
    <div className="board">
      <Panel className="wide" title="Test your build" href="/sim/combat/" more="Open the simulator"><div className="versus"><MiniTower side="player" />
        <div><strong>{sum?.headline ?? 'Running 40 fights'}</strong>{result?.mode === 'duel' && <><Runs result={result} /><small>HP lead at the end of {result.batch.fights} simulated fights</small></>}</div><MiniTower side="opponent" /></div></Panel>
      <Panel title="Rarities by shop level" href="/stats/rolls/" more="Odds for one item"><ShopBars /></Panel>
      <Panel className="wide" title="Most damage per second" href="/stats/items/" more="Compare items" side={<Choice label="Star level" className="stars" value={star} options={starOptions} onChange={setStar} />}>
        <Bars name="Items" list={best.map(item => ({ id: item.id, name: item.display_name, image: item.image, href: pathOf(item), value: rate(item, star)!, text: number(rate(item, star)!, 1), fx: rateText(item, star) }))} /></Panel>
      <Panel title="Can you trust the simulator?" href="/stats/accuracy/" more="Every fight"><p>{data.done < data.total ? `Checking recorded fight ${data.done + 1} of ${data.total}.` : <>It picks the right winner in <b>{data.winners} of {data.total}</b> fights recorded in the game.</>}</p><Squares data={data} /><Verdicts data={data} /></Panel>
    </div></>
}
const OddsLine = () => <p className="dim">Share of each rarity in percent, by shop level.</p>

const fightCols = (data: Checked): Col<typeof fightCards[number] & { check?: Row }>[] => [
  { key: 'id', head: 'Fight', cell: fight => <FightLink id={fight.id}><b className="open">{fight.id}</b></FightLink> },
  { key: 'you', head: 'Your side', type: 'team', cell: fight => <FightLink id={fight.id}><Team list={fight.player} /></FightLink> },
  { key: 'hp', head: 'HP', type: 'side', value: fight => fight.hp[0], cell: fight => number(fight.hp[0]), fx: fight => `Your HP at the start of fight ${fight.id}. Recorded in the game.` },
  { key: 'end', head: 'HP left', type: 'extra', value: fight => fight.end[0], cell: fight => number(fight.end[0]), fx: fight => `Your HP at the end of fight ${fight.id}. Recorded in the game.` },
  { key: 'rival', head: 'Rival', type: 'team', cell: fight => <FightLink id={fight.id}><Team list={fight.opponent} /></FightLink> },
  { key: 'rhp', head: 'HP', type: 'rival', value: fight => fight.hp[1], cell: fight => number(fight.hp[1]), fx: fight => `Rival HP at the start of fight ${fight.id}. Recorded in the game.` },
  { key: 'rend', head: 'HP left', type: 'extra', value: fight => fight.end[1], cell: fight => number(fight.end[1]), fx: fight => `Rival HP at the end of fight ${fight.id}. Recorded in the game.` },
  { key: 'time', head: 'Length', type: 'extra', value: fight => fight.seconds, cell: fight => fight.seconds ? number(fight.seconds, 1) + ' s' : '', fx: fight => `Length of fight ${fight.id}. Recorded in the game.` },
  { key: 'check', head: 'Simulator', type: 'extra', cell: fight => { const verdict = data.rows.find(row => row.id === fight.id)?.result?.verdict; return <span className="verdict" data-verdict={verdict}><i />{verdict ? { exact: 'Exact', inside: 'In range', outside: 'Off', winner: 'Wrong winner' }[verdict] : 'Running'}</span> } },
]
function SimHome() {
  const data = useAccuracy()
  const cols = useMemo(() => fightCols(data), [data.done])
  return <><Head title="Simulator" text="Continue your build, start fresh, or open a fight that was recorded in the game." />
    <div className="start-row">{starts.map((start, n) => <StartLink key={start.id} start={start}><img src={['/sprites/items/log.webp', '/sprites/ui/star_tier_0.webp', '/sprites/ui/melee_damage.webp'][n]} alt="" /><b>{start.name}</b><span>{start.text}</span></StartLink>)}</div>
    <h2 className="title">Recorded fights</h2><Cells name="Fights" cols={cols} rows={fightCards} id={fight => fight.id} /></>
}

function Loadout({ result, side }: { result: Result; side: 'player' | 'opponent' }) {
  const { sum } = useResult()
  const rows = sum!.rows.filter(row => row.side === side)
  const total = rows.reduce((all, row) => all + row.damage, 0)
  const cols: Col<typeof rows[number]>[] = [
    { key: 'item', head: 'Item', cell: row => <a className="name" href={pathOf(row.item)}><img src={row.item.image} alt="" /><span>{row.item.display_name}</span></a> },
    { key: 'uses', head: 'Triggers', value: row => row.triggers, cell: row => row.triggers, fx: row => `${row.item.display_name} triggered ${row.triggers} times in one simulated fight.` },
    { key: 'damage', head: 'Damage', value: row => row.damage, bar: true, type: side === 'player' ? 'side' : 'rival', cell: row => number(row.damage), fx: row => `Damage of ${row.item.display_name} in one simulated fight, effects included.` },
    { key: 'share', head: 'Share', value: row => total ? row.damage / total : 0, cell: row => total ? number(row.damage / total * 100) + '%' : '0%', fx: row => `= damage / total = ${number(row.damage)} / ${number(total)}` },
  ]
  return <section className="loadout"><h2 className="title">{sideName(side, result.mode)}<small>{number(total)} damage in one simulated fight</small></h2>{rows.length ? <Cells name={side === 'player' ? 'You' : 'Rival'} cols={cols} rows={rows} id={row => String(row.id)} first="damage" /> : <p className="dim">No items in this tower.</p>}</section>
}
/** Runs the clock over the last fight at game speed, or faster if the fight is long. */
function useReplay(result: Result | null) {
  const [at, setAt] = useState<number | null>(null)
  const [playing, play] = useState(false)
  const from = useRef(0)
  useEffect(() => { setAt(null); play(false) }, [result])
  useEffect(() => {
    if (!playing || !result) return
    const last = Math.max(result.trace.ticks, 1)
    const speed = Math.max(60, last / 12)
    let frame = 0
    const start = performance.now()
    const move = (now: number) => {
      const tick = from.current + (now - start) / 1000 * speed
      if (tick >= last) { play(false); setAt(null); return }
      setAt(tick); frame = requestAnimationFrame(move)
    }
    frame = requestAnimationFrame(move)
    return () => cancelAnimationFrame(frame)
  }, [playing])
  return { at, playing, point: (tick: number | null) => { if (!playing) setAt(tick) }, toggle: () => { from.current = 0; if (playing) setAt(null); play(!playing) } }
}
function Tower({ side, result, at }: { side: 'player' | 'opponent'; result: Result | null; at: number | null }) {
  const { state } = useResult()
  const oak = side === 'opponent' && state.mode === 'oak'
  const full = result?.startHp[side === 'player' ? 0 : 1] ?? state[side].hp
  const now = result && at !== null ? result.trace.vitals.findLast(([tick]) => tick <= at) ?? result.trace.vitals[0] : null
  const hp = now ? Math.max(0, now[1][side === 'player' ? 0 : 2]) : oak ? full : state[side].hp
  const fired = (slot: number) => at !== null && !!result?.team.some(member => member.side === side && member.slot === slot && result.trace.events.some(event => event.kind === 'trigger' && event.source === member.id && event.tick <= at && event.tick > at - 9))
  return <section className="tower" data-side={side} aria-label={sideName(side, state.mode)}><h2>{sideName(side, state.mode)}</h2>
    <div className="hp" style={share(now ? hp / full : 1)}><i /><span><img src="/sprites/ui/health.webp" alt="" />{oak ? 'Never falls' : number(hp)}</span></div>
    <div className="slots">{[0, 1, 2, 3, 4, 5].map(slot => <div key={slot} data-fired={fired(slot) || undefined}><SlotButton side={side} slot={slot} /></div>)}</div>
    {oak ? <p className="dim">Six Logs that never fall. The fight lasts until your tower does.</p> : <><TowerStats side={side} /><Journey side={side} /></>}</section>
}
type View = 'result' | 'build'
function Combat() {
  useFirstRun()
  const { state, result, old, sum } = useResult()
  const { at, playing, point, toggle } = useReplay(result)
  const [view, show] = useState<View>('result')
  // A new result comes to the front, a click on a slot opens the items.
  useEffect(() => { if (result) show('result') }, [result])
  return <><div className="toolbar"><h1>Combat</h1><ModeSwitch /><Tools /></div>
    <div className="arena" onClick={event => (event.target as Element).closest('.slot') && show('build')}><Tower side="player" result={old ? null : result} at={at} />
      <div className="middle" data-old={old || undefined}><div className="outcome" aria-live="polite">{state.error ? <p role="alert">{state.error}</p> : <><strong>{sum?.headline ?? 'Running the first fight'}</strong>
        <p>{!result || !sum ? '' : old ? 'Your towers changed since this fight. Fight again.' : result.mode === 'oak' ? `Simulated: you last ${number(sum.seconds, 1)} s at ${number(sum.dps)} damage per second. Average of ${result.batch.fights} fights.` : `${number(sum.seconds, 1)} s on average in ${result.batch.fights} simulated fights.`}</p></>}<Choice<View> label="View" className="views" value={view} onChange={show} options={[{ value: 'result', name: 'Result' }, { value: 'build', name: 'Change items' }]} /><RunButton /></div>
        {view === 'build' ? <div className="bench"><Inspector /><Palette /></div> : result && <div className="report">
          {result.mode === 'duel' && <div className="plot"><h3>HP lead at the end of each simulated fight</h3><Runs result={result} /></div>}
          <div className="loadouts"><Loadout result={result} side="player" />{result.mode === 'duel' && <Loadout result={result} side="opponent" />}</div>
          <div className="plot"><h3>HP over one simulated fight<button type="button" className="quiet" onClick={toggle}>{playing ? <Pause /> : <Play />}{playing ? 'Stop' : 'Replay'}</button></h3><Life result={result} at={at} onAt={point} /></div></div>}</div>
      <Tower side="opponent" result={old ? null : result} at={at} /></div>
    {result && <div className="after" data-old={old || undefined}><section><h2 className="title">How it ended</h2><Ending result={result} /></section><section className="after-notes"><h2 className="title">What to keep in mind</h2><Notes /></section></div>}</>
}

const lootCols: Col<LootRow>[] = [
  { key: 'name', head: 'Source', cell: row => <Name entry={row.entry} /> },
  { key: 'offers', head: 'Offers', value: row => row.offers, cell: row => row.offers, fx: row => `${row.entry.name} shows ${row.offers} rewards at once.` },
  { key: 'size', head: 'Pool', value: row => row.size, cell: row => row.size, fx: row => `${row.size} different rewards can be inside.` },
  { key: 'each', head: 'Chance for one reward', value: row => row.each, bar: true, cell: row => number(row.each * 100, 1) + '%', fx: row => `= offers / pool = ${row.offers} / ${row.size}. Assumes that every reward is equally likely.` },
]
const Soon: Design['Soon'] = ({ id }) => {
  const page = soon[id]
  const rows = useMemo(() => lootRows().filter(row => row.entry.kind === id), [id])
  return <><Head title={`${page.name} simulator`} text={page.text} />
    <div className="soon"><section><code>#SOON!</code><p>This simulator is not built yet. It will let you:</p><ul>{page.points.map(point => <li key={point}>{point}</li>)}</ul></section>
      <section><h2 className="title">What we already know</h2>{id === 'shop' ? <><ShopBars /><OddsLine /></> : <Cells name={page.name} cols={lootCols} rows={rows} id={row => row.entry.id} />}</section></div></>
}

const days = encounterDays.map(day => ({ day, list: entries.filter(entry => entry.kind === 'encounter' && (entry.day ?? 0) === day) }))
/** Every encounter on the day it first appears. `now` marks the row of one of them. */
const Days = ({ now }: { now?: Entry }) => <Cells name="Days" rows={days} mark={row => !!now && row.list.includes(now)} id={row => String(row.day)} cols={[
      { key: 'day', head: 'Day', type: 'day', cell: row => <b>{row.day || 'After your first death'}</b> },
      { key: 'list', head: 'Who can appear for the first time', type: 'wrap', cell: row => <span className="faces">{row.list.map(entry => <a key={entry.id} href={pathOf(entry)} aria-current={entry === now ? 'page' : undefined}>{entry.image && <img src={entry.image} alt="" loading="lazy" />}{entry.name}</a>)}</span> },
    ]} />
const packRows = packs.map(pack => ({ ...pack, list: pack.items.flatMap(id => find(id) ?? []) }))
function WikiHome() {
  return <><Head title="Wiki" /><div className="lookup"><Everything><KindLinks /><div className="two">
    <section><h2 className="title">Items by pack</h2><Cells name="Packs" rows={packRows} id={row => row.id} cols={[
      { key: 'name', head: 'Pack', cell: row => <a className="name" href={`/wiki/pack/${row.id}/`}>{row.image && <img src={row.image} alt="" />}<span>{row.display_name}</span></a> },
      { key: 'count', head: 'Items', value: row => row.list.length, cell: row => row.list.length, fx: row => `${row.list.length} items belong to the ${row.display_name} pack.` },
      { key: 'list', head: 'What is in it', type: 'wrap', cell: row => <span className="icons">{row.list.slice(0, row.list.length > 10 ? 9 : 10).map(entry => <a key={entry.id} href={pathOf(entry)} title={entry.name} aria-label={entry.name}><img src={entry.image!} alt="" loading="lazy" /></a>)}{row.list.length > 10 && <a className="more" href={`/wiki/pack/${row.id}/`}>+{row.list.length - 9}</a>}</span> },
    ]} /></section>
    <section><h2 className="title">Encounters by day</h2><Days /></section></div></Everything></div></>
}

const shownStats = statKeys.filter(key => key !== 'cost')
const effectKeys = shownStats.filter(key => !['damage', 'cooldown'].includes(key))
const effectsOf = (item: Item, star: number) => effectKeys.flatMap(key => { const value = item.star_stats[star][key]; return value ? [[key, value] as const] : [] })
const statCol = (key: string, star: number, bar?: boolean): Col<Entry> => ({
  key, head: upper(label(key)), type: 'main', low: key === 'cooldown', bar, value: entry => entry.item!.star_stats[star][key] || undefined,
  cell: entry => { const value = entry.item!.star_stats[star][key]; return value ? number(value, 2) + unit(key) : '' }, fx: entry => `${upper(label(key))} of ${entry.name} at ${stars(star)}. Read from the game.`,
})
/** `stat` is the one the reader filters by. It gets a column of its own. */
const itemCols = (star: number, stat: string | null): Col<Entry>[] => [
  { key: 'name', head: 'Item', cell: entry => <Name entry={entry} /> },
  { key: 'rarity', head: 'Rarity', type: 'rarity', value: entry => -rarities.indexOf(entry.rarity!), cell: entry => entry.rarity },
  { key: 'pack', head: 'Pack', type: 'extra', cell: entry => entry.packs.join(', ') },
  { key: 'rate', head: 'Dmg / s', title: 'Damage per second', type: 'main', value: entry => rate(entry.item!, star), bar: true, cell: entry => { const value = rate(entry.item!, star); return value ? number(value, 1) : '' }, fx: entry => rateText(entry.item!, star) },
  statCol('damage', star), statCol('cooldown', star), ...(stat && effectKeys.includes(stat) ? [statCol(stat, star, true)] : []),
  { key: 'effects', head: 'Effects', type: 'effects', cell: entry => <span className="effects">{effectsOf(entry.item!, star).map(([key, value]) => <span key={key} title={upper(label(key))}><Icon stat={key} />{number(value, 1) + unit(key)}</span>)}</span>,
    fx: entry => effectsOf(entry.item!, star).map(([key, value]) => `${upper(label(key))} ${number(value, 2)}${unit(key)}`).join(', ') || `${entry.name} has no effects at ${stars(star)}.` },
  { key: 'text', head: 'What it does', type: 'text', cell: entry => ability(entry.item!, star) ?? '' },
  statCol('cost', star),
]
const packCols = (star: number) => itemCols(star, null).filter(col => col.key !== 'pack')
const plainCols = (kind: Kind): Col<Entry>[] => {
  const own = entries.filter(entry => entry.kind === kind)
  const facts = [...new Set(own.flatMap(entry => entry.facts.map(([name]) => name)))].filter(name => new Set(own.map(entry => entry.facts.find(([key]) => key === name)?.[1])).size > 1)
  return [{ key: 'name', head: 'Name', cell: entry => <Name entry={entry} /> }, ...facts.map((name): Col<Entry> => ({ key: name, head: name, type: 'extra', cell: entry => entry.facts.find(([key]) => key === name)?.[1] ?? '' })), { key: 'text', head: 'What it does', type: 'wrap', cell: entry => entry.text }]
}
const Index: Design['Index'] = ({ kind }) => {
  const { query, found, put, setText } = useWiki(kind)
  const { star, picker } = useStar()
  const cols = useMemo(() => kind === 'item' ? itemCols(star, query.stat) : plainCols(kind), [kind, star, query.stat])
  return <><div className="toolbar"><h1>{kinds[kind]}</h1><Field value={query.text} onChange={setText} placeholder={`Filter ${kinds[kind].toLowerCase()}`} />{(kind === 'item' || kind === 'potion') && <Filters bare query={query} onChange={put} />}{kind === 'item' && picker}<small>{found.length} rows</small></div>
    <div className={`index index-${kind}`}><Cells name={kinds[kind]} cols={cols} rows={found} id={entry => entry.id} rare={entry => entry.rarity} /></div>{!found.length && <p className="none">Nothing matches. Remove a filter or try a tag like Bow.</p>}</>
}

/** One row per stat, one column per star level, and the place among all items that have the stat. */
function StarCells({ item, star }: { item: Item; star: number }) {
  const rows = [...shownStats.filter(key => [0, 1, 2, 3].some(level => item.star_stats[level]?.[key])), ...(rate(item, 0) ? ['rate'] : []), ...(item.star_stats[0].cost ? ['cost'] : [])]
  const read = (from: Item, key: string, level: number) => key === 'rate' ? rate(from, level) : from.star_stats[level]?.[key]
  const place = (key: string) => {
    const [own, all] = [read(item, key, star), items.flatMap(other => read(other, key, star) || [])]
    return own ? { at: 1 + all.filter(value => key === 'cooldown' || key === 'cost' ? value < own : value > own).length, of: all.length } : undefined
  }
  const name = (key: string) => key === 'rate' ? 'Damage per second' : upper(label(key))
  return <Cells name={item.display_name} rows={rows} id={key => key} cols={[
    { key: 'stat', head: 'Stat', cell: key => <span className="name"><Icon stat={key === 'rate' ? 'damage' : key} type={item.damage_type} /><span>{name(key)}</span></span> },
    ...[0, 1, 2, 3].map((level): Col<string> => ({
      key: String(level), head: <Stars star={level} />, type: level === star ? 'chosen' : undefined,
      cell: key => { const value = read(item, key, level); const top = Math.max(...[0, 1, 2, 3].map(each => read(item, key, each) ?? 0)); const same = [0, 1, 2, 3].every(each => read(item, key, each) === value); return value === undefined ? '' : <span className="level" style={same ? undefined : share(value / top)}>{number(value, key === 'rate' ? 1 : 2) + unit(key)}</span> },
      fx: key => read(item, key, level) === undefined ? 'No value at this star level.' : key === 'rate' ? rateText(item, level) : `${name(key)} at ${stars(level)}. Read from the game.`,
    })),
    { key: 'place', head: 'Rank', cell: key => { const at = place(key); return at ? <><b>{at.at}</b> <small>of {at.of}</small></> : '' }, fx: key => { const at = place(key); return at ? `= RANK(${name(key).toLowerCase()}). Place ${at.at} among the ${at.of} items with this stat at ${stars(star)}, ${key === 'cooldown' ? 'fastest' : key === 'cost' ? 'cheapest' : 'highest'} first.` : '' } },
  ]} />
}
const seenAt = (item: Item, level: number, shops = 1) => seenChance(rollChance(item, level), shops)
const seenText = (item: Item, level: number, shops = 1) => `= 1 - (1 - ${number(rollChance(item, level) * 100, 3)}%) ^ (${shops} * ${shopSize}) = ${chance(seenAt(item, level, shops))}. Estimated chance at shop level ${level}.`
const LevelColumns = ({ item, level, onPick }: { item: Item; level?: number; onPick?: (level: number) => void }) => <Columns name="Odds" unit="Shop level" onPick={onPick} list={shopOdds.map((_, n) => ({ id: n + 1, value: seenAt(item, n + 1), name: `Level ${n + 1}`, text: chance(seenAt(item, n + 1)), fx: seenText(item, n + 1), on: level === n + 1 }))} />
const Record: Design['Record'] = ({ entry }) => {
  const { star, picker } = useStar()
  const own = entry.item
  const texts = own ? abilities(own) : []
  const inside = useMemo(() => { const own = holders(entry); return lootRows().filter(row => own.includes(row.entry)) }, [entry])
  const sold = own && rollChance(own, 7) > 0
  return <article className="record" data-kind={entry.kind} data-rarity={entry.rarity}><aside><Crumbs entry={entry} /><div className="portrait">{entry.image && <img src={entry.image} alt="" />}{own && <Stars star={star} />}</div>
    <h1>{entry.name}</h1>{own ? <>{picker}<p>{ability(own, star) ?? entry.text}</p></> : <p>{entry.text}</p>}
    <dl>{entry.facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>{own && <AddButton entry={own} />}</aside>
    <div className="record-main">{own && texts.length > 1 && <section><h2 className="title">What it does</h2><Cells name="Ability" rows={texts} id={row => String(row.star)} mark={row => row === texts.findLast(each => each.star <= star)} cols={[{ key: 'star', head: 'From', type: 'day', cell: row => <Stars star={row.star} /> }, { key: 'text', head: 'Ability', type: 'wrap', cell: row => row.text }]} /></section>}
      {own && <section><h2 className="title">Star by star</h2><StarCells item={own} star={star} /></section>}
      {own && (sold ? <section><h2 className="title">Estimated chance to see it in one shop<a href={`/stats/rolls/?item=${entry.id}`}>Several shops <ArrowRight /></a></h2><LevelColumns item={own} /></section> : <section><h2 className="title">Where to get it</h2><p>Not part of the regular shop. Source on record: {label(own.availability)}.</p></section>)}
      {inside.length > 0 && <section><h2 className="title">Chests and presents that can hold it</h2><Cells name="Sources" cols={lootCols} rows={inside} id={row => row.entry.id} first="each" /></section>}
      {entry.kind === 'encounter' ? <section><h2 className="title">Encounters by day</h2><Days now={entry} /></section> : <>{entry.kind === 'pack' && <section className="index-item"><h2 className="title">Items in this pack{picker}</h2><Cells name={entry.name} cols={packCols(star)} rows={entry.links.flatMap(id => find(id) ?? [])} id={each => each.id} rare={each => each.rarity} /></section>}<Connections entry={entry.kind === 'pack' ? { ...entry, links: [] } : entry} /></>}</div></article>
}

const More = ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children} <ArrowRight /></a>
function StatsHome() {
  const data = useAccuracy()
  return <><Head title="Stats" text="Odds, comparisons and how far you can trust them." /><div className="two">
    <section><h2 className="title">Rarities by shop level<More href="/stats/rolls/">Odds for one item</More></h2><ShopBars />
      <h2 className="title">Simulator against recorded fights<More href="/stats/accuracy/">Every fight</More></h2><Squares data={data} /><Verdicts data={data} /></section>
    <section><h2 className="title">Extremes<More href="/stats/items/">Compare items</More></h2><Cells name="Extremes" rows={findings} id={row => row.text} cols={[
      { key: 'value', head: 'Number', type: 'big', cell: row => <a href={row.path}>{row.value}</a> }, { key: 'text', head: 'What it is', type: 'wrap', cell: row => <span className="name"><img src={row.image} alt="" /><span>{upper(row.text)}</span></span> }]} />
      <h2 className="title">Best sources for one reward<More href="/stats/rewards/">Find a reward</More></h2><Cells name="Rewards" cols={lootCols} rows={bestLoot} id={row => row.entry.id} /></section></div></>
}
const bestLoot = lootRows().slice(0, 5)
const counts = Array.from({ length: 60 }, (_, n) => n + 1)
function Rolls() {
  const odds = useOdds()
  return <><Head title="Item rolls" text="How likely is it that the shop shows the item you need?" />
    <div className="rolls"><section className="inputs"><dl><div><dt>Item</dt><dd><ItemPicker odds={odds} /></dd></div><div><dt>Shop level</dt><dd><LevelPicker odds={odds} /></dd></div><div><dt>Shops</dt><dd><ShopSlider odds={odds} /></dd></div></dl>
      <div className="answer" {...fx('Odds!B4', seenText(odds.entry, odds.level, odds.shops))}><img src={odds.entry.image} alt="" /><strong>{chance(odds.seen)}</strong><p>estimated chance to see <a href={pathOf(odds.entry)}>{odds.entry.display_name}</a> at least once. {waitText(odds)}.</p></div><code>= 1 - (1 - {number(odds.roll * 100, 3)}%) ^ ({odds.shops} * {shopSize})</code></section>
      <section><h2 className="title">After this many shops</h2><Columns name="Shops" unit="Shops" onPick={shops => odds.put({ shops })} list={counts.map(n => ({ id: n, value: seenAt(odds.entry, odds.level, n), name: n % 10 ? '' : String(n), text: n === odds.shops ? chance(odds.seen) : '', fx: seenText(odds.entry, odds.level, n), on: n === odds.shops }))} />
        <h2 className="title">In one shop, by shop level</h2><LevelColumns item={odds.entry} level={odds.level} onPick={level => odds.put({ level })} /></section></div>
    <h2 className="title">Rarities by shop level</h2><ShopBars level={odds.level} onPick={level => odds.put({ level })} /><OddsNote /></>
}
const ranked = ['rate', ...shownStats]
function Compare() {
  const [key, setKey] = useState('rate')
  const [rarity, setRarity] = useState('All')
  const { star, picker } = useStar()
  const read = (item: Item) => key === 'rate' ? rate(item, star) : item.star_stats[star][key]
  const list = items.filter(item => read(item) && (rarity === 'All' || item.rarity === rarity)).sort((a, b) => (key === 'cooldown' ? -1 : 1) * (read(b)! - read(a)!)).slice(0, 30)
  return <><Head title="Item comparison" text={`${key === 'cooldown' ? 'Fastest' : 'Highest'} ${list.length} by ${key === 'rate' ? 'damage per second' : label(key)}, at ${stars(star)}.`} />
    <div className="toolbar"><Choice label="Stat" className="stats" value={key} onChange={setKey} options={ranked.map(value => ({ value, title: value === 'rate' ? 'Damage per second' : upper(label(value)), name: <>{value !== 'rate' && <Icon stat={value} />}{value === 'rate' ? 'Dmg / s' : upper(label(value))}</> }))} /></div>
    <div className="toolbar">{picker}<Choice label="Rarity" value={rarity} onChange={setRarity} options={['All', ...rarities.slice(0, 7)].map(value => ({ value, name: value }))} /></div>
    {list.length ? <Bars name="Compare" list={list.map(item => ({ id: item.id, name: item.display_name, image: item.image, href: pathOf(item), value: read(item)!, text: number(read(item)!, 2) + unit(key), fx: key === 'rate' ? rateText(item, star) : `${upper(label(key))} of ${item.display_name} at ${stars(star)}. Read from the game.` }))} /> : <p className="none">No {rarity} item has this stat.</p>}</>
}
function Rewards() {
  const { target, rows, picker } = useRewards()
  return <><Head title="Rewards" text={target ? `${rows.length} ${rows.length === 1 ? 'source' : 'sources'} can offer ${target.name}.` : 'Pick what you want and see which chest or present offers it most often.'} /><div className="toolbar">{picker}</div><Cells name="Rewards" cols={lootCols} rows={rows} id={row => row.entry.id} first="each" /></>
}
function Accuracy() {
  const data = useAccuracy()
  const lead = (row: Row) => { const { player, opponent } = fights[row.n].fixture; return player.end_hp - opponent.end_hp }
  const place = (value: number) => 50 + Math.max(-1, Math.min(1, value / .65)) * 50
  return <><Head title="Simulator accuracy" text={data.error ? `The simulator could not run: ${data.error}` : data.done < data.total ? `Running recorded fight ${data.done + 1} of ${data.total}.` : `The simulator picks the right winner in ${data.winners} of ${data.total} recorded fights. HP lead is your HP minus rival HP at the end.`}><Verdicts data={data} /></Head>
    <Cells name="Accuracy" rows={data.rows} id={row => row.id} cols={[
      { key: 'id', head: 'Fight', cell: row => <FightLink id={row.id}><b className="open">{row.id}</b></FightLink> },
      { key: 'real', head: 'HP lead, recorded', value: lead, cell: row => signed(lead(row)), fx: row => `= ${number(fights[row.n].fixture.player.end_hp)} - ${number(fights[row.n].fixture.opponent.end_hp)}. Recorded in the game.` },
      { key: 'sim', head: 'HP lead, simulated', value: row => row.result?.mean, cell: row => row.result ? signed(Math.round(row.result.mean)) : '', fx: row => `= AVERAGE of 40 simulated fights. They range from ${signed(Math.round(row.result!.low))} to ${signed(Math.round(row.result!.high))}.` },
      { key: 'off', head: 'Simulator too low | too high', type: 'range', value: row => row.result && Math.abs(row.result.residual), cell: row => row.result && <span className="range" data-verdict={row.result.verdict}><i style={{ left: place(row.result.from) + '%', right: 100 - place(row.result.to) + '%' }} /><b style={{ left: place(row.result.residual) + '%' }} /></span>, fx: row => `= (simulated - recorded) / HP of the larger tower = ${number(row.result!.residual * 100, 1)}%. The band shows all 40 simulated fights, the center line is the recording.` },
      { key: 'verdict', head: 'Result', type: 'extra', cell: row => <span className="verdict" data-verdict={row.result?.verdict}><i />{row.result ? verdictText[row.result.verdict] : 'Running'}</span> },
    ]} /></>
}
const About = () => <><Head title="Method and limits" text="Where our numbers come from, and when you should doubt them." /><Cells name="Method" rows={about} id={row => row.title} cols={[{ key: 'title', head: 'Question', type: 'question', cell: row => <h2>{row.title}</h2> }, { key: 'text', head: 'Answer', type: 'wrap', cell: row => row.text }]} /></>

export const design: Design = { Frame, Home, SimHome, Combat, Soon, WikiHome, Index, Record, StatsHome, Rolls, Compare, Rewards, Accuracy, About }
