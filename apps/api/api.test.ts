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
  const noToken = start({ decode }).server
  assert.equal((await send(noToken, example)).status, 503)
  const noDecoder = start({ token: 'secret' }).server
  assert.equal((await send(noDecoder, example)).status, 503)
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

test('synthetic casual and ranked uploads populate all summary fields', async () => {
  const { server } = start({ token: 'secret', decode })
  const dayStart = Math.floor(Date.now() / 86400_000) * 86400_000
  const casual = run({
    id: 'casual-1',
    source: 'live',
    game: version,
    mode: 'casual',
    ended: dayStart + 1000,
    trophies: 10,
    day: 12,
    level: 8,
    hp: 3,
    packs: ['pack-a', 'pack-b'],
    first: ['item-1', 'item-2', 'item-1'],
    items: [{ id: 'item-1', star: 2, stats: {} }, null, { id: 'item-3', star: 1, stats: {} }, null, null, null],
    days: [
      { day: 1, won: true, level: 1, hp: 20, spent: 10, rerolls: 1, bought: 3 },
      { day: 12, won: true, level: 8, hp: 3, spent: 18, rerolls: 4, bought: 2 },
    ],
  })
  const ranked = run({
    id: 'ranked-1',
    source: 'live',
    game: version,
    mode: 'ranked',
    ended: dayStart + 2000,
    trophies: 6,
    day: 9,
    level: 7,
    hp: 0,
    packs: ['pack-b', 'pack-c'],
    first: ['item-2'],
    items: [{ id: 'item-2', star: 1, stats: {} }, { id: 'item-3', star: 1, stats: {} }, null, null, null, null],
    days: [
      { day: 1, won: false, level: 1, hp: 18, spent: 8, rerolls: 0, bought: 2 },
      { day: 9, won: false, level: 7, hp: 0, spent: 14, rerolls: 3, bought: 1 },
    ],
  })

  assert.equal((await send(server, casual, '?version=bot-1')).status, 201)
  assert.equal((await send(server, ranked, '?version=bot-2&rating=1250')).status, 201)

  const { mock, stats } = await answer(server)
  assert.equal(mock, false)
  assert.equal(stats.source, 'live')
  assert.equal(stats.game, version)
  assert.equal(stats.updated, ranked.ended)
  assert.deepEqual(stats.rank, { name: 'Silver', rating: 1250, change: 750 })
  assert.equal(stats.totals.casual.runs, 1)
  assert.equal(stats.totals.casual.wins, 1)
  assert.equal(stats.totals.casual.trophies, 10)
  assert.equal(stats.totals.casual.finalDay, 12)
  assert.equal(stats.totals.ranked.runs, 1)
  assert.equal(stats.totals.ranked.wins, 0)
  assert.equal(stats.totals.ranked.trophies, 6)
  assert.equal(stats.totals.ranked.finalDay, 9)
  assert.equal(stats.trophies[10], 1)
  assert.equal(stats.trophies[6], 1)
  assert.deepEqual(stats.firstDay.map(({ id, runs, wins }) => [id, runs, wins]), [
    ['item-2', 2, 1],
    ['item-1', 1, 1],
  ])
  assert.deepEqual(stats.finalItems.map(({ id, runs, wins }) => [id, runs, wins]), [
    ['item-3', 2, 1],
    ['item-1', 1, 1],
    ['item-2', 1, 0],
  ])
  assert.deepEqual(stats.packs.map(({ id, runs, wins }) => [id, runs, wins]), [
    ['pack-b', 2, 1],
    ['pack-a', 1, 1],
    ['pack-c', 1, 0],
  ])
  assert.deepEqual(stats.days, [
    { day: 1, runs: 2, won: 1, endedWon: 0, endedLost: 0, level: 1, hp: 19, spent: 9, rerolls: 0.5, bought: 2.5 },
    { day: 9, runs: 1, won: 0, endedWon: 0, endedLost: 1, level: 7, hp: 0, spent: 14, rerolls: 3, bought: 1 },
    { day: 12, runs: 1, won: 1, endedWon: 1, endedLost: 0, level: 8, hp: 3, spent: 18, rerolls: 4, bought: 2 },
  ])
  assert.deepEqual(stats.progress.map(({ date, mode, runs, rating }) => [date, mode, runs, rating]), [
    [dayStart, 'casual', 1, null],
    [dayStart, 'ranked', 1, 1250],
  ])
  assert.deepEqual(stats.runs.map(r => [r.id, r.version, r.mode, r.trophies, r.day, r.level, r.hp, r.ended]), [
    ['ranked-1', 'bot-2', 'ranked', 6, 9, 7, 0, ranked.ended],
    ['casual-1', 'bot-1', 'casual', 10, 12, 8, 3, casual.ended],
  ])
  assert.deepEqual(stats.runs[0].items, ranked.items)
  assert.deepEqual(stats.runs[1].items, casual.items)
  assert.deepEqual([...stats.runs[0].packs].sort(), ['pack-b', 'pack-c'])
  assert.deepEqual([...stats.runs[1].packs].sort(), ['pack-a', 'pack-b'])
})

test('ineligible and invalid summaries stay out of live totals and leave mock mode clean', async () => {
  const checkedDecode: Decode = bytes => {
    const raw = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
    if (raw.reject) throw new Error(String(raw.reject))
    return raw as unknown as ReturnType<Decode>
  }
  const { directory, server } = start({ token: 'secret', decode: checkedDecode })

  // Decoder rejections for incomplete, custom, or queue runs.
  for (const reason of ['incomplete run', 'custom run', 'queue run']) {
    assert.equal((await send(server, { reject: reason })).status, 422)
  }

  // Invalid or ineligible summary fields rejected before disk/db writes.
  const invalidSummaries: unknown[] = [
    run({ source: 'simulated' }),
    { ...run({ id: 'bad-source' }), source: 'other' },
    { ...run({ id: 'bad-mode' }), mode: 'custom' },
    { ...run({ id: 'bad-trophies-high' }), trophies: 11 },
    { ...run({ id: 'bad-trophies-float' }), trophies: 3.5 },
    { ...run({ id: 'bad-day' }), day: 0 },
    { ...run({ id: 'bad-ended' }), ended: Number.NaN },
    { ...run({ id: 'bad-level' }), level: -1 },
    { ...run({ id: 'bad-hp' }), hp: 1.5 },
    { ...run({ id: 'dup-pack' }), packs: ['a', 'a'] },
    { ...run({ id: 'bad-days' }), days: [{ day: 0, won: true, level: 1, hp: 10, spent: 0, rerolls: 0, bought: 0 }] },
    { ...run({ id: 'dup-days' }), days: [
      { day: 1, won: true, level: 1, hp: 10, spent: 0, rerolls: 0, bought: 0 },
      { day: 1, won: false, level: 1, hp: 10, spent: 0, rerolls: 0, bought: 0 },
    ] },
  ]
  for (const bad of invalidSummaries) {
    assert.equal((await send(server, bad)).status, 422)
  }
  assert.equal((await answer(server)).mock, true)
  assert.ok(!existsSync(join(directory, 'oakspire.db')) && !existsSync(join(directory, 'originals')))

  // Wrong game version is stored but stays out of live totals for the current version.
  assert.equal((await send(server, run({ id: 'old-version', game: 'v0' }))).status, 201)
  const afterOld = await answer(server)
  assert.equal(afterOld.mock, false)
  assert.equal(afterOld.stats, null)

  // A current-version live run appears alone in live totals.
  assert.equal((await send(server, run({ id: 'current-version', game: version }))).status, 201)
  const afterCurrent = await answer(server)
  assert.deepEqual(afterCurrent.stats.runs.map(r => r.id), ['current-version'])
})

test('no public route returns originals and GET /api/oakspire exposes only summary fields', async () => {
  const { server } = start({ token: 'secret', decode })
  const sent = { ...run({ id: 'private-run' }), trace: [{ step: 1, decision: 'secret' }] }
  assert.equal((await send(server, sent)).status, 201)

  for (const path of [
    '/api/oakspire/originals/private-run.otrr',
    '/originals/private-run.otrr',
    '/api/oakspire/runs',
    '/api/oakspire/runs/private-run',
  ]) {
    assert.equal((await server.fetch(new Request('http://localhost' + path))).status, 404, path)
  }

  const body = await answer(server)
  assert.deepEqual(Object.keys(body).sort(), ['mock', 'stats'])
  assert.deepEqual(Object.keys(body.stats).sort(), [
    'days', 'finalItems', 'firstDay', 'game', 'packs', 'progress', 'rank', 'recent', 'runs', 'source', 'totals', 'trophies', 'updated',
  ])
  assert.deepEqual(Object.keys(body.stats.runs[0]).sort(), [
    'day', 'ended', 'game', 'hp', 'id', 'items', 'level', 'mode', 'packs', 'source', 'trophies', 'version',
  ])
  assert.ok(!JSON.stringify(body).includes('decision'))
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
