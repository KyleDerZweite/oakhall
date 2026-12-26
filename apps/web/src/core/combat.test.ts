import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildPath, readBuild, type Tower } from './combat'

const tower: Tower = { hp: 500, level: 2, shock: 20, perk: null, meets: {}, items: Array(6).fill(null), kinds: Array(6).fill('normal') }
const build = { mode: 'duel', day: 7, speed: 1, player: tower, opponent: { ...tower, hp: 900 }, fight: '26' } as const
const url = (path: string) => new URL(path, 'https://example.org')

test('a shared build stays in the fragment and takes precedence over storage', () => {
  const link = url(buildPath(build))
  assert.equal(link.search, '')
  assert.deepEqual(readBuild(link, () => null), build)
})

test('old links and browser saves retain both towers when a recording disappears', () => {
  const raw = JSON.stringify({ ...build, fight: 'removed' })
  const expected = { ...build, fight: null }
  assert.deepEqual(readBuild(url('?build=' + encodeURIComponent(btoa(raw))), () => null), expected)
  assert.deepEqual(readBuild(url(''), () => raw), expected)
})

test('invalid towers and damaged links still fall back to the example', () => {
  assert.equal(readBuild(url('#build=!'), () => null), null)
  assert.equal(readBuild(url(''), () => JSON.stringify({ ...build, player: {} })), null)
})
