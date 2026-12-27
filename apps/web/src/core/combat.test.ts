import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildPath, readBuild, type Tower } from './combat'

const tower: Tower = { hp: 500, level: 2, shock: 20, perks: [], meets: {}, items: Array(6).fill(null), kinds: Array(6).fill('normal') }
const build = { mode: 'duel', day: 7, speed: 1, player: tower, opponent: { ...tower, hp: 900 } } as const
const url = (path: string) => new URL(path, 'https://example.org')

test('a shared build stays in the fragment and takes precedence over storage', () => {
  const link = url(buildPath(build))
  assert.equal(link.search, '')
  assert.deepEqual(readBuild(link, () => null), build)
})

test('old links and browser saves retain both towers when a recording disappears', () => {
  const raw = JSON.stringify({ ...build, fight: '26' })
  assert.deepEqual(readBuild(url('#build=' + btoa(raw)), () => null), build)
  assert.deepEqual(readBuild(url('?build=' + encodeURIComponent(btoa(raw))), () => null), build)
  assert.deepEqual(readBuild(url(''), () => raw), build)
})

test('invalid towers and damaged links still fall back to the example', () => {
  assert.equal(readBuild(url('#build=!'), () => null), null)
  assert.equal(readBuild(url(''), () => JSON.stringify({ ...build, player: {} })), null)
})

test('legacy perks migrate on both towers and new links preserve rotation and added stats', () => {
  const legacy = { ...tower, perks: undefined, perk: 'perk4' }
  const saved = readBuild(url(''), () => JSON.stringify({ ...build, player: legacy, opponent: legacy }))
  assert.deepEqual(saved?.player.perks, ['perk4'])
  assert.deepEqual(saved?.opponent.perks, ['perk4'])
  const player: Tower = { ...tower, shield: 40, perks: ['perk4', 'perk6'], items: [...tower.items] }
  player.items[0] = { id: 'fire_orb', star: 1, rotation: 'left', types: ['Storm'], stats: { lifesteal: 3, cost: 12 } }
  assert.deepEqual(readBuild(url(buildPath({ ...build, player })), () => null)?.player, player)
})
