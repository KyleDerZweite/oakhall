import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const root = resolve(import.meta.dirname, '../..')
const cargo = readFileSync(join(root, 'packages/simulator/Cargo.toml'), 'utf8')
const pins = new Set([...cargo.matchAll(/rev = "([0-9a-f]{40})"/g)].map(match => match[1]))
assert.equal(pins.size, 1, 'All oakentower-rs dependencies must use the same revision')
const revision = [...pins][0]
/**
 * The last revision with the recorded fights. Later ones removed them, because a lost fight is stored with 0 HP
 * instead of the exact negative value. Our comparison counts those as 0 on both sides, so it can still use them.
 * Move back to `revision` once oakentower-rs has new recordings.
 */
const fightsRevision = '874b5ffbb05060a845156feb4cb2e8b3330e0634'
const source = resolve(process.env.OAKENTOWER_RS ?? join(root, '../oakentower-rs'))
const output = join(import.meta.dirname, 'generated')
const sprites = join(root, 'apps/web/public/sprites')
const kinds = ['items', 'status-effects', 'encounters', 'packs', 'perks', 'potions', 'slots', 'chest', 'presents', 'candy'] as const
type Kind = typeof kinds[number]
mkdirSync(output, { recursive: true })
const stage = mkdtempSync(join(output, 'snapshot-'))

const strings = (value: unknown) => Array.isArray(value) && value.every(entry => typeof entry === 'string')

function check(kind: Kind, record: any, name: string) {
  if (kind === 'status-effects') return assert.ok(record.description, name)
  if (kind === 'encounters') {
    return assert.ok(record.description && (record.first_day === null || Number.isInteger(record.first_day)), name)
  }
  if (kind === 'packs') return assert.ok(strings(record.items), name)
  if (kind === 'perks' || kind === 'candy') return assert.ok(record.description, name)
  if (kind === 'potions') return assert.ok(record.ability && Number.isFinite(record.cost) && strings(record.packs), name)
  if (kind === 'slots') return assert.ok(record.effect && record.applies_to && record.scaling && record.category, name)
  if (kind === 'chest' || kind === 'presents') {
    return assert.ok(Number.isInteger(record.offers) && Number.isInteger(record.selections), name)
  }
  assert.ok(record.star_stats?.[0] && record.abilities, name)
  assert.ok(strings(record.tags) && strings(record.packs) && strings(record.aliases ?? []), name)
  for (const stats of Object.values(record.star_stats)) {
    assert.ok(stats && typeof stats === 'object' && Object.values(stats).every(Number.isFinite), name)
  }
  for (const [level, ability] of Object.entries(record.abilities)) {
    assert.ok(Object.hasOwn(record.star_stats, level) && typeof ability === 'string', name)
  }
}

function records(kind: Kind) {
  const dir = join(stage, 'data', kind)
  return readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(({ name }) => {
    const record = JSON.parse(readFileSync(join(dir, name, 'data.json'), 'utf8'))
    assert.match(name, /^[a-z0-9_-]+$/)
    assert.equal(record.id, name)
    assert.equal(typeof record.display_name, 'string')
    check(kind, record, name)
    const image = existsSync(join(dir, name, 'sprite.webp')) ? `/sprites/${kind}/${name}.webp` : null
    if (kind === 'items') assert.ok(image, name)
    return { ...record, image }
  }).sort((a, b) => a.display_name.localeCompare(b.display_name, 'en'))
}

function recordedFights() {
  const dir = join(stage, 'data/fixtures')
  return readdirSync(dir).filter(name => name.endsWith('.json')).sort().map(name => ({
    id: name.replace(/^fight_|\.json$/g, ''),
    fixture: JSON.parse(readFileSync(join(dir, name), 'utf8')),
  }))
}

try {
  const paths = ['GAME_VERSION', 'data/ui', 'data/locales/en.json', ...kinds.map(kind => 'data/' + kind)]
  for (const [commit, wanted] of [[revision, paths], [fightsRevision, ['data/fixtures']]] as const) {
    const archive = execFileSync('git', ['-C', source, 'archive', commit, ...wanted], { maxBuffer: 64 * 1024 * 1024 })
    execFileSync('tar', ['-xf', '-', '-C', stage], { input: archive })
  }
  const version = readFileSync(join(stage, 'GAME_VERSION'), 'utf8').trim()
  const [items, effects, encounters, packs, perks, potions, slots, chests, presents, candy] = kinds.map(records)
  const pages = [...items, ...effects, ...encounters, ...perks, ...potions, ...presents, ...candy]
  assert.equal(new Set(pages.map(entry => entry.id)).size, pages.length, 'Wiki IDs must be unique')
  const fights = recordedFights()
  const known = new Set(items.map(item => item.id))
  for (const pack of packs) for (const id of pack.items) assert.ok(known.has(id), `${pack.id}: ${id}`)
  const drinks = new Set(potions.map(potion => potion.id))
  for (const chest of chests) for (const id of chest.candidates ?? []) assert.ok(known.has(id) || drinks.has(id), `${chest.id}: ${id}`)
  const reward = (present: string, { kind, id, candidate_ids, display_name }: any) => {
    // The pools give candies another ID than their records, but the same name.
    const ids: string[] = candidate_ids ?? [kind === 'candy' ? candy.find(entry => entry.display_name === display_name)?.id : id]
    const set = { item: known, potion: drinks, candy: new Set(candy.map(entry => entry.id)) }[kind as string]
    for (const found of ids) assert.ok(set?.has(found), `${present}: ${id}`)
    return ids
  }
  for (const present of presents) {
    // One entry per draw. An entry with several IDs gives one of them.
    present.pool = (present.base_pool ?? []).map((entry: any) => reward(present.id, entry))
    present.extras = (present.conditional_additions ?? []).map(({ below, reward: entry }: any) => ({ percent: below, ids: reward(present.id, entry) }))
    delete present.base_pool
    delete present.conditional_additions
  }
  for (const { id, fixture } of fights) {
    assert.equal('v' + fixture.meta.game_version, version, id)
    for (const { item } of [...fixture.player.slots, ...fixture.opponent.slots]) {
      if (item) assert.ok(known.has(item.slug), `${id}: ${item.slug}`)
    }
  }

  const texts: Record<string, string> = JSON.parse(readFileSync(join(stage, 'data/locales/en.json'), 'utf8')).lucky_rolls
  const luckyRolls = Object.entries(texts).map(([id, text]) => ({ id, text }))
  assert.ok(luckyRolls.length && strings(Object.values(texts)), 'Lucky Shops need a text')

  const next = join(stage, 'sprites')
  const sets = [items, effects, encounters, packs, perks, potions, slots, chests, presents, candy]
  for (const [index, kind] of kinds.entries()) {
    const entries = sets[index]
    mkdirSync(join(next, kind), { recursive: true })
    for (const { id, image } of entries) {
      if (image) copyFileSync(join(stage, 'data', kind, id, 'sprite.webp'), join(next, kind, id + '.webp'))
    }
  }
  mkdirSync(join(next, 'ui'))
  for (const name of readdirSync(join(stage, 'data/ui')).filter(name => name.endsWith('.webp'))) {
    copyFileSync(join(stage, 'data/ui', name), join(next, 'ui', name))
  }
  writeFileSync(join(stage, 'catalog.json'), JSON.stringify({
    version, revision, items, effects, encounters, packs, perks, potions, slots, chests, presents, candy, luckyRolls, fights,
  }))
  mkdirSync(resolve(sprites, '..'), { recursive: true })
  const previous = join(output, 'previous-sprites')
  if (existsSync(sprites)) renameSync(sprites, previous)
  try {
    renameSync(next, sprites)
    renameSync(join(stage, 'catalog.json'), join(output, 'catalog.json'))
  } catch (error) {
    if (existsSync(sprites)) renameSync(sprites, next)
    if (existsSync(previous)) renameSync(previous, sprites)
    throw error
  }
  rmSync(previous, { recursive: true, force: true })
  console.log(version, `${items.length} items, ${effects.length} status effects, ${encounters.length} encounters, ${packs.length} packs, ${perks.length} perks, ${potions.length} potions, ${slots.length} slots, ${chests.length + presents.length} chests and presents, ${fights.length} fights`)
} finally {
  rmSync(stage, { recursive: true, force: true })
}
