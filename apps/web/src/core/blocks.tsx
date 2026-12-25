import { entries, number, pathOf, type Entry } from './data'
import { useEverything, Field } from './parts'

export const Team = ({ list }: { list: Entry[] }) => <span className="team">{list.map((entry, n) => <img key={n} src={entry.image!} alt="" loading="lazy" />)}</span>
/** Search over the whole wiki. Results replace `children` while there is a search text. */
export function Everything({ children, placeholder = `Search all ${number(entries.length)} entries` }: { children: React.ReactNode; placeholder?: string }) {
  const { query, setText, groups, active } = useEverything()
  return <><Field value={query.text} onChange={setText} placeholder={placeholder} />{!active ? children : <div className="everything" aria-live="polite">{groups.map(group => <section key={group.kind}><h2>{group.name}<small>{group.count}</small></h2>
    <ul>{group.list.map(entry => <li key={entry.id}><a href={pathOf(entry)} data-rarity={entry.rarity}><img src={entry.image ?? '/sprites/ui/level.webp'} alt="" loading="lazy" /><b>{entry.name}</b><span>{entry.text}</span></a></li>)}</ul>
    {group.count > group.list.length && <p>{group.count - group.list.length} more. Type more to narrow it down.</p>}</section>)}{!groups.length && <p>Nothing matches “{query.text.trim()}”. Try a tag like Bow or a pack like Storm.</p>}</div>}</>
}
