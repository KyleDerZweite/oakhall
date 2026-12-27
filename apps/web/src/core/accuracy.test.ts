import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { bands, groups, overall } from './accuracy'

test('the pinned replay covers all duels and counts The Oak separately', async () => {
  const { default: report } = await import('@oakhall/simulator/accuracy')
  const { revision } = await import('@oakhall/data/source')
  const checkout = process.env.OAKENTOWER_RS ?? join(import.meta.dirname, '../../../../../oakentower-rs')
  const upstream = JSON.parse(execFileSync('git', ['-C', checkout, 'show', revision + ':data/accuracy.json'], { encoding: 'utf8' }))
  const { health, ...totals } = report
  assert.deepEqual(totals, upstream)
  assert.ok(health.matched <= health.count)
  for (const encounter of [totals.combat, totals.oak]) {
    for (const b of [encounter.deterministic, encounter.stochastic]) {
      assert.ok(Object.values(b).every(x => Number.isSafeInteger(x) && x >= 0))
      assert.equal(b.count, bands.reduce((sum, [key]) => sum + b[key], 0))
      assert.equal(b.points, bands.reduce((sum, [key, , points]) => sum + b[key] * points, 0))
    }
  }
  assert.equal(totals.oak.deterministic.wrong_winner + totals.oak.stochastic.wrong_winner, 0)
  assert.ok(!('fights' in (await import('@oakhall/data')).default))
})

test('both breakdowns account for every result and point', () => {
  const [, deterministic, stochastic, duels, oak] = groups
  for (const key of Object.keys(overall) as (keyof typeof overall)[]) {
    assert.equal(deterministic[key] + stochastic[key], overall[key])
    assert.equal(duels[key] + oak[key], overall[key])
  }
})
