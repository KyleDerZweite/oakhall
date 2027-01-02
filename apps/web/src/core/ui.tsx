import { useEffect,useId,useRef,useState,type ReactNode } from 'react'
import { Check,ChevronDown,Dices,Minus,Plus,X } from 'lucide-react'
import type { Entry } from './data'
import { Rail } from './scroll'
import { maxSeed,newSeed } from './run/seed'

export type Option = { value: string; name: string; image?: string | null; note?: string; /** Colors the name. */ rarity?: string; /** Shows the name as a pack tag. */ pack?: string }
const nameOf = (option?: Option) => option?.pack ? <Tag pack={option.pack} /> : option?.name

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

/** A listbox with its own look. Long lists get a filter field. On small screens it slides up from the bottom. */
export function Picker({ label, value, options, onChange, none, children, className = '' }: {
  label: string; value: string | null; options: Option[]; onChange: (value: string | null) => void; none?: string; children?: ReactNode; className?: string
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const [up, setUp] = useState(false)
  const [right, setRight] = useState(false)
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
    setUp(innerHeight - rect.bottom < 460 && rect.top > innerHeight - rect.bottom)
    setRight(rect.left + 260 > innerWidth && rect.right > innerWidth - rect.left)
    setText('')
    setAt(Math.max(0, all.findIndex(option => option.value === (value ?? ''))))
    setOpen(true)
  }
  const hide = () => { setOpen(false); button.current?.focus() }
  const pick = (option?: Option) => { if (option) { onChange(option.value || null); hide() } }
  useEffect(() => {
    if (!open) return
    // With touch, the focus on the filter would cover half of the list with the keyboard.
    const target = box.current?.querySelector<HTMLElement>(filterable && !matchMedia('(pointer:coarse)').matches ? '.pick-filter' : '.pick-list')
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
  return <div className={`pick ${className}`} ref={box} data-open={open || undefined} data-set={value ? true : undefined} onClick={event => event.target === event.currentTarget && setOpen(false)}>
    <button ref={button} type="button" className="pick-button" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${current?.name ?? 'none'}`}
      onClick={() => open ? setOpen(false) : show()} onKeyDown={event => { if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); show() } }}>
      {children ?? <><span className="pick-label">{label}</span>{current?.image && <img src={current.image} alt="" />}<b data-rarity={current?.rarity}>{nameOf(current) ?? 'Any'}</b></>}<ChevronDown className="pick-arrow" /></button>
    {open && <div className="pick-panel" data-up={up || undefined} data-right={right || undefined} data-long={filterable || undefined} onKeyDown={keys}>
      <div className="pick-head"><b>{label}</b><button type="button" className="quiet" aria-label={`Close ${label} menu`} onKeyDown={event => event.key !== 'Escape' && event.stopPropagation()} onClick={hide}><X /></button></div>
      {filterable && <input className="pick-filter" role="combobox" aria-expanded aria-controls={id} aria-activedescendant={active} aria-label={`Filter ${label}`} placeholder="Type to filter" value={text}
        onChange={event => { setText(event.target.value); setAt(0) }} />}
      <div className="scroll"><div className="pick-list" ref={list} id={id} role="listbox" aria-label={label} aria-activedescendant={active} tabIndex={filterable ? -1 : 0}>
        {shown.map((option, n) => <div key={option.value} id={`${id}-${n}`} role="option" aria-selected={option.value === (value ?? '')} data-at={n === at || undefined}
          onPointerMove={() => n !== at && setAt(n)} onClick={() => pick(option)}>
          {option.image && <img src={option.image} alt="" loading="lazy" />}<span data-rarity={option.rarity}>{nameOf(option)}{option.note && <small>{option.note}</small>}</span>{option.value === (value ?? '') && <Check />}</div>)}
      </div><Rail of={list} /></div>
      {!shown.length && <p>No match.</p>}
    </div>}
  </div>
}

/** A question mark that leads to a page. A mouse or keyboard focus shows a short preview, a click or tap opens the page. */
export function Hint({ label, href, children }: { label: string; href: string; children: ReactNode }) {
  const [open, show] = useState(false)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const keys = (event: KeyboardEvent) => { if (event.key === 'Escape') show(false) }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  }, [open])
  return <div className="hint-box" onPointerEnter={event => event.pointerType === 'mouse' && show(true)} onPointerLeave={() => show(false)}
    onFocus={event => event.target.matches(':focus-visible') && show(true)} onBlur={event => !event.currentTarget.contains(event.relatedTarget) && show(false)}>
    <a className="hint-button" href={href} aria-label={label} data-open={open || undefined} aria-describedby={open ? id : undefined}>?</a>
    <div className="hint-panel">{open && <div id={id} className="hint-card">{children}</div>}</div></div>
}

/** Repeats a step while a button is held. The click itself does the first one. */
function useHold(step: (way: number) => void) {
  const latest = useRef(step)
  latest.current = step
  const timer = useRef(0)
  const held = useRef(false)
  const stop = () => { clearTimeout(timer.current); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop) }
  useEffect(() => stop, [])
  return (way: number) => ({
    onPointerDown: (event: React.PointerEvent) => {
      if (event.button) return
      stop()
      held.current = false
      const again = () => { held.current = true; latest.current(way); timer.current = window.setTimeout(again, 70) }
      timer.current = window.setTimeout(again, 400)
      addEventListener('pointerup', stop)
      addEventListener('pointercancel', stop)
    },
    onPointerLeave: stop,
    onClick: (event: React.MouseEvent) => { if (!held.current || !event.detail) latest.current(way); held.current = false },
  })
}
export function Stepper({ label, value, onChange, min = 0, max = 99, step = 1, unit = '', icon, digits = 0 }: {
  label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number | ((value: number) => number); unit?: string; icon?: string; digits?: number
}) {
  const [text, setText] = useState<string | null>(null)
  const size = typeof step === 'function' ? step(value) : step
  const put = (next: number) => { if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, Math.round(next * 100) / 100))) }
  const hold = useHold(way => put(value + way * size))
  const commit = () => { if (text !== null && text.trim()) put(+text.replaceAll(',', '')); setText(null) }
  return <div className="stepper"><label>{icon && <img src={icon} alt="" />}<span>{label}</span>
    <input inputMode="decimal" value={text ?? value.toLocaleString('en', { maximumFractionDigits: digits }) + unit} onFocus={event => { setText(String(value)); const input = event.currentTarget; setTimeout(() => input.select()) }} onChange={event => setText(event.target.value)} onBlur={commit}
      onKeyDown={event => {
        if (event.key === 'Enter') commit()
        const way = { ArrowUp: 1, ArrowDown: -1 }[event.key]
        if (way) { event.preventDefault(); setText(null); put(value + way * size) }
      }} /></label>
    <button type="button" aria-label={`Lower ${label}`} disabled={value <= min} {...hold(-1)}><Minus /></button>
    <button type="button" aria-label={`Raise ${label}`} disabled={value >= max} {...hold(1)}><Plus /></button></div>
}

/** The number that decides all random results. The same seed gives the same results again. */
export function SeedBox({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState<string | null>(null)
  const commit = () => { const next = text?.trim() ? Math.floor(+text) : NaN; if (next >= 0 && next <= maxSeed && next !== value) onChange(next); setText(null) }
  return <div className="seed"><input inputMode="numeric" aria-label="Seed" value={text ?? String(value)} onFocus={event => event.currentTarget.select()} onChange={event => setText(event.target.value)} onBlur={commit} onKeyDown={event => event.key === 'Enter' && commit()} />
    <button type="button" className="quiet" onClick={() => { setText(null); onChange(newSeed()) }}><Dices />New seed</button></div>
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

/** A pack as the tag the game puts on its items. */
export const Tag = ({ pack }: { pack: string }) => <span className="tag" data-pack={pack}>{pack}</span>
/** The picture of an entry. Packs have none of their own, so they show an empty tag. */
export const Face = ({ entry }: { entry: Entry }) => entry.kind === 'pack' ? <i className="tag plate" data-pack={entry.name} /> : <img src={entry.image ?? '/sprites/ui/level.webp'} alt="" loading="lazy" />
