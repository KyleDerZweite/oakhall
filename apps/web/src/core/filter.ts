const plain = (text: string) => text.toLowerCase().replaceAll(',', '').trim()
/**
 * Whether a cell fits what the reader typed. Text has to contain every word. Numbers understand
 * `9`, `>8`, `>=8`, `<5`, `<=5` and `8-10`. An unfinished condition such as `>` hides nothing.
 */
export function fits(cell: string | number, query: string) {
  const wanted = plain(query)
  if (!wanted) return true
  if (typeof cell === 'string') { const text = plain(cell); return wanted.split(/\s+/).every(word => text.includes(word)) }
  const [, sign, from, to] = wanted.match(/^(>=|<=|>|<|=)?\s*(\d+(?:\.\d+)?)?(?:\s*-\s*(\d+(?:\.\d+)?)?)?$/) ?? []
  if (from === undefined) return !!sign
  const low = +from
  if (sign === '>') return cell > low
  if (sign === '>=') return cell >= low
  if (sign === '<') return cell < low
  if (sign === '<=') return cell <= low
  return wanted.includes('-') ? cell >= low && (to === undefined || cell <= +to) : cell === low
}
