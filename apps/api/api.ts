import { createHash, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { maxTrophies } from '@oakhall/web/oakspire'
import { add, load, open, type Run } from './db'
import { playerStats } from './stats'

/** Reads an OTRR file. Throws if it is damaged, incomplete or not a normal run. The file knows neither the version of the player nor the rating. */
export type Decode = (otrr: Uint8Array) => Omit<Run, 'version' | 'rating'>
type Options = { directory: string; game: string; /** Without a token, nobody can upload. */ token?: string; /** oakentower-rs has no reader for JavaScript yet, so uploads stay off until then. */ decode?: Decode }

const hash = (text: string) => createHash('sha256').update(text).digest()
const fail = (status: number, error: string) => Response.json({ error }, { status })
const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.length > 0
const int = (value: unknown, min = -Infinity, max = Infinity): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max

function validateRun(run: Run): string | null {
  if (!run || typeof run !== 'object') return 'The run summary is missing.'
  // The ID becomes a file name.
  if (typeof run.id !== 'string' || !/^[\w-]{1,100}$/.test(run.id)) return 'The run has no valid ID.'
  if (run.source !== 'live') return 'Only live runs can be uploaded.'
  if (!nonEmpty(run.game)) return 'The run has no game version.'
  if (run.mode !== 'casual' && run.mode !== 'ranked') return 'The run has no valid mode.'
  if (!int(run.ended, 0)) return 'The run has no valid end time.'
  if (!int(run.trophies, 0, maxTrophies)) return 'The run has an invalid trophy count.'
  if (!int(run.day, 1)) return 'The run has an invalid final day.'
  if (!int(run.level, 0)) return 'The run has an invalid level.'
  if (!int(run.hp)) return 'The run has an invalid HP value.'
  if (!Array.isArray(run.packs) || !run.packs.every(nonEmpty) || new Set(run.packs).size !== run.packs.length) return 'The run has invalid packs.'
  if (!Array.isArray(run.first) || !run.first.every(nonEmpty)) return 'The run has invalid day-1 items.'
  if (!Array.isArray(run.items) || run.items.length > 6 || !run.items.every(item => item === null || (typeof item === 'object' && nonEmpty(item.id)))) return 'The run has invalid tower items.'
  if (!Array.isArray(run.days)) return 'The run has invalid day rows.'
  const seenDays = new Set<number>()
  for (const row of run.days) {
    if (!row || typeof row !== 'object' || !int(row.day, 1) || seenDays.has(row.day) || typeof row.won !== 'boolean' || !int(row.level, 0) || !int(row.hp) || !int(row.spent, 0) || !int(row.rerolls, 0) || !int(row.bought, 0)) {
      return 'The run has invalid day rows.'
    }
    seenDays.add(row.day)
  }
  return null
}

export function api({ directory, game, token, decode }: Options) {
  let { db, mock } = load(directory)
  const originals = join(directory, 'originals')

  async function upload(request: Request, url: URL) {
    if (!token || !decode) return fail(503, 'Uploads are off.')
    if (!timingSafeEqual(hash(request.headers.get('authorization') ?? ''), hash(`Bearer ${token}`))) return fail(401, 'The token is missing or wrong.')
    const player = url.searchParams.get('version'), rating = url.searchParams.get('rating')
    if (!player || rating !== null && !/^\d{1,5}$/.test(rating)) return fail(400, 'Send the version of the player, and the rating as a whole number.')
    const bytes = new Uint8Array(await request.arrayBuffer())
    let run: Run
    try { run = { ...decode(bytes), version: player, rating: rating === null ? null : Number(rating) } }
    catch (error) { return fail(422, `The file is not a usable run: ${error instanceof Error ? error.message : error}`) }
    const invalid = validateRun(run)
    if (invalid) return fail(422, invalid)
    if ((run.mode === 'ranked') !== (run.rating !== null)) return fail(400, 'Ranked runs need a rating, and Casual runs have none.')

    const file = join(originals, run.id + '.otrr')
    const known = !mock && db.query('SELECT 1 FROM runs WHERE id = ?').get(run.id)
    if (existsSync(file) && !readFileSync(file).equals(bytes)) return fail(409, 'Another file with this ID exists.')
    // Sending the same file again is safe, for example after a lost connection.
    if (known) return Response.json({ id: run.id, added: false })
    mkdirSync(originals, { recursive: true })
    writeFileSync(file + '.part', bytes)
    renameSync(file + '.part', file)
    // The first real run creates the real database and ends the mock data.
    const real = mock ? open(join(directory, 'oakspire.db')) : db
    add(real, [run])
    if (mock) { db.close(); db = real; mock = false }
    return Response.json({ id: run.id, added: true }, { status: 201 })
  }

  return {
    close: () => db.close(),
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url), route = `${request.method} ${url.pathname}`
      try {
        if (route === 'GET /api/oakspire') return Response.json({ mock, stats: playerStats(db, game) }, { headers: { 'cache-control': 'public, max-age=60' } })
        if (route === 'POST /api/oakspire/runs') return await upload(request, url)
        return fail(404, 'Not found.')
      } catch (error) {
        console.error(error)
        return fail(500, 'Something went wrong.')
      }
    },
  }
}
