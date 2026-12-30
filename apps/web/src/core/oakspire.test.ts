import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { find, packs, uiIcon } from './data'
import { allRuns, rankIcon } from './oakspire'
import { mockStats } from './oakspire-mock'

const sum = (list: number[]) => list.reduce((total, value) => total + value, 0)
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)

test('mock data adds up and uses real items', () => {
  const stats = mockStats(), all = allRuns(stats.totals)
  assert.deepEqual(stats, mockStats())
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
  const none = { runs: 0, wins: 0, trophies: 0, finalDay: 0 }
  assert.deepEqual(allRuns({ casual: none, ranked: none }), none)
})

test('the catalog has a flag for every rank and the other icons of the pages', () => {
  const ranks = ['Bronze', 'Silver', 'Gold', 'Emerald', 'Diamond', 'Master', 'Grandmaster']
  for (const icon of [...ranks.map(rankIcon), 'trophy', 'casual', 'ranked', 'melee_damage', 'cooldown', 'health', 'level', 'gold']) assert.ok(uiIcon(icon), icon)
})
