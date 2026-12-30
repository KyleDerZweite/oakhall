import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { find, packs, uiIcon } from './data'
import { allRuns, byVersion, fewRuns, lastWeek, rankIcon, recentRuns, together, trophyRange, verdict, winRange, type Progress } from './oakspire'
import { mockStats } from './oakspire-mock'

const everything = { game: null, version: null }
const sum = (list: number[]) => list.reduce((total, value) => total + value, 0)
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)

test('mock data adds up and uses real items', () => {
  const stats = mockStats(everything), all = allRuns(stats.totals)
  assert.deepEqual(stats, mockStats(everything))
  assert.ok(stats.source === 'live' && stats.runs.every(run => run.source === 'live'))
  assert.equal(sum(stats.days.map(({ endedWon }) => endedWon)), all.wins)
  assert.equal(sum(stats.days.map(({ endedLost }) => endedLost)), all.runs - all.wins)
  assert.equal(stats.runs.length, all.runs)
  assert.equal(sum(stats.trophies), all.runs)
  assert.equal(stats.trophies[10], all.wins)
  near(all.trophies, sum(stats.runs.map(({ trophies }) => trophies)) / all.runs)
  near(all.finalDay, sum(stats.runs.map(({ day }) => day)) / all.runs)
  assert.equal(sum(stats.days.map(({ won }) => won)), sum(stats.runs.map(({ trophies }) => trophies)))
  for (const mode of ['casual', 'ranked'] as const) {
    const days = stats.progress.filter(day => day.mode === mode), total = stats.totals[mode]
    assert.equal(stats.runs.filter(run => run.mode === mode).length, total.runs)
    assert.equal(sum(days.map(({ runs }) => runs)), total.runs)
    near(sum(days.map(({ runs, trophies }) => runs * trophies)) / total.runs, total.trophies)
  }
  for (const { id, runs, wins } of [...stats.firstDay, ...stats.finalItems]) assert.ok(find(id)?.item && wins <= runs && runs <= all.runs, id)
  for (const { id } of stats.packs) assert.ok(packs.some(pack => pack.id === id), id)
})

test('no runs give zeros instead of broken averages', () => {
  const none = { runs: 0, wins: 0, trophies: 0, squares: 0, finalDay: 0 }
  assert.deepEqual(allRuns({ casual: none, ranked: none }), none)
})

test('the catalog has a flag for every rank and the other icons of the pages', () => {
  const ranks = ['Bronze', 'Silver', 'Gold', 'Emerald', 'Diamond', 'Master', 'Grandmaster']
  for (const icon of [...ranks.map(rankIcon), 'trophy', 'casual', 'ranked', 'melee_damage', 'cooldown', 'health', 'level', 'gold']) assert.ok(uiIcon(icon), icon)
})

test('a scope counts only its own runs, but progress and the run list stay complete', () => {
  const all = mockStats(everything), [game] = all.games, now = mockStats({ game, version: null })
  assert.equal(allRuns(now.totals).runs, all.runs.filter(run => run.game === game).length)
  assert.ok(allRuns(now.totals).runs < allRuns(all.totals).runs)
  assert.equal(sum(all.games.map(game => allRuns(mockStats({ game, version: null }).totals).runs)), all.runs.length)
  assert.deepEqual([now.runs, now.progress], [all.runs, all.progress])
  assert.equal(now.recent.runs, recentRuns)
  near(now.recent.trophies, sum(all.runs.filter(run => run.game === game && run.mode === 'casual').slice(0, recentRuns).map(run => run.trophies)) / recentRuns)
  assert.deepEqual(mockStats({ game, version: 'none' }).days, [])
})

const group = (values: number[]) => ({ runs: values.length, wins: values.filter(value => value === 10).length, trophies: sum(values) / values.length, squares: sum(values.map(value => value ** 2)) / values.length, finalDay: 10 })
test('ranges match known values and survive adding up', () => {
  const [low, high] = winRange({ ...group([10]), runs: 11, wins: 8 })!
  assert.deepEqual([Math.round(low * 100), Math.round(high * 100)], [43, 90])
  // Mean 6, sample variance 10, so 1.96 * sqrt(10 / 5).
  const range = trophyRange(group([2, 4, 6, 8, 10]))!
  near(range[0], 6 - 1.96 * Math.sqrt(2)); near(range[1], 6 + 1.96 * Math.sqrt(2))
  const [a, b] = [trophyRange(together([group([2, 4]), group([6, 8, 10])]))!, range]
  near(a[0], b[0]); near(a[1], b[1])
  assert.equal(trophyRange(group([10])), undefined)
})

test('few runs never count as better or worse', () => {
  assert.equal(verdict(group(Array(fewRuns - 1).fill(10)), 5), 0)
  assert.equal(verdict(group(Array(fewRuns).fill(10)), 5), 1)
  assert.equal(verdict(group(Array(fewRuns).fill(1)), 5), -1)
  assert.equal(verdict(group(Array.from({ length: 30 }, (_, n) => n % 11)), 5), 0)
})

test('the last 7 days are calendar days, and versions add up their days', () => {
  const day = (n: number, trophies: number, version = 'a'): Progress => ({ ...group([trophies]), date: n * 86400_000, mode: 'ranked', game: 'x', version, rating: 1000 + n })
  const list = [day(0, 2), day(6, 4), day(7, 6, 'b'), day(30, 10, 'b')]
  assert.deepEqual(lastWeek(list).map(({ runs, trophies }) => [runs, trophies]), [[1, 2], [2, 3], [2, 5], [1, 10]])
  assert.deepEqual(byVersion(list).map(({ version, runs, trophies, date, rating }) => [version, runs, trophies, date / 86400_000, rating]), [['a', 2, 3, 0, 1006], ['b', 2, 8, 7, 1030]])
})
