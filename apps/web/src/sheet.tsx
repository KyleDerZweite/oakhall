import '@fontsource/jersey-15/400.css'
import '@fontsource/carlito/400.css'
import '@fontsource/carlito/700.css'
import './sheet.css'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ExternalLink, Pause, Play } from 'lucide-react'
import { actions,difference,keyOf,oakOrderInUse,runs,sideName,team,type OakOrder,type Order,type Placed,type Result } from './core/combat'
import { emptyQuery, isLoot, rate, kindName, tags, ability, chance, entries, find, holders, items, kinds, label, number, packs, pathOf, pool, quirks, rarities, rollChance, seenChance, shopOdds, shopRarities, shopSize, slotGrowth, sourceUrl, support, stars, statIcon, statKeys, unit, upper, version, worth, type Entry, type Item, type Kind } from './core/data'
import { useHalves } from './core/run/use'
import type { Design } from './core/design'
import {
abilities,about,AddButton,Connections,Crumbs,encounterDays,Ending,Field,Filters,GameCode,findings,Inspector,ItemPicker,Journey,LevelPicker,lootRows,ModeSwitch,Palette,RunButton,
ShopSlider,SlotButton,StartLink,starts,starOptions,supportText,Tools,TowerStats,useFirstRun,useOdds,useQuirks,useResult,useRewards,useStar,useWiki,vitals,waitText,type LootRow,
} from './core/parts'
import { Picker, Choice, Face, SeedBox, Tag } from './core/ui'
import { oakFights } from '@oakhall/simulator'
import { bands, breakdown, groups, overall, results, type Bands } from './core/accuracy'
import accuracy, { health } from '@oakhall/simulator/accuracy'
import { SearchButton } from './core/command'
import { fits } from './core/filter'
import { Menu } from './core/menu'
import { rules, statusText } from './core/run/rules'
import { exchange, soon } from './core/plans'
import { developer,elsewhere,elsewhereTitle,legal,repositoryUrl,section,sections } from './core/site'

/* Every number on the site can explain itself: `fx` marks it, the formula bar in the frame shows the text. */
export const fx = (ref: string, text: string) => ({ 'data-ref': ref, 'data-fx': text })
const share = (value: number) => ({ '--share': Math.max(0, Math.min(1, value)) }) as CSSProperties
const letter = (n: number) => String.fromCharCode(65 + n)
const signed = (value: number) => (value > 0 ? '+' : '') + number(value)

export type Col<T> = {
  key: string; head: ReactNode; title?: string; cell: (row: T) => ReactNode
  /** Numbers can be sorted and get a bar inside the cell. */
  value?: (row: T) => number | undefined; low?: boolean; bar?: boolean
  fx?: (row: T) => string; type?: string
  /** Too little data for this number. It is dimmed and sorted last. */
  weak?: (row: T) => boolean
  /** Group rows show the average of this column, with this unit. */
  average?: string
  /** What the filter of this column searches. Columns with it get a filter field. */
  find?: (row: T) => string | number
  /** Fixed width in px. If any column has one, the widths no longer depend on the rows. */
  width?: number
}
/** Splits a table into groups. A row can be in several, such as an item with two tags. */
type Grouping<T> = { name: string; order: string[]; keys: (row: T) => string[]; head: (key: string) => ReactNode }
/** A spreadsheet with column letters, row numbers, sortable numbers and bars inside the cells. */
export function Cells<T>({ name, cols, rows, id, mark, first = null, rare, group, empty, limit }: { /** Shows only this many rows, after filtering and sorting. */ limit?: number; group?: Grouping<T>; /** Takes the place of the rows when there are none. */ empty?: string; name: string; cols: Col<T>[]; rows: T[]; id: (row: T) => string; mark?: (row: T) => boolean; first?: string | null; rare?: (row: T) => string | undefined }) {
  const [sort, setSort] = useState<{ key: string; up: boolean } | null>(first ? { key: first, up: false } : null)
  const by = cols.find(col => col.key === sort?.key)
  const [wanted, want] = useState<Record<string, string>>({})
  const kept = useMemo(() => rows.filter(row => cols.every(col => !col.find || fits(col.find(row), wanted[col.key] ?? ''))), [rows, cols, wanted])
  const sorted = useMemo(() => !by?.value ? kept : [...kept].sort((a, b) => {
    if (by.weak && by.weak(a) !== by.weak(b)) return by.weak(a) ? 1 : -1
    const [x, y] = [by.value!(a), by.value!(b)]
    return x === undefined ? (y === undefined ? 0 : 1) : y === undefined ? -1 : sort!.up ? x - y : y - x
  }), [kept, cols, sort])
  const list = limit ? sorted.slice(0, limit) : sorted
  const fixed = cols.some(col => col.width), filters = cols.some(col => col.find)
  const [closed, close] = useState<ReadonlySet<string>>(new Set())
  const fold = (key: string) => close(now => { const next = new Set(now); if (!next.delete(key)) next.add(key); return next })
  // Row numbers count the group rows too, and folded rows keep theirs, so formulas can name real cells.
  let line = 1
  const parts: { key: string | null; list: T[]; at: number }[] = !group ? [{ key: null, list, at: 1 }] : group.order.flatMap(key => {
    const own = list.filter(row => group.keys(row).includes(key))
    const at = line
    line += own.length ? own.length + 1 : 0
    return own.length ? [{ key, list: own, at }] : []
  })
  // The first number is the way into the table with Tab.
  let entry = true
  const spot = (ref: string, text: string) => { const tabIndex = entry ? 0 : -1; entry = false; return { ...fx(ref, text), tabIndex } }
  const top = cols.map(col => col.bar ? Math.max(...rows.map(row => col.value!(row) ?? 0), 1e-9) : 0)
  const press = ({ key, low }: Col<T>) => setSort(sort?.key !== key ? { key, up: !!low } : sort.up === !!low ? { key, up: !low } : null)
  // Only a table that fits can keep its header in view on a small screen. A wider one scrolls sideways in its own box.
  const wrap = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = wrap.current!, table = box.firstElementChild as HTMLElement
    const watch = new ResizeObserver(() => box.toggleAttribute('data-fits', table.offsetWidth <= box.clientWidth))
    watch.observe(box)
    watch.observe(table)
    return () => watch.disconnect()
  }, [])
  return <div className="cells-wrap" ref={wrap}><table className="cells" aria-label={name} data-fixed={fixed || undefined}><thead><tr className="letters" aria-hidden><td />{cols.map((col, n) => <td key={col.key} data-type={col.type} data-on={sort?.key === col.key || undefined} style={col.width ? { width: col.width } : undefined}>{letter(n)}</td>)}</tr>
    <tr><td className="corner" />{cols.map(col => <th key={col.key} scope="col" {...(col.value && col.title ? fx(`${name}!${letter(cols.indexOf(col))}`, `${col.title}. Click to sort.`) : {})} data-type={col.type} data-num={col.value ? true : undefined} aria-sort={sort?.key === col.key ? (sort.up ? 'ascending' : 'descending') : undefined}>
      {col.value ? <button type="button" title={col.title} aria-label={col.title} onClick={() => press(col)}>{col.head}</button> : col.head}</th>)}</tr>
    {filters && <tr className="find-row"><td className="corner" />{cols.map(col => <td key={col.key}>{col.find && <input aria-label={`Filter ${col.title ?? col.key}`} placeholder={col.value ? 'e.g. >8' : 'Filter'} value={wanted[col.key] ?? ''} onChange={event => want({ ...wanted, [col.key]: event.target.value })} onKeyDown={event => { if (event.key === 'Escape') want({ ...wanted, [col.key]: '' }) }} />}</td>)}</tr>}</thead>
    <tbody>{parts.map(({ key, list, at }) => <Fragment key={key ?? ''}>{key !== null && <tr className="group"><td className="row-number" aria-hidden>{at}</td>{cols.map((col, n) => {
      if (!n) return <td key={col.key}><button type="button" aria-expanded={!closed.has(key)} onClick={() => fold(key)}><ChevronDown />{group!.head(key)}<small>{list.length}</small></button></td>
      const values = col.average !== undefined ? list.flatMap(row => col.value!(row) ?? []) : []
      const mean = values.reduce((sum, value) => sum + value, 0) / values.length
      return <td key={col.key} data-type={col.type} data-num={col.value ? true : undefined} {...(values.length ? spot(`${name}!${letter(n)}${at}`, `= AVERAGE(${letter(n)}${at + 1}:${letter(n)}${at + list.length}) = ${number(mean, 2)}${col.average}`) : {})}>{values.length > 0 && (col.average === ' gold' ? <Gold value={mean} /> : <>{number(mean, 1)}{col.average}</>)}</td>
    })}</tr>}{(key === null || !closed.has(key)) && list.map((row, r) => <tr key={id(row)} data-mark={mark?.(row) || undefined} data-rarity={rare?.(row)}><td className="row-number" aria-hidden>{at + r + (key === null ? 0 : 1)}</td>{cols.map((col, n) => {
      const value = col.value?.(row)
      return <td key={col.key} data-type={col.type} data-num={col.value ? true : undefined} data-weak={col.weak?.(row) || undefined} data-bar={col.bar && value ? true : undefined} style={col.bar && value ? share(value / top[n]) : undefined}
        {...(col.fx && (!col.value || value !== undefined) ? spot(`${name}!${letter(n)}${at + r + (key === null ? 0 : 1)}`, col.fx(row)) : {})}>{col.cell(row)}</td>
    })}</tr>)}</Fragment>)}{rows.length > 0 && !list.length && filters && <tr><td className="row-number" aria-hidden /><td colSpan={cols.length}>No matches. <button type="button" className="quiet" onClick={() => want({})}>Clear filters</button></td></tr>}{empty && !rows.length && <tr><td className="row-number" aria-hidden /><td className="dim" colSpan={cols.length}>{empty}</td></tr>}</tbody></table></div>
}

/** Moves between cells with the arrow keys, like any spreadsheet. */
function walk(event: React.KeyboardEvent) {
  if ((event.target as HTMLElement).dataset.at) return jump(event)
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

/** True once the page has scrolled past the first line of the header. */
function useScrolled() {
  const [on, set] = useState(false)
  useEffect(() => {
    const read = () => set(scrollY > 48)
    addEventListener('scroll', read, { passive: true })
    return () => removeEventListener('scroll', read)
  }, [])
  return on
}
const cellOf = (target: EventTarget) => (target as Element).closest<HTMLElement>('[data-fx]')
/** Short warnings in the bar at the bottom. They link to the full list of rules. */
const notices: Record<string, string> = { '/sim/combat/': 'Encounters do not change your tower', '/stats/rolls/': 'Equal odds assumed', '/stats/rewards/': 'Equal odds assumed', '/sim/shop/': 'Some rules are assumed', '/sim/chest/': 'Equal odds assumed', '/sim/present/': 'Equal odds assumed' }
const Frame: Design['Frame'] = ({ page, path, children }) => {
  const main = useRef<HTMLElement>(null)
  const [held, hold] = useState<HTMLElement | null>(null)
  const [over, point] = useState<HTMLElement | null>(null)
  const [, renew] = useState(0)
  const scrolled = useScrolled()
  // Like in a spreadsheet, one cell is always selected. It is the first number until the reader picks another one.
  useLayoutEffect(() => {
    const box = main.current!
    let frame = 0
    const look = () => {
      frame = 0
      const still = (cell: HTMLElement | null) => cell?.isConnected && cell.dataset.fx ? cell : null
      hold(cell => still(cell) ?? [...box.querySelectorAll<HTMLElement>('[data-fx]:not(th,.inputs dl>div)')].find(each => each.offsetWidth) ?? null)
      point(still)
      renew(n => n + 1)
    }
    const watch = new MutationObserver(() => { frame ||= requestAnimationFrame(look) })
    watch.observe(box, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-fx', 'data-ref'] })
    look()
    return () => { cancelAnimationFrame(frame); watch.disconnect() }
  }, [])
  useLayoutEffect(() => { held?.setAttribute('data-active', ''); return () => held?.removeAttribute('data-active') }, [held])
  const now = (over ?? held)?.dataset
  // On a small screen the tab of the page can be outside of the bar.
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const tab = bar.current!.querySelector<HTMLElement>('[aria-current]')
    if (tab) bar.current!.scrollLeft = tab.offsetLeft - bar.current!.offsetLeft - (bar.current!.clientWidth - tab.offsetWidth) / 2
  }, [path])
  const group = page === 'home' ? null : section(page === 'about' ? 'stats' : page)
  const tabs = group?.links.length ? [{ name: group.start ?? 'Overview', path: group.path }, ...group.links] : [{ name: 'Home', path: '/' }, ...sections]
  return <>
    <div className="top" data-small={scrolled || undefined} data-bare={!now || undefined}><header className="ribbon"><a className="logo" href="/"><img src="/logo.webp" alt="" /><span>Oakhall</span></a><Menu page={page} path={path} />
      {now && <div className="formula"><b>{now.ref}</b><i aria-hidden>fx</i><span aria-live="polite">{now.fx}</span></div>}<SearchButton /></header></div>
    <main ref={main} onPointerOver={event => event.pointerType === 'mouse' && point(cellOf(event.target))} onPointerLeave={() => point(null)} onFocus={event => { const cell = cellOf(event.target); if (cell) { hold(cell); point(null) } }}
      onClick={event => { const cell = cellOf(event.target); if (cell) { hold(cell); if (!(event.target as Element).closest('a,button') && cell.tabIndex < 0) cell.focus({ preventScroll: true }) } }} onKeyDown={walk}>{children}</main>
    <nav className="tabs" aria-label={group?.links.length ? `Pages in ${group.name}` : 'Sections'}><div ref={bar}>{tabs.map(tab => <a key={tab.path} href={tab.path} aria-current={tab.path === path || group?.links.length && path.startsWith(tab.path) && tab.path !== group.path ? 'page' : undefined}>{tab.name}</a>)}</div>{notices[path] && <a className="notice" href="/about/#rules">{notices[path]}</a>}<a className="credits" href="/about/">Game {version}, © Bocary</a>{legal.map(({ name, url }) => <a key={url} className="legal" href={url}>{name}</a>)}</nav>
  </>
}

/* Numbers derived from the catalog */
const rateText = (item: Item, star: number, from?: string) => {
  const { damage, cooldown, charges } = item.star_stats[star]
  return `= ${from ?? 'damage / cooldown'} = ${number(damage!, 1)} / ${number(cooldown!, 2)} s. ${charges ? `Stops after ${charges} ${charges === 1 ? 'charge' : 'charges'}, ${number(damage! * charges, 1)} damage in total. ` : ''}Without crits, multicast and effects.`
}
/** Marks an item that stops when its charges run out. */
const Charges = ({ item, star }: { item: Item; star: number }) => { const { charges } = item.star_stats[star]; return charges ? <span className="charges" title={`Stops after ${charges} ${charges === 1 ? 'charge' : 'charges'}`}><img src={statIcon('charges')} alt="Charges" />{charges}</span> : null }
/** Numbers we work out from the stats in the game. */
const derived: Record<string, { name: string; short: string; of: (item: Item, star: number) => number | undefined; text: (item: Item, star: number) => string }> = {
  rate: { name: 'Damage per second', short: 'Dmg / s', of: rate, text: rateText },
  worth: { name: 'Damage per second per 100 gold', short: 'Dmg / gold', of: worth, text: (item, star) => `= 100 * ${number(rate(item, star)!, 1)} / ${number(item.star_stats[star].cost!)} gold = ${number(worth(item, star)!, 2)} damage per second per 100 gold. Without crits, multicast and effects.` },
}
const statOf = (item: Item, key: string, star: number) => derived[key] ? derived[key].of(item, star) : item.star_stats[star]?.[key]
const statName = (key: string) => derived[key]?.name ?? upper(label(key))
const Stars = ({ star }: { star: number }) => <img className="badge" src={`/sprites/ui/star_tier_${star}.webp`} alt={stars(star)} />
const Icon = ({ stat, type }: { stat: string; type?: string }) => <img src={statIcon(stat, type)} alt="" />
const Name = ({ entry }: { entry: Entry }) => <a className="name" href={pathOf(entry)}>{entry.kind === 'pack' ? <Tag pack={entry.name} /> : <><Face entry={entry} /><span>{entry.name}</span></>}</a>

/* Charts. All of them are plain bars or lines on a zero line. */
type Bar = { id: string; name: string; image?: string; href?: string; mark?: ReactNode; value: number; text: string; fx: string }
const Bars = ({ list, name }: { list: Bar[]; name: string }) => {
  const top = Math.max(...list.map(bar => bar.value))
  return <ol className="bars">{list.map((bar, n) => <li key={bar.id} style={share(bar.value / top)} {...fx(`${name}!B${n + 1}`, bar.fx)}><a href={bar.href}>{bar.image && <img src={bar.image} alt="" loading="lazy" />}<span>{bar.name}</span>{bar.mark}</a><i /><b>{bar.text}</b></li>)}</ol>
}
type Column = { /** Colors the column by a gain or loss from -100 to 100. */ change?: number; id: number; value: number; name: string; text?: string; fx: string; on?: boolean }
export const Columns = ({ list, name, onPick, unit: what }: { list: Column[]; name: string; onPick?: (id: number) => void; unit: string }) => {
  const [active, setActive] = useState(0)
  const safe = list.length ? Math.min(active, list.length - 1) : 0
  const top = Math.max(...list.map(each => each.value)) || 1
  const move = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (onPick || !list.length) return
    const next = event.key === 'ArrowRight' ? Math.min(list.length - 1, safe + 1)
      : event.key === 'ArrowLeft' ? Math.max(0, safe - 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? list.length - 1
      : null
    if (next === null) return
    event.preventDefault()
    setActive(next)
    ;(event.currentTarget.children[next] as HTMLElement | undefined)?.focus()
  }
  return <div className="columns" role={onPick ? undefined : 'group'} aria-label={onPick ? undefined : name} style={{ '--n': list.length } as CSSProperties} data-many={list.length > 20 || undefined} onKeyDown={move}>{list.map((each, n) => {
    const own = { style: each.change === undefined ? share(each.value / top) : { ...share(each.value / top), '--heat': Math.abs(each.change) + '%' } as CSSProperties, 'data-sign': each.change === undefined ? undefined : Math.sign(each.change), 'data-on': each.on || undefined, ...fx(`${name}!B${n + 1}`, each.fx) }
    const body = <><b>{each.text}</b><i /><small>{each.name}</small></>
    return onPick ? <button type="button" key={each.id} aria-pressed={!!each.on} aria-label={`${what} ${each.id}: ${each.text || chance(each.value)}`} onClick={() => onPick(each.id)} {...own}>{body}</button>
      : <div key={each.id} tabIndex={n === safe ? 0 : -1} onFocus={() => setActive(n)} {...own}>{body}</div>
  })}</div>
}
/** Rarities per shop level, one stacked column each. It has the same axis as the odds of one item, so both fit side by side. */
const RarityColumns = ({ level, onPick }: { level?: number; onPick?: (level: number) => void }) => <div className="columns stacked" data-picked={level}>{shopOdds.map((odds, n) => {
  const own = { 'data-on': level === n + 1 || undefined, ...fx(`Shop!B${n + 1}`, `Level ${n + 1}: ${odds.flatMap((value, k) => value ? [`${value}% ${shopRarities[k]}`] : []).join(', ')}. Read from the game.`) }
  const body = <>{odds.map((value, k) => value > 0 && <i key={k} data-rarity={shopRarities[k]} style={share(value / 100)}>{value >= 10 ? value : ''}</i>).reverse()}<small>Level {n + 1}</small></>
  return onPick ? <button type="button" key={n} aria-pressed={level === n + 1} aria-label={`Shop level ${n + 1}`} onClick={() => onPick(n + 1)} {...own}>{body}</button> : <div key={n} {...own}>{body}</div>
})}</div>
const RarityTitle = ({ children }: { children?: ReactNode }) => <h2 className="title">Rarities<small className="key">{shopRarities.map(rarity => <span key={rarity} data-rarity={rarity}>{rarity}</span>)}</small>{children}</h2>

/** HP of both towers over one simulated fight. */
function Life({ result, at, onAt }: { result: Result; at: number | null; onAt: (at: number | null) => void }) {
  const { peak, last, list } = vitals(result)
  const path = (key: 0 | 1) => list.reduce((text, [tick, value], n) => `${text}${n ? `H${tick / last * 1000}V` : 'M0 '}${200 - Math.max(0, value[key]) / peak * 200}`, '') + 'H1000'
  const seconds = last / 60
  const step = [.5, 1, 2, 5, 10, 20, 50, 100].find(size => seconds / size <= 8) ?? 200
  return <div className="life"><div className="life-plot" onPointerMove={event => { const box = event.currentTarget.getBoundingClientRect(); onAt(Math.max(0, Math.min(last, Math.round((event.clientX - box.left) / box.width * last)))) }} onPointerLeave={() => onAt(null)}>
    <svg viewBox="0 0 1000 200" preserveAspectRatio="none" role="img" aria-label="HP of both towers during one simulated fight"><path d={path(0) + 'V200H0Z'} data-side="player" className="fill" />{result.mode === 'duel' && <path d={path(1)} data-side="opponent" />}<path d={path(0)} data-side="player" /></svg>
    {[1, .5].map(part => <small key={part} className="life-y" style={{ top: (1 - part) * 100 + '%' }}>{number(peak * part)}</small>)}
    {Array.from({ length: Math.floor(seconds / step) }, (_, n) => (n + 1) * step).filter(second => second < seconds * .97).map(second => <small key={second} className="life-x" style={{ left: second / seconds * 100 + '%' }}>{second} s</small>)}
    {at !== null && <u style={{ left: at / last * 100 + '%' }} />}</div></div>
}

export const Head = ({ title, text, hidden, children }: { title: string; text?: ReactNode; /** The tabs already show the name. */ hidden?: boolean; children?: ReactNode }) => <header className="head" data-hidden={hidden || undefined}><div><h1>{title}</h1>{text && <p>{text}</p>}</div>{children}</header>


/** Every kind of entry as a picture. */
const KindLinks = () => <ul className="kind-links">{section('wiki').links.map(link => <li key={link.path}><a href={link.path}><img src={link.image} alt="" /><b>{link.name}</b><small>{link.count}</small></a></li>)}</ul>

/* The home page is one sheet. Every block sits on cells, given as a range such as A2:B3. */
const wide = 19
/** Narrow empty cells separate the blocks: column J, rows 4, 13 and 23. */
const gaps = { column: 10, rows: [4, 13, 23] }
const parse = (range: string) => {
  const [from, to = from] = range.split(':').map(ref => [ref.charCodeAt(0) - 64, +ref.slice(1)])
  return { x: from[0], y: from[1], w: to[0] - from[0] + 1, h: to[1] - from[1] + 1 }
}
type CellProps = { at: string; /** Columns on phones, out of nine, if not the same as in `at`. */ phone?: number; say?: string; href?: string; type?: string; rarity?: string; bar?: number; first?: boolean; act?: () => void; children?: ReactNode }
/** One block of the home sheet. `say` is what the formula bar shows for it. */
function At({ at, phone, say, href, type, rarity, bar, first, act, children }: CellProps) {
  const { x, y, w, h } = parse(at)
  const own = {
    className: 'block', 'data-at': at, 'data-type': type, 'data-rarity': rarity, 'data-bar': bar === undefined ? undefined : true, ...(say ? fx('Home!' + at.split(':')[0], say) : {}),
    style: { gridArea: `${y + 1}/${x + 1}/span ${h}/span ${w}`, '--w': phone ?? w, ...(bar === undefined ? {} : share(bar)) } as CSSProperties,
  }
  return href ? <a href={href} onClick={act} {...(href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})} {...own}>{children}</a> : <div tabIndex={say ? first ? 0 : -1 : undefined} {...own}>{children}</div>
}
/** Arrow keys on the home sheet. Skips empty cells. */
function jump(event: React.KeyboardEvent) {
  const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? [0, 0]
  if (!dx && !dy) return
  event.preventDefault()
  const own = event.target as HTMLElement
  const from = parse(own.dataset.at!)
  const blocks = [...own.parentElement!.querySelectorAll<HTMLElement>('.block:is([data-fx],a)')].map(cell => ({ cell, ...parse(cell.dataset.at!) }))
  let [x, y] = [dx > 0 ? from.x + from.w - 1 : from.x, dy > 0 ? from.y + from.h - 1 : from.y]
  while (x > 0 && y > 0 && x <= wide && y < 100) {
    x += dx; y += dy
    const next = blocks.find(block => block.cell !== own && x >= block.x && x < block.x + block.w && y >= block.y && y < block.y + block.h)
    if (next) return next.cell.focus()
  }
}
const used = 24
/** As many rows as fit on the screen, so the sheet ends at the tabs. */
function useRows() {
  const count = () => Math.max(used, Math.floor((innerHeight - 184) / 42) + gaps.rows.length)
  const [rows, set] = useState(count)
  useEffect(() => {
    const read = () => set(count())
    addEventListener('resize', read)
    return () => removeEventListener('resize', read)
  }, [])
  return rows
}
/** A tower on the sheet: its name, its HP and six slots. */
function SheetTower({ side, from }: { side: 'player' | 'opponent'; from: number }) {
  const { state, result } = useResult()
  const name = sideName(side, state.mode)
  const hp = state[side].hp
  const members = team(state).filter(each => each.side === side)
  return <><At at={`${letter(from)}6:${letter(from + 1)}6`} type={side} say={side === 'opponent' && state.mode === 'oak' ? 'The Oak never falls.' : `${name} starts with ${number(hp)} HP.`}><img src="/sprites/ui/health.webp" alt="HP" />{side === 'opponent' && state.mode === 'oak' ? 'Never falls' : number(hp)}</At>
    {[0, 1, 2, 3, 4, 5].map(slot => {
      const own = members.find(each => each.slot === slot)
      const [x, y] = [letter(from + slot % 2), 7 + (slot >> 1) * 2]
      const damage = own && result?.trace.damage[side].find(each => each.id === own.id)?.total
      return <At key={slot} at={`${x}${y}:${x}${y + 1}`} type="slot" href={own && pathOf(own.item)} say={own ? `${own.item.display_name} at ${stars(own.star)}.${damage === undefined ? '' : ` ${number(damage)} damage in this simulated fight.`}` : `Slot ${slot + 1} of ${name.toLowerCase()} is empty.`}>{own && <><img src={own.item.image} alt={own.item.display_name} /><Stars star={own.star} /></>}</At>
    })}</>
}
const homeOdds = [
  ...shopRarities.map((rarity, k) => ({ name: rarity, rarity, value: (n: number) => shopOdds[n][k] / 100, say: (n: number) => `${shopOdds[n][k]}% of the items in a level ${n + 1} shop are ${rarity}. Read from the game.` })),
  { name: 'Epic or better', rarity: undefined, value: (n: number) => (shopOdds[n][2] + shopOdds[n][3]) / 100, say: (n: number) => `= ${letter(n + 12)}9 + ${letter(n + 12)}10 = ${shopOdds[n][2]}% + ${shopOdds[n][3]}%` },
  { name: 'See a Legendary', rarity: undefined, value: (n: number) => seenChance(shopOdds[n][3] / 100, 1), say: (n: number) => `= 1 - (1 - ${letter(n + 12)}10) ^ ${shopSize} = ${chance(seenChance(shopOdds[n][3] / 100, 1))}. Estimated chance for at least one Legendary in a shop with ${shopSize} items.` },
]
const score = (row: Bands) => row.count ? number(row.points / row.count, 2) : 'N/A'
const Totals = () => <Cells name="Accuracy" rows={groups} id={row => row.name} cols={[
  { key: 'name', head: 'Fights', cell: row => row.name },
  { key: 'exact', head: 'Exact / total', cell: row => `${number(row.exact)} / ${number(row.count)}`, fx: row => `${row.name}: ${number(row.exact)} exact matches in ${number(row.count)} fights` },
  { key: 'percent', head: 'Exact %', cell: row => row.count ? number(100 * row.exact / row.count, 2) + '%' : 'N/A' },
  { key: 'points', head: 'Score / 100', cell: row => score(row), fx: row => `${number(row.points)} points across ${number(row.count)} fights` },
]} />
function Home() {
  const [star, setStar] = useState(0)
  const [at, setAt] = useState<number | null>(null)
  const { state, result, sum } = useResult()
  const rows = useRows()
  useFirstRun()
  const best = useMemo(() => items.filter(item => rate(item, star)).sort((a, b) => rate(b, star)! - rate(a, star)!).slice(0, 7), [star])
  return <div className="home" style={{ '--rows': rows } as CSSProperties}>
    <i className="axis" />{Array.from({ length: wide }, (_, n) => <i key={n} className="axis" aria-hidden data-gap={n + 1 === gaps.column || undefined} style={{ gridArea: `1/${n + 2}` }}>{letter(n)}</i>)}
    {Array.from({ length: rows }, (_, n) => <i key={n} className="axis" aria-hidden data-gap={gaps.rows.includes(n + 1) || undefined} style={{ gridArea: `${n + 2}/1` }}>{n + 1}</i>)}
    {Array.from({ length: rows * wide }, (_, n) => <i key={n} className="empty" aria-hidden data-gap={n >= wide * 3 && (n % wide + 1 === gaps.column && Math.floor(n / wide) < used || gaps.rows.includes(Math.floor(n / wide) + 1)) || undefined} style={{ gridArea: `${Math.floor(n / wide) + 2}/${n % wide + 2}` }} />)}
    <At at="A1:S1" type="heading"><h1>Look something up</h1></At>
    {section('wiki').links.map((link, n) => <At key={link.path} at={`${letter(n * 2 + (n > 4 ? 1 : 0))}2:${letter(n * 2 + (n > 3 ? 2 : 1))}3`} type="kind" href={link.path} say={`= COUNT(${link.name}) = ${link.count}. ${link.text}.`}><img src={link.image} alt="" /><b>{link.name}</b><small>{link.count}</small></At>)}

    <At at="A5:I5" type="heading"><h2>Test your build</h2><More href="/sim/combat/">Open the simulator</More></At>
    <SheetTower side="player" from={0} /><SheetTower side="opponent" from={7} />
    <At at="C6:G7" type="outcome" say={state.error || (sum ? `${sum.note} You see the fight in the middle, sorted by ${state.mode === 'oak' ? 'length' : 'HP lead'}.` : undefined)}><strong>{state.error ? 'No result' : sum?.headline ?? 'Fighting'}</strong><small>{state.error || sum?.note}</small></At>
    <At at="C8:G12" type="chart">{result && <Life result={result} at={at} onAt={setAt} />}</At>

    <At at="K5:S5" type="heading"><h2>Rarities by shop level</h2><More href="/stats/rolls/">Odds for one item</More></At>
    <At at="K6:L6" type="head">Shop level</At>{shopOdds.map((_, n) => <At key={n} at={`${letter(n + 12)}6`} type="head">{n + 1}</At>)}
    {homeOdds.map((row, k) => [<At key={k} at={`K${k + 7}:L${k + 7}`} type="label" rarity={row.rarity}>{row.name}</At>, ...shopOdds.map((_, n) => <At key={k + '-' + n} at={`${letter(n + 12)}${k + 7}`} type="number" rarity={row.rarity} bar={row.value(n)} first={!k && !n} say={row.say(n)}>{number(row.value(n) * 100)}%</At>)])}

    <At at="A14:I14" type="heading"><h2>Most damage per second</h2><Choice label="Star level" className="stars" value={star} options={starOptions} onChange={setStar} /><More href="/stats/items/">Compare items</More></At>
    <At at="A15:C15" type="head">Item</At><At at="D15" phone={2} type="head">Damage</At><At at="E15" phone={2} type="head">Cooldown</At><At at="F15:I15" phone={2} type="head">Damage / s</At>
    {best.map((item, n) => {
      const y = n + 16
      const { damage, cooldown } = item.star_stats[star]
      return [<At key={item.id} at={`A${y}:C${y}`} type="label" href={pathOf(item)} rarity={item.rarity}><img src={item.image} alt="" />{item.display_name}</At>,
        <At key={item.id + 'd'} at={`D${y}`} phone={2} type="number" say={`Damage of ${item.display_name} at ${stars(star)}. Read from the game.`}>{number(damage!, 1)}</At>,
        <At key={item.id + 'c'} at={`E${y}`} phone={2} type="number" say={`Cooldown of ${item.display_name} at ${stars(star)}. Read from the game.`}>{number(cooldown!, 2)} s</At>,
        <At key={item.id + 'r'} at={`F${y}:I${y}`} phone={2} type="number" bar={rate(item, star)! / rate(best[0], star)!} say={rateText(item, star, `D${y} / E${y}`)}><Charges item={item} star={star} />{number(rate(item, star)!, 1)}</At>]
    })}

    <At at="K14:S14" type="heading"><h2>Simulator vs. real fights</h2><More href="/stats/accuracy/">Accuracy</More></At>
    {results.map(([label, count], n) => <At key={label} at={`K${15 + n}:S${15 + n}`} type="accuracy" say={`${label}: ${number(count)}`}>{label}<b>{number(count)}</b></At>)}

    <At at="A24:C24" type="heading"><h2>{elsewhereTitle}</h2></At>
    {elsewhere.map(({ name, url, text, image }, n) => <At key={url} at={['D24:G24', 'H24:I24', 'K24:O24', 'P24:S24'][n]} type="link" href={url} say={`${text}. Opens in a new tab.`}><img src={image} alt="" /><b>{name}</b><small>{text}</small><ExternalLink aria-label="Opens in a new tab" /></At>)}
  </div>
}

function SimHome() {
  return <><Head title="Simulator" hidden />
    <div className="start-row">{starts.map((start, n) => <StartLink key={start.id} start={start}><img src={['/sprites/items/log.webp', '/sprites/ui/star_tier_0.webp', '/sprites/ui/melee_damage.webp'][n]} alt="" /><b>{start.name}</b><span>{start.text}</span></StartLink>)}</div>
    <h2 className="title">Outside of fights</h2><ul className="start-row more-sims">{section('sim').links.slice(1).map(link => <li key={link.path}><a href={link.path}><img src={link.image} alt="" /><b>{link.name}</b><span>{link.text}</span></a></li>)}</ul></>
}

function Loadout({ side }: { side: 'player' | 'opponent' }) {
  const { sum } = useResult()
  const rows = sum!.rows.filter(row => row.side === side)
  const total = rows.reduce((all, row) => all + row.damage, 0)
  const cols: Col<typeof rows[number]>[] = [
    { key: 'item', head: 'Item', cell: row => <a className="name" href={pathOf(row.item)}><img src={row.item.image} alt="" /><span>{row.item.display_name}</span></a> },
    { key: 'uses', head: 'Triggers', value: row => row.triggers, cell: row => row.triggers, fx: row => `${row.item.display_name} triggered ${row.triggers} ${row.triggers === 1 ? 'time' : 'times'} in one simulated fight.` },
    { key: 'damage', head: 'Damage', value: row => row.damage, bar: true, type: side === 'player' ? 'side' : 'rival', cell: row => number(row.damage), fx: row => `Damage of ${row.item.display_name} in one simulated fight, effects included.` },
    { key: 'share', head: 'Share', value: row => total ? row.damage / total : 0, cell: row => total ? number(row.damage / total * 100) + '%' : '0%', fx: row => `= damage / total = ${number(row.damage)} / ${number(total)}` },
  ]
  return <section className="loadout"><h2 className="title">{side === 'player' ? 'Your damage' : 'Rival damage'}<small>{number(total)}</small></h2>{rows.length ? <Cells name={side === 'player' ? 'You' : 'Rival'} cols={cols} rows={rows} id={row => String(row.id)} first="damage" /> : <p className="dim">No items in this tower.</p>}</section>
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
  const hp = now ? Math.max(0, now[1][side === 'player' ? 0 : 1]) : oak ? full : state[side].hp
  const fired = (slot: number) => at !== null && !!result?.team.some(member => member.side === side && member.slot === slot && result.trace.triggers.some(({ id, tick }) => id === member.id && tick <= at && tick > at - 9))
  return <section className="tower" data-side={side} aria-label={sideName(side, state.mode)}><h2>{sideName(side, state.mode)}</h2>
    <div className="hp" style={share(now && !oak ? hp / full : 1)} {...fx(`${side === 'player' ? 'You' : 'Rival'}!HP`, oak ? 'The Oak never falls.' : `${sideName(side, state.mode)} starts with ${number(state[side].hp)} HP.`)}><i /><span><img src="/sprites/ui/health.webp" alt="" />{oak ? 'Never falls' : number(hp)}</span></div>
    <div className="slots">{[0, 1, 2, 3, 4, 5].map(slot => <div key={slot} data-fired={fired(slot) || undefined}><SlotButton side={side} slot={slot} /></div>)}</div>
    {oak ? <p className="dim">It has no items and never falls.</p> : <><TowerStats side={side} /><Journey side={side} /><GameCode side={side} /></>}</section>
}
/** Permanent changes from the fight on show, one row per item and stat. */
function Keeps({ result }: { result: Result }) {
  const rows = result.team.flatMap(member => Object.entries(result.trace.gains[member.side].items.find(gain => gain.id === member.id)?.stats ?? {}).map(([stat, value]) => ({ ...member, stat, value })))
  const towers = (['player', 'opponent'] as const).flatMap(side => ([['maxHp', 'Max HP', 'health'], ['shockDamage', 'Shock damage', 'shock']] as const).flatMap(([key, name, icon]) => { const value = result.trace.gains[side][key]; return value ? [{ side, name, icon, value }] : [] }))
  const sign = (value: number) => (value > 0 ? '+' : '') + number(value, 2)
  const list = [...towers.map(({ side, name, icon, value }) => ({ id: side + icon, side, name: <span className="name"><Icon stat={icon} /><span>Tower</span></span>, stat: name, value: sign(value) })),
    ...rows.map(row => ({ id: `${row.id} ${row.stat}`, side: row.side, name: <a className="name" href={pathOf(row.item)}><img src={row.item.image} alt="" /><span>{row.item.display_name}</span></a>, stat: statName(row.stat), value: sign(row.value) + unit(row.stat) }))]
  return <><h2 className="title">What stays after the fight</h2>{list.length ? <Cells name="Gains" rows={list} id={row => row.id} cols={[
    { key: 'side', head: 'Side', cell: row => <span className="side" data-side={row.side}>{sideName(row.side, result.mode)}</span> },
    { key: 'name', head: 'Item', cell: row => row.name },
    { key: 'stat', head: 'Stat', cell: row => row.stat },
    { key: 'value', head: 'Change', type: 'end', cell: row => <b>{row.value}</b>, fx: row => `Permanent change to ${row.stat === 'Max HP' ? 'max HP' : row.stat.toLowerCase()} in one simulated fight.` },
  ]} /> : <p className="dim">Nothing permanent in this fight.</p>}</>
}
const arrows = { up: ArrowUp, right: ArrowRight, down: ArrowDown, left: ArrowLeft }
/** Items by slot. An arrow shows where a turned item faces. */
const OrderSlots = ({ items }: { items: (Placed | null)[] }) => <span className="order">{items.map((placed, n) => {
  const Arrow = placed?.rotation && arrows[placed.rotation]
  return <i key={n}>{placed && <img src={find(placed.id)!.image!} alt={`Slot ${n + 1}: ${find(placed.id)!.name}${placed.rotation ? `, facing ${placed.rotation}` : ''}`} />}{Arrow && <Arrow aria-hidden />}</i>
})}</span>
const goalNames = { opening: 'Best first 30\u00a0s', total: 'Best total', both: 'Best for both' }
const useNames = { opening: 'the best order for the first 30 s', total: 'the best order for total damage', both: 'the best order for both goals', now: 'your previous order' }
/** Compares the current order with the best ones against the Oak. The table stays when one of them is in use. */
function OakOrders({ rows, used, speed }: { rows: OakOrder[]; used: OakOrder; speed: 1 | 2 }) {
  const opening = speed === 2 ? 'First 30 s of game time (15 s at 2x)' : 'First 30 s'
  // The row keeps its place after a suggestion is applied, but it is no longer the current order.
  const start = used.id === 'now' ? 'Now' : 'Before'
  const col = (key: 'opening' | 'total', head: ReactNode, title: string, say: string): Col<OakOrder> => ({
    key, head, title, value: row => row[key], cell: row => <>{number(row[key])}{row.id !== 'now' && <small>{difference(row[key], rows[0][key])}</small>}</>,
    fx: row => `${say}, averaged over ${oakFights} simulated fights. Includes Sudden Death.${row.id !== 'now' && rows[0][key] ? ` ${difference(row[key], rows[0][key])} compared with ${start}.` : ''}`,
  })
  return <Cells name="Order" rows={rows} id={row => row.id} mark={row => row === used} cols={[
    { key: 'name', head: 'Order', type: 'oak-order', cell: row => <><span><b>{row.id === 'now' ? start : goalNames[row.id]}</b>{row.id === 'now' && row.best.length > 0 && <small>{goalNames[row.best.length > 1 ? 'both' : row.best[0]]}</small>}</span><OrderSlots items={row.items} /></> },
    col('opening', speed === 2 ? <span>First 30&nbsp;s<small>15 s at 2x</small></span> : <>First 30&nbsp;s</>, opening, `HP the Oak lost in the first 30 s${speed === 2 ? ' of game time (15 s at 2x)' : ''}`),
    col('total', 'Total', 'Total damage', 'HP the Oak lost until your tower fell'),
    // The button stays when its order is in use, so that it keeps the focus.
    { key: 'use', head: 'Use', type: 'use', cell: row => <button type="button" className="quiet" aria-disabled={row === used} aria-label={row !== used ? `Use ${useNames[row.id]}` : `In use: ${row.id === 'now' ? 'your current order' : useNames[row.id]}`} onClick={() => { if (row !== used) actions.useOrder(row) }}>{row === used ? 'In use' : 'Use'}</button> },
  ]} />
}
/** Compare the suggested order with the current one. */
function BestOrder() {
  const { state } = useResult()
  const duel = state.mode === 'duel'
  const found = duel && state.orders?.key === keyOf(state) ? state.orders : null
  const used = duel ? undefined : oakOrderInUse(state)
  const same = found && JSON.stringify(found.best.items) === JSON.stringify(found.now.items)
  const search = state.ordering
  const rows = found ? [{ name: 'Now', order: found.now }, ...(same ? [] : [{ name: 'Best', order: found.best }])] : []
  const col = (key: keyof Order['score'], head: string, say: string): Col<typeof rows[number]> => ({
    key, head, value: row => row.order.score[key]!, fx: () => say,
    cell: row => key === 'win_rate' ? number(row.order.score[key]! * 100, 1) + '%' : number(row.order.score[key]!, 1),
  })
  const ranking = duel ? 'Ranked by simulated win rate. Average HP lead breaks ties.' : 'Ranked by simulated damage, Sudden Death included. Total counts until your tower falls.'
  const highest = duel ? same : state.oakOrders?.length === 1
  const unfinished = !!used && state.oakOrders!.some(order => order.unfinished > 0)
  return <section className="orders"><div className="title"><h2>Best order of your items</h2>{found && !same ? <button type="button" className="quiet" onClick={() => actions.useOrder(found.best)}>Use this order</button> : !found && !used && <button type="button" className="quiet" disabled={search ? search.stopped : !state.player.items.some(Boolean)} onClick={search ? actions.stopOrder : actions.findOrder}>{search ? 'Stop' : 'Find it'}</button>}</div>
    {rows.length > 0 && <Cells name="Order" rows={rows} id={row => row.name} cols={[
      { key: 'name', head: 'Order', type: 'order', cell: row => <><b>{row.name}</b><span className="order">{row.order.items.map((placed, n) => <i key={n}>{placed && <img src={find(placed.id)!.image!} alt={`Slot ${n + 1}: ${find(placed.id)!.name}`} />}</i>)}</span></> },
      col('win_rate', 'Win rate', 'Share of simulated fights won against this rival.'),
      col('hp_lead', 'HP lead', 'Your remaining HP minus the rival’s, averaged over simulated fights.'),
    ]} />}
    {used && <OakOrders rows={state.oakOrders!} used={used} speed={state.speed} />}
    <p className="dim" role="status">{search ? search.stopped ? 'Stopping…' : search.total ? `${search.finishing ? 'Compared' : 'Tried'} ${number(search.done)} of ${number(search.total)} ${search.finishing ? 'finalists' : 'orders'}.` : 'Trying every order.'
      : found || used ? ranking + (highest ? ' Your current order scored highest.' : '') + (unfinished ? ' Some fights reached the simulator’s time limit before your tower fell. Their total only counts damage up to that point.' : '') : 'Tries every order of your items and keeps the slot types in place.'}</p></section>
}
type View = 'result' | 'build'
function Combat() {
  useFirstRun()
  const { state, result, old, sum, gaps } = useResult()
  const { at, playing, point, toggle } = useReplay(result)
  const [view, show] = useState<View>('result')
  // A new result comes to the front, a click on a slot opens the items.
  useEffect(() => { if (result) show('result') }, [result])
  return <><div className="toolbar"><h1>Combat</h1><ModeSwitch /><Tools /></div>
    <div className="arena" onClick={event => (event.target as Element).closest('.slot') && show('build')}><Tower side="player" result={old ? null : result} at={at} />
      <div className="middle" data-old={old || undefined}><div className="outcome" aria-live="polite">{state.error ? <p role="alert">{state.error}</p> : <><strong>{sum?.headline ?? 'Running the first fight'}</strong>
        <p>{!result || !sum ? '' : old ? 'Your setup changed since this fight. Fight again.' : sum.note}{gaps.length > 0 && <em> Not simulated: {gaps.join(', ')}.</em>}</p></>}<Choice<View> label="View" className="views" value={view} onChange={show} options={[{ value: 'result', name: 'Result' }, { value: 'build', name: 'Change items' }]} /><RunButton /></div>
        {view === 'build' ? <div className="bench"><Inspector /><Palette /></div> : result && <div className="report">
          <div className="plot"><h3>HP, simulated<button type="button" className="quiet" onClick={toggle}>{playing ? <Pause /> : <Play />}{playing ? 'Stop' : 'Replay'}</button></h3><Life result={result} at={at} onAt={point} /></div>
          <div className="loadouts"><Loadout side="player" />{result.mode === 'duel' && <Loadout side="opponent" />}</div></div>}</div>
      <Tower side="opponent" result={old ? null : result} at={at} /></div>
    {result && <div className="after" data-old={old || undefined}><section><div className="title"><h2>How it ended</h2><small>Seeds {result.batch.start} to {result.batch.start + result.batch.fights - 1}, shown: {result.trace.seed}</small><div className="seed-row"><span>First seed</span><SeedBox value={result.batch.start} onChange={actions.runFrom} /></div></div><Ending result={result} /><Keeps result={result} /></section><BestOrder /></div>}</>
}

const lootCols: Col<LootRow>[] = [
  { key: 'name', head: 'Source', cell: row => <Name entry={row.entry} /> },
  { key: 'offers', head: 'Offers', value: row => row.offers, cell: row => row.offers, fx: row => `${row.entry.name} shows ${row.offers} rewards at once.` },
  { key: 'size', head: 'Pool', value: row => row.size, cell: row => row.size, fx: row => `${row.size} different rewards can be inside.` },
  { key: 'each', head: 'Estimated chance', value: row => row.each, bar: true, cell: row => number(row.each * 100, 1) + '%', fx: row => `= offers / pool = ${row.offers} / ${row.size}. Assumes that every reward is equally likely.` },
]
const days = encounterDays.map(day => ({ day, list: entries.filter(entry => entry.kind === 'encounter' && (entry.day ?? 0) === day) }))
/** Every encounter on the day it first appears. `now` marks the row of one of them. */
const Days = ({ now }: { now?: Entry }) => <Cells name="Days" rows={days} mark={row => !!now && row.list.includes(now)} id={row => String(row.day)} cols={[
      { key: 'day', head: 'Day', type: 'day', cell: row => <b>{row.day || 'First death'}</b> },
      { key: 'list', head: 'Who can appear for the first time', type: 'wrap', cell: row => <span className="faces">{row.list.map(entry => <a key={entry.id} href={pathOf(entry)} aria-current={entry === now ? 'page' : undefined}>{entry.image && <img src={entry.image} alt="" loading="lazy" />}{entry.name}</a>)}</span> },
    ]} />
const packRows = packs.map(pack => ({ ...pack, list: pack.items.flatMap(id => find(id) ?? []) }))
function WikiHome() {
  return <><Head title="Wiki" hidden /><KindLinks /><div className="two">
    <section><h2 className="title">Items by pack</h2><Cells name="Packs" rows={packRows} id={row => row.id} cols={[
      { key: 'name', head: 'Pack', cell: row => <a className="name" href={`/wiki/pack/${row.id}/`}><Tag pack={row.display_name} /></a> },
      { key: 'count', head: 'Items', value: row => row.list.length, cell: row => row.list.length, fx: row => `${row.list.length} items belong to the ${row.display_name} pack.` },
      { key: 'list', head: 'What is in it', type: 'wrap', cell: row => <span className="icons">{row.list.slice(0, row.list.length > 10 ? 9 : 10).map(entry => <a key={entry.id} href={pathOf(entry)} title={entry.name} aria-label={entry.name}><img src={entry.image!} alt="" loading="lazy" /></a>)}{row.list.length > 10 && <a className="more" href={`/wiki/pack/${row.id}/`}>+{row.list.length - 9}</a>}</span> },
    ]} /></section>
    <section><h2 className="title">Encounters by day</h2><Days /></section></div></>
}

const shownStats = statKeys.filter(key => key !== 'cost')
const effectKeys = shownStats.filter(key => !['damage', 'cooldown'].includes(key))
const effectsOf = (item: Item, star: number) => effectKeys.flatMap(key => { const value = item.star_stats[star][key]; return value ? [[key, value] as const] : [] })
export const Gold = ({ value }: { value: number }) => <span className="gold">{number(value, 1)}<img src="/sprites/ui/gold.webp" alt="gold" /></span>
const statCol = (key: string, star: number, bar?: boolean): Col<Entry> => ({
  key, head: upper(label(key)), type: key === 'cost' ? 'cost' : 'main', low: key === 'cooldown', bar, average: key === 'cost' ? ' gold' : unit(key), value: entry => entry.item!.star_stats[star][key] || undefined,
  cell: entry => { const value = entry.item!.star_stats[star][key]; return value ? key === 'cost' ? <Gold value={value} /> : number(value, 2) + unit(key) : '' }, fx: entry => `${upper(label(key))} of ${entry.name} at ${stars(star)}. Read from the game.`,
})
/** `stat` is the one the reader filters by. It gets a column of its own. */
const itemCols = (star: number, stat: string | null): Col<Entry>[] => [
  { key: 'name', head: 'Item', cell: entry => <Name entry={entry} /> },
  { key: 'rarity', head: 'Rarity', type: 'rarity', value: entry => -rarities.indexOf(entry.rarity!), cell: entry => entry.rarity },
  { key: 'pack', head: 'Pack', type: 'extra', cell: entry => <span className="tags">{entry.packs.map(pack => <Tag key={pack} pack={pack} />)}</span> },
  { key: 'rate', head: 'Dmg / s', title: 'Damage per second. Items with a charge icon stop when their charges run out', type: 'main', average: '', value: entry => rate(entry.item!, star), bar: true, cell: entry => { const value = rate(entry.item!, star); return value ? <><Charges item={entry.item!} star={star} />{number(value, 1)}</> : '' }, fx: entry => rateText(entry.item!, star) },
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
  return [{ key: 'name', head: 'Name', cell: entry => <Name entry={entry} /> }, ...facts.map((name): Col<Entry> => name === 'Cost' ? { key: name, head: name, type: 'extra', average: ' gold', value: entry => entry.cost, cell: entry => entry.cost !== undefined && <Gold value={entry.cost} />, fx: entry => `Cost of ${entry.name}. Read from the game.` } : ({ key: name, head: name, type: 'extra', cell: entry => name === 'Packs' && entry.packs.length ? <span className="tags">{entry.packs.map(pack => <Tag key={pack} pack={pack} />)}</span> : entry.facts.find(([key]) => key === name)?.[1] ?? '' })), { key: 'text', head: 'What it does', type: 'wrap', cell: entry => entry.text }]
}
/** What a list can be grouped by: rarity, pack, tag and type for items, the facts that repeat for everything else. */
function groupings(kind: Kind): Grouping<Entry>[] {
  const own = entries.filter(entry => entry.kind === kind)
  const keep = (name: string, order: string[], read: (entry: Entry) => string[], head: Grouping<Entry>['head'] = key => key): Grouping<Entry> => ({ name, order: [...order, 'None'], keys: entry => { const found = read(entry); return found.length ? found : ['None'] }, head })
  const byPack = keep('Pack', packs.map(pack => pack.display_name), entry => entry.packs, key => key === 'None' ? key : <Tag pack={key} />)
  if (kind === 'item') return [keep('Rarity', rarities, entry => entry.rarity ? [entry.rarity] : [], key => <span data-rarity={key} className="rare">{key}</span>), byPack, keep('Tag', tags, entry => entry.tags), keep('Type', ['Melee', 'Ranged'], entry => entry.item!.damage_type ? [entry.item!.damage_type] : [])]
  const read = (entry: Entry, name: string) => entry.facts.flatMap(([key, value]) => key === name ? [value] : [])
  const facts = [...new Set(own.flatMap(entry => entry.facts.map(([name]) => name)))].filter(name => !['Cost', 'Packs'].includes(name)).map(name => ({ name, order: [...new Set(own.flatMap(entry => read(entry, name)))] })).filter(({ order }) => order.length > 1 && order.length < own.length / 2)
  return [...(own.some(entry => entry.packs.length) ? [byPack] : []), ...facts.map(({ name, order }) => keep(name, order, entry => read(entry, name)))]
}
const Index: Design['Index'] = ({ kind }) => {
  const { query, found, put, setText } = useWiki(kind)
  const { star, picker } = useStar()
  const cols = useMemo(() => kind === 'item' ? itemCols(star, query.stat) : plainCols(kind), [kind, star, query.stat])
  const ways = useMemo(() => groupings(kind), [kind])
  return <><div className="toolbar"><h1>{kinds[kind]}</h1><Field value={query.text} onChange={setText} placeholder={`Filter ${kinds[kind].toLowerCase()}`} />{(kind === 'item' || kind === 'potion') && <Filters bare query={query} onChange={put} />}{ways.length > 0 && <Picker label="Group by" none="None" value={query.group} options={ways.map(({ name }) => ({ value: name, name }))} onChange={group => put({ ...query, group })} />}{kind === 'item' && picker}<small>{found.length} {found.length === 1 ? kindName[kind].toLowerCase() : kinds[kind].toLowerCase()}</small></div>
    {found.length > 0 ? <div className={`index index-${kind}`}><Cells name={kinds[kind]} cols={cols} rows={found} id={entry => entry.id} rare={entry => entry.rarity} group={ways.find(({ name }) => name === query.group)} /></div> : <p className="none">Nothing matches.{kind === 'item' && ' Try a tag like Bow.'} <button type="button" className="quiet" onClick={() => put({ ...emptyQuery, kind, sort: query.sort, group: query.group })}>Show all {kinds[kind].toLowerCase()}</button></p>}</>
}

/** One row per stat, one column per star level, and the place among all items that have the stat. */
function StarCells({ item, star }: { item: Item; star: number }) {
  const rows = [...shownStats.filter(key => [0, 1, 2, 3].some(level => item.star_stats[level]?.[key])), ...Object.keys(derived).filter(key => statOf(item, key, 0)), ...(item.star_stats[0].cost ? ['cost'] : [])]
  const read = statOf
  const place = (key: string) => {
    const [own, all] = [read(item, key, star), items.flatMap(other => read(other, key, star) || [])]
    return own ? { at: 1 + all.filter(value => key === 'cooldown' || key === 'cost' ? value < own : value > own).length, of: all.length } : undefined
  }
  const name = statName
  return <Cells name={item.display_name} rows={rows} id={key => key} cols={[
    { key: 'stat', head: 'Stat', cell: key => <span className="name"><Icon stat={derived[key] ? 'damage' : key} type={item.damage_type} /><span>{name(key)}</span></span> },
    ...[0, 1, 2, 3].map((level): Col<string> => ({
      key: String(level), head: <Stars star={level} />, type: level === star ? 'chosen' : undefined,
      cell: key => { const value = read(item, key, level); const top = Math.max(...[0, 1, 2, 3].map(each => read(item, key, each) ?? 0)); const same = [0, 1, 2, 3].every(each => read(item, key, each) === value); return value === undefined ? '' : <span className="level" style={same ? undefined : share(value / top)}>{number(value, key === 'rate' ? 1 : 2) + unit(key)}</span> },
      fx: key => read(item, key, level) === undefined ? 'No value at this star level.' : derived[key] ? derived[key].text(item, level) : `${name(key)} at ${stars(level)}. Read from the game.`,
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
  const members = entry.links.flatMap(id => find(id) ?? [])
  // Items get the same table as in a pack. Potions and candies stay a plain list.
  const gear = isLoot(entry) && members.length > 0 && members.every(each => each.item)
  const growth = entry.kind === 'slot' ? slotGrowth(entry.ref) : null
  const sold = own && rollChance(own, 7) > 0
  return <article className="record" data-kind={entry.kind} data-rarity={entry.rarity}><aside><Crumbs entry={entry} /><div className="portrait">{entry.kind === 'pack' ? <Tag pack={entry.name} /> : entry.image && <img src={entry.image} alt="" />}{own && <Stars star={star} />}</div>
    <h1>{entry.name}</h1>{own ? <>{picker}{texts.length < 2 && <p>{ability(own, star) ?? entry.text}</p>}{support(own, star) !== 'simulated' && <small className="support" data-support={support(own, star)}>{supportText[support(own, star)]}</small>}</> : entry.kind !== 'pack' && <p>{entry.text}</p>}
    {entry.kind !== 'pack' && <dl>{entry.facts.filter(([name]) => !isLoot(entry) || name !== 'Offers').map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{name === 'Packs' && entry.packs.length ? <span className="tags">{entry.packs.map(pack => <a key={pack} href={pathOf({ id: packs.find(each => each.display_name === pack)!.id + '-pack' })}><Tag pack={pack} /></a>)}</span> : name === 'Rarity' ? <b className="rare">{value}</b> : value}</dd></div>)}</dl>}{own && <AddButton entry={own} />}</aside>
    <div className="record-main">{own && texts.length > 1 && <section><h2 className="title">What it does</h2><Cells name="Ability" rows={texts} id={row => String(row.star)} mark={row => row === texts.findLast(each => each.star <= star)} cols={[{ key: 'star', head: 'From', type: 'day', cell: row => <Stars star={row.star} /> }, { key: 'text', head: 'Ability', type: 'wrap', cell: row => row.text }]} /></section>}
      {own && <section><h2 className="title">Star by star</h2><StarCells item={own} star={star} /></section>}
      {growth && <section><h2 className="title">Bonus by day</h2><Columns name="Slot" unit="Day" list={growth.slice(0, 20).map((value, n) => ({ id: n + 1, value, name: String(n + 1), text: '+' + value, fx: `${entry.name} gives +${value} on day ${n + 1}.` }))} /></section>}
      {own && (sold ? <section><h2 className="title">Estimated chance to see it in one shop<a href={`/stats/rolls/?item=${entry.id}`}>Several shops <ArrowRight /></a></h2><LevelColumns item={own} /></section> : <section><h2 className="title">Where to get it</h2><p>Not part of the regular shop. Source on record: {label(own.availability)}.</p></section>)}
      {inside.length > 0 && <section><h2 className="title">Chests and presents that can hold it</h2><Cells name="Sources" cols={lootCols} rows={inside} id={row => row.entry.id} first="each" /></section>}
      {entry.kind === 'encounter' ? <section><h2 className="title">Encounters by day</h2><Days now={entry} /></section> : <>{entry.kind === 'pack' && <section className="index-item"><h2 className="title">Items in this pack{picker}</h2><Cells name={entry.name} cols={packCols(star)} rows={members} id={each => each.id} rare={each => each.rarity} /></section>}{gear && <section className="index-item"><h2 className="title">What can be inside{picker}</h2><Cells name={entry.name} cols={itemCols(star, null)} rows={members} id={each => each.id} rare={each => each.rarity} /></section>}<Connections entry={entry} listed={gear || entry.kind === 'pack'} /></>}</div></article>
}

const More = ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children} <ArrowRight /></a>
function StatsHome() {
  return <><Head title="Stats" hidden /><div className="two">
    <section><RarityTitle><More href="/stats/rolls/">Odds for one item</More></RarityTitle><RarityColumns />
      <h2 className="title">Simulator vs. real fights<More href="/stats/accuracy/">Accuracy</More></h2><Totals /></section>
    <section><h2 className="title">Extremes<More href="/stats/packs/">Packs and rarities</More></h2><Cells name="Extremes" rows={findings} id={row => row.text} cols={[
      { key: 'value', head: 'Number', type: 'big', cell: row => <a href={row.path}>{row.value}</a> }, { key: 'text', head: 'What it is', type: 'wrap', cell: row => <span className="name"><img src={row.image} alt="" /><span>{upper(row.text)}</span></span> }]} />
      <h2 className="title">Best sources for one reward<More href="/stats/rewards/">Find a reward</More></h2><Cells name="Rewards" cols={lootCols} rows={bestLoot} id={row => row.entry.id} /></section></div></>
}
const bestLoot = lootRows().slice(0, 5)
const counts = Array.from({ length: 60 }, (_, n) => n + 1)
function Rolls() {
  const odds = useOdds()
  return <><div className="rolls odds"><section className="inputs"><h1 className="title">Item rolls</h1><dl><div><dt>Item</dt><dd><ItemPicker odds={odds} /></dd></div><div><dt>Shop level</dt><dd><LevelPicker odds={odds} /></dd></div><div><dt>Shops</dt><dd><ShopSlider odds={odds} /></dd></div></dl>
      <div className="answer" {...fx('Odds!B4', seenText(odds.entry, odds.level, odds.shops))}><a href={pathOf(odds.entry)}><img src={odds.entry.image} alt={odds.entry.display_name} /></a><strong>{chance(odds.seen)}</strong><p>Estimated. {waitText(odds)}.</p></div></section>
      <section><h2 className="title">After this many shops</h2><Columns name="Shops" unit="Shop" onPick={shops => odds.put({ shops })} list={counts.map(n => ({ id: n, value: seenAt(odds.entry, odds.level, n), name: n % 10 ? '' : String(n), text: n === odds.shops ? chance(odds.seen) : '', fx: seenText(odds.entry, odds.level, n), on: n === odds.shops }))} />
        <div className="pair"><section><h2 className="title">In one shop</h2><LevelColumns item={odds.entry} level={odds.level} onPick={level => odds.put({ level })} /></section>
          <section><RarityTitle /><RarityColumns level={odds.level} onPick={level => odds.put({ level })} /></section></div></section></div>
    <h2 className="title">How it is calculated</h2><Cells name="Formula" rows={oddsRows(odds.entry, odds.level, odds.shops)} id={row => row.name} cols={[{ key: 'name', head: 'Chance', type: 'wrap', cell: row => <b>{row.name}</b> }, { key: 'text', head: 'Formula', type: 'wrap', cell: row => row.text }, { key: 'value', head: 'For your item', cell: row => row.value }]} /></>
}
function oddsRows(item: Item, level: number, shops: number) {
  const k = shopRarities.indexOf(item.rarity), one = rollChance(item, level)
  return [
    { name: 'One place in the shop', text: `Odds of the rarity / items of that rarity = ${shopOdds[level - 1][k] ?? 0}% / ${pool[k]?.length ?? 0}`, value: number(one * 100, 2) + '%' },
    { name: 'One shop', text: `1 - (1 - ${number(one * 100, 2)}%) ^ ${shopSize}, because a shop has ${shopSize} items`, value: chance(seenAt(item, level)) },
    { name: `${shops} ${shops === 1 ? 'shop' : 'shops'}`, text: `1 - (1 - ${number(one * 100, 2)}%) ^ (${shopSize} * ${shops})`, value: chance(seenAt(item, level, shops)) },
  ]
}
const ranked = [...Object.keys(derived), ...shownStats]
function Compare() {
  const [key, setKey] = useState('rate')
  const [rarity, setRarity] = useState('All')
  const { star, picker } = useStar()
  const read = (item: Item) => statOf(item, key, star)
  const list = items.filter(item => read(item) && (rarity === 'All' || item.rarity === rarity)).sort((a, b) => (key === 'cooldown' ? -1 : 1) * (read(b)! - read(a)!)).slice(0, 30)
  return <><div className="toolbar"><h1>Item comparison</h1>{picker}<Choice label="Rarity" value={rarity} onChange={setRarity} options={['All', ...rarities.slice(0, 7)].map(value => ({ value, name: <span data-rarity={value}>{value}</span>, title: value }))} /><small>Top {list.length}</small></div>
    <div className="toolbar"><Choice label="Stat" className="stats" value={key} onChange={setKey} options={ranked.map(value => ({ value, title: derived[value] ? statName(value) + '. Items with a charge icon stop when their charges run out' : statName(value), name: <>{!derived[value] && <Icon stat={value} />}{derived[value]?.short ?? statName(value)}</> }))} /></div>
    {list.length ? <Bars name="Compare" list={list.map(item => ({ id: item.id, name: item.display_name, image: item.image, href: pathOf(item), mark: derived[key] && <Charges item={item} star={star} />, value: read(item)!, text: number(read(item)!, 2) + unit(key), fx: derived[key] ? derived[key].text(item, star) : `${upper(label(key))} of ${item.display_name} at ${stars(star)}. Read from the game.` }))} /> : <p className="none">No {rarity} item has this stat.</p>}</>
}
const average = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length || undefined
const effectNames = ['shield', 'heal', 'burn', 'bleed', 'poison', 'shock']
type PackRow = { name: string; path: string; members: Item[]; dealers: Item[]; rate?: number; cost?: number; best?: Item }
const packStats = (star: number): PackRow[] => packs.map(pack => {
  const members = items.filter(item => item.packs.includes(pack.display_name)), dealers = members.filter(item => rate(item, star))
  return { name: pack.display_name, path: pathOf({ id: pack.id + '-pack' }), members, dealers, rate: average(dealers.map(item => rate(item, star)!)), cost: average(members.flatMap(item => item.star_stats[star].cost ?? [])), best: [...dealers].sort((a, b) => rate(b, star)! - rate(a, star)!)[0] }
})
const withStat = (list: Item[], key: string, star: number) => list.filter(item => item.star_stats[star][key]).length
const Best = ({ item }: { item?: Item }) => item ? <a className="name" href={pathOf(item)}><img src={item.image} alt="" /><span>{item.display_name}</span></a> : null
/** What the packs and rarities have in common, from the catalog alone. */
function Packs() {
  const { star, picker } = useStar()
  const rows = useMemo(() => packStats(star), [star])
  const byRarity = useMemo(() => rarities.slice(0, 7).map(rarity => {
    const members = items.filter(item => item.rarity === rarity), dealers = members.filter(item => rate(item, star)), k = shopRarities.indexOf(rarity)
    return { name: rarity, members, dealers, rate: average(dealers.map(item => rate(item, star)!)), cost: average(members.flatMap(item => item.star_stats[star].cost ?? [])), seen: k < 0 ? undefined : seenAt(pool[k][0], shopOdds.length), pooled: k < 0 ? 0 : pool[k].length, best: [...dealers].sort((a, b) => rate(b, star)! - rate(a, star)!)[0] }
  }), [star])
  type Shared = Pick<PackRow, 'name' | 'members' | 'dealers' | 'rate' | 'cost' | 'best'>
  const shared: Col<Shared>[] = [
    { key: 'items', head: 'Items', value: row => row.members.length, cell: row => row.members.length, fx: row => `${row.members.length} items, ${row.dealers.length} of them deal direct damage.` },
    { key: 'rate', head: 'Avg dmg / s', title: 'Average damage per second of the items that deal direct damage', value: row => row.rate, bar: true, cell: row => row.rate ? number(row.rate, 1) : '', fx: row => `Average damage per second of ${row.dealers.length} items at ${stars(star)}. Without crits, multicast and effects.` },
    { key: 'cost', head: 'Avg cost', value: row => row.cost, low: true, cell: row => row.cost ? <Gold value={row.cost} /> : '', fx: row => `Average price of ${row.members.length} items at ${stars(star)}.` },
  ]
  const best: Col<Shared> = { key: 'best', head: 'Highest dmg / s', type: 'best', cell: row => <Best item={row.best} />, fx: row => row.best ? rateText(row.best, star) : 'No item deals direct damage.' }
  const effectCols: Col<Shared>[] = effectNames.map(key => ({ key, head: <Icon stat={key} />, title: `Items with ${upper(key)}`, value: row => withStat(row.members, key, star) || undefined, cell: row => withStat(row.members, key, star) || '', fx: row => `${withStat(row.members, key, star)} of ${row.members.length} items have ${upper(key)} at ${stars(star)}.` }))
  return <><div className="toolbar"><h1>Packs and rarities</h1>{picker}</div>
    <Cells name="Packs" rows={rows} id={row => row.name} cols={[{ key: 'name', head: 'Pack', cell: row => <a href={row.path}><Tag pack={row.name} /></a> }, ...shared, ...effectCols, best] as Col<PackRow>[]} />
    <h2 className="title">Rarities<More href="/stats/rolls/">Odds for one item</More></h2>
    <Cells name="Rarities" rows={byRarity} id={row => row.name} rare={row => row.name} cols={[{ key: 'name', head: 'Rarity', type: 'rarity', cell: row => row.name }, ...shared as Col<typeof byRarity[number]>[],
      { key: 'seen', head: 'One item, one shop', title: `Estimated chance to see one specific item of this rarity in a level ${shopOdds.length} shop`, value: row => row.seen, cell: row => row.seen ? chance(row.seen) : <span className="dim">Not in normal shops</span>, fx: row => `Estimated chance to see one specific ${row.name} item in a level ${shopOdds.length} shop. ${row.pooled} items share the odds of this rarity.` }, best as Col<typeof byRarity[number]>]} /></>
}
function Rewards() {
  const { rows, picker } = useRewards()
  const { value: halves, error } = useHalves()
  const cols = useMemo((): Col<LootRow>[] => [...lootCols.slice(0, -1).map(col => ['offers', 'size'].includes(col.key) ? { ...col, type: 'extra' } : col), // Small screens leave these two out, so that the prices fit.
    { key: 'price', head: 'Price', low: true, value: row => row.entry.cost, cell: row => row.entry.cost === undefined ? '' : <Gold value={row.entry.cost} />, fx: row => `${row.entry.name} costs ${row.entry.cost} gold in the shop.` },
    { key: 'half', head: 'Avg half price', title: 'Average of half the price of each reward', value: row => halves?.get(row.entry.id), cell: row => { const value = halves?.get(row.entry.id); return value === undefined ? '' : <Gold value={value} /> },
      fx: row => `= AVERAGE(price / 2) = ${number(halves?.get(row.entry.id) ?? 0, 1)} gold per reward in ${row.entry.name}, weighted by estimated chance. Items sell for half their price, rounded up. Potions and candies cannot be sold, but count the same way.` },
    lootCols.at(-1)!,
  ], [halves])
  return <><div className="toolbar"><h1>Rewards</h1>{picker}{error && <p role="alert">The average half prices could not be loaded: {error.message}</p>}</div><Cells name="Rewards" cols={cols} rows={rows} id={row => row.entry.id} first="each" /></>
}
function Accuracy() {
  return <><Head title="Simulator accuracy" text={`${number(overall.exact)} of ${number(overall.count)} recordings reproduced exactly`} />
    <Totals />
    <p className="notes">A deterministic fight has no random choices that could affect it and needs one replay. Every other fight counts as stochastic. For those, the simulator tries up to {number(accuracy.max_runs)} seeds and keeps the best result. A match shows what can happen, not how likely it is.</p>
    <Cells name="Match quality" rows={[...bands]} id={row => row[0]} cols={[
      { key: 'band', head: 'Best result', cell: ([, label, , color]) => <><span aria-hidden style={{ color }}>● </span>{label}</> },
      { key: 'points', head: 'Points', cell: row => row[2] },
      ...breakdown.map(group => ({ key: group.name, head: group.name, cell: ([key]: typeof bands[number]) => number(group[key]), fx: ([key, label]: typeof bands[number]) => `${label}: ${number(group[key])} of ${number(group.count)} fights` })),
    ]} />
    <p className="notes">An exact duel matches every recorded final value on one seed. Against the Oak, both your final HP and damage dealt must match. A duel scores zero if no seed gets the winner right.</p>
    <p className="notes">For partial matches, the larger percentage error in the two final HP values sets the points. Against the Oak, the damage you dealt is compared instead of its final HP. Matching HP with a different shield or end time earns {accuracy.weights.under_five} points. The score is the average across fights.</p>
    <p className="notes">See the <a href={sourceUrl + '/data/fixtures'}>recorded results</a> or copy two <a href={sourceUrl + '/data/build-codes'}>build codes</a>.
      In <a href="/sim/combat/">Combat</a>, load one per tower with <b>Build code from the game</b>.</p>
    <h2 className="title" id="max-hp">Max HP by level<More href="/sim/health/">Health</More></h2><p className="fit"><b>{number(health.matched)} of {number(health.count)}</b> towers that started a recorded fight below {number(health.below)} HP match the level formula with at most one Priest reward. The check ignores other sources of HP. We do not know yet why the other {number(health.count - health.matched)} do not match.</p></>
}
function Quirks() {
  const { effects, error, done } = useQuirks()
  const change = (id: string) => effects[id] && Math.round(effects[id].with - effects[id].without)
  return <><Head title="Game quirks" text={error ? `The simulator could not run: ${error}` : done < quirks.length ? `Testing quirk ${done + 1} of ${quirks.length}.` : `${quirks.filter(({ id }) => change(id)).length} of ${quirks.length} change your current fight`}><More href="/sim/combat/">Change the fight</More></Head>
    <div className="quirks"><Cells key={String(done === quirks.length)} name="Quirks" first={done === quirks.length ? 'effect' : null} rows={quirks} id={row => row.id} cols={[
      { key: 'now', head: 'What the game does', type: 'wrap', cell: row => row.current },
      { key: 'meant', head: 'What is probably meant', type: 'wrap', cell: row => row.intended },
      { key: 'effect', head: 'HP lead change, simulated', title: 'How much this quirk changes your HP lead in the fight on the Combat page', value: row => effects[row.id] && Math.abs(change(row.id)), cell: row => !effects[row.id] ? '' : change(row.id) ? signed(change(row.id)) : <span className="dim">Same</span>,
        fx: row => `= ${signed(Math.round(effects[row.id].with))} with the quirk - ${signed(Math.round(effects[row.id].without))} without it. Average HP lead of ${runs} simulated fights each, same seeds.` },
    ]} /></div></>
}
const credits = <span className="inline-links">Site: <a href={repositoryUrl} target="_blank" rel="noreferrer">oakhall</a>. Data and simulator: <a href={sourceUrl} target="_blank" rel="noreferrer">oakentower-rs</a>. Catalog contributions: <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noreferrer">CC BY-NC 4.0</a>. Game assets © Bocary.</span>
const links = <span className="inline-links">{elsewhere.map(({ name, url, text, image }) => <Fragment key={url}><img src={image} alt="" /> <a href={url} target="_blank" rel="noreferrer">{name}</a>: {text}. </Fragment>)}Oakhall is an independent project.</span>
const studio = <span className="inline-links studio">Bocary Studios makes Oaken Tower.{developer.map(({ name, url, image }) => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={image} alt="" />{name}</a>)}</span>
const legalLinks = <span className="inline-links">{legal.map(({ name, url }, n) => <Fragment key={url}>{n > 0 && ', '}<a href={url}>{name}</a></Fragment>)} (in German)</span>
const About = () => <><Head title="Method and limits" /><Cells name="Method" rows={[...about, { title: 'Game developer', text: studio }, { title: elsewhereTitle, text: links }, { title: 'Credits', text: credits }, { title: 'Legal', text: legalLinks }]} id={row => row.title} cols={[{ key: 'title', head: 'Topic', type: 'question', cell: row => <h2>{row.title}</h2> }, { key: 'text', head: 'Details', type: 'wrap', cell: row => row.text }]} />
  <h2 className="title" id="rules">What is known and what we assume</h2><Cells name="Rules" rows={rules} id={row => row.name + row.text} cols={[{ key: 'page', head: 'Page', cell: row => <a className="open" href={row.path}>{row.page}</a> }, { key: 'name', head: 'Topic', cell: row => row.name }, { key: 'status', head: 'Status', cell: row => <span className="verdict" data-status={row.status}><i />{statusText[row.status]}</span> }, { key: 'text', head: 'Rule', type: 'wrap', cell: row => row.text }]} /></>

/** A page that has no function yet, only its plan. */
const Plan = ({ title, rows }: { title: string; rows: { title: string; text: string }[] }) => <><Head title={title} text={soon} /><Cells name="Plan" rows={rows} id={row => row.title} cols={[{ key: 'title', head: 'Topic', type: 'question', cell: row => <h2>{row.title}</h2> }, { key: 'text', head: 'Plan', type: 'wrap', cell: row => row.text }]} /></>
const Exchange = () => <Plan title="Custom 1v1" rows={exchange} />

/** The answer of a spreadsheet to an address that does not exist. */
const Missing: Design['Missing'] = ({ path }) => <><Head title="Page not found" />
  <div className="missing"><strong {...fx('Missing!A1', `= ${path}. There is no page at this address.`)}>#REF!</strong><p>There is no page at {path}</p></div>
  <h2 className="title">Where to go next</h2><ul className="start-row more-sims">{sections.map(each => <li key={each.id}><a href={each.path}><img src={each.image} alt="" /><b>{each.name}</b><span>{each.text}</span></a></li>)}</ul></>
export const design: Design = { Missing, Frame, Home, SimHome, Combat, WikiHome, Index, Record, StatsHome, Rolls, Compare, Packs, Rewards, Accuracy, Quirks, Exchange, About }
