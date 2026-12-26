import { useEffect,useMemo,useRef,useState,type ReactNode } from 'react'
import { Search as SearchIcon } from 'lucide-react'
import { actions } from './combat'
import { emptyQuery,entries,kindName,kinds,number,pathOf,search,upper,type Entry,type Kind } from './data'
import { recent } from './menu'
import { fightCards,starts } from './parts'
import { go } from './route'
import { Rail } from './scroll'
import { elsewhere,elsewhereTitle,sections } from './site'
import { Face } from './ui'

type Row = { id: string; name: string; note?: string; face: ReactNode; rarity?: string; path: string; /** The path is a URL of another site. */ external?: boolean; act?: () => void }
type Group = { name: string; rows: Row[] }

const picture = (image: string) => <img src={image} alt="" />
const pages: Row[] = [{ id: '/', name: 'Home', face: picture('/logo.webp'), path: '/' }, ...sections.flatMap(section => [
  { id: section.path, name: section.name, note: section.text, face: picture(section.id === 'wiki' ? '/sprites/items/wildfire.webp' : section.links[0].image), path: section.path },
  ...section.links.map(link => ({ id: link.path, name: link.name, note: link.text, face: picture(link.image), path: link.path })),
])]
const tries: Row[] = starts.map(({ id, name, text, act }, n) => ({ id, name, note: text, face: picture(['/sprites/items/log.webp', '/sprites/ui/star_tier_0.webp', '/sprites/ui/melee_damage.webp'][n]), path: '/sim/combat/', act }))
const recorded: Row[] = fightCards.map(({ id, player, opponent }) => ({
  id: 'fight-' + id, name: `Fight ${id}`, note: [...player, ...opponent].map(entry => entry.name).join(', '), face: picture('/sprites/ui/skull.webp'), path: '/sim/combat/', act: () => actions.load(id),
}))
const outside: Row[] = elsewhere.map(({ name, url, text, image }) => ({ id: url, name, note: `${text}. Opens in a new tab.`, face: picture(image), path: url, external: true }))
const rowOf = (entry: Entry, note = entry.text): Row => ({ id: entry.id, name: entry.name, note, rarity: entry.rarity, face: <Face entry={entry} />, path: pathOf(entry) })

/** Everything that fits the text. Without a text: what was open last, ways to fight and every page. */
function groupsFor(text: string): Group[] {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return [{ name: 'Opened recently', rows: recent().slice(0, 4).map(entry => rowOf(entry, kindName[entry.kind])) }, { name: 'Fight', rows: tries }, { name: 'Pages', rows: pages }, { name: elsewhereTitle, rows: outside }].filter(group => group.rows.length)
  const match = (row: Row, extra = '') => words.every(word => (row.name + ' ' + extra).toLowerCase().includes(word))
  const found = search({ ...emptyQuery, kind: null, text })
  // The kind with the best match comes first.
  const wiki = [...new Set(found.map(entry => entry.kind))].map((kind: Kind) => ({ name: kinds[kind], rows: found.filter(entry => entry.kind === kind).slice(0, 8).map(entry => rowOf(entry)) }))
  return [{ name: 'Pages', rows: pages.filter(row => match(row)) }, ...wiki, { name: 'Fight', rows: tries.filter(row => match(row)) }, { name: 'Recorded fights', rows: recorded.filter(row => match(row, row.note)).slice(0, 5) }, { name: elsewhereTitle, rows: outside.filter(row => match(row, row.note + " " + new URL(row.path).hostname)) }].filter(group => group.rows.length)
}

const listeners = new Set<() => void>()
const toggle = () => listeners.forEach(listener => listener())
const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)
/** Opens the search over the whole site. */
export const SearchButton = ({ children = 'Search' }: { children?: ReactNode }) => <button type="button" className="search-button" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" onClick={toggle}><SearchIcon /><span>{children}</span><kbd>{mac ? '⌘ K' : 'Ctrl K'}</kbd></button>

/** Search over pages, wiki entries and fights. Ctrl+K opens it everywhere, `/` on pages without a filter of their own. */
export function Command() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const box = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const change = () => setOpen(now => !now)
    const press = (event: KeyboardEvent) => {
      const command = event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey
      const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target as Element).matches?.('input, textarea')
      if (!command && !slash) return
      event.preventDefault()
      const field = slash && document.querySelector<HTMLInputElement>('[data-search] input')
      if (field) field.focus()
      else change()
    }
    listeners.add(change)
    addEventListener('keydown', press)
    return () => { listeners.delete(change); removeEventListener('keydown', press) }
  }, [])
  useEffect(() => {
    if (!open) return box.current?.close()
    setText('')
    setAt(0)
    box.current?.showModal()
  }, [open])
  const groups = useMemo(() => open ? groupsFor(text) : [], [open, text])
  const rows = groups.flatMap(group => group.rows)
  const show = (n: number) => { setAt(n); requestAnimationFrame(() => n ? list.current?.querySelector('[data-at]')?.scrollIntoView({ block: 'nearest' }) : list.current?.scrollTo(0, 0)) }
  const pick = (row?: Row) => { if (!row) return; box.current?.close(); row.act?.(); if (row.external) window.open(row.path, '_blank', 'noreferrer'); else go(row.path) }
  const keys = (event: React.KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key]
    if (step) show(Math.max(0, Math.min(rows.length - 1, at + step)))
    else if (event.key === 'Enter') pick(rows[at])
    else return
    event.preventDefault()
  }
  let n = -1
  return <dialog ref={box} className="command" aria-label="Search Oakhall" onClose={() => setOpen(false)} onClick={event => event.target === box.current && box.current.close()}>{open && <div className="command-box" onKeyDown={keys}>
    <label><SearchIcon /><input autoFocus role="combobox" aria-expanded aria-controls="command-list" aria-activedescendant={rows[at] && `command-${at}`} aria-label="Search" placeholder={`Search ${number(entries.length)} entries, pages and fights`} value={text} onChange={event => { setText(event.target.value); show(0) }} /></label>
    <div className="scroll"><div ref={list} id="command-list" className="command-list" role="listbox" aria-label="Results" tabIndex={-1}>{groups.map(group => <div key={group.name} role="group" aria-label={group.name}><h2 aria-hidden>{group.name}</h2>{group.rows.map(row => {
      const own = ++n
      return <div key={row.id} id={`command-${own}`} role="option" aria-selected={own === at} data-at={own === at || undefined} data-rarity={row.rarity} onPointerMove={() => own !== at && setAt(own)} onClick={() => pick(row)}>{row.face}<b>{row.name}</b>{row.note && <small>{upper(row.note)}</small>}</div>
    })}</div>)}{!rows.length && <p>Nothing matches “{text.trim()}”. Try a tag like Bow or a pack like Storm.</p>}</div><Rail of={list} /></div>
    <footer aria-hidden><span><kbd>↑</kbd><kbd>↓</kbd>Navigate</span><span><kbd>Enter</kbd>Open</span><span><kbd>Esc</kbd>Close</span></footer></div>}</dialog>
}
