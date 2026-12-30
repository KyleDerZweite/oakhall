import { useState, type ReactNode } from 'react'
import { ArrowRight, Download, ExternalLink } from 'lucide-react'
import { actions, combatSnapshot } from './core/combat'
import { find, number, packs, pathOf, stars, uiIcon } from './core/data'
import { clearMock, loadMock, useOakspire } from './core/oakspire-store'
import { allRuns, download, maxTrophies, oakspire, project, rankIcon, type EndBuild, type ModeTotals, type RunMode, type Share } from './core/oakspire'
import { toast } from './core/toast'
import { Choice, Hint, Tag } from './core/ui'
import { Cells, Columns, fx, Head, type Col } from './sheet'
import { Totals } from './sims'

const modes = [{ value: 'casual', name: 'Casual' }, { value: 'ranked', name: 'Ranked' }] as const
const percent = (part: number, all: number) => number(100 * part / all, 1) + '%'
const listed = 25
const modeName = (mode: RunMode) => mode === 'casual' ? 'Casual' : 'Ranked'
const dates = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Puts the tower of a run into the Combat page. */
function open({ day, hp, level, items }: EndBuild) {
  const before = combatSnapshot()
  actions.mode('duel')
  actions.day(day)
  actions.tower('player', () => ({ hp, level, shield: undefined, shock: 20, perks: [], meets: {}, items, kinds: Array(6).fill('normal') }))
  toast('Your tower was replaced.', () => actions.restore(before))
}

const { empty } = oakspire
/** A name with its icon from the game. Icons that the catalog does not have are left out. */
const Named = ({ icon, children }: { icon: string; children: ReactNode }) => { const image = uiIcon(icon); return <span className="with-icon">{image && <img src={image} alt="" />}{children}</span> }
/** The formula bar is read on its own, so it repeats that the numbers are fake. */
function useStats() {
  const now = useOakspire()
  return { ...now, runs: now.stats ? allRuns(now.stats.totals).runs : 0, say: (text: string) => (now.mock ? 'Mock data. ' : '') + text }
}

/** Title and settings that all Oakspire pages share. */
function Bar({ title, sub, children }: { title: string; /** The page has a larger title of its own. */ sub?: boolean; children?: ReactNode }) {
  const { mock } = useOakspire()
  return <div className="toolbar player-bar">{sub ? <h2>{title}</h2> : <h1>{title}</h1>}{children}
    <button type="button" className="quiet" onClick={mock ? clearMock : loadMock}>{mock ? 'Clear mock data' : 'Load mock data'}</button><b role="status">{mock && 'Mock data. These runs are fake.'}</b></div>
}

function Profile() {
  const { stats, say } = useStats()
  const rank = stats?.rank, flag = rank && uiIcon(rankIcon(rank.name))
  return <section className="profile"><img src={oakspire.image} alt="" width="1254" height="1254" /><div>
    <div className="profile-name"><h1>{oakspire.name}</h1><Hint label={project.title} href={project.path}><b>{oakspire.tagline}</b><p>{oakspire.about}</p><small>Contact: {oakspire.contact}</small><a className="open" href={project.path}>{project.link} <ArrowRight /></a></Hint></div>
    <dl><div {...fx('Player!A1', rank ? say(`${rank.name} with a rating of ${number(rank.rating)}.`) : `Rank: ${empty}.`)}><dt>Rank</dt><dd>{flag && <img src={flag} alt="" />}{rank ? rank.name : '-'}</dd></div>
      <div><dt>Rating</dt><dd>{rank ? number(rank.rating) : '-'}</dd></div></dl>
    <a href={oakspire.steam} target="_blank" rel="noreferrer"><img src="/links/steam.svg" alt="" />Steam profile <ExternalLink /></a>
    <a href={download.path}><Download />{download.title}</a></div></section>
}

/** Where the Download bot button leads. */
export const Caught = () => <><div className="toolbar"><h1>{download.title}</h1></div>
  <div className="missing caught"><strong {...fx('Download!A1', '= DOWNLOAD(bot) = Nice try!')}>{download.result}</strong><p>{download.text}</p><p>{download.joke}</p></div>
  <h2 className="title">And Oakspire?</h2><div className="missing caught"><p>{download.permission}</p><a className="open" href={project.path}>{project.link} <ArrowRight /></a><a className="open" href="/oakspire/">Back to Oakspire</a></div></>

/** Explains the project behind the account. */
export const Project = () => <><Head title={project.title}><a href="/oakspire/">Back to Oakspire</a></Head>
  <div className="faq-table"><Cells name="Project" rows={[...project.rows, { title: 'Contact', text: oakspire.contact, link: undefined }]} id={row => row.title} cols={[
    { key: 'title', head: 'Question', type: 'question', cell: row => <h2>{row.title}</h2> },
    { key: 'text', head: 'Answer', type: 'wrap', cell: row => <>{row.text}{row.link && <> <a className="mention" href={row.link.url} target="_blank" rel="noreferrer">{row.link.name}</a></>}</> },
  ]} /></div></>

type ModeRow = ModeTotals & { mode: RunMode; name: string }
const totalCols = (say: (text: string) => string): Col<ModeTotals>[] => [
  { key: 'runs', head: 'Runs', value: row => row.runs, cell: row => number(row.runs) },
  { key: 'trophies', head: <Named icon="trophy">Avg trophies</Named>, title: 'Average trophies per run', value: row => row.trophies, bar: true, cell: row => number(row.trophies, 1), fx: row => say(`Average over ${row.runs} ${row.runs === 1 ? 'run' : 'runs'}. A run is won at ${maxTrophies} trophies.`) },
  { key: 'won', head: <Named icon="melee_damage">Win rate</Named>, value: row => row.wins / row.runs, cell: row => percent(row.wins, row.runs), fx: row => say(`= ${row.wins} won / ${row.runs} runs = ${percent(row.wins, row.runs)}.`) },
  { key: 'final', head: <Named icon="cooldown">Avg final day</Named>, value: row => row.finalDay, cell: row => number(row.finalDay, 1) },
]

export function Overview() {
  const { stats, runs, say } = useStats()
  const all = stats && allRuns(stats.totals)
  const total = (name: string, at: string, value: string | undefined, text: string, icon?: string) => ({ name, icon: icon && uiIcon(icon), at: `Player!${at}`, value: value ?? '-', say: value === undefined ? `${name}: ${empty}.` : say(text) })
  const rows: ModeRow[] = stats ? modes.map(({ value, name }) => ({ mode: value, name, ...stats.totals[value] })).filter(row => row.runs) : []
  return <div className="player"><Profile /><div><Bar title="Player stats" sub />
    <Totals list={[
      total('Runs', 'B1', all?.runs.toLocaleString('en'), `${stats?.totals.casual.runs} Casual + ${stats?.totals.ranked.runs} Ranked runs.`),
      total('Average trophies', 'C1', all && number(all.trophies, 1), `Average over ${runs} runs in both modes.`, 'trophy'),
      total('Win rate', 'D1', all && percent(all.wins, runs), `= ${all?.wins} won / ${runs} runs in both modes.`, 'melee_damage'),
      total('Average final day', 'E1', all && number(all.finalDay, 1), `Average last day of ${runs} runs in both modes.`, 'cooldown'),
    ]} />
    <h2 className="title">Casual and Ranked</h2><Cells name="Modes" empty={empty} rows={rows} id={row => row.name} cols={[{ key: 'mode', head: 'Mode', cell: row => <Named icon={row.mode}>{row.name}</Named> }, ...totalCols(say) as Col<ModeRow>[]]} />
    <section><h2 className="title"><Named icon="trophy">Trophies per run</Named>{!stats && <small>{empty}</small>}</h2><Columns name="Trophies" unit="Trophies" list={Array.from({ length: maxTrophies + 1 }, (_, n) => {
      const value = stats?.trophies[n] ?? 0
      return { id: n, value, name: String(n), text: value ? String(value) : '', on: n === maxTrophies && value > 0, fx: stats ? say(`${value} of ${runs} runs ended with ${n} trophies.`) : `${n} trophies: ${empty}.` }
    })} /></section></div></div>
}

/** How often something was picked and how often it won. */
function useShares(what: string): Col<Share>[] {
  const { runs, say } = useStats()
  return [
    { key: 'runs', head: 'Runs', width: 170, title: `Runs with this ${what}`, value: row => row.runs, bar: true, cell: row => number(row.runs), fx: row => say(`${row.runs} of ${runs} runs, ${percent(row.runs, runs)}.`) },
    { key: 'share', head: 'Share', width: 120, value: row => row.runs, cell: row => percent(row.runs, runs) },
    { key: 'won', head: 'Win rate', width: 130, title: `Won runs with this ${what}`, value: row => row.wins / row.runs, cell: row => percent(row.wins, row.runs), fx: row => say(`= ${row.wins} won / ${row.runs} runs = ${percent(row.wins, row.runs)}.`) },
  ]
}
const itemCol: Col<Share> = { key: 'item', head: 'Item', cell: ({ id }) => { const entry = find(id); return entry ? <a className="name" href={pathOf(entry)}><img src={entry.image!} alt="" /><span>{entry.name}</span></a> : id } }
const packCol: Col<Share> = { key: 'pack', head: 'Pack', cell: ({ id }) => <Tag pack={packs.find(pack => pack.id === id)?.display_name ?? id} /> }
const moments = [{ value: 'firstDay', name: 'Bought on day 1' }, { value: 'finalItems', name: 'In the final tower' }] as const

export function PickedItems() {
  const { stats } = useStats()
  const [when, setWhen] = useState<typeof moments[number]['value']>('firstDay')
  const shares = useShares('item')
  return <><Bar title="Picked items"><Choice label="When" value={when} options={[...moments]} onChange={setWhen} /></Bar><Cells name="Picks" empty={empty} rows={stats?.[when] ?? []} id={row => row.id} cols={[itemCol, ...shares]} /></>
}

export function PickedPacks() {
  const { stats } = useStats()
  const shares = useShares('pack')
  return <><Bar title="Picked packs" /><Cells name="Packs" empty={empty} rows={stats?.packs ?? []} id={row => row.id} cols={[packCol, ...shares]} /></>
}

/** How the player itself changes from one calendar day to the next. */
export function ProgressPage() {
  const { stats, say } = useStats()
  const [mode, setMode] = useState<RunMode>('casual')
  const list = stats?.progress.filter(day => day.mode === mode) ?? []
  // Few runs a day jump a lot, so the chart shows the average of all runs in the last seven days with runs.
  const smooth = list.map((_, n) => { const own = list.slice(Math.max(0, n - 6), n + 1), runs = own.reduce((sum, day) => sum + day.runs, 0); return { runs, trophies: own.reduce((sum, day) => sum + day.trophies * day.runs, 0) / runs } })
  const rows = list.map((day, n) => ({ ...day, smooth: smooth[n] }))
  const fresh = (n: number) => n > 0 && rows[n].version !== rows[n - 1].version
  return <><Bar title="Progress"><Choice label="Mode" value={mode} options={[...modes]} onChange={setMode} /></Bar>
    <section><h2 className="title"><Named icon="trophy">Average trophies, last 7 days</Named>{!stats && <small>{empty}</small>}</h2>{rows.length > 0 ? <Columns name="Trend" unit="Day" list={rows.map((row, n) => ({ id: row.date, value: row.smooth.trophies, name: n % 7 ? '' : dates.format(row.date), text: n % 7 ? '' : number(row.smooth.trophies, 1), on: fresh(n), fx: say(`${dates.format(row.date)}, version ${row.version}${fresh(n) ? ' (new)' : ''}: ${number(row.smooth.trophies, 1)} trophies on average in the last ${row.smooth.runs} ${modeName(mode)} runs.`) }))} /> : <p className="dim">{empty}</p>}</section>
    <Cells name="Progress" empty={empty} rows={[...rows].reverse()} id={row => String(row.date)} cols={[
      { key: 'date', head: 'Date', width: 100, cell: row => dates.format(row.date) },
      { key: 'version', head: 'Version', cell: row => row.version },
      ...totalCols(say) as Col<typeof rows[number]>[],
      // Casual has no rating, but the column stays so that the table keeps its layout.
      { key: 'rating', head: 'Rating', width: 110, value: row => row.rating ?? undefined, cell: row => row.rating === null ? <span className="dim">-</span> : number(row.rating) },
    ]} /></>
}

export function Days() {
  const { stats, runs, say } = useStats()
  return <><Bar title="Averages by run day" /><Cells name="Days" empty={empty} rows={stats?.days ?? []} id={row => String(row.day)} cols={[
      { key: 'day', head: 'Day', cell: row => row.day },
      { key: 'runs', head: 'Runs', title: 'Runs that reached this day', value: row => row.runs, cell: row => row.runs, fx: row => say(`${row.runs} of ${runs} runs reached day ${row.day}.`) },
      { key: 'won', head: <Named icon="melee_damage">Fights won</Named>, value: row => row.won / row.runs, bar: true, cell: row => percent(row.won, row.runs), fx: row => say(`= ${row.won} won / ${row.runs} fights on day ${row.day}.`) },
      { key: 'level', head: <Named icon="level">Level</Named>, value: row => row.level, cell: row => number(row.level, 1) },
      { key: 'hp', head: <Named icon="health">Max HP</Named>, value: row => row.hp, cell: row => number(row.hp) },
      { key: 'spent', head: <Named icon="gold">Gold spent</Named>, value: row => row.spent, cell: row => number(row.spent, 1) },
      { key: 'rerolls', head: 'Rerolls', value: row => row.rerolls, cell: row => number(row.rerolls, 1) },
      { key: 'bought', head: 'Items bought', value: row => row.bought, cell: row => number(row.bought, 1) },
    ]} /></>
}

export function Runs() {
  const { stats, say } = useStats()
  const [mode, setMode] = useState<RunMode | 'all'>('all')
  return <><Bar title="Latest runs"><Choice label="Mode" value={mode} options={[{ value: 'all', name: 'All' }, ...modes]} onChange={setMode} /></Bar><Cells name="Builds" empty={empty} rows={stats?.runs.filter(run => mode === 'all' || run.mode === mode) ?? []} limit={listed} id={row => row.id} cols={[
      { key: 'ended', head: 'Date', title: 'Date', width: 90, find: row => dates.format(row.ended), cell: row => dates.format(row.ended) },
      { key: 'mode', head: 'Mode', title: 'Mode', width: 120, find: row => modeName(row.mode), cell: row => <Named icon={row.mode}>{modeName(row.mode)}</Named> },
      { key: 'trophies', head: <Named icon="trophy">Trophies</Named>, title: 'Trophies', width: 130, find: row => row.trophies, value: row => row.trophies, bar: true, cell: row => row.trophies, fx: row => say(`${row.trophies} trophies, ${row.trophies === maxTrophies ? 'won' : 'lost'} on day ${row.day}.`) },
      { key: 'day', head: <Named icon="cooldown">Final day</Named>, title: 'Final day', width: 130, find: row => row.day, value: row => row.day, cell: row => row.day },
      { key: 'hp', head: <Named icon="health">Max HP</Named>, title: 'Max HP', width: 130, find: row => row.hp, value: row => row.hp, cell: row => number(row.hp) },
      { key: 'tower', head: 'Final tower', title: 'Final tower', find: row => row.items.flatMap(placed => placed ? find(placed.id)?.name ?? placed.id : []).join(', '), cell: row => <span className="faces">{row.items.map((placed, n) => { const entry = placed && find(placed.id); return entry && <a key={n} href={pathOf(entry)} title={entry.name} aria-label={`${entry.name}, ${stars(placed.star)}`}><img src={entry.image!} alt="" />{placed.star > 0 && <small>{placed.star}★</small>}</a> })}</span> },
      { key: 'open', head: 'Simulator', width: 170, cell: row => <a className="open" href="/sim/combat/" onClick={() => open(row)}>Open in Combat <ArrowRight /></a> },
    ]} /></>
}
