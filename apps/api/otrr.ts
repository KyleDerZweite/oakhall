import type { Rotation } from '@oakhall/simulator'
import {
  decodeOtrr,
  validateOtrr,
  type OtrrItemSnapshot,
  type OtrrRotation,
  type OtrrRunDay,
  type OtrrRunRecord,
  type OtrrRunState,
} from '@oakhall/simulator/records'
import { items as catalogItems } from '@oakhall/web/data'
import { maxTrophies, type EndBuild } from '@oakhall/web/oakspire'
import type { Decode } from './api'
import type { RunDay } from './db'

const catalogById = new Map(catalogItems.map(entry => [entry.id, entry]))
const rotations: Record<OtrrRotation, Rotation> = { Up: 'up', Right: 'right', Down: 'down', Left: 'left' }
const recordedStatKeys = [
  'shield', 'heal', 'bleed', 'burn', 'poison', 'shock', 'haste', 'slow', 'multicast', 'lifesteal', 'charges', 'stacks',
] as const

const isInt = (value: unknown, min = -Infinity, max = Infinity): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
const isFiniteNonNegative = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

function roundStat(value: number) {
  return Math.round(value * 1000) / 1000
}

function diffItemStats(snapshot: OtrrItemSnapshot, star: number): Record<string, number> {
  const known = catalogById.get(snapshot.slug)?.star_stats[star] ?? {}
  const stats: Record<string, number> = {}
  const add = (key: string, value: number, baseline = known[key] ?? 0) => {
    if (Number.isFinite(value) && Math.abs(value - baseline) > 1e-6) stats[key] = roundStat(value)
  }

  add('cooldown', snapshot.cooldown)
  if (Math.abs(snapshot.base_cooldown - snapshot.cooldown) > 1e-6) add('base_cooldown', snapshot.base_cooldown, 0)
  add('damage', snapshot.damage)
  add('crit', snapshot.crit_percent)

  for (const key of recordedStatKeys) {
    const value = snapshot.stats[key]
    if (value !== null) add(key, value)
  }
  if (snapshot.stats.price !== null) add('cost', snapshot.stats.price)
  if (snapshot.stats.max_charges !== null) add('max_charges', snapshot.stats.max_charges, known.charges ?? 0)
  for (const { key, value } of snapshot.extra_tags) add(key, value)

  return stats
}

function mapTower(board: NonNullable<OtrrRunState['board']>): EndBuild['items'] {
  const tower: EndBuild['items'] = Array(6).fill(null)
  for (const snap of board.items) {
    if (!isInt(snap.slot_index, 0, 5) || tower[snap.slot_index] !== null) {
      throw new Error(`Invalid or duplicate final tower slot ${snap.slot_index}.`)
    }
    if (!isInt(snap.tier, 1, 4)) throw new Error(`Invalid item tier ${snap.tier} for ${snap.slug}.`)
    const star = snap.tier - 1
    let rotation: Rotation | undefined
    if (snap.rotation !== null) {
      rotation = rotations[snap.rotation]
      if (!rotation) throw new Error(`Invalid item rotation ${String(snap.rotation)} for ${snap.slug}.`)
    }
    const types = snap.granted_tags?.length ? [...snap.granted_tags] : undefined
    tower[snap.slot_index] = {
      id: snap.slug,
      star,
      ...(rotation ? { rotation } : {}),
      ...(types ? { types } : {}),
      stats: diffItemStats(snap, star),
    }
  }
  return tower
}

function stateLevel(state: OtrrRunState): number | null {
  return state.progress.level ?? state.board?.level ?? null
}

function stateMaxHp(state: OtrrRunState): number | null {
  return state.progress.max_hp ?? state.board?.max_hp ?? null
}

function mapDay(dayRecord: OtrrRunDay, fallbackLevel: number | null, fallbackHp: number | null): RunDay {
  let fights = 0
  let won: boolean | null = null
  let rerolls = 0
  let bought = 0
  let spent = 0
  let level: number | null = stateLevel(dayRecord.start)
  let maxHp: number | null = stateMaxHp(dayRecord.start)

  const addCost = (value: number | null) => {
    if (value === null) return
    if (!isFiniteNonNegative(value)) throw new Error(`Invalid gold cost ${value} on day ${dayRecord.day}.`)
    spent += value
  }

  for (const step of dayRecord.steps) {
    const action = step.action
    if ('Gap' in action) {
      throw new Error(`Incomplete run: recording gap on day ${dayRecord.day} (${action.Gap.reason}).`)
    }
    if ('Reroll' in action) {
      rerolls += 1
      addCost(action.Reroll.cost)
    } else if ('Buy' in action) {
      bought += 1
      addCost(action.Buy.price)
    } else if ('Train' in action) {
      addCost(action.Train.cost)
    } else if ('Choose' in action) {
      addCost(action.Choose.cost)
    } else if ('Pass' in action) {
      addCost(action.Pass.cost)
    } else if ('Fight' in action) {
      fights += 1
      const winner = action.Fight.fight.outcome.winner
      if (winner === null) throw new Error(`Incomplete run: missing fight winner on day ${dayRecord.day}.`)
      won = winner === 'Player'
    }

    if (step.after.level !== null) level = step.after.level
    if (step.after.max_hp !== null) maxHp = step.after.max_hp
  }

  if (fights === 0 || won === null) throw new Error(`Incomplete run: missing fight on day ${dayRecord.day}.`)
  if (fights > 1) throw new Error(`Expected 1 fight on day ${dayRecord.day}, found ${fights}.`)

  const finalLevel = level ?? fallbackLevel
  if (!isInt(finalLevel, 0)) throw new Error(`Missing or invalid level on day ${dayRecord.day}.`)
  const finalHp = maxHp ?? fallbackHp
  if (!isFiniteNonNegative(finalHp)) throw new Error(`Missing or invalid max HP on day ${dayRecord.day}.`)

  return {
    day: dayRecord.day,
    won,
    level: finalLevel,
    hp: Math.round(finalHp),
    spent: Math.round(spent),
    rerolls,
    bought,
  }
}

/**
 * Maps a validated `RunRecord` (decoded by `oakentower-wasm`) to the Oakspire `Run` summary shape.
 * Rejects incomplete, non-live, non-standard, custom, queue, Duos, or underspecified runs.
 */
export function runFromOtrrRecord(record: OtrrRunRecord): ReturnType<Decode> {
  if (record.header.capture_source !== 'Recorded') {
    throw new Error(`Only live recorded runs are eligible (got capture source ${record.header.capture_source}).`)
  }
  const id = record.header.match_id
  if (typeof id !== 'string' || !/^[\w-]{1,100}$/.test(id)) {
    throw new Error('The run has no valid match_id.')
  }
  const game = record.header.game_version.trim()
  if (!game) throw new Error('The run has no game version.')

  const mode = record.start.mode
  if (mode !== 'casual' && mode !== 'ranked') {
    throw new Error(`Only casual and ranked runs are eligible (got mode ${mode ?? 'missing'}).`)
  }
  if (record.start.teammate_run_id !== null) throw new Error('Duos runs are not eligible.')
  if (record.start.cohort !== 'standard') {
    throw new Error(`Only runs in the standard cohort are eligible (got cohort ${record.start.cohort ?? 'missing'}).`)
  }
  if (record.start.custom_opponents === true) throw new Error('Runs with custom opponents are not eligible.')
  if (record.start.objectives && record.start.objectives.length > 0) {
    throw new Error('Runs with custom objectives are not eligible.')
  }

  if (record.start.attached_mid_run === true) throw new Error('Incomplete run: recording attached mid-run.')
  if (record.outcome.incomplete_reason !== null) {
    throw new Error(`Incomplete run: ${record.outcome.incomplete_reason}.`)
  }
  if (record.outcome.result === null) throw new Error('Incomplete run: missing outcome result.')
  if (record.outcome.result === 'Abandoned') throw new Error('Incomplete run: run was abandoned.')

  const finalDay = record.outcome.final_day
  if (!isInt(finalDay, 1)) throw new Error('Incomplete run: missing or invalid final_day.')
  if (record.days.length !== finalDay || record.days.some((entry, index) => entry.day !== index + 1)) {
    throw new Error(`Incomplete run: expected recorded days 1 to ${finalDay}.`)
  }

  const ended = record.outcome.ended_at_ms
  if (!isInt(ended, 0)) throw new Error('Missing or invalid outcome ended_at_ms.')

  const packs = record.start.packs
  if (!Array.isArray(packs) || !packs.every(pack => typeof pack === 'string' && pack.length > 0) || new Set(packs).size !== packs.length) {
    throw new Error('Missing or invalid start packs.')
  }

  const trophies = record.outcome.state.progress.trophies
  if (!isInt(trophies, 0, maxTrophies)) throw new Error('Missing or invalid final trophy count.')

  const level = stateLevel(record.outcome.state)
  if (!isInt(level, 0)) throw new Error('Missing or invalid final tower level.')

  const rawHp = stateMaxHp(record.outcome.state)
  if (!isFiniteNonNegative(rawHp)) throw new Error('Missing or invalid final max HP.')
  const hp = Math.round(rawHp)

  const board = record.outcome.state.board
  if (!board) throw new Error('Missing final tower board (outcome.state.board).')
  const items = mapTower(board)

  const first: string[] = []
  for (const step of record.days[0].steps) {
    if ('Buy' in step.action && step.action.Buy.item.kind === 'Item') {
      first.push(step.action.Buy.item.slug)
    }
  }

  const days = record.days.map(dayRecord =>
    mapDay(dayRecord, dayRecord.day === finalDay ? level : null, dayRecord.day === finalDay ? hp : null),
  )

  return { id, source: 'live', game, mode, ended, trophies, day: finalDay, level, hp, packs: [...packs], items, first, days }
}

/**
 * Decodes and validates a binary 0.2.0 `.otrr` run record through `oakentower-wasm`
 * and returns the eligible Oakspire `Run` summary fields.
 */
export const decodeOtrrRun: Decode = bytes => {
  const validation = validateOtrr(bytes)
  if (!validation.valid) {
    const details = validation.issues.map(issue => `${issue.field}: ${issue.message}`).join('; ')
    throw new Error(`Invalid OTRR record: ${details}`)
  }
  return runFromOtrrRecord(decodeOtrr(bytes))
}
