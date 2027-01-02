import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { uiIcon } from './data'
import { ranks } from './faq'
import { allRuns, fewRuns, lastWeek, maxTrophies, mockText, oakspire, rankIcon, rankOf, sampleNote, startRank, together, trophyNote, trophyRange, verdict, winNote, winRange, type PlayerStats, type Progress } from './oakspire'
import { oakspireState } from './oakspire-store'

const sum = (list: number[]) => list.reduce((total, value) => total + value, 0)
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)

test('no runs give zeros instead of broken averages', () => {
  const none = { runs: 0, wins: 0, trophies: 0, squares: 0, finalDay: 0 }
  assert.deepEqual(allRuns({ casual: none, ranked: none }), none)
})

test('the catalog has a flag for every rank and the other icons of the pages', () => {
  for (const icon of [...ranks.map(rank => rankIcon(rankOf(rank.from))), 'trophy', 'casual', 'ranked', 'melee_damage', 'cooldown', 'health', 'level', 'gold']) assert.ok(uiIcon(icon), icon)
  assert.deepEqual(ranks.map(({ from }) => rankOf(from)), ranks.map(({ name }) => name))
  assert.equal(startRank.name, 'Bronze')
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

test('the last 7 days are calendar days', () => {
  const day = (n: number, trophies: number): Progress => ({ ...group([trophies]), date: n * 86400_000, mode: 'ranked', rating: 1000 + n })
  assert.deepEqual(lastWeek([day(0, 2), day(6, 4), day(7, 6), day(30, 10)]).map(({ runs, trophies }) => [runs, trophies]), [[1, 2], [2, 3], [2, 5], [1, 10]])
})

test('ranges guard zero runs, accept fight win counts, and clamp bounds', () => {
  const empty = { runs: 0, wins: 0, trophies: 0, squares: 0 }
  assert.equal(trophyRange(empty), undefined)
  assert.equal(winRange({ runs: 0, wins: 0 }), undefined)
  assert.equal(winRange({ runs: -1, wins: 0 }), undefined)
  const [low, high] = winRange({ runs: 10, wins: 6 })!
  assert.ok(low >= 0 && low < 0.6 && high > 0.6 && high <= 1)
  const [tLow, tHigh] = trophyRange(group([0, maxTrophies]))!
  assert.equal(tLow, 0)
  assert.equal(tHigh, maxTrophies)
})

test('formula-bar mock prefix and small-sample uncertainty notes cover every bucket', () => {
  assert.equal(mockText(true, 'Bronze.'), 'Mock data. Bronze.')
  assert.equal(mockText(false, 'Bronze.'), 'Bronze.')

  assert.equal(sampleNote(0), '')
  assert.equal(sampleNote(1), 'One run says very little.')
  assert.equal(sampleNote(fewRuns - 1), 'Only a few runs, so this can be chance.')
  assert.equal(sampleNote(fewRuns), '')

  assert.equal(trophyNote({ runs: 0, wins: 0, trophies: 0, squares: 0 }), '')
  assert.equal(trophyNote(group([8])), 'One run says very little.')
  assert.match(trophyNote(group([6, 8, 10])), /^Only a few runs, so this can be chance\. The true average is probably between /)
  assert.match(trophyNote(group(Array(fewRuns).fill(7))), /^The true average is probably between /)

  assert.equal(winNote({ runs: 0, wins: 0 }), '')
  assert.match(winNote({ runs: 1, wins: 1 }), /^One run says very little\. The true rate is probably between \d+% and 100%\.$/)
  assert.match(winNote({ runs: fewRuns - 1, wins: 10 }), /^Only a few runs, so this can be chance\. The true rate is probably between \d+% and \d+%\.$/)
  assert.match(winNote({ runs: fewRuns, wins: 10 }), /^The true rate is probably between \d+% and \d+%\.$/)
})

test('oakspire store state cleanly distinguishes loading, failure, mock, hidden mock, and live runs', () => {
  const none = { runs: 0, wins: 0, trophies: 0, squares: 0, finalDay: 0 }
  const sampleStats: PlayerStats = {
    source: 'live', updated: 0, game: '0.9.9', rank: startRank,
    totals: { casual: group([8]), ranked: none }, recent: group([8]),
    trophies: Array(maxTrophies + 1).fill(0), firstDay: [], finalItems: [], packs: [], days: [], progress: [], runs: [],
  }
  assert.deepEqual(oakspireState({}), { stats: undefined, mock: false, fake: false, failed: undefined, empty: 'Loading' })
  assert.deepEqual(oakspireState({ failed: true }), { stats: undefined, mock: false, fake: false, failed: true, empty: oakspire.empty })
  assert.deepEqual(oakspireState({ answer: { mock: true, stats: sampleStats } }), { stats: sampleStats, mock: true, fake: true, failed: undefined, empty: oakspire.empty })
  assert.deepEqual(oakspireState({ answer: { mock: true, stats: sampleStats }, hidden: true }), { stats: undefined, mock: false, fake: true, failed: undefined, empty: oakspire.empty })
  assert.deepEqual(oakspireState({ answer: { mock: true, stats: null } }), { stats: undefined, mock: false, fake: false, failed: undefined, empty: oakspire.empty })
  assert.deepEqual(oakspireState({ answer: { mock: false, stats: sampleStats }, hidden: true }), { stats: sampleStats, mock: false, fake: false, failed: undefined, empty: oakspire.empty })
  assert.deepEqual(oakspireState({ answer: { mock: false, stats: null } }), { stats: undefined, mock: false, fake: false, failed: undefined, empty: oakspire.empty })
})
