import { afterEach, test } from 'bun:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { decodeOtrr, validateOtrr } from '@oakhall/simulator/records'
import { item, version } from '@oakhall/web/data'
import type { PlayerStats } from '@oakhall/web/oakspire'
import { api } from './api'
import { decodeOtrrRun } from './otrr'

const cleanup: (() => void)[] = []
afterEach(() => { for (const done of cleanup.splice(0)) done() })

const encoder = new TextEncoder()

/** IEEE 802.3 CRC32 (polynomial 0xEDB88320), matching oakentower-records. */
function crc32(bytes: Uint8Array): number {
  let crc = 0xffff_ffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb8_8320 : 0)
    }
  }
  return (~crc) >>> 0
}

class BinaryWriter {
  private chunks: Uint8Array[] = []
  private length = 0

  bytes(data: Uint8Array) {
    this.chunks.push(data)
    this.length += data.length
  }
  u8(value: number) { this.bytes(Uint8Array.of(value & 0xff)) }
  bool(value: boolean) { this.u8(value ? 1 : 0) }
  u16(value: number) {
    const buf = new ArrayBuffer(2)
    new DataView(buf).setUint16(0, value, true)
    this.bytes(new Uint8Array(buf))
  }
  u32(value: number) {
    const buf = new ArrayBuffer(4)
    new DataView(buf).setUint32(0, value >>> 0, true)
    this.bytes(new Uint8Array(buf))
  }
  u64(value: number) {
    const buf = new ArrayBuffer(8)
    new DataView(buf).setBigUint64(0, BigInt(value), true)
    this.bytes(new Uint8Array(buf))
  }
  f64(value: number) {
    const buf = new ArrayBuffer(8)
    new DataView(buf).setFloat64(0, value, true)
    this.bytes(new Uint8Array(buf))
  }
  str(value: string) {
    const data = encoder.encode(value)
    this.u32(data.length)
    this.bytes(data)
  }
  observed<T>(value: T | null | undefined, write: (v: T) => void) {
    if (value === null || value === undefined) {
      this.u8(0)
    } else {
      this.u8(1)
      write(value)
    }
  }
  vec<T>(list: T[], write: (v: T) => void) {
    this.u32(list.length)
    for (const entry of list) write(entry)
  }
  section(tag: number, write: (body: BinaryWriter) => void) {
    const body = new BinaryWriter()
    write(body)
    const data = body.finish()
    this.u8(tag)
    this.u32(data.length)
    this.bytes(data)
  }
  finish(): Uint8Array {
    const out = new Uint8Array(this.length)
    let offset = 0
    for (const chunk of this.chunks) {
      out.set(chunk, offset)
      offset += chunk.length
    }
    return out
  }
}

type FixtureProgress = {
  gold?: number | null
  income?: number | null
  xp?: number | null
  level?: number | null
  maxHp?: number | null
  lives?: number | null
  trophies?: number | null
}

type FixtureBoardItem = {
  instanceId: number
  slug: string
  slotIndex: number
  tier: number
  cooldown: number
  baseCooldown?: number
  damage: number
  critPercent: number
  rotation?: 0 | 1 | 2 | 3 | null
  grantedTags?: string[] | null
  stats?: Partial<Record<'shield' | 'heal' | 'bleed' | 'burn' | 'poison' | 'shock' | 'haste' | 'slow' | 'multicast' | 'lifesteal' | 'charges' | 'max_charges' | 'price' | 'stacks' | 'ranged', number>>
  extraTags?: { key: string; value: number }[]
}

type FixtureBoard = {
  hp: number
  maxHp: number
  shield?: number
  level?: number | null
  items: FixtureBoardItem[]
}

type FixtureState = {
  progress?: FixtureProgress
  board?: FixtureBoard | null
}

type FixtureAction =
  | { type: 'reroll'; kind?: 0 | 1 | 2 | null; cost?: number | null }
  | { type: 'buy'; offer?: number | null; kind?: 0 | 1 | 2 | 3 | 4 | 5; slug: string; tier?: number | null; price?: number | null }
  | { type: 'train'; cost?: number | null; xp?: number | null }
  | { type: 'choose'; kind?: 0 | 1 | 2 | 3; slug?: string; cost?: number | null }
  | { type: 'fight'; fightId: string; winner: 0 | 1 | 2 | null }
  | { type: 'gap'; reason: string; details?: string }

type FixtureStep = {
  action: FixtureAction
  after?: FixtureProgress
  timestampMs?: number | null
  decision?: { context: string; chosen: string; reason: string } | null
}

type FixtureDay = {
  day: number
  start?: FixtureState
  steps: FixtureStep[]
}

type FixtureRun = {
  magic?: string
  version?: [number, number, number]
  flags?: number
  gameVersion?: string
  captureSource?: 0 | 1 | 2
  capturedAtMs?: number
  matchId?: string
  notes?: string
  mode?: string | null
  teammateRunId?: string | null
  packs?: string[] | null
  startedAtMs?: number | null
  customOpponents?: boolean | null
  cohort?: string | null
  recorderRevision?: string | null
  objectives?: { kind: string; slug: string; targetTier?: number | null; exactTier?: boolean | null }[] | null
  attachedMidRun?: boolean | null
  startState?: FixtureState
  days: FixtureDay[]
  result?: 0 | 1 | 2 | null
  finalDay?: number | null
  outcomeState?: FixtureState
  endedAtMs?: number | null
  incompleteReason?: string | null
  postRunFight?: { fightId: string; winner: 0 | 1 | 2 | null } | null
}

function writePrng(w: BinaryWriter) {
  w.u8(0) // words
  w.u8(0) // cursor
  w.u8(0) // saved_seed
}

function writeProgress(w: BinaryWriter, p: FixtureProgress = {}) {
  w.observed(p.gold, v => w.f64(v))
  w.observed(p.income, v => w.f64(v))
  w.observed(p.xp, v => w.f64(v))
  w.observed(p.level, v => w.u16(v))
  w.observed(p.maxHp, v => w.f64(v))
  w.observed(p.lives, v => w.u16(v))
  w.observed(p.trophies, v => w.u16(v))
  w.u8(0) // luck
  w.u8(0) // reroll_cost
  w.u8(0) // free_rerolls
  w.u8(0) // cheap_rerolls
  w.u8(0) // lucky_rerolls
  w.u8(0) // pass_cost
  w.u8(0) // free_passes
  w.u8(0) // cheap_passes
  w.u8(0) // extra
}

const recordedStatOrder = [
  'shield', 'heal', 'bleed', 'burn', 'poison', 'shock', 'haste', 'slow',
  'multicast', 'lifesteal', 'charges', 'max_charges', 'price', 'stacks', 'ranged',
] as const

function writeBoard(w: BinaryWriter, board: FixtureBoard) {
  w.f64(board.hp)
  w.f64(board.maxHp)
  w.f64(board.shield ?? 0)
  w.observed(board.level, v => w.u16(v))
  w.u8(0) // shock_damage
  w.vec([], () => {}) // slots
  w.vec(board.items, snap => {
    w.u64(snap.instanceId)
    w.str(snap.slug)
    w.u16(snap.slotIndex)
    w.u8(snap.tier)
    w.f64(snap.cooldown)
    w.f64(snap.baseCooldown ?? snap.cooldown)
    w.f64(snap.damage)
    w.f64(snap.critPercent)
    w.u8(0) // position
    w.observed(snap.rotation, v => w.u8(v))
    w.observed(snap.grantedTags, tags => w.vec(tags, tag => w.str(tag)))
    for (const key of recordedStatOrder) w.observed(snap.stats?.[key], v => w.f64(v))
    w.vec(snap.extraTags ?? [], tag => { w.str(tag.key); w.f64(tag.value) })
  })
  w.u8(0) // encounters
}

function writeState(w: BinaryWriter, state: FixtureState = {}) {
  writeProgress(w, state.progress)
  w.observed(state.board, b => writeBoard(w, b))
  w.u8(0) // inventory
  w.u8(0) // effects
}

function writeRunItem(w: BinaryWriter, kind: number, slug: string, tier?: number | null) {
  w.u8(kind)
  w.str(slug)
  w.u8(0) // instance_id
  w.observed(tier, v => w.u8(v))
  w.u8(0) // rotation
  w.u8(0) // granted_tags
  w.u8(0) // stats
}

function writeFightRef(w: BinaryWriter, fightId: string, winner: 0 | 1 | 2 | null) {
  w.str(fightId)
  w.u8(0) // otfr_crc32
  w.observed(winner, v => w.u8(v))
  w.u8(0) // final_tick
  w.u8(0) // tie_breaker_used
  w.u8(0) // player_hp
  w.u8(0) // player_shield
  w.u8(0) // opponent_hp
  w.u8(0) // opponent_shield
  w.vec([], () => {}) // items
}

function writeAction(w: BinaryWriter, action: FixtureAction) {
  switch (action.type) {
    case 'reroll':
      w.u8(1)
      w.observed(action.kind, v => w.u8(v))
      w.u8(0) // guaranteed_lucky
      w.observed(action.cost, v => w.f64(v))
      w.u8(0) // shop
      break
    case 'buy':
      w.u8(3)
      w.observed(action.offer, v => w.u16(v))
      writeRunItem(w, action.kind ?? 0, action.slug, action.tier)
      w.observed(action.price, v => w.f64(v))
      w.u8(0) // to
      break
    case 'train':
      w.u8(5)
      w.observed(action.cost, v => w.f64(v))
      w.observed(action.xp, v => w.f64(v))
      break
    case 'choose':
      w.u8(10)
      w.u8(action.kind ?? 2)
      w.u8(0) // source
      w.u8(0) // source_instance_id
      w.vec(action.slug ? [action.slug] : [], slug => {
        w.u8(0) // Named
        w.str(slug)
        w.observed(true, v => w.bool(v))
      })
      w.bool(true) // complete
      w.observed(action.cost, v => w.f64(v))
      w.u8(0) // target
      break
    case 'fight':
      w.u8(14)
      writeFightRef(w, action.fightId, action.winner)
      break
    case 'gap':
      w.u8(16)
      w.str(action.reason)
      w.str(action.details ?? '')
      break
  }
}

function encodeOtrr(fixture: FixtureRun): Uint8Array {
  const sections = new BinaryWriter()

  // 0x01 Header (BuildHeader)
  sections.section(0x01, w => {
    w.str(fixture.gameVersion ?? version)
    w.bytes(new Uint8Array(32).fill(0xab))
    w.u8(fixture.captureSource ?? 0)
    w.u64(fixture.capturedAtMs ?? 1_760_000_000_000)
    w.str(fixture.matchId ?? 'run-001')
    w.str(fixture.notes ?? '')
  })

  // 0x02 Start (RunStart)
  sections.section(0x02, w => {
    w.observed(fixture.mode === undefined ? 'casual' : fixture.mode, v => w.str(v))
    w.observed(fixture.teammateRunId, v => w.str(v))
    w.observed(fixture.packs === undefined ? ['fairy', 'moon'] : fixture.packs, list => w.vec(list, p => w.str(p)))
    w.u8(0) // choices
    writePrng(w)
    writeState(w, fixture.startState)
    w.observed(fixture.startedAtMs ?? 1_760_000_000_000, v => w.u64(v))
    w.observed(fixture.customOpponents ?? false, v => w.bool(v))
    w.observed(fixture.cohort === undefined ? 'standard' : fixture.cohort, v => w.str(v))
    w.observed(fixture.recorderRevision ?? 'rev-1', v => w.str(v))
    w.observed(fixture.objectives ?? [], list => w.vec(list, obj => {
      w.str(obj.kind)
      w.str(obj.slug)
      w.observed(obj.targetTier, v => w.u8(v))
      w.observed(obj.exactTier, v => w.bool(v))
    }))
    w.observed(fixture.attachedMidRun ?? false, v => w.bool(v))
  })

  // 0x03 Days (Vec<RunDay>)
  sections.section(0x03, w => {
    w.vec(fixture.days, day => {
      w.u16(day.day)
      writeState(w, day.start)
      w.u8(0) // teammate
      w.vec(day.steps, step => {
        writePrng(w)
        writeAction(w, step.action)
        w.u8(0) // changes
        writeProgress(w, step.after)
        w.observed(step.timestampMs, v => w.u64(v))
        w.observed(step.decision, dec => {
          w.str(dec.context)
          w.str(dec.chosen)
          w.str(dec.reason)
          w.u8(0) // budget_gold
          w.vec([], () => {}) // constraints
          w.vec([], () => {}) // candidates
          w.u8(0) // retries
        })
      })
    })
  })

  // 0x04 Outcome (RunOutcome)
  sections.section(0x04, w => {
    w.observed(fixture.result === undefined ? 0 : fixture.result, v => w.u8(v))
    w.observed(fixture.finalDay === undefined ? fixture.days.length : fixture.finalDay, v => w.u16(v))
    writeState(w, fixture.outcomeState)
    w.observed(fixture.endedAtMs === undefined ? 1_760_000_900_000 : fixture.endedAtMs, v => w.u64(v))
    w.observed(fixture.incompleteReason, v => w.str(v))
    w.observed(fixture.postRunFight, f => writeFightRef(w, f.fightId, f.winner))
  })

  // 0xFF End
  sections.section(0xff, () => {})

  const payload = sections.finish()
  const [major, minor, patch] = fixture.version ?? [0, 2, 0]
  const out = new BinaryWriter()
  out.bytes(encoder.encode(fixture.magic ?? 'OTRR'))
  out.u16(major)
  out.u16(minor)
  out.u16(patch)
  out.u16(fixture.flags ?? 0)
  out.u32(payload.length)
  out.bytes(payload)

  const body = out.finish()
  const checksum = crc32(body)
  const full = new Uint8Array(body.length + 4)
  full.set(body, 0)
  new DataView(full.buffer).setUint32(body.length, checksum, true)
  return full
}

const novice = item('novice_blade')
const club = item('bone_club')

function casualFixture(overrides: Partial<FixtureRun> = {}): FixtureRun {
  const dayStart = Math.floor(Date.now() / 86400_000) * 86400_000
  const novice0 = novice.star_stats[0]
  const club1 = club.star_stats[1]
  return {
    matchId: 'otrr-casual-1',
    gameVersion: version,
    mode: 'casual',
    cohort: 'standard',
    packs: ['fairy', 'moon'],
    endedAtMs: dayStart + 1000,
    result: 0, // Victory
    finalDay: 2,
    days: [
      {
        day: 1,
        start: { progress: { level: 1, maxHp: 500, gold: 55 } },
        steps: [
          {
            action: { type: 'buy', offer: 0, kind: 0, slug: novice.id, tier: 1, price: 15 },
            decision: { context: 'shop', chosen: 'secret_decision_marker', reason: 'opener' },
          },
          { action: { type: 'buy', offer: 1, kind: 1, slug: 'damage_vial', price: 6 } },
          { action: { type: 'buy', offer: 2, kind: 0, slug: club.id, tier: 1, price: 15 } },
          { action: { type: 'reroll', kind: 2, cost: 0 } },
          { action: { type: 'reroll', kind: 0, cost: 3 } },
          { action: { type: 'train', cost: 4, xp: 4 }, after: { level: 2, maxHp: 620 } },
          { action: { type: 'fight', fightId: 'f-c1-d1', winner: 0 } },
        ],
      },
      {
        day: 2,
        start: { progress: { level: 2, maxHp: 620 } },
        steps: [
          { action: { type: 'choose', kind: 2, slug: 'priest1', cost: 8 } },
          { action: { type: 'buy', offer: 0, kind: 0, slug: club.id, tier: 1, price: 15 } },
          { action: { type: 'train', cost: 8, xp: 8 }, after: { level: 3, maxHp: 750 } },
          { action: { type: 'fight', fightId: 'f-c1-d2', winner: 0 } },
        ],
      },
    ],
    outcomeState: {
      progress: { trophies: 10, level: 3, maxHp: 750 },
      board: {
        hp: 750,
        maxHp: 750,
        level: 3,
        items: [
          {
            instanceId: 101,
            slug: novice.id,
            slotIndex: 0,
            tier: 1, // 0 stars, matches catalog exactly -> stats: {}
            cooldown: novice0.cooldown ?? 0,
            baseCooldown: novice0.cooldown ?? 0,
            damage: novice0.damage ?? 0,
            critPercent: novice0.crit ?? 0,
            stats: { price: novice0.cost ?? 0, ranged: 0 },
          },
          {
            instanceId: 102,
            slug: club.id,
            slotIndex: 2,
            tier: 2, // 1 star, buffed + rotated + granted tag + extra tag
            cooldown: (club1.cooldown ?? 2) - 0.5,
            baseCooldown: club1.cooldown ?? 2,
            damage: (club1.damage ?? 10) + 12,
            critPercent: (club1.crit ?? 0) + 10,
            rotation: 3, // Left -> 'left'
            grantedTags: ['Frosty'],
            stats: { poison: 4, price: club1.cost ?? 0 },
            extraTags: [{ key: 'projectile_speed', value: 18 }],
          },
        ],
      },
    },
    postRunFight: { fightId: 'oak-c1', winner: 1 },
    ...overrides,
  }
}

function rankedFixture(overrides: Partial<FixtureRun> = {}): FixtureRun {
  const dayStart = Math.floor(Date.now() / 86400_000) * 86400_000
  const club0 = club.star_stats[0]
  return {
    matchId: 'otrr-ranked-1',
    gameVersion: version,
    mode: 'ranked',
    cohort: 'standard',
    packs: ['moon', 'flame'],
    endedAtMs: dayStart + 2000,
    result: 1, // Defeat
    finalDay: 2,
    days: [
      {
        day: 1,
        start: { progress: { level: 1, maxHp: 500 } },
        steps: [
          { action: { type: 'buy', offer: 0, kind: 0, slug: club.id, tier: 1, price: 15 } },
          { action: { type: 'fight', fightId: 'f-r1-d1', winner: 0 } },
        ],
      },
      {
        day: 2,
        start: { progress: { level: 2, maxHp: 640 } },
        steps: [
          { action: { type: 'reroll', kind: 0, cost: 3 } },
          { action: { type: 'fight', fightId: 'f-r1-d2', winner: 1 } },
        ],
      },
    ],
    outcomeState: {
      progress: { trophies: 1, level: 2, maxHp: 640 },
      board: {
        hp: 640,
        maxHp: 640,
        level: 2,
        items: [
          {
            instanceId: 201,
            slug: club.id,
            slotIndex: 1,
            tier: 1,
            cooldown: club0.cooldown ?? 0,
            baseCooldown: club0.cooldown ?? 0,
            damage: club0.damage ?? 0,
            critPercent: club0.crit ?? 0,
            stats: { price: club0.cost ?? 0 },
          },
        ],
      },
    },
    ...overrides,
  }
}

/** Builds a pre-0.2 12-byte legacy v1 envelope header with exact matching length. */
function legacyV1Bytes(): Uint8Array {
  const payload = Uint8Array.of(0xff, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00)
  const w = new BinaryWriter()
  w.bytes(encoder.encode('OTRR'))
  w.u16(1) // legacy monotonic version 1 at bytes 4..6
  w.u16(0) // legacy flags = 0 at bytes 6..8
  w.u32(payload.length) // legacy payload len at bytes 8..12
  w.bytes(payload)
  w.u32(0) // CRC placeholder (legacy gate fires before CRC)
  return w.finish()
}

function startApi() {
  const directory = mkdtempSync(join(tmpdir(), 'oakspire-otrr-'))
  const server = api({ directory, game: version, token: 'secret', decode: decodeOtrrRun })
  cleanup.push(() => { server.close(); rmSync(directory, { recursive: true }) })
  return { directory, server }
}

const postBytes = (server: ReturnType<typeof api>, bytes: Uint8Array, query = '?version=bot-1', token = 'secret') =>
  server.fetch(new Request('http://localhost/api/oakspire/runs' + query, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/octet-stream' },
    body: new Uint8Array(bytes),
  }))

const getStats = async (server: ReturnType<typeof api>) =>
  await (await server.fetch(new Request('http://localhost/api/oakspire'))).json() as { mock: boolean; stats: PlayerStats }

test('0.2.0 binary OTRR fixtures pass WASM validation and map cleanly to Run', () => {
  const casualBytes = encodeOtrr(casualFixture())
  // Verify 16-byte 0.2.0 envelope header layout.
  const view = new DataView(casualBytes.buffer, casualBytes.byteOffset, casualBytes.byteLength)
  assert.equal(new TextDecoder().decode(casualBytes.subarray(0, 4)), 'OTRR')
  assert.deepEqual([view.getUint16(4, true), view.getUint16(6, true), view.getUint16(8, true)], [0, 2, 0])
  assert.equal(view.getUint16(10, true), 0)
  assert.equal(view.getUint32(12, true), casualBytes.length - 20)

  assert.deepEqual(validateOtrr(casualBytes), { valid: true, issues: [] })
  const raw = decodeOtrr(casualBytes)
  assert.equal(raw.header.match_id, 'otrr-casual-1')
  assert.equal(raw.outcome.post_run_fight?.fight_id, 'oak-c1')

  const club1 = club.star_stats[1]
  const mapped = decodeOtrrRun(casualBytes)
  assert.deepEqual(mapped, {
    id: 'otrr-casual-1',
    source: 'live',
    game: version,
    mode: 'casual',
    ended: mapped.ended,
    trophies: 10,
    day: 2,
    level: 3,
    hp: 750,
    packs: ['fairy', 'moon'],
    first: [novice.id, club.id], // Potion purchase excluded from day-1 tower items
    items: [
      { id: novice.id, star: 0, stats: {} },
      null,
      {
        id: club.id,
        star: 1,
        rotation: 'left',
        types: ['Frosty'],
        stats: {
          cooldown: Math.round(((club1.cooldown ?? 2) - 0.5) * 1000) / 1000,
          base_cooldown: Math.round((club1.cooldown ?? 2) * 1000) / 1000,
          damage: Math.round(((club1.damage ?? 10) + 12) * 1000) / 1000,
          crit: Math.round(((club1.crit ?? 0) + 10) * 1000) / 1000,
          poison: 4,
          projectile_speed: 18,
        },
      },
      null,
      null,
      null,
    ],
    days: [
      { day: 1, won: true, level: 2, hp: 620, spent: 43, rerolls: 2, bought: 3 },
      { day: 2, won: true, level: 3, hp: 750, spent: 31, rerolls: 0, bought: 1 },
    ],
  })

  const rankedBytes = encodeOtrr(rankedFixture())
  assert.deepEqual(validateOtrr(rankedBytes), { valid: true, issues: [] })
  const mappedRanked = decodeOtrrRun(rankedBytes)
  assert.equal(mappedRanked.id, 'otrr-ranked-1')
  assert.equal(mappedRanked.mode, 'ranked')
  assert.equal(mappedRanked.trophies, 1)
  assert.deepEqual(mappedRanked.first, [club.id])
  assert.deepEqual(mappedRanked.days, [
    { day: 1, won: true, level: 1, hp: 500, spent: 15, rerolls: 0, bought: 1 },
    { day: 2, won: false, level: 2, hp: 640, spent: 3, rerolls: 1, bought: 0 },
  ])
})

test('end-to-end binary OTRR uploads through api() populate stats, handle retries/conflicts, and keep traces private', async () => {
  const { directory, server } = startApi()
  const casualBytes = encodeOtrr(casualFixture())
  const rankedBytes = encodeOtrr(rankedFixture())

  // Casual with rating or Ranked without rating still fail with 400.
  assert.equal((await postBytes(server, casualBytes, '?version=bot-1&rating=1200')).status, 400)
  assert.equal((await postBytes(server, rankedBytes, '?version=bot-2')).status, 400)
  assert.equal((await getStats(server)).mock, true)

  // Valid binary Casual and Ranked uploads.
  const firstRes = await postBytes(server, casualBytes, '?version=bot-1')
  assert.equal(firstRes.status, 201)
  assert.deepEqual(await firstRes.json(), { id: 'otrr-casual-1', added: true })

  const secondRes = await postBytes(server, rankedBytes, '?version=bot-2&rating=1250')
  assert.equal(secondRes.status, 201)
  assert.deepEqual(await secondRes.json(), { id: 'otrr-ranked-1', added: true })

  // Original binary files stored verbatim on disk.
  assert.ok(readFileSync(join(directory, 'originals/otrr-casual-1.otrr')).equals(casualBytes))
  assert.ok(readFileSync(join(directory, 'originals/otrr-ranked-1.otrr')).equals(rankedBytes))

  // Idempotent retry returns 200; conflicting payload with same ID returns 409.
  const retryRes = await postBytes(server, casualBytes, '?version=bot-1')
  assert.equal(retryRes.status, 200)
  assert.deepEqual(await retryRes.json(), { id: 'otrr-casual-1', added: false })

  const conflictBytes = encodeOtrr(casualFixture({ notes: 'different content' }))
  assert.equal((await postBytes(server, conflictBytes, '?version=bot-1')).status, 409)

  // Public summary matches both uploaded binary runs and never leaks originals or decision traces.
  const { mock, stats } = await getStats(server)
  assert.equal(mock, false)
  assert.equal(stats.source, 'live')
  assert.equal(stats.game, version)
  assert.equal(stats.totals.casual.runs, 1)
  assert.equal(stats.totals.casual.wins, 1)
  assert.equal(stats.totals.ranked.runs, 1)
  assert.equal(stats.totals.ranked.wins, 0)
  assert.equal(stats.rank.rating, 1250)
  assert.equal(stats.trophies[10], 1)
  assert.equal(stats.trophies[1], 1)
  assert.deepEqual(stats.runs.map(r => r.id), ['otrr-ranked-1', 'otrr-casual-1'])
  assert.deepEqual(stats.firstDay.map(({ id, runs }) => [id, runs]), [
    [club.id, 2],
    [novice.id, 1],
  ])
  assert.ok(!JSON.stringify(stats).includes('secret_decision_marker'))

  for (const path of ['/api/oakspire/originals/otrr-casual-1.otrr', '/originals/otrr-casual-1.otrr', '/api/oakspire/runs/otrr-casual-1']) {
    assert.equal((await server.fetch(new Request('http://localhost' + path))).status, 404, path)
  }
})

test('rejects legacy v1 header, future versions, corrupt CRC32, truncation, and wrong magic without touching mock mode', async () => {
  const { directory, server } = startApi()
  const validBytes = encodeOtrr(casualFixture())

  // Legacy 12-byte v1 envelope header.
  const legacy = legacyV1Bytes()
  assert.throws(() => decodeOtrrRun(legacy), /legacy envelope version 1/i)
  const legacyRes = await postBytes(server, legacy)
  assert.equal(legacyRes.status, 422)
  const legacyBody = await legacyRes.json() as { error: string }
  assert.match(legacyBody.error, /legacy envelope version 1/i)

  // Structured 1.0.0 16-byte envelope must be reported as unsupported version, not legacy.
  const futureV1 = encodeOtrr(casualFixture({ version: [1, 0, 0] }))
  assert.throws(() => decodeOtrrRun(futureV1), /unsupported format version 1\.0\.0/i)
  assert.equal((await postBytes(server, futureV1)).status, 422)

  // Newer minor / patch version and non-zero flags.
  const newerMinor = encodeOtrr(casualFixture({ version: [0, 3, 0] }))
  assert.throws(() => decodeOtrrRun(newerMinor), /unsupported format version 0\.3\.0/i)
  assert.equal((await postBytes(server, newerMinor)).status, 422)

  const nonZeroFlags = encodeOtrr(casualFixture({ flags: 1 }))
  assert.throws(() => decodeOtrrRun(nonZeroFlags), /unsupported envelope flags/i)
  assert.equal((await postBytes(server, nonZeroFlags)).status, 422)

  // Corrupt CRC32 (single bit flip in payload).
  const corrupt = new Uint8Array(validBytes)
  corrupt[Math.floor(corrupt.length / 2)] ^= 0x01
  assert.throws(() => decodeOtrrRun(corrupt), /checksum mismatch/i)
  assert.equal((await postBytes(server, corrupt)).status, 422)

  // Truncated inputs.
  for (const sliceLen of [0, 4, 16, validBytes.length - 1]) {
    const truncated = validBytes.subarray(0, sliceLen)
    assert.throws(() => decodeOtrrRun(truncated))
    assert.equal((await postBytes(server, truncated)).status, 422)
  }

  // Wrong magic (e.g. OTFR passed to OTRR decoder).
  const otfrMagic = encodeOtrr(casualFixture({ magic: 'OTFR' }))
  assert.throws(() => decodeOtrrRun(otfrMagic), /invalid magic/i)
  assert.equal((await postBytes(server, otfrMagic)).status, 422)

  // Mock mode and disk remain completely untouched.
  assert.equal((await getStats(server)).mock, true)
  assert.ok(!existsSync(join(directory, 'oakspire.db')) && !existsSync(join(directory, 'originals')))
})

test('rejects WASM validation failures, incomplete runs, non-standard/custom/queue/simulated runs, and missing fields', async () => {
  const { directory, server } = startApi()

  // Structurally invalid OTRR that decodes cleanly but fails validateOtrr (duplicate board slot).
  const baseBoard = casualFixture().outcomeState!.board!
  const invalidStructure = encodeOtrr(casualFixture({
    outcomeState: {
      progress: { trophies: 10, level: 3, maxHp: 750 },
      board: {
        ...baseBoard,
        items: [
          baseBoard.items[0],
          { ...baseBoard.items[1], slotIndex: 0 }, // duplicate slot 0
        ],
      },
    },
  }))
  assert.equal(validateOtrr(invalidStructure).valid, false)
  assert.throws(() => decodeOtrrRun(invalidStructure), /Invalid OTRR record/i)
  assert.equal((await postBytes(server, invalidStructure)).status, 422)

  const rejectedCases: [string, FixtureRun, RegExp][] = [
    ['synthetic capture_source', casualFixture({ captureSource: 2 }), /live recorded/i],
    ['manual observation capture_source', casualFixture({ captureSource: 1 }), /live recorded/i],
    ['custom mode', casualFixture({ mode: 'custom' }), /casual and ranked/i],
    ['queue mode', casualFixture({ mode: 'queue' }), /casual and ranked/i],
    ['duos mode', casualFixture({ mode: 'duos' }), /casual and ranked/i],
    ['missing mode', casualFixture({ mode: null }), /casual and ranked/i],
    ['duos teammate_run_id', casualFixture({ teammateRunId: 'mate-1' }), /duos/i],
    ['custom_opponents cohort', casualFixture({ cohort: 'custom_opponents' }), /standard cohort/i],
    ['objective_capture cohort', casualFixture({ cohort: 'objective_capture' }), /standard cohort/i],
    ['queue cohort', casualFixture({ cohort: 'queue' }), /standard cohort/i],
    ['missing cohort', casualFixture({ cohort: null }), /standard cohort/i],
    ['custom_opponents flag', casualFixture({ customOpponents: true }), /custom opponents/i],
    ['non-empty objectives', casualFixture({ objectives: [{ kind: 'item_tier', slug: novice.id, targetTier: 3, exactTier: true }] }), /objectives/i],
    ['attached mid-run', casualFixture({ attachedMidRun: true }), /mid-run/i],
    ['incomplete_reason set', casualFixture({ incompleteReason: 'interrupted_recovered' }), /interrupted_recovered/i],
    ['abandoned result', casualFixture({ result: 2 }), /abandoned/i],
    ['missing result', casualFixture({ result: null }), /missing outcome result/i],
    ['missing final_day', casualFixture({ finalDay: null }), /final_day/i],
    ['missing day coverage', casualFixture({ finalDay: 3 }), /days 1 to 3/i],
    ['recording gap step', casualFixture({
      days: [
        casualFixture().days[0],
        {
          day: 2,
          start: { progress: { level: 2, maxHp: 620 } },
          steps: [
            { action: { type: 'gap', reason: 'lost_input' } },
            { action: { type: 'fight', fightId: 'f-gap', winner: 0 } },
          ],
        },
      ],
    }), /recording gap/i],
    ['missing day fight', casualFixture({
      days: [
        casualFixture().days[0],
        { day: 2, start: { progress: { level: 2, maxHp: 620 } }, steps: [] },
      ],
    }), /missing fight/i],
    ['missing fight winner', casualFixture({
      days: [
        casualFixture().days[0],
        {
          day: 2,
          start: { progress: { level: 2, maxHp: 620 } },
          steps: [{ action: { type: 'fight', fightId: 'f-nowin', winner: null } }],
        },
      ],
    }), /fight winner/i],
    ['missing ended_at_ms', casualFixture({ endedAtMs: null }), /ended_at_ms/i],
    ['missing packs', casualFixture({ packs: null }), /packs/i],
    ['missing trophies', casualFixture({ outcomeState: { ...casualFixture().outcomeState, progress: { level: 3, maxHp: 750, trophies: null } } }), /trophy/i],
    ['missing final level', casualFixture({ outcomeState: { progress: { trophies: 10, level: null, maxHp: 750 }, board: { ...baseBoard, level: null } } }), /final tower level/i],
    ['missing final board', casualFixture({ outcomeState: { progress: { trophies: 10, level: 3, maxHp: 750 }, board: null } }), /final tower board/i],
    ['missing day level', casualFixture({
      days: [
        { day: 1, start: { progress: { maxHp: 500 } }, steps: [{ action: { type: 'fight', fightId: 'f-nolvl', winner: 0 } }] },
        casualFixture().days[1],
      ],
    }), /level on day 1/i],
    ['missing day max HP', casualFixture({
      days: [
        { day: 1, start: { progress: { level: 1 } }, steps: [{ action: { type: 'fight', fightId: 'f-nohp', winner: 0 } }] },
        casualFixture().days[1],
      ],
    }), /max HP on day 1/i],
    ['invalid match_id', casualFixture({ matchId: '../escape' }), /match_id/i],
  ]

  for (const [label, fixture, pattern] of rejectedCases) {
    const bytes = encodeOtrr(fixture)
    // Every eligibility test fixture must itself be a structurally valid 0.2.0 OTRR file.
    assert.deepEqual(validateOtrr(bytes), { valid: true, issues: [] }, `fixture ${label} should pass validateOtrr`)
    assert.throws(() => decodeOtrrRun(bytes), pattern, label)
    const res = await postBytes(server, bytes)
    assert.equal(res.status, 422, label)
  }

  assert.equal((await getStats(server)).mock, true)
  assert.ok(!existsSync(join(directory, 'oakspire.db')) && !existsSync(join(directory, 'originals')))
})
