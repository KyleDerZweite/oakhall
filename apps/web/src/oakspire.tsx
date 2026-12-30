import { useState, type ReactNode } from 'react'
import { ArrowRight, Download, ExternalLink } from 'lucide-react'
import { actions, combatSnapshot } from './core/combat'
import { find, number, packs, pathOf, stars, uiIcon } from './core/data'
import { clearMock, loadMock, useOakspire } from './core/oakspire-store'
import { allRuns, download, fewRuns, lastWeek, maxTrophies, oakspire, project, rankIcon, startRank, recentRuns, trophyRange, verdict, winRange, type EndBuild, type ModeTotals, type Outcome, type Progress, type RunMode, type Share } from './core/oakspire'
import { ranks } from './core/faq'
import { toast } from './core/toast'
import { Choice, Hint, Tag } from './core/ui'
import { Cells, Columns, fx, Head, type Col } from './sheet'
import { Totals } from './sims'

const modes = [{ value: 'casual', name: 'Casual' }, { value: 'ranked', name: 'Ranked' }] as const
const percent = (part: number, all: number) => number(100 * part / all, 1) + '%'
const listed = 25
const modeName = (mode: RunMode) => mode === 'casual' ? 'Casual' : 'Ranked'
const dates = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Puts the tower of a run into the Combat page. Runs do not have perks, slots and Shield yet. */
function open({ day, hp, level, items }: EndBuild) {
  const before = combatSnapshot()
  actions.mode('duel')
  actions.day(day)
  actions.tower('player', () => ({ hp, level, shield: undefined, shock: 20, perks: [], meets: {}, items, kinds: Array(6).fill('normal') }))
  toast('Your tower was replaced. Perks, slots and Shield from the run are not included.', () => actions.restore(before))
}

/** A name with its icon from the game. Icons that the catalog does not have are left out. */
const Named = ({ icon, children }: { icon: string; children: ReactNode }) => { const image = uiIcon(icon); return <span className="with-icon">{image && <img src={image} alt="" />}{children}</span> }
/** The formula bar is read on its own, so it repeats that the numbers are fake. */
function useStats() {
  const now = useOakspire()
  return { ...now, runs: now.stats ? allRuns(now.stats.totals).runs : 0, say: (text: string) => (now.mock ? 'Mock data. ' : '') + text }
}

/** What the averages can be worth, for the formula bar. */
const sure = (group: Outcome) => {
  const range = trophyRange(group)
  return !range ? 'One run says very little.' : `${group.runs < fewRuns ? 'Only a few runs, so this can be chance. ' : ''}The true average is probably between ${number(range[0], 1)} and ${number(range[1], 1)}.`
}
const sureWin = (group: Outcome) => { const [low, high] = winRange(group)!; return `The true rate is probably between ${number(low * 100)}% and ${number(high * 100)}%.` }

/** Title and settings that all Oakspire pages share. */
function Bar({ title, sub, children }: { title: string; /** The page has a larger title of its own. */ sub?: boolean; children?: ReactNode }) {
  const { mock, fake, failed } = useOakspire()
  return <div className="toolbar player-bar">{sub ? <h2>{title}</h2> : <h1>{title}</h1>}{children}
    {fake && <button type="button" className="quiet" onClick={mock ? clearMock : loadMock}>{mock ? 'Clear mock data' : 'Load mock data'}</button>}<b role="status">{mock ? 'Mock data. These runs are fake.' : failed && 'The runs could not be loaded.'}</b></div>
}

function Profile() {
  const { stats, say } = useStats()
  const rank = stats?.rank ?? startRank, flag = uiIcon(rankIcon(rank.name))
  return <section className="profile"><img src={oakspire.image} alt="" width="1254" height="1254" /><div>
    <div className="profile-name"><h1>{oakspire.name}</h1><Hint label={project.title} href={project.path}><b>{oakspire.tagline}</b><p>{oakspire.about}</p><small>Contact: {oakspire.contact}</small><a className="open" href={project.path}>{project.link} <ArrowRight /></a></Hint></div>
    <dl><div {...fx('Player!A1', `${rank.name} with a rating of ${number(rank.rating)}.`)}><dt>Rank</dt><dd>{flag && <img src={flag} alt="" />}{rank.name}</dd></div>
      <div {...fx('Player!B1', say(`Rating: ${number(rank.rating)}. ${rank.change ? `${rank.change > 0 ? 'Up' : 'Down'} ${number(Math.abs(rank.change))}` : 'No change'} in the last 7 days.`))}><dt>Rating</dt><dd>{number(rank.rating)}<small className={rank.change > 0 ? 'better' : rank.change < 0 ? 'worse' : 'dim'}>{rank.change > 0 ? '+' : rank.change < 0 ? '-' : '±'}{number(Math.abs(rank.change))} in 7 days</small></dd></div></dl>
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

/** Average trophies over time. Few runs a day jump a lot, so the line covers seven calendar days. Dots are single days. */
function Trend({ mode, children }: { mode: RunMode; children?: ReactNode }) {
  const { stats, say, empty } = useStats()
  const list = stats?.progress.filter(day => day.mode === mode) ?? []
  const smooth = lastWeek(list), ranges = smooth.map(week => trophyRange(week) ?? [week.trophies, week.trophies] as const)
  const low = Math.floor(Math.min(maxTrophies - 2, ...ranges.map(([from]) => from), ...list.map(({ trophies }) => trophies)))
  const x = (n: number) => (n + .5) / list.length * 100, y = (value: number) => (maxTrophies - value) / (maxTrophies - low) * 100
  const path = (values: number[]) => values.map((value, n) => `${x(n)},${y(value)}`)
  const title = <h2 className="title"><Named icon="trophy">Average trophies in {modeName(mode)}, 7 days</Named>{!stats && <small>{empty}</small>}{children}</h2>
  if (!list.length) return <section>{title}<p className="dim">{empty}</p></section>
  return <section>{title}<div className="trend"><span aria-hidden>{maxTrophies}</span><span aria-hidden>{low}</span><div>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><polygon points={[...path(ranges.map(([, to]) => to)), ...path(ranges.map(([from]) => from)).reverse()].join(' ')} /><polyline points={path(smooth.map(({ trophies }) => trophies)).join(' ')} /></svg>
    <ol>{list.map((day, n) => <li key={day.date} style={{ '--day': y(day.trophies) + '%', '--week': y(smooth[n].trophies) + '%' } as React.CSSProperties} {...fx(`Trend!B${n + 1}`, say(`${dates.format(day.date)}: ${number(day.trophies, 1)} on this day, ${number(smooth[n].trophies, 1)} on average across ${smooth[n].runs} run${smooth[n].runs === 1 ? '' : 's'} in the 7 days ending then. ${sure(smooth[n])}`))}><i /><b />{n % 7 === 0 && <small>{dates.format(day.date)}</small>}</li>)}</ol></div></div></section>
}

type ModeRow = ModeTotals & { mode: RunMode; name: string }
const totalCols = (say: (text: string) => string): Col<ModeTotals>[] => [
  { key: 'runs', head: 'Runs', value: row => row.runs, cell: row => number(row.runs) },
  { key: 'trophies', head: <Named icon="trophy">Avg trophies</Named>, title: 'Average trophies per run', value: row => row.trophies, bar: true, cell: row => number(row.trophies, 1), fx: row => say(`Average over ${row.runs} ${row.runs === 1 ? 'run' : 'runs'}. A run is won at ${maxTrophies} trophies. ${sure(row)}`) },
  { key: 'won', head: <Named icon="melee_damage">Win rate</Named>, value: row => row.wins / row.runs, cell: row => percent(row.wins, row.runs), fx: row => say(`= ${row.wins} won / ${row.runs} runs = ${percent(row.wins, row.runs)}. ${sureWin(row)}`) },
  { key: 'final', head: <Named icon="cooldown">Avg final day</Named>, value: row => row.finalDay, cell: row => number(row.finalDay, 1) },
]

export function Overview() {
  const { stats, runs, say, empty } = useStats()
  const all = stats && allRuns(stats.totals)
  const total = (name: string, at: string, value: string | undefined, text: string, icon?: string) => ({ name, icon: icon && uiIcon(icon), at: `Player!${at}`, value: value ?? '-', say: value === undefined ? `${name}: ${empty}.` : say(text) })
  const recent = stats?.recent.runs ? stats.recent : undefined
  // The colors are those of the Ranked rating table, for the current rank.
  const rank = ranks.find(({ name }) => name === (stats?.rank ?? startRank).name) ?? ranks[0]
  const rows: ModeRow[] = stats ? modes.map(({ value, name }) => ({ mode: value, name, ...stats.totals[value] })).filter(row => row.runs) : []
  return <div className="player"><Profile /><div><Bar title="Player stats" sub />
    <Totals list={[
      total('Runs', 'B1', all?.runs.toLocaleString('en'), `${stats?.totals.casual.runs} Casual + ${stats?.totals.ranked.runs} Ranked runs. Last run on ${stats && dates.format(stats.updated)}.`),
      total(`Last ${recentRuns} Casual runs`, 'C1', recent && number(recent.trophies, 1), `${recent && number(recent.trophies, 1)} trophies on average in the last ${recent?.runs} Casual runs. ${recent && sure(recent)}`, 'trophy'),
      total('Average trophies', 'D1', runs ? number(all!.trophies, 1) : undefined, `Average over ${runs} runs in both modes. ${all && sure(all)}`, 'trophy'),
      total('Win rate', 'E1', runs ? percent(all!.wins, runs) : undefined, `= ${all?.wins} won / ${runs} runs in both modes. ${runs && sureWin(all!)}`, 'melee_damage'),
    ]} />
    <h2 className="title">Casual and Ranked</h2><Cells name="Modes" empty={empty} rows={rows} id={row => row.name} cols={[{ key: 'mode', head: 'Mode', cell: row => <Named icon={row.mode}>{row.name}</Named> }, ...totalCols(say) as Col<ModeRow>[]]} />
    <Trend mode="casual"><a href="/oakspire/progress/">Progress <ArrowRight /></a></Trend>
    <section><h2 className="title"><Named icon="trophy">Trophies per run</Named>{!stats && <small>{empty}</small>}</h2><Columns name="Trophies" unit="Trophies" list={Array.from({ length: maxTrophies + 1 }, (_, n) => {
      const value = stats?.trophies[n] ?? 0, change = rank.change[n]
      return { id: n, value, name: String(n), text: value ? String(value) : '', change, fx: (stats ? say(`${value} of ${runs} runs ended with ${n} trophies.`) : `${n} trophies: ${empty}.`) + ` In ${rank.name}, a Ranked run like this changes the rating by ${signed(change)}.` }
    })} /></section></div></div>
}

const signed = (value: number) => { const text = number(value, 1); return text === '-0' ? '0' : value > 0 && text !== '0' ? '+' + text : text }
/** How often something was picked and how those runs ended. `late` marks things that only long runs can have. */
function useShares(what: string, late = false): Col<Share>[] {
  const { stats, runs, say } = useStats()
  const average = stats ? allRuns(stats.totals).trophies : 0
  const weak = (row: Share) => row.runs < fewRuns
  return [
    { key: 'runs', head: 'Runs', width: 150, title: `Runs with this ${what}`, value: row => row.runs, bar: true, cell: row => number(row.runs), fx: row => say(`${row.runs} of ${runs} runs, ${percent(row.runs, runs)}.`) },
    { key: 'share', head: 'Share', width: 90, type: 'extra', value: row => row.runs, cell: row => percent(row.runs, runs) },
    { key: 'trophies', head: <Named icon="trophy">Avg trophies</Named>, width: 150, title: `Average trophies of runs with this ${what}`, weak, value: row => row.trophies, cell: row => number(row.trophies, 1), fx: row => say(`Average over ${row.runs} ${row.runs === 1 ? 'run' : 'runs'}. ${sure(row)}`) },
    { key: 'against', head: 'vs. average', width: 130, title: 'Average trophies compared with the average of all runs', weak, value: row => late ? undefined : row.trophies - average, cell: row => late ? <span className="dim">-</span> : <span className={['worse', undefined, 'better'][verdict(row, average) + 1]}>{signed(row.trophies - average)}</span>,
      fx: row => say(`= ${number(row.trophies, 1)} - ${number(average, 1)} (average of all runs). ${weak(row) ? `Fewer than ${fewRuns} runs, so this can be chance.` : verdict(row, average) ? `Clearly ${verdict(row, average) > 0 ? 'above' : 'below'} average.` : 'This can be chance.'}`) },
    { key: 'won', head: 'Win rate', width: 110, title: `Won runs with this ${what}`, weak, value: row => row.wins / row.runs, cell: row => percent(row.wins, row.runs), fx: row => say(`= ${row.wins} won / ${row.runs} runs = ${percent(row.wins, row.runs)}. ${sureWin(row)}${late ? ' Late items appear only in long runs, so they look better here than they are.' : ''}`) },
  ]
}
const itemCol: Col<Share> = { key: 'item', head: 'Item', cell: ({ id }) => { const entry = find(id); return entry ? <a className="name" href={pathOf(entry)}><img src={entry.image!} alt="" /><span>{entry.name}</span></a> : id } }
const packCol: Col<Share> = { key: 'pack', head: 'Pack', cell: ({ id }) => <Tag pack={packs.find(pack => pack.id === id)?.display_name ?? id} /> }
const moments = [{ value: 'firstDay', name: 'Bought on day 1' }, { value: 'finalItems', name: 'In the final tower' }] as const

export function PickedItems() {
  const { stats, empty } = useStats()
  const [when, setWhen] = useState<typeof moments[number]['value']>('firstDay')
  const shares = useShares('item', when === 'finalItems')
  return <><Bar title="Picked items"><Choice label="When" value={when} options={[...moments]} onChange={setWhen} /></Bar><Cells name="Picks" empty={empty} rows={stats?.[when] ?? []} id={row => row.id} cols={[itemCol, ...shares]} /></>
}

export function PickedPacks() {
  const { stats, empty } = useStats()
  const shares = useShares('pack')
  return <><Bar title="Picked packs" /><Cells name="Packs" empty={empty} rows={stats?.packs ?? []} id={row => row.id} cols={[packCol, ...shares]} /></>
}

/** How the player itself changes over time. */
export function ProgressPage() {
  const { stats, say, empty } = useStats()
  const [mode, setMode] = useState<RunMode>('casual')
  return <><Bar title="Progress"><Choice label="Mode" value={mode} options={[...modes]} onChange={setMode} /></Bar><Trend mode={mode} />
    <Cells name="Progress" empty={empty} rows={stats?.progress.filter(day => day.mode === mode).reverse() ?? []} id={row => String(row.date)} cols={[
      { key: 'date', head: 'Date', width: 100, cell: row => dates.format(row.date) },
      ...totalCols(say) as Col<Progress>[],
      // Casual has no rating, but the column stays so that the table keeps its layout.
      { key: 'rating', head: 'Rating', width: 110, value: row => row.rating ?? undefined, cell: row => row.rating === null ? <span className="dim">-</span> : number(row.rating) },
    ]} /></>
}

export function Days() {
  const { stats, runs, say, empty } = useStats()
  return <><Bar title="Averages by run day" /><Cells name="Days" empty={empty} rows={stats?.days ?? []} id={row => String(row.day)} cols={[
      { key: 'day', head: 'Day', cell: row => row.day },
      { key: 'runs', head: 'Runs', title: 'Runs that reached this day', value: row => row.runs, cell: row => row.runs, fx: row => { const before = stats!.days.filter(({ day }) => day < row.day), sum = (key: 'endedWon' | 'endedLost') => before.reduce((all, day) => all + day[key], 0); return say(`${row.runs} of ${runs} runs reached day ${row.day}. Before that, ${sum('endedWon')} were won and ${sum('endedLost')} lost, so late days show only the runs that were left.`) } },
      { key: 'endedWon', head: 'Runs won', title: 'Runs that were won on this day', type: 'extra', value: row => row.endedWon, cell: row => row.endedWon },
      { key: 'endedLost', head: 'Runs lost', title: 'Runs that were lost on this day', type: 'extra', value: row => row.endedLost, cell: row => row.endedLost },
      { key: 'won', head: <Named icon="melee_damage">Fights won</Named>, value: row => row.won / row.runs, bar: true, cell: row => percent(row.won, row.runs), fx: row => say(`= ${row.won} won / ${row.runs} fights on day ${row.day}.`) },
      { key: 'level', head: <Named icon="level">Level</Named>, value: row => row.level, cell: row => number(row.level, 1) },
      { key: 'hp', head: <Named icon="health">Max HP</Named>, value: row => row.hp, cell: row => number(row.hp) },
      { key: 'spent', head: <Named icon="gold">Gold spent</Named>, value: row => row.spent, cell: row => number(row.spent, 1) },
      { key: 'rerolls', head: 'Rerolls', value: row => row.rerolls, cell: row => number(row.rerolls, 1) },
      { key: 'bought', head: 'Items bought', value: row => row.bought, cell: row => number(row.bought, 1) },
    ]} /></>
}

export function Runs() {
  const { stats, say, empty } = useStats()
  const [mode, setMode] = useState<RunMode | 'all'>('all')
  return <><Bar title="Latest runs"><Choice label="Mode" value={mode} options={[{ value: 'all', name: 'All' }, ...modes]} onChange={setMode} /></Bar><Cells name="Builds" empty={empty} rows={stats?.runs.filter(run => mode === 'all' || run.mode === mode) ?? []} limit={listed} id={row => row.id} cols={[
      { key: 'ended', head: 'Date', title: 'Date', width: 80, find: row => dates.format(row.ended), cell: row => dates.format(row.ended) },
      { key: 'mode', head: 'Mode', title: 'Mode', width: 110, find: row => modeName(row.mode), cell: row => <Named icon={row.mode}>{modeName(row.mode)}</Named> },
      { key: 'trophies', head: <Named icon="trophy">Trophies</Named>, title: 'Trophies', width: 120, find: row => row.trophies, value: row => row.trophies, bar: true, cell: row => row.trophies, fx: row => say(`${row.trophies} trophies, ${row.trophies === maxTrophies ? 'won' : 'lost'} on day ${row.day}.`) },
      { key: 'day', head: <Named icon="cooldown">Final day</Named>, title: 'Final day', width: 120, find: row => row.day, value: row => row.day, cell: row => row.day },
      { key: 'hp', head: <Named icon="health">Max HP</Named>, title: 'Max HP', width: 110, find: row => row.hp, value: row => row.hp, cell: row => number(row.hp) },
      { key: 'tower', head: 'Final tower', title: 'Final tower', find: row => row.items.flatMap(placed => placed ? find(placed.id)?.name ?? placed.id : []).join(', '), cell: row => <span className="faces">{row.items.map((placed, n) => { const entry = placed && find(placed.id); return entry && <a key={n} href={pathOf(entry)} title={entry.name} aria-label={`${entry.name}, ${stars(placed.star)}`}><img src={entry.image!} alt="" />{placed.star > 0 && <small>{placed.star}★</small>}</a> })}</span> },
      { key: 'open', head: 'Simulator', width: 160, cell: row => <a className="open" href="/sim/combat/" onClick={() => open(row)}>Open in Combat <ArrowRight /></a> },
    ]} /></>
}
