import { useEffect,useRef,useState,type ReactNode } from 'react'
import { ChevronDown,ExternalLink,Menu as MenuIcon,X } from 'lucide-react'
import { find,number,pathOf,type Entry } from './data'
import { questions } from './faq'
import { allRuns, fewRuns } from './oakspire'
import { useOakspire } from './oakspire-store'
import { MiniTower,LevelPicker,rarityRows,useOdds,useResult } from './parts'
import { elsewhere,elsewhereTitle,legal,sections,type Section,type SectionId } from './site'
import { Face } from './ui'

/* The entries a reader opened last, newest first. */
const key = 'oakhall-recent'
export function recent(): Entry[] {
  try { return (JSON.parse(localStorage.getItem(key) ?? '[]') as string[]).map(find).filter(entry => !!entry) } catch { return [] }
}
export function remember(id: string) {
  try { localStorage.setItem(key, JSON.stringify([id, ...recent().map(entry => entry.id).filter(other => other !== id)].slice(0, 8))) } catch { /* Private windows can refuse storage. */ }
}

export const MenuLinks = ({ section, active }: { section: Section; active: string }) => <ul className="menu-links">{section.links.map(link =>
  <li key={link.path}><a href={link.path} aria-current={link.path === active ? 'page' : undefined}><img src={link.image} alt="" /><span><b>{link.name}{link.count ? <em>{link.count}</em> : null}</b><small>{link.text}</small></span></a></li>)}</ul>

function SimExtra() {
  const { state, sum, old } = useResult()
  return <div className="menu-build"><h3>Your current build</h3><a href="/sim/combat/" aria-label="Open your current build"><MiniTower side="player" /><b>vs</b><MiniTower side="opponent" /></a>
    <p>{sum && !old ? `Last simulated fight: ${sum.headline.charAt(0).toLowerCase() + sum.headline.slice(1)}.` : state.mode === 'oak' ? 'Ready to test against the Oak.' : 'Ready to fight.'}</p></div>
}
function WikiExtra() {
  const [seen] = useState(() => recent().slice(0, 5))
  return <div className="menu-find"><h3>Opened recently</h3>{seen.length ? <ul>{seen.map(entry => <li key={entry.id}><a href={pathOf(entry)}><Face entry={entry} />{entry.name}</a></li>)}</ul> : <p>Entries you open show up here.</p>}</div>
}
function StatsExtra() {
  const odds = useOdds()
  return <div className="menu-odds"><h3>Rarities at shop level {odds.level}</h3><LevelPicker odds={odds} /><ul>{rarityRows(odds.level).map(row =>
    <li key={row.rarity} data-rarity={row.rarity} style={{ '--share': row.percent / 75 } as React.CSSProperties}><span>{row.rarity}</span><i /><b>{row.percent}%</b></li>)}</ul></div>
}
function OakspireExtra() {
  const { mock, stats, empty } = useOakspire()
  const all = stats && allRuns(stats.totals)
  return <div className="menu-find"><h3>{mock ? 'All runs, mock data' : stats ? 'All live runs' : 'All runs'}</h3><p>{stats && all?.runs ? `${number(all.trophies, 1)} trophies on average in ${number(all.runs)} ${mock ? 'fake ' : ''}runs (game ${stats.game}).${all.runs < fewRuns ? ' Only a few runs.' : ''}` : `${empty}.`}</p></div>
}
const asked = ['ink', 'multicast', 'soc', '3-star']
const FaqExtra = () => <div className="menu-find"><h3>Asked often</h3><ul>{questions.filter(({ id }) => asked.includes(id)).map(({ id, question }) => <li key={id}><a href={`/faq/#${id}`}>{question}</a></li>)}</ul></div>
/** Something useful in each panel that is not a link: the current build, a search field, the shop odds, the average trophies, common questions. */
export const MenuExtra = ({ id }: { id: SectionId }) => id === 'sim' ? <SimExtra /> : id === 'wiki' ? <WikiExtra /> : id === 'oakspire' ? <OakspireExtra /> : id === 'faq' ? <FaqExtra /> : <StatsExtra />

/**
 * Main navigation. The name of a section opens its start page, the arrow opens its panel, and a mouse opens the panel by hovering.
 * `label` replaces the content of the section names. Narrow screens get one button with all sections.
 */
export function Menu({ page, path, label }: { page: string; path: string; label?: (section: Section) => ReactNode }) {
  const [open, setOpen] = useState<SectionId | 'all' | null>(null)
  const box = useRef<HTMLElement>(null)
  const timer = useRef(0)
  const wait = (next: SectionId | null, time: number) => { clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(next), time) }
  useEffect(() => { clearTimeout(timer.current); setOpen(null) }, [path])
  useEffect(() => {
    if (!open) return
    const away = (event: Event) => { if (!box.current?.contains(event.target as Node)) setOpen(null) }
    addEventListener('pointerdown', away)
    addEventListener('focusin', away)
    return () => { removeEventListener('pointerdown', away); removeEventListener('focusin', away) }
  }, [open])
  useEffect(() => () => clearTimeout(timer.current), [])
  const escape = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return
    box.current?.querySelector<HTMLElement>('[aria-expanded=true]')?.focus()
    setOpen(null)
  }
  return <nav className="menu" aria-label="Main" ref={box} onKeyDown={escape}>
    <ul className="menu-bar">{sections.map(section => <li key={section.id} className="menu-item" data-section={section.id} data-open={open === section.id || undefined} data-on={page === section.id || undefined}
      onPointerEnter={event => event.pointerType === 'mouse' && wait(section.links.length ? section.id : null, open ? 60 : 110)} onPointerLeave={event => event.pointerType === 'mouse' && !box.current?.querySelector('.menu-panel [data-open]') && wait(null, 220)}>
      <a className="menu-top" href={section.path} aria-current={page === section.id ? 'page' : undefined}>{label ? label(section) : section.name}</a>
      {section.links.length > 0 && <button type="button" className="menu-arrow" aria-expanded={open === section.id} aria-label={`Pages in ${section.name}`} onClick={() => { clearTimeout(timer.current); setOpen(open === section.id ? null : section.id) }}><ChevronDown /></button>}
      {open === section.id && <div className="menu-panel"><MenuLinks section={section} active={path} /><div className="menu-extra"><MenuExtra id={section.id} /></div></div>}</li>)}</ul>
    <button type="button" className="menu-button" aria-expanded={open === 'all'} onClick={() => setOpen(open === 'all' ? null : 'all')}>{open === 'all' ? <X /> : <MenuIcon />}Menu</button>
    {open === 'all' && <div className="menu-sheet">{sections.map(section => <section key={section.id}><h2><a href={section.path}>{section.name}</a></h2>{section.links.length > 0 && <MenuLinks section={section} active={path} />}</section>)}
      <section><h2>{elsewhereTitle}</h2><ul className="menu-links">{elsewhere.map(({ name, url, text, image }) => <li key={url}><a href={url} target="_blank" rel="noreferrer"><img src={image} alt="" /><span><b>{name}<ExternalLink aria-label="Opens in a new tab" /></b><small>{text}</small></span></a></li>)}</ul></section>
      <section><h2>Legal (in German)</h2><p className="menu-legal">{legal.map(({ name, url }) => <a key={url} href={url}>{name}</a>)}</p></section></div>}
  </nav>
}
