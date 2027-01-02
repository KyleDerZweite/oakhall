import { useState, type ReactNode } from 'react'
import { ArrowRight, Download, ExternalLink } from 'lucide-react'
import { actions, combatSnapshot } from './core/combat'
import { find, number, packs, pathOf, stars, uiIcon, version } from './core/data'
import { clearMock, loadMock, useOakspire } from './core/oakspire-store'
import { allRuns, download, fewRuns, lastWeek, maxTrophies, mockText, oakspire, project, rankIcon, recentRuns, sampleNote, startRank, trophyNote, trophyRange, verdict, winNote, type DayStats, type EndBuild, type ModeTotals, type Progress, type RunMode, type Share } from './core/oakspire'
import { ranks } from './core/faq'
import { toast } from './core/toast'
import { Choice, Hint, Tag } from './core/ui'
import { Cells, Columns, fx, Head, type Col } from './sheet'
import { Totals } from './sims'

const modes = [{ value: 'casual', name: 'Casual' }, { value: 'ranked', name: 'Ranked' }] as const
const percent = (part: number, all: number) => all > 0 ? number(100 * part / all, 1) + '%' : '0%'
const listed = 25
const modeName = (mode: RunMode) => mode === 'casual' ? 'Casual' : 'Ranked'
const dates = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const noteSuffix = (runs: number) => { const note = sampleNote(runs); return note ? ` ${note}` : '' }

/** Puts the tower of a run into the Combat page. Runs do not have perks, slots and Shield yet. */
function open({ day, hp, level, items }: EndBuild, mock: boolean) {
  const before = combatSnapshot()
  actions.mode('duel')
  actions.day(day)
  actions.tower('player', () => ({ hp, level, shield: undefined, shock: 20, perks: [], meets: {}, items, kinds: Array(6).fill('normal') }))
  toast(`${mock ? 'Loaded a mock run into your tower.' : 'Your tower was replaced.'} Perks, slots and Shield from the run are not included.`, () => actions.restore(before))
}

/** A name with its icon from the game. Icons that the catalog does not have are left out. */
const Named = ({ icon, children }: { icon: string; children: ReactNode }) => { const image = uiIcon(icon); return <span className="with-icon">{image && <img src={image} alt="" />}{children}</span> }
/** The formula bar is read on its own, so it repeats that the numbers are fake. */
function useStats() {
  const now = useOakspire()
  return { ...now, runs: now.stats ? allRuns(now.stats.totals).runs : 0, say: (text: string) => mockText(now.mock, text) }
}

/** Title and settings that all Oakspire pages share. */
function Bar({ title, sub, children }: { title: string; /** The page has a larger title of its own. */ sub?: boolean; children?: ReactNode }) {
  const { stats, mock, fake, failed } = useOakspire()
  const scope = stats && !mock ? `Live runs · Game ${stats.game}` : `Game ${stats?.game ?? version}`
  const status = mock ? 'Mock data. These runs are fake.' : failed ? 'The runs could not be loaded.' : fake ? 'Mock data hidden.' : ''
  return <div className="toolbar player-bar" data-mock={mock || undefined}>{sub ? <h2>{title}</h2> : <h1>{title}</h1>}{children}
    {fake && <button type="button" className="quiet" onClick={mock ? clearMock : loadMock}>{mock ? 'Clear mock data' : 'Load mock data'}</button>}
    <b role="status" data-state={failed ? 'error' : mock ? 'mock' : fake ? 'hidden' : undefined}>{status}</b>
    <small>{scope}</small></div>
}

function Profile() {
  const { stats, mock, failed, empty } = useStats()
  const rank = stats?.rank ?? startRank, flag = uiIcon(rankIcon(rank.name))
  const hasRanked = !!stats && stats.totals.ranked.runs > 0
  const change = `${rank.change ? `${rank.change > 0 ? 'Up' : 'Down'} ${number(Math.abs(rank.change))}` : 'No change'} in the last 7 days.`
  const rankFx = failed ? `${rank.name} (${number(rank.rating)}). The runs could not be loaded.`
    : !stats ? `${rank.name} (${number(rank.rating)}). ${empty === oakspire.empty ? 'Starting rank until there are Ranked runs.' : `${empty}.`}`
    : mock ? `${rank.name} with a rating of ${number(rank.rating)}. Starting rank; mock runs end at this rating.`
    : hasRanked ? `${rank.name} with a rating of ${number(rank.rating)}.`
    : `${rank.name} (${number(rank.rating)}). Starting rank until there are Ranked runs.`
  const ratingFx = failed ? `Rating: ${number(rank.rating)}. The runs could not be loaded.`
    : !stats ? `Rating: ${number(rank.rating)}. ${empty === oakspire.empty ? 'No Ranked runs loaded.' : `${empty}.`}`
    : mock ? `Rating: ${number(rank.rating)}. Mock data: ${change}`
    : hasRanked ? `Rating: ${number(rank.rating)}. ${change}`
    : `Rating: ${number(rank.rating)}. Starting rating until there are Ranked runs.`
  return <section className="profile"><img src={oakspire.image} alt="" width="1254" height="1254" /><div>
    <div className="profile-name"><h1>{oakspire.name}</h1><Hint label={project.title} href={project.path}><b>{oakspire.tagline}</b><p>{oakspire.about}</p><small>Contact: {oakspire.contact}</small><a className="open" href={project.path}>{project.link} <ArrowRight /></a></Hint></div>
    <dl><div tabIndex={0} {...fx('Player!A1', rankFx)}><dt>Rank</dt><dd>{flag && <img src={flag} alt="" />}{rank.name}</dd></div>
      <div tabIndex={0} {...fx('Player!B1', ratingFx)}><dt>Rating</dt><dd>{number(rank.rating)}<small className={mock ? 'dim' : rank.change > 0 ? 'better' : rank.change < 0 ? 'worse' : 'dim'}>{rank.change > 0 ? '+' : rank.change < 0 ? '-' : '±'}{number(Math.abs(rank.change))} in 7 days{mock ? ' (mock)' : ''}</small></dd></div></dl>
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
  const [active, setActive] = useState(0)
  const list = stats?.progress.filter(day => day.mode === mode) ?? []
  const smooth = lastWeek(list), ranges = smooth.map(week => trophyRange(week) ?? [week.trophies, week.trophies] as const)
  const low = Math.floor(Math.min(maxTrophies - 2, ...ranges.map(([from]) => from), ...list.map(({ trophies }) => trophies)))
  const x = (n: number) => (n + .5) / list.length * 100, y = (value: number) => (maxTrophies - value) / (maxTrophies - low) * 100
  const path = (values: number[]) => values.map((value, n) => `${x(n)},${y(value)}`)
  const safe = list.length ? Math.min(active, list.length - 1) : 0
  const move = (event: React.KeyboardEvent<HTMLOListElement>) => {
    if (!list.length) return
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
  const title = <h2 className="title"><Named icon="trophy">Average trophies in {modeName(mode)}, 7 days</Named>{!stats && <small>{empty}</small>}{children}</h2>
  if (!list.length) return <section>{title}<p className="dim">{empty}</p></section>
  const allWeak = smooth.every(week => week.runs < fewRuns)
  return <section>{title}<div className="trend" data-weak={allWeak || undefined}><span aria-hidden>{maxTrophies}</span><span aria-hidden>{low}</span><div>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><polygon points={[...path(ranges.map(([, to]) => to)), ...path(ranges.map(([from]) => from)).reverse()].join(' ')} />{smooth.length > 1 && smooth.slice(1).map((week, n) => <line key={list[n + 1].date} x1={x(n)} y1={y(smooth[n].trophies)} x2={x(n + 1)} y2={y(week.trophies)} data-weak={smooth[n].runs < fewRuns || week.runs < fewRuns || undefined} />)}</svg>
    <ol aria-label={`Average trophies in ${modeName(mode)}, 7 days`} onKeyDown={move}>{list.map((day, n) => <li key={day.date} tabIndex={n === safe ? 0 : -1} data-weak={smooth[n].runs < fewRuns || undefined} onFocus={() => setActive(n)} style={{ '--day': y(day.trophies) + '%', '--week': y(smooth[n].trophies) + '%' } as React.CSSProperties} {...fx(`Trend!B${n + 1}`, say(`${dates.format(day.date)}: ${number(day.trophies, 1)} across ${day.runs} ${day.runs === 1 ? 'run' : 'runs'} on this day, ${number(smooth[n].trophies, 1)} on average across ${smooth[n].runs} ${smooth[n].runs === 1 ? 'run' : 'runs'} in the 7 days ending then. ${trophyNote(smooth[n])}`))}><i /><b />{n % 7 === 0 && <small>{dates.format(day.date)}</small>}</li>)}</ol></div></div></section>
}

type ModeRow = ModeTotals & { mode: RunMode; name: string }
const totalCols = (say: (text: string) => string): Col<ModeTotals>[] => {
  const weak = (row: ModeTotals) => row.runs < fewRuns
  return [
    { key: 'runs', head: 'Runs', title: 'Runs', value: row => row.runs, cell: row => number(row.runs), fx: row => say(`${number(row.runs)} ${row.runs === 1 ? 'run' : 'runs'}.`) },
    { key: 'trophies', head: <Named icon="trophy">Avg trophies</Named>, title: 'Average trophies per run', weak, value: row => row.runs ? row.trophies : undefined, bar: true, cell: row => row.runs ? number(row.trophies, 1) : '-', fx: row => say(`Average over ${row.runs} ${row.runs === 1 ? 'run' : 'runs'}. A run is won at ${maxTrophies} trophies. ${trophyNote(row)}`) },
    { key: 'won', head: <Named icon="melee_damage">Win rate</Named>, title: 'Win rate', weak, value: row => row.runs ? row.wins / row.runs : undefined, cell: row => row.runs ? percent(row.wins, row.runs) : '-', fx: row => say(`= ${row.wins} won / ${row.runs} ${row.runs === 1 ? 'run' : 'runs'} = ${percent(row.wins, row.runs)}. ${winNote(row)}`) },
    { key: 'final', head: <Named icon="cooldown">Avg final day</Named>, title: 'Average final day', weak, value: row => row.runs ? row.finalDay : undefined, cell: row => row.runs ? number(row.finalDay, 1) : '-', fx: row => say(`Average final day over ${row.runs} ${row.runs === 1 ? 'run' : 'runs'}.${noteSuffix(row.runs)}`) },
  ]
}

export function Overview() {
  const { stats, mock, runs, say, empty } = useStats()
  const all = stats && allRuns(stats.totals)
  const total = (name: string, at: string, value: string | undefined, text: string, icon?: string, weak?: boolean) => ({ name, icon: icon && uiIcon(icon), at: `Player!${at}`, value: value ?? '-', weak, say: value === undefined ? `${name}: ${empty}.` : say(text) })
  const recent = stats?.recent.runs ? stats.recent : undefined
  // The colors are those of the Ranked rating table, for the current rank.
  const rank = ranks.find(({ name }) => name === (stats?.rank ?? startRank).name) ?? ranks[0]
  const rows: ModeRow[] = stats ? modes.map(({ value, name }) => ({ mode: value, name, ...stats.totals[value] })).filter(row => row.runs) : []
  return <div className="player"><Profile /><div><Bar title="Player stats" sub />
    <Totals list={[
      total('Runs', 'C1', all?.runs.toLocaleString('en'), `${stats?.totals.casual.runs} Casual + ${stats?.totals.ranked.runs} Ranked ${mock ? 'fake ' : 'live '}runs in game ${stats?.game}. Last run on ${stats && dates.format(stats.updated)}.`),
      total(`Last ${recentRuns} Casual runs`, 'D1', recent && number(recent.trophies, 1), `${recent && number(recent.trophies, 1)} trophies on average in the last ${recent?.runs} Casual ${recent?.runs === 1 ? 'run' : 'runs'}. ${recent && trophyNote(recent)}`, 'trophy', !!recent && recent.runs < fewRuns),
      total('Average trophies', 'E1', runs ? number(all!.trophies, 1) : undefined, `Average over ${runs} ${runs === 1 ? 'run' : 'runs'} in both modes. ${all && trophyNote(all)}`, 'trophy', runs > 0 && runs < fewRuns),
      total('Win rate', 'F1', runs ? percent(all!.wins, runs) : undefined, `= ${all?.wins} won / ${runs} ${runs === 1 ? 'run' : 'runs'} in both modes. ${all && winNote(all)}`, 'melee_damage', runs > 0 && runs < fewRuns),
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
  const lateNote = late ? ' Late items appear only in long runs, so they look better here than they are.' : ''
  return [
    { key: 'runs', head: 'Runs', width: 150, title: `Runs with this ${what}`, value: row => row.runs, bar: true, cell: row => number(row.runs), fx: row => say(`${row.runs} of ${runs} runs, ${percent(row.runs, runs)}.`) },
    { key: 'share', head: 'Share', width: 90, title: 'Share of all runs', type: 'extra', value: row => row.runs, cell: row => percent(row.runs, runs), fx: row => say(`= ${row.runs} / ${runs} runs = ${percent(row.runs, runs)}.`) },
    { key: 'trophies', head: <Named icon="trophy">Avg trophies</Named>, width: 150, title: `Average trophies of runs with this ${what}`, weak, value: row => row.trophies, cell: row => number(row.trophies, 1), fx: row => say(`Average over ${row.runs} ${row.runs === 1 ? 'run' : 'runs'}. ${trophyNote(row)}${lateNote}`) },
    { key: 'against', head: 'vs. average', width: 130, title: 'Average trophies compared with the average of all runs', weak, value: row => late ? undefined : row.trophies - average, cell: row => late ? <span className="dim">-</span> : <span className={['worse', undefined, 'better'][verdict(row, average) + 1]}>{signed(row.trophies - average)}</span>,
      fx: row => say(`= ${number(row.trophies, 1)} - ${number(average, 1)} (average of all runs). ${weak(row) ? `Fewer than ${fewRuns} runs, so this can be chance.` : verdict(row, average) ? `Clearly ${verdict(row, average) > 0 ? 'above' : 'below'} average.` : 'This can be chance.'}`) },
    { key: 'won', head: 'Win rate', width: 110, title: `Won runs with this ${what}`, weak, value: row => row.runs ? row.wins / row.runs : undefined, cell: row => row.runs ? percent(row.wins, row.runs) : '-', fx: row => say(`= ${row.wins} won / ${row.runs} ${row.runs === 1 ? 'run' : 'runs'} = ${percent(row.wins, row.runs)}. ${winNote(row)}${lateNote}`) },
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
      { key: 'rating', head: 'Rating', title: 'Rating after the last Ranked run', width: 110, value: row => row.rating ?? undefined, cell: row => row.rating === null ? <span className="dim">-</span> : number(row.rating), fx: row => say(`Rating after the last Ranked run on ${dates.format(row.date)}: ${number(row.rating!)}.`) },
    ]} /></>
}

export function Days() {
  const { stats, runs, say, empty } = useStats()
  const weak = (row: DayStats) => row.runs < fewRuns
  return <><Bar title="Averages by run day" /><Cells name="Days" empty={empty} rows={stats?.days ?? []} id={row => String(row.day)} cols={[
      { key: 'day', head: 'Day', cell: row => row.day },
      { key: 'runs', head: 'Runs', title: 'Runs that reached this day', value: row => row.runs, cell: row => row.runs, fx: row => { const before = stats!.days.filter(({ day }) => day < row.day), sum = (key: 'endedWon' | 'endedLost') => before.reduce((all, day) => all + day[key], 0); return say(`${row.runs} of ${runs} runs reached day ${row.day}. Before that, ${sum('endedWon')} were won and ${sum('endedLost')} lost, so late days show only the runs that were left.`) } },
      { key: 'endedWon', head: 'Runs won', title: 'Runs that were won on this day', type: 'extra', value: row => row.endedWon, cell: row => row.endedWon, fx: row => say(`${number(row.endedWon)} ${row.endedWon === 1 ? 'run' : 'runs'} won on day ${row.day}.`) },
      { key: 'endedLost', head: 'Runs lost', title: 'Runs that were lost on this day', type: 'extra', value: row => row.endedLost, cell: row => row.endedLost, fx: row => say(`${number(row.endedLost)} ${row.endedLost === 1 ? 'run' : 'runs'} lost on day ${row.day}.`) },
      { key: 'won', head: <Named icon="melee_damage">Fights won</Named>, title: 'Fights won on this day', weak, value: row => row.runs ? row.won / row.runs : undefined, bar: true, cell: row => row.runs ? percent(row.won, row.runs) : '-', fx: row => say(`= ${row.won} won / ${row.runs} ${row.runs === 1 ? 'fight' : 'fights'} on day ${row.day} = ${percent(row.won, row.runs)}. ${winNote({ runs: row.runs, wins: row.won })}`) },
      { key: 'level', head: <Named icon="level">Level</Named>, title: 'Average level on this day', weak, value: row => row.level, cell: row => number(row.level, 1), fx: row => say(`Average level over ${row.runs} ${row.runs === 1 ? 'run' : 'runs'} on day ${row.day}.${noteSuffix(row.runs)}`) },
      { key: 'hp', head: <Named icon="health">Max HP</Named>, title: 'Average max HP on this day', weak, value: row => row.hp, cell: row => number(row.hp), fx: row => say(`Average max HP over ${row.runs} ${row.runs === 1 ? 'run' : 'runs'} on day ${row.day}.${noteSuffix(row.runs)}`) },
      { key: 'spent', head: <Named icon="gold">Gold spent</Named>, title: 'Average gold spent on this day', weak, value: row => row.spent, cell: row => number(row.spent, 1), fx: row => say(`Average gold spent over ${row.runs} ${row.runs === 1 ? 'run' : 'runs'} on day ${row.day}.${noteSuffix(row.runs)}`) },
      { key: 'rerolls', head: 'Rerolls', title: 'Average rerolls on this day', weak, value: row => row.rerolls, cell: row => number(row.rerolls, 1), fx: row => say(`Average rerolls over ${row.runs} ${row.runs === 1 ? 'run' : 'runs'} on day ${row.day}.${noteSuffix(row.runs)}`) },
      { key: 'bought', head: 'Items bought', title: 'Average items bought on this day', weak, value: row => row.bought, cell: row => number(row.bought, 1), fx: row => say(`Average items bought over ${row.runs} ${row.runs === 1 ? 'run' : 'runs'} on day ${row.day}.${noteSuffix(row.runs)}`) },
    ]} /></>
}

export function Runs() {
  const { stats, mock, say, empty } = useStats()
  const [mode, setMode] = useState<RunMode | 'all'>('all')
  return <><Bar title="Latest runs"><Choice label="Mode" value={mode} options={[{ value: 'all', name: 'All' }, ...modes]} onChange={setMode} /></Bar><Cells name="Builds" empty={empty} rows={stats?.runs.filter(run => mode === 'all' || run.mode === mode) ?? []} limit={listed} id={row => row.id} cols={[
      { key: 'ended', head: 'Date', title: 'Date', width: 80, find: row => dates.format(row.ended), cell: row => dates.format(row.ended) },
      { key: 'mode', head: 'Mode', title: 'Mode', width: 110, find: row => modeName(row.mode), cell: row => <Named icon={row.mode}>{modeName(row.mode)}</Named> },
      { key: 'trophies', head: <Named icon="trophy">Trophies</Named>, title: 'Trophies', width: 120, find: row => row.trophies, value: row => row.trophies, bar: true, cell: row => row.trophies, fx: row => say(`${row.trophies} trophies, ${row.trophies === maxTrophies ? 'won' : 'lost'} on day ${row.day} (game ${row.game}).`) },
      { key: 'day', head: <Named icon="cooldown">Final day</Named>, title: 'Final day', width: 120, find: row => row.day, value: row => row.day, cell: row => row.day, fx: row => say(`Ended on day ${row.day} at level ${row.level} in ${modeName(row.mode)} (game ${row.game}).`) },
      { key: 'hp', head: <Named icon="health">Max HP</Named>, title: 'Max HP', width: 110, find: row => row.hp, value: row => row.hp, cell: row => number(row.hp), fx: row => say(`Max HP ${number(row.hp)} at level ${row.level} on day ${row.day}.`) },
      { key: 'tower', head: 'Final tower', title: 'Final tower', find: row => row.items.flatMap(placed => placed ? find(placed.id)?.name ?? placed.id : []).join(', '), cell: row => <span className="faces">{row.items.map((placed, n) => { const entry = placed && find(placed.id); return entry && <a key={n} href={pathOf(entry)} title={entry.name} aria-label={`${entry.name}, ${stars(placed.star)}`}><img src={entry.image!} alt="" />{placed.star > 0 && <small>{placed.star}★</small>}</a> })}</span> },
      { key: 'open', head: 'Simulator', width: 160, cell: row => <a className="open" href="/sim/combat/" onClick={() => open(row, mock)}>Open in Combat <ArrowRight /></a> },
    ]} /></>
}
