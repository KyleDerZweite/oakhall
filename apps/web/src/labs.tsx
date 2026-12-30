import { useState } from 'react'
import { ArrowRight, ExternalLink } from 'lucide-react'
import { actions, combatSnapshot } from './core/combat'
import { find, number, packs, pathOf, stars } from './core/data'
import { averageTrophies, maxTrophies, oakspire, type EndBuild, type LabsMode, type LabsStats, type Share } from './core/labs'
import { toast } from './core/toast'
import { Choice, Hint, Tag } from './core/ui'
import { Cells, Columns, Gold, type Col } from './sheet'
import { Totals } from './sims'

const modes = [{ value: 'casual', name: 'Casual' }, { value: 'ranked', name: 'Ranked' }] as const
const percent = (part: number, all: number) => number(100 * part / all, 1) + '%'
const listed = 10
const days = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Puts the tower of a run into the Combat page. */
function open({ day, hp, level, items }: EndBuild) {
  const before = combatSnapshot()
  actions.mode('duel')
  actions.day(day)
  actions.tower('player', () => ({ hp, level, shield: undefined, shock: 20, perks: [], meets: {}, items, kinds: Array(6).fill('normal') }))
  toast('Your tower was replaced.', () => actions.restore(before))
}

export function Labs() {
  const [mode, setMode] = useState<LabsMode>('casual')
  const [mock, setMock] = useState<Record<LabsMode, LabsStats> | null>(null)
  const stats = mock?.[mode]
  const load = () => import('./core/labs-mock').then(({ mockStats }) => setMock({ casual: mockStats('casual'), ranked: mockStats('ranked') }))
  // The formula bar is read on its own, so it repeats that the numbers are invented.
  const say = (text: string) => (mock ? 'Mock data. ' : '') + text
  const runs = stats?.runs ?? 0
  const total = (name: string, at: string, value: string | undefined, text: string) => ({ name, at: `Player!${at}`, value: value ?? '-', say: value === undefined ? `${name}: ${oakspire.empty}.` : say(text) })
  const shared = (what: string): Col<Share>[] => [
    { key: 'runs', head: 'Runs', title: `Runs with this ${what}`, value: row => row.runs, bar: true, cell: row => number(row.runs), fx: row => say(`${row.runs} of ${runs} runs, ${percent(row.runs, runs)}.`) },
    { key: 'share', head: 'Share', value: row => row.runs, cell: row => percent(row.runs, runs) },
    { key: 'won', head: 'Win rate', title: `Won runs with this ${what}`, value: row => row.wins / row.runs, cell: row => percent(row.wins, row.runs), fx: row => say(`= ${row.wins} won / ${row.runs} runs = ${percent(row.wins, row.runs)}.`) },
  ]
  const itemCol: Col<Share> = { key: 'item', head: 'Item', cell: ({ id }) => { const entry = find(id); return entry ? <a className="name" href={pathOf(entry)}><img src={entry.image!} alt="" /><span>{entry.name}</span></a> : id } }
  const empty = oakspire.empty
  return <><header className="head"><div className="named"><h1>{oakspire.name}</h1><Hint label={`About ${oakspire.name}`}>{oakspire.about}</Hint></div><a href={oakspire.steam} target="_blank" rel="noreferrer">Steam <ExternalLink /></a></header>
    <div className="toolbar labs-bar"><h2>{oakspire.stats}</h2><Choice label="Mode" value={mode} options={[...modes]} onChange={setMode} />
      <button type="button" className="quiet" onClick={() => mock ? setMock(null) : load()}>{mock ? 'Clear mock data' : 'Load mock data'}</button><b role="status">{mock && 'Mock data. These runs are fake.'}</b></div>
    <Totals list={[
      total('Rank', 'A1', stats && (stats.rank ? `${stats.rank.name}, ${number(stats.rank.rating)}` : 'Unranked'), stats?.rank ? `${stats.rank.name} with a rating of ${number(stats.rank.rating)}.` : 'Casual runs have no rank.'),
      total('Runs', 'B1', stats && number(runs), `${runs} finished runs.`),
      total('Average trophies', 'C1', stats && number(averageTrophies(stats), 1), `Average over ${runs} runs. A run is won at ${maxTrophies} trophies.`),
      total('Win rate', 'D1', stats && percent(stats.wins, runs), `= ${stats?.wins} won / ${runs} runs.`),
      total('Average final day', 'E1', stats && number(stats.finalDay, 1), `Average final day over ${runs} runs.`),
    ]} />
    <div className="after labs"><section><h2 className="title">Trophies per run{!stats && <small>{empty}</small>}</h2><Columns name="Trophies" unit="Trophies" list={Array.from({ length: maxTrophies + 1 }, (_, n) => { const value = stats?.trophies[n] ?? 0; return { id: n, value, name: String(n), text: value ? String(value) : '', on: n === maxTrophies && value > 0, fx: stats ? say(`${value} of ${runs} runs ended with ${n} trophies.`) : `${n} trophies: ${empty}.` } })} /></section>
      <section><h2 className="title">Bought on day 1</h2><Cells name="Day1" empty={empty} rows={stats?.firstDay.slice(0, listed) ?? []} id={row => row.id} cols={[itemCol, ...shared('item')]} /></section>
      <section><h2 className="title">Items in the final tower</h2><Cells name="Final" empty={empty} rows={stats?.finalItems.slice(0, listed) ?? []} id={row => row.id} cols={[itemCol, ...shared('item')]} /></section>
      <section><h2 className="title">Packs</h2><Cells name="Packs" empty={empty} rows={stats?.packs ?? []} id={row => row.id} cols={[{ key: 'pack', head: 'Pack', cell: ({ id }) => <Tag pack={packs.find(pack => pack.id === id)?.display_name ?? id} /> }, ...shared('pack')]} /></section></div>
    <h2 className="title labs-title">Averages by day</h2><Cells name="Days" empty={empty} rows={stats?.days ?? []} id={row => String(row.day)} cols={[
      { key: 'day', head: 'Day', cell: row => row.day },
      { key: 'runs', head: 'Runs', title: 'Runs that reached this day', value: row => row.runs, cell: row => row.runs, fx: row => say(`${row.runs} of ${runs} runs reached day ${row.day}.`) },
      { key: 'won', head: 'Fights won', value: row => row.won / row.runs, bar: true, cell: row => percent(row.won, row.runs), fx: row => say(`= ${row.won} won / ${row.runs} fights on day ${row.day}.`) },
      { key: 'level', head: 'Level', value: row => row.level, cell: row => number(row.level, 1) },
      { key: 'hp', head: 'Max HP', value: row => row.hp, cell: row => number(row.hp) },
      { key: 'spent', head: 'Gold spent', value: row => row.spent, cell: row => <Gold value={row.spent} /> },
      { key: 'rerolls', head: 'Rerolls', value: row => row.rerolls, cell: row => number(row.rerolls, 1) },
      { key: 'bought', head: 'Items bought', value: row => row.bought, cell: row => number(row.bought, 1) },
    ]} />
    <h2 className="title">Latest end builds</h2><Cells name="Builds" empty={empty} rows={stats?.builds.slice(0, listed) ?? []} id={row => row.id} cols={[
      { key: 'ended', head: 'Date', cell: row => days.format(row.ended) },
      { key: 'trophies', head: 'Trophies', value: row => row.trophies, bar: true, cell: row => row.trophies, fx: row => say(`${row.trophies} trophies, ${row.trophies === maxTrophies ? 'won' : 'lost'} on day ${row.day}.`) },
      { key: 'day', head: 'Final day', value: row => row.day, cell: row => row.day },
      { key: 'hp', head: 'Max HP', value: row => row.hp, cell: row => number(row.hp) },
      { key: 'tower', head: 'Tower', cell: row => <span className="faces">{row.items.map((placed, n) => { const entry = placed && find(placed.id); return entry && <a key={n} href={pathOf(entry)} title={entry.name} aria-label={`${entry.name}, ${stars(placed.star)}`}><img src={entry.image!} alt="" />{placed.star > 0 && <small>{placed.star}★</small>}</a> })}</span> },
      { key: 'open', head: 'Simulator', cell: row => <a className="open" href="/sim/combat/" onClick={() => open(row)}>Open in Combat <ArrowRight /></a> },
    ]} /></>
}
