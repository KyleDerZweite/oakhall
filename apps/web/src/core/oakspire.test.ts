import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { uiIcon } from './data'
import { ranks } from './faq'
import { allRuns, fewRuns, lastWeek, rankIcon, rankOf, startRank, together, trophyRange, verdict, winRange, type Progress } from './oakspire'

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
