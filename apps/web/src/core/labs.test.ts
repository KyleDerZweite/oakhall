import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { find, packs } from './data'
import { averageTrophies } from './labs'
import { mockStats } from './labs-mock'

for (const mode of ['casual', 'ranked'] as const) test(`mock data for ${mode} adds up and uses real items`, () => {
  const stats = mockStats(mode)
  assert.deepEqual(stats, mockStats(mode))
  const sum = (list: number[]) => list.reduce((total, value) => total + value, 0)
  assert.equal(sum(stats.trophies), stats.runs)
  assert.equal(stats.builds.length, stats.runs)
  assert.equal(stats.trophies[10], stats.wins)
  assert.ok(Math.abs(averageTrophies(stats) - sum(stats.builds.map(({ trophies }) => trophies)) / stats.runs) < 1e-9)
  assert.equal(stats.days[0].runs, stats.runs)
  assert.equal(sum(stats.days.map(({ won }) => won)), sum(stats.builds.map(({ trophies }) => trophies)))
  for (const { id, runs, wins } of [...stats.firstDay, ...stats.finalItems]) assert.ok(find(id)?.item && wins <= runs && runs <= stats.runs, id)
  for (const { id } of stats.packs) assert.ok(packs.some(pack => pack.id === id), id)
})
