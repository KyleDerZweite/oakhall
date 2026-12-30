import type { Database } from 'bun:sqlite'
import { maxTrophies, rankOf, recentRuns, startRank, type DayStats, type EndBuild, type ModeTotals, type PlayerStats, type Progress, type Share } from '@oakhall/web/oakspire'

/** The run list has at most this many runs. Every other number covers all of them. */
export const listedRuns = 500
const day = 86400_000

const outcome = `count(*) runs, coalesce(sum(trophies = ${maxTrophies}), 0) wins, coalesce(avg(trophies), 0) trophies, coalesce(avg(trophies * trophies), 0) squares`
const totals = `${outcome}, coalesce(avg(day), 0) finalDay`

/** Everything the pages show about the live runs of one game version, or `null` without runs. */
export function playerStats(db: Database, game: string, now = Date.now()): PlayerStats | null {
  // Every query starts from the same runs, so simulated runs and other game versions never get in.
  const all = <T>(sql: string, ...values: (string | number)[]) => db.query(`WITH own AS (SELECT * FROM runs WHERE source = 'live' AND game = ?) ${sql}`).all(game, ...values) as T[]
  const of = (mode: string) => all<ModeTotals>(`SELECT ${totals} FROM own WHERE mode = ?`, mode)[0]
  const shares = (from: string) => all<Share>(`SELECT picked.id, ${outcome} FROM (${from}) picked JOIN own ON own.id = picked.run GROUP BY picked.id ORDER BY runs DESC, wins DESC, picked.id`)
  const [{ updated }] = all<{ updated: number | null }>('SELECT max(ended) updated FROM own')
  if (updated === null) return null

  const counts = new Map(all<{ trophies: number; runs: number }>('SELECT trophies, count(*) runs FROM own GROUP BY trophies').map(row => [row.trophies, row.runs]))
  const rating = (before: number) => all<{ rating: number }>('SELECT rating FROM own WHERE rating IS NOT NULL AND ended < ? ORDER BY ended DESC LIMIT 1', before)[0]?.rating ?? startRank.rating
  // Today and the six days before, like the averages over 7 days.
  const current = rating(Infinity), change = current - rating((Math.floor(now / day) - 6) * day)
  const runs = all<Omit<EndBuild, 'packs' | 'items'> & { packs: string; items: string }>(`
    SELECT id, source, game, version, mode, ended, trophies, day, level, hp,
      (SELECT json_group_array(packs.id) FROM packs WHERE run = own.id) packs,
      (SELECT json_group_array(json_object('slot', slot, 'id', items.id, 'placed', json(placed))) FROM items WHERE run = own.id AND moment = 'final') items
    FROM own ORDER BY ended DESC, id LIMIT ${listedRuns}`)
  return {
    source: 'live', updated, game, rank: { name: rankOf(current), rating: current, change },
    totals: { casual: of('casual'), ranked: of('ranked') },
    recent: all<ModeTotals>(`SELECT ${totals} FROM (SELECT * FROM own WHERE mode = 'casual' ORDER BY ended DESC, id LIMIT ${recentRuns})`)[0],
    trophies: Array.from({ length: maxTrophies + 1 }, (_, n) => counts.get(n) ?? 0),
    // An item counts once per run, even with several copies.
    firstDay: shares("SELECT DISTINCT run, id FROM items WHERE moment = 'first'"),
    finalItems: shares("SELECT DISTINCT run, id FROM items WHERE moment = 'final'"),
    packs: shares('SELECT run, id FROM packs'),
    days: all<DayStats>(`
      SELECT days.day, count(*) runs, sum(won) won,
        sum(days.day = own.day AND trophies = ${maxTrophies}) endedWon, sum(days.day = own.day AND trophies < ${maxTrophies}) endedLost,
        avg(days.level) level, avg(days.hp) hp, avg(spent) spent, avg(rerolls) rerolls, avg(bought) bought
      FROM days JOIN own ON own.id = days.run GROUP BY days.day ORDER BY days.day`),
    // With max(), SQLite takes the rating from the row of the last run.
    progress: all<Progress & { last: number }>(`SELECT ${totals}, ended / ${day} * ${day} date, mode, rating, max(ended) last FROM own GROUP BY date, mode ORDER BY date, mode`).map(({ last, ...row }) => row),
    runs: runs.map(({ packs, items, ...run }) => {
      const tower: EndBuild['items'] = Array(6).fill(null)
      for (const { slot, id, placed } of JSON.parse(items)) tower[slot] = { id, ...placed }
      return { ...run, packs: JSON.parse(packs), items: tower }
    }),
  }
}
