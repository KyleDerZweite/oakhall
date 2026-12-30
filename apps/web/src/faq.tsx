import { useState, type ReactNode } from 'react'
import { find, number, pathOf, uiIcon } from './core/data'
import { controls, details, modifiers, parts, plain, problems, questions, ranks, statuses, topics, typeBuffs, checked, type Note, type Question } from './core/faq'
import { fits } from './core/filter'
import { Field } from './core/parts'
import { Choice, Face, Tag } from './core/ui'
import { Cells, Head } from './sheet'

/** Text with links to the wiki and drawn keys. */
const Rich = ({ text }: { text: string }) => <>{parts(text).map((part, n) => typeof part === 'string' ? part
  : 'key' in part ? <kbd key={n}>{part.key}</kbd>
  : <a key={n} className="mention" href={pathOf(part.entry)}><Face entry={part.entry} />{part.entry.name}</a>)}</>
const Icon = ({ name }: { name: string }) => { const image = uiIcon(name); return image ? <img src={image} alt="" /> : null }
const Title = ({ children, title }: { title: string; children?: ReactNode }) => <Head title={title} text={`Checked for game ${checked}`}>{children}</Head>

const searched = ({ question, answer, list = [], also = '' }: Question) => plain([question, answer, ...list, also].join(' '))
export function Questions() {
  const [text, setText] = useState('')
  const [topic, setTopic] = useState('All')
  const list = questions.filter(row => (topic === 'All' || row.topic === topic) && fits(searched(row), text))
  return <><div className="toolbar faq-bar"><h1>FAQ</h1><Choice label="Topic" value={topic} options={['All', ...topics].map(value => ({ value, name: value }))} onChange={setTopic} />
      <Field value={text} onChange={setText} placeholder="Filter questions" /><small>Checked for game {checked}</small></div>
    {topics.map(name => ({ name, rows: list.filter(row => row.topic === name) })).filter(({ rows }) => rows.length).map(({ name, rows }) => <section className="faq" key={name}><h2 className="title">{name}</h2>
      <dl>{rows.map(({ id, question, answer, list }, n) => <div key={id} id={id}><dt><i aria-hidden>{n + 1}</i><a href={'#' + id}>{question}</a></dt>
        <dd><p><Rich text={answer} /></p>{list && <ul>{list.map(point => <li key={point}><Rich text={point} /></li>)}</ul>}</dd></div>)}</dl></section>)}
    {!list.length && <p className="none">No matches. <button type="button" className="quiet" onClick={() => { setText(''); setTopic('All') }}>Clear filters</button></p>}</>
}

export const Controls = () => <><Title title="Controls" />
  <p className="notes">Turn on hotkeys in the game under Settings {'>'} Gameplay.</p>
  <div className="faq-table"><Cells name="Controls" rows={controls} id={row => row.keys + row.on} group={{ name: 'Device', order: ['Mouse', 'Keyboard'], keys: row => [row.group], head: key => key }} cols={[
    { key: 'keys', head: 'Press', cell: row => <span className="keys"><Rich text={row.keys} /></span> },
    { key: 'on', head: 'On', cell: row => row.on ?? '' },
    { key: 'does', head: 'What happens', type: 'wrap', cell: row => row.does },
  ]} /></div></>

export const Statuses = () => <><Title title="Status effects" />
  <div className="faq-table"><Cells name="Status" rows={statuses} id={row => row.name} cols={[
    { key: 'name', head: 'Effect', cell: row => <span className="with-icon">{row.icon && <Icon name={row.icon} />}{row.path ? <a className="open" href={row.path}>{row.name}</a> : <b>{row.name}</b>}</span> },
    { key: 'does', head: 'What it does', type: 'wrap', cell: row => row.does },
    { key: 'normal', head: 'At 1x', cell: row => row.normal },
    { key: 'double', head: 'At 2x', cell: row => row.double },
    { key: 'shield', head: 'Shield', cell: row => row.shield },
    { key: 'stacks', head: 'Stacks', cell: row => row.stacks },
  ]} /></div>
  <h2 className="title" id="types">Type-specific buffs</h2>
  <p className="notes"><Rich text="[Frog Idol] gives an item one buff for each of its types." /></p>
  <div className="faq-table"><Cells name="Types" rows={typeBuffs} id={row => row.pack} cols={[
    { key: 'pack', head: 'Type', cell: row => <a className="name" href={pathOf(find(row.pack.toLowerCase() + '-pack')!)}><Tag pack={row.pack} /></a> },
    { key: 'buff', head: 'Permanently*', cell: row => row.buff },
    { key: 'fight', head: 'For this fight', type: 'wrap', cell: row => row.fight ?? '' },
  ]} /></div></>

const signed = (value: number) => (value > 0 ? '+' : '') + value
export const Rating = () => <><Title title="Ranked rating" />
  <div className="faq-table"><Cells name="Rating" rows={ranks[0].change.map((_, trophies) => trophies)} id={String} cols={[
    { key: 'trophies', head: <span className="with-icon"><Icon name="trophy" />Trophies</span>, cell: trophies => <b>{trophies}</b> },
    ...ranks.map(rank => ({ key: rank.name, head: <span className="rank-head"><Icon name={rank.icon} /><span>{rank.name}<small>from {number(rank.from)}</small></span></span>,
      cell: (trophies: number) => { const value = rank.change[trophies]; return <span className="change" data-sign={Math.sign(value)} style={{ '--heat': Math.abs(value) + '%' } as React.CSSProperties}>{signed(value)}</span> },
      fx: (trophies: number) => `${rank.name}, ${trophies} ${trophies === 1 ? 'trophy' : 'trophies'}: ${signed(rank.change[trophies])} rating, before modifiers.` })),
  ]} /></div>
  <h2 className="title">Modifiers</h2><Notes name="Modifiers" rows={modifiers} head="Modifier" text="Rating change" /></>

const Notes = ({ name, rows, head, text = 'Answer' }: { name: string; rows: Note[]; head: string; text?: string }) => <div className="faq-table"><Cells name={name} rows={rows} id={row => row.title} cols={[
  { key: 'title', head, type: 'question', cell: row => <h3>{row.title}</h3> },
  { key: 'text', head: text, type: 'wrap', cell: row => <Rich text={row.text} /> },
]} /></div>
export const Problems = () => <><Title title="Troubleshooting" /><Notes name="Problems" rows={problems} head="Problem" text="What to try" /></>
export const Details = () => <><Title title="Fine details"><a href="/stats/quirks/">Game quirks</a></Title><Notes name="Details" rows={details} head="Topic" text="Details" /></>
