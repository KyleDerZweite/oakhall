import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Minus, Plus, Search as SearchIcon, X } from 'lucide-react'
import { entries, kindName, pathOf, search, emptyQuery, type Entry } from './data'
import { go } from './route'
import { Rail } from './scroll'

export type Option = { value: string; name: string; image?: string | null; note?: string; group?: string }

/** Closes a popover on a click outside, on Escape and when focus leaves it. */
function useAway(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (event: Event) => { if (!ref.current?.contains(event.target as Node)) close() }
    addEventListener('pointerdown', away)
    addEventListener('focusin', away)
    return () => { removeEventListener('pointerdown', away); removeEventListener('focusin', away) }
  }, [open])
  return ref
}

/** A listbox with its own look. Long lists get a filter field. */
export function Picker({ label, value, options, onChange, none, children, className = '' }: {
  label: string; value: string | null; options: Option[]; onChange: (value: string | null) => void; none?: string; children?: ReactNode; className?: string
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const [up, setUp] = useState(false)
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const box = useAway(open, () => setOpen(false))
  const all: Option[] = none ? [{ value: '', name: none }, ...options] : options
  const shown = all.filter(option => (option.name + ' ' + (option.note ?? '')).toLowerCase().includes(text.trim().toLowerCase()))
  const filterable = options.length > 10
  const current = all.find(option => option.value === (value ?? ''))
  const show = () => {
    const rect = button.current!.getBoundingClientRect()
    setUp(innerHeight - rect.bottom < 340 && rect.top > innerHeight - rect.bottom)
    setText('')
    setAt(Math.max(0, all.findIndex(option => option.value === (value ?? ''))))
    setOpen(true)
  }
  const hide = () => { setOpen(false); button.current?.focus() }
  const pick = (option?: Option) => { if (option) { onChange(option.value || null); hide() } }
  useEffect(() => {
    if (!open) return
    const target = box.current?.querySelector<HTMLElement>(filterable ? '.pick-filter' : '.pick-list')
    target?.focus({ preventScroll: true })
  }, [open])
  useEffect(() => { if (open) list.current?.children[at]?.scrollIntoView({ block: 'nearest' }) }, [at, open])
  const keys = (event: React.KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key]
    if (step) setAt(Math.min(shown.length - 1, Math.max(0, at + step)))
    else if (event.key === 'Home' && !filterable) setAt(0)
    else if (event.key === 'End' && !filterable) setAt(shown.length - 1)
    else if (event.key === 'Enter' || event.key === ' ' && !filterable) pick(shown[at])
    else if (event.key === 'Escape') hide()
    else if (!filterable && event.key.length === 1) {
      const next = shown.findIndex(option => option.name.toLowerCase().startsWith(event.key.toLowerCase()))
      if (next >= 0) setAt(next)
      return
    } else return
    event.preventDefault()
    event.stopPropagation()
  }
  const active = shown[at] && `${id}-${at}`
  return <div className={`pick ${className}`} ref={box} data-open={open || undefined} data-set={value ? true : undefined}>
    <button ref={button} type="button" className="pick-button" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${current?.name ?? 'none'}`}
      onClick={() => open ? setOpen(false) : show()} onKeyDown={event => { if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); show() } }}>
      {children ?? <><span className="pick-label">{label}</span>{current?.image && <img src={current.image} alt="" />}<b>{current?.name ?? 'Any'}</b></>}<ChevronDown className="pick-arrow" /></button>
    {open && <div className="pick-panel" data-up={up || undefined} onKeyDown={keys}>
      {filterable && <input className="pick-filter" role="combobox" aria-expanded aria-controls={id} aria-activedescendant={active} aria-label={`Filter ${label}`} placeholder="Type to filter" value={text}
        onChange={event => { setText(event.target.value); setAt(0) }} />}
      <div className="scroll"><div className="pick-list" ref={list} id={id} role="listbox" aria-label={label} aria-activedescendant={active} tabIndex={filterable ? -1 : 0}>
        {shown.map((option, n) => <div key={option.value} id={`${id}-${n}`} role="option" aria-selected={option.value === (value ?? '')} data-at={n === at || undefined}
          onPointerMove={() => n !== at && setAt(n)} onClick={() => pick(option)}>
          {option.image && <img src={option.image} alt="" loading="lazy" />}<span>{option.name}{option.note && <small>{option.note}</small>}</span>{option.value === (value ?? '') && <Check />}</div>)}
      </div><Rail of={list} /></div>
      {!shown.length && <p>No match.</p>}
    </div>}
  </div>
}

export function Stepper({ label, value, onChange, min = 0, max = 99, step = 1, unit = '', icon, digits = 0 }: {
  label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number | ((value: number) => number); unit?: string; icon?: string; digits?: number
}) {
  const [text, setText] = useState<string | null>(null)
  const size = typeof step === 'function' ? step(value) : step
  const put = (next: number) => { if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, Math.round(next * 100) / 100))) }
  const commit = () => { if (text !== null && text.trim()) put(+text.replaceAll(',', '')); setText(null) }
  return <div className="stepper"><label>{icon && <img src={icon} alt="" />}<span>{label}</span>
    <input inputMode="decimal" value={text ?? value.toLocaleString('en', { maximumFractionDigits: digits }) + unit} onFocus={event => { setText(String(value)); const input = event.currentTarget; setTimeout(() => input.select()) }} onChange={event => setText(event.target.value)} onBlur={commit}
      onKeyDown={event => {
        if (event.key === 'Enter') commit()
        const way = { ArrowUp: 1, ArrowDown: -1 }[event.key]
        if (way) { event.preventDefault(); setText(null); put(value + way * size) }
      }} /></label>
    <button type="button" aria-label={`Lower ${label}`} disabled={value <= min} onClick={() => put(value - size)}><Minus /></button>
    <button type="button" aria-label={`Raise ${label}`} disabled={value >= max} onClick={() => put(value + size)}><Plus /></button></div>
}

/** One choice from a few. Works with the arrow keys like a radio group. */
export function Choice<T extends string | number>({ label, value, options, onChange, className = '' }: {
  label: string; value: T; options: { value: T; name: ReactNode; title?: string }[]; onChange: (value: T) => void; className?: string
}) {
  const move = (event: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = (options.findIndex(option => option.value === value) + step + options.length) % options.length
    onChange(options[next].value)
    ;(event.currentTarget.children[next] as HTMLElement).focus()
  }
  return <div role="radiogroup" aria-label={label} className={`choice ${className}`} onKeyDown={move}>{options.map(option =>
    <button key={option.value} type="button" role="radio" aria-checked={option.value === value} aria-label={option.title} tabIndex={option.value === value || !options.some(each => each.value === value) ? 0 : -1} onClick={() => onChange(option.value)}>{option.name}</button>)}</div>
}

export function Slider({ label, value, min, max, onChange, text }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void; text: string }) {
  return <label className="slider"><span>{label}</span><input type="range" min={min} max={max} value={value} aria-valuetext={text} style={{ '--at': (value - min) / (max - min) } as React.CSSProperties}
    onChange={event => onChange(+event.target.value)} /><output>{text}</output></label>
}

/** Finds any wiki page by name, tag, pack or ability and opens it. */
export function Finder({ placeholder = 'Find an item, perk or encounter', auto }: { placeholder?: string; auto?: boolean }) {
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const [open, setOpen] = useState(false)
  const id = useId()
  const box = useAway(open, () => setOpen(false))
  const found = text.trim() ? search({ ...emptyQuery, kind: null, text }).slice(0, 7) : []
  const pick = (entry?: Entry) => { if (entry) { setOpen(false); setText(''); go(pathOf(entry)) } }
  return <div className="finder" ref={box}>
    <SearchIcon /><input autoFocus={auto} role="combobox" aria-label="Search the wiki" aria-expanded={open && !!found.length} aria-controls={id} aria-activedescendant={open && found[at] ? `${id}-${at}` : undefined} placeholder={placeholder} value={text}
      onFocus={() => setOpen(true)} onChange={event => { setText(event.target.value); setAt(0); setOpen(true) }}
      onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setAt(Math.max(0, Math.min(found.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))) }
        else if (event.key === 'Enter') { event.preventDefault(); pick(found[at]) }
        else if (event.key === 'Escape') setOpen(false)
      }} />{text ? <button type="button" aria-label="Clear search" onClick={() => setText('')}><X /></button> : <kbd>/</kbd>}
    {open && text.trim() && <div className="finder-list" id={id} role="listbox" aria-label="Search results">
      {found.map((entry, n) => <div key={entry.id} id={`${id}-${n}`} role="option" aria-selected={n === at} data-at={n === at || undefined} onPointerMove={() => n !== at && setAt(n)} onClick={() => pick(entry)}>
        {entry.image && <img src={entry.image} alt="" />}<span>{entry.name}<small>{entry.text}</small></span><i>{kindName[entry.kind]}</i></div>)}
      {!found.length && <p>Nothing found for “{text.trim()}”. Try a tag like Bow or a pack like Storm.</p>}
    </div>}
  </div>
}
export const count = entries.length

/** Focuses the search field of the page with the slash key. */
export function useSlash() {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).matches?.('input, textarea')) return
      const field = document.querySelector<HTMLInputElement>('[data-search] input, .finder input')
      if (!field) return
      event.preventDefault()
      field.focus()
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])
}
