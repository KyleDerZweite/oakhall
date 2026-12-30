import { Database } from 'bun:sqlite'
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { EndBuild } from '@oakhall/web/oakspire'
import { mockRuns } from './mock'

export type RunDay = { day: number; won: boolean; level: number; hp: number; spent: number; rerolls: number; bought: number }
/** One finished run, as the database stores it. */
export type Run = EndBuild & { /** After a Ranked run. */ rating: number | null; /** Items bought on day 1. */ first: string[]; days: RunDay[] }

/** Opens a database and creates the tables if it is new. */
export function open(path: string) {
  const db = new Database(path, { create: true, strict: true })
  db.run('PRAGMA journal_mode = WAL')
  db.run('PRAGMA foreign_keys = ON')
  if (!db.query("SELECT 1 FROM sqlite_schema WHERE name = 'runs'").get()) db.transaction(() => db.run(readFileSync(join(import.meta.dirname, 'schema.sql'), 'utf8')))()
  return db
}

/** Adds runs. All of them or none. */
export function add(db: Database, runs: Run[]) {
  const run = db.query('INSERT INTO runs VALUES ($id, $source, $game, $version, $mode, $ended, $trophies, $day, $level, $hp, $rating)')
  const pack = db.query('INSERT INTO packs VALUES (?, ?)'), item = db.query('INSERT INTO items VALUES (?, ?, ?, ?, ?)'), day = db.query('INSERT INTO days VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  db.transaction(() => {
    for (const { packs, items, first, days, ...row } of runs) {
      run.run(row)
      for (const id of packs) pack.run(row.id, id)
      first.forEach((id, slot) => item.run(row.id, 'first', slot, id, '{}'))
      items.forEach((placed, slot) => { if (placed) { const { id, ...rest } = placed; item.run(row.id, 'final', slot, id, JSON.stringify(rest)) } })
      for (const each of days) day.run(row.id, each.day, Number(each.won), each.level, each.hp, each.spent, each.rerolls, each.bought)
    }
  })()
}

/** The real database of a directory, or fake runs while there is none. */
export function load(directory: string) {
  mkdirSync(directory, { recursive: true })
  const real = join(directory, 'oakspire.db'), fake = join(directory, 'mock.oakspire.db')
  if (existsSync(real)) return { db: open(real), mock: false }
  // Written again on every start, so that it fits the current game version and tables.
  for (const end of ['', '-wal', '-shm']) rmSync(fake + end, { force: true })
  const db = open(fake)
  add(db, mockRuns())
  return { db, mock: true }
}
