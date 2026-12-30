import { afterEach, test } from 'bun:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { find, packs, version } from '@oakhall/web/data'
import { allRuns, recentRuns, startRank, type PlayerStats } from '@oakhall/web/oakspire'
import { api, type Decode } from './api'
import { add, open, type Run } from './db'
import { mockRuns } from './mock'
import { listedRuns, playerStats } from './stats'

const sum = (list: number[]) => list.reduce((total, value) => total + value, 0)
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)
const cleanup: (() => void)[] = []
afterEach(() => { for (const done of cleanup.splice(0)) done() })

type Server = ReturnType<typeof api>
/** The tests send runs as JSON in place of OTRR files. */
const decode: Decode = bytes => JSON.parse(new TextDecoder().decode(bytes))
function start(options: { token?: string; decode?: Decode } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'oakspire-')), server = api({ directory, game: version, ...options })
  cleanup.push(() => { server.close(); rmSync(directory, { recursive: true }) })
  return { directory, server }
}
const answer = async (server: Server) => await (await server.fetch(new Request('http://localhost/api/oakspire'))).json() as { mock: boolean; stats: PlayerStats }
const send = (server: Server, run: unknown, query = '?version=a', token = 'secret') => server.fetch(new Request('http://localhost/api/oakspire/runs' + query, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(run) }))
const [example] = mockRuns()
const run = (more: Partial<Run>): Run => ({ ...example, ...more })

test('without a real database, the mock data adds up and uses real items', async () => {
  const { server } = start()
  const { mock, stats } = await answer(server), all = allRuns(stats.totals)
  assert.ok(mock)
  assert.ok(stats.source === 'live' && stats.runs.every(run => run.source === 'live' && run.game === stats.game))
  assert.equal(stats.recent.runs, recentRuns)
  near(stats.recent.trophies, sum(stats.runs.filter(run => run.mode === 'casual').slice(0, recentRuns).map(run => run.trophies)) / recentRuns)
  assert.equal(sum(stats.days.map(({ endedWon }) => endedWon)), all.wins)
  assert.equal(sum(stats.days.map(({ endedLost }) => endedLost)), all.runs - all.wins)
  assert.equal(stats.runs.length, listedRuns)
  assert.equal(mockRuns().length, all.runs)
  assert.equal(sum(stats.trophies), all.runs)
  assert.equal(stats.trophies[10], all.wins)
  near(all.trophies, sum(mockRuns().map(({ trophies }) => trophies)) / all.runs)
  near(all.finalDay, sum(mockRuns().map(({ day }) => day)) / all.runs)
  assert.equal(sum(stats.days.map(({ won }) => won)), sum(mockRuns().map(({ trophies }) => trophies)))
  for (const mode of ['casual', 'ranked'] as const) {
    const days = stats.progress.filter(day => day.mode === mode), total = stats.totals[mode]
    assert.equal(mockRuns().filter(run => run.mode === mode).length, total.runs)
    assert.equal(sum(days.map(({ runs }) => runs)), total.runs)
    near(sum(days.map(({ runs, trophies }) => runs * trophies)) / total.runs, total.trophies)
  }
  const ratings = stats.progress.flatMap(day => day.rating ?? [])
  assert.equal(ratings.at(-1), startRank.rating)
  assert.ok(ratings.every(rating => rating >= 0), ratings.join(' '))
  for (const { id, runs, wins } of [...stats.firstDay, ...stats.finalItems]) assert.ok(find(id)?.item && wins <= runs && runs <= all.runs, id)
  for (const { id } of stats.packs) assert.ok(packs.some(pack => pack.id === id), id)
})

test('the first upload replaces the mock data and keeps the original', async () => {
  const { directory, server } = start({ token: 'secret', decode }), sent = run({ id: 'one' })
  assert.equal((await send(server, sent)).status, 201)
  const { mock, stats } = await answer(server)
  assert.deepEqual([mock, stats.runs.length, stats.runs[0].id, stats.runs[0].version], [false, 1, 'one', 'a'])
  assert.deepEqual(stats.runs[0].items, sent.items)
  assert.deepEqual([...stats.runs[0].packs].sort(), [...sent.packs].sort())
  assert.equal(readFileSync(join(directory, 'originals/one.otrr'), 'utf8'), JSON.stringify(sent))
  // The same file is fine, another one with this ID is not.
  assert.deepEqual(await (await send(server, sent)).json(), { id: 'one', added: false })
  assert.equal((await send(server, { ...sent, hp: 1 })).status, 409)
  assert.equal((await answer(server)).stats.runs.length, 1)
  // The real database wins after a restart.
  const again = api({ directory, game: version })
  assert.equal((await answer(again)).mock, false)
  again.close()
})

test('bad uploads change nothing', async () => {
  const off = start({ decode }).server
  assert.equal((await send(off, example)).status, 503)
  const { directory, server } = start({ token: 'secret', decode })
  assert.equal((await send(server, example, undefined, 'wrong')).status, 401)
  assert.equal((await send(server, example, '')).status, 400)
  assert.equal((await send(server, example, '?version=a&rating=500')).status, 400)
  assert.equal((await send(server, run({ mode: 'ranked' }))).status, 400)
  assert.equal((await send(server, run({ id: '../oops' }))).status, 422)
  assert.equal((await server.fetch(new Request('http://localhost/api/oakspire/runs?version=a', { method: 'POST', headers: { authorization: 'Bearer secret' }, body: 'no run' }))).status, 422)
  assert.equal((await answer(server)).mock, true)
  assert.ok(!existsSync(join(directory, 'oakspire.db')) && !existsSync(join(directory, 'originals')))
  assert.equal((await server.fetch(new Request('http://localhost/api/other'))).status, 404)
})

test('only live runs of the current game version count', () => {
  const db = open(':memory:')
  add(db, [run({ id: 'old', game: 'v0' }), run({ id: 'simulated', source: 'simulated' })])
  assert.equal(playerStats(db, version), null)
  add(db, [run({ id: 'new' })])
  assert.deepEqual(playerStats(db, version)?.runs.map(({ id }) => id), ['new'])
  db.close()
})

test('the rating change covers the last 7 days', () => {
  const at = (n: number) => n * 86400_000 + 3600_000
  const change = (now: number, ...ratings: [number, number][]) => {
    const db = open(':memory:')
    add(db, ratings.map(([n, rating]) => run({ id: String(n), mode: 'ranked', ended: at(n), rating })))
    const { rank } = playerStats(db, version, at(now))!
    db.close()
    return [rank.name, rank.rating, rank.change]
  }
  assert.deepEqual(change(10, [2, 900], [3, 950], [4, 1010]), ['Silver', 1010, 60])
  assert.deepEqual(change(10, [2, 900], [9, 840]), ['Bronze', 840, -60])
  assert.deepEqual(change(30, [2, 900], [9, 840]), ['Bronze', 840, 0])
  // The first Ranked run starts from the known rating.
  assert.deepEqual(change(10, [9, 530]), ['Bronze', 530, 30])
})
