/** Synchronous access to the `oakentower-wasm` record decoders and validators. */
import { readFileSync } from 'node:fs'
import { decodeOtrr as wasmDecodeOtrr, initSync, validateOtrr as wasmValidateOtrr } from './generated/oakentower_wasm.js'

let initialized = false

function ensureInitialized() {
  if (initialized) return
  initSync({ module: readFileSync(new URL('./generated/oakentower_wasm_bg.wasm', import.meta.url)) })
  initialized = true
}

function toRecordError(thrown: unknown): Error {
  return thrown instanceof Error ? thrown : new Error(String(thrown))
}

export type RecordIssue = { field: string; message: string }
export type RecordValidation = { valid: boolean; issues: RecordIssue[] }

export type OtrrCaptureSource = 'Recorded' | 'ManualObservation' | 'Synthetic'
export type OtrrRotation = 'Up' | 'Right' | 'Down' | 'Left'
export type OtrrRunItemKind = 'Item' | 'Potion' | 'Candy' | 'Chest' | 'Present' | 'Slot'
export type OtrrRunResult = 'Victory' | 'Defeat' | 'Abandoned'
export type OtrrOutcomeWinner = 'Player' | 'Opponent' | 'Draw'

export type OtrrNumericTag = { key: string; value: number }

export type OtrrRecordedStats = {
  shield: number | null
  heal: number | null
  bleed: number | null
  burn: number | null
  poison: number | null
  shock: number | null
  haste: number | null
  slow: number | null
  multicast: number | null
  lifesteal: number | null
  charges: number | null
  max_charges: number | null
  price: number | null
  stacks: number | null
  ranged: number | null
}

export type OtrrItemSnapshot = {
  instance_id: number
  slug: string
  slot_index: number
  tier: number
  cooldown: number
  base_cooldown: number
  damage: number
  crit_percent: number
  position: [number, number] | null
  rotation: OtrrRotation | null
  granted_tags: string[] | null
  stats: OtrrRecordedStats
  extra_tags: OtrrNumericTag[]
}

export type OtrrBoardSnapshot = {
  hp: number
  max_hp: number
  shield: number
  level: number | null
  shock_damage: number | null
  slots: unknown[]
  items: OtrrItemSnapshot[]
  encounters: { day: number | null; slug: string }[] | null
}

export type OtrrProgressSnapshot = {
  gold: number | null
  income: number | null
  xp: number | null
  level: number | null
  max_hp: number | null
  lives: number | null
  trophies: number | null
  luck: number | null
  reroll_cost: number | null
  free_rerolls: number | null
  cheap_rerolls: number | null
  lucky_rerolls: number | null
  pass_cost: number | null
  free_passes: number | null
  cheap_passes: number | null
  extra: OtrrNumericTag[] | null
}

export type OtrrRunState = {
  progress: OtrrProgressSnapshot
  board: OtrrBoardSnapshot | null
  inventory: unknown[] | null
  effects: unknown[] | null
}

export type OtrrRunItem = {
  kind: OtrrRunItemKind
  slug: string
  instance_id: number | null
  tier: number | null
  rotation: OtrrRotation | null
  granted_tags: string[] | null
  stats: OtrrNumericTag[] | null
}

export type OtrrFightReference = {
  fight_id: string
  otfr_crc32: number | null
  outcome: {
    winner: OtrrOutcomeWinner | null
    final_tick: number | null
    tie_breaker_used: boolean | null
    player_hp: number | null
    player_shield: number | null
    opponent_hp: number | null
    opponent_shield: number | null
    items: unknown[]
  }
}

export type OtrrRunAction =
  | { ShowShop: { source: string | null; shop: unknown } }
  | { Reroll: { kind: string | null; guaranteed_lucky: boolean | null; cost: number | null; shop: unknown } }
  | { Freeze: { target: unknown; deep: boolean; frozen: boolean } }
  | { Buy: { offer: number | null; item: OtrrRunItem; price: number | null; to: unknown } }
  | { Sell: { item: OtrrRunItem; price: number | null; from: unknown } }
  | { Train: { cost: number | null; xp: number | null } }
  | { Move: { item: OtrrRunItem; from: unknown; to: unknown } }
  | { Rotate: { item: OtrrRunItem; to: OtrrRotation } }
  | { Merge: { sources: number[] | null; result: OtrrRunItem; to: unknown } }
  | { Use: { item: OtrrRunItem; target: unknown } }
  | { Choose: { kind: string; source: string | null; source_instance_id: number | null; options: unknown[]; complete: boolean; cost: number | null; target: unknown } }
  | { Effect: { source: string | null } }
  | { Pass: { item: OtrrRunItem; kind: string | null; cost: number | null; from: unknown } }
  | { Remove: { item: OtrrRunItem } }
  | { Fight: { fight: OtrrFightReference } }
  | { Custom: { name: string; value: number | null; note: string } }
  | { Gap: { reason: string; details: string } }

export type OtrrRunStep = {
  prng: unknown
  action: OtrrRunAction
  changes: unknown[] | null
  after: OtrrProgressSnapshot
  timestamp_ms: number | null
  decision: unknown
}

export type OtrrRunDay = {
  day: number
  start: OtrrRunState
  teammate: OtrrRunState | null
  steps: OtrrRunStep[]
}

export type OtrrRunRecord = {
  header: {
    game_version: string
    build_digest: number[]
    capture_source: OtrrCaptureSource
    captured_at_unix_ms: number
    match_id: string
    notes: string
  }
  start: {
    mode: string | null
    teammate_run_id: string | null
    packs: string[] | null
    choices: { day: number | null; slug: string }[] | null
    prng: unknown
    state: OtrrRunState
    started_at_ms: number | null
    custom_opponents: boolean | null
    cohort: string | null
    recorder_revision: string | null
    objectives: { kind: string; slug: string; target_tier: number | null; exact_tier: boolean | null }[] | null
    attached_mid_run: boolean | null
  }
  days: OtrrRunDay[]
  outcome: {
    result: OtrrRunResult | null
    final_day: number | null
    state: OtrrRunState
    ended_at_ms: number | null
    incomplete_reason: string | null
    post_run_fight: OtrrFightReference | null
  }
}

/** Decodes a binary `.otrr` run record into its `RunRecord` JSON object via `oakentower-wasm`. */
export function decodeOtrr(bytes: Uint8Array): OtrrRunRecord {
  ensureInitialized()
  try {
    return JSON.parse(wasmDecodeOtrr(bytes)) as OtrrRunRecord
  } catch (thrown) {
    throw toRecordError(thrown)
  }
}

/** Decodes and structurally validates a binary `.otrr` run record via `oakentower-wasm`. */
export function validateOtrr(bytes: Uint8Array): RecordValidation {
  ensureInitialized()
  try {
    return JSON.parse(wasmValidateOtrr(bytes)) as RecordValidation
  } catch (thrown) {
    throw toRecordError(thrown)
  }
}
