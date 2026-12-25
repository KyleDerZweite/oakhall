import type { Entry } from './data'

export const Team = ({ list }: { list: Entry[] }) => <span className="team">{list.map((entry, n) => <img key={n} src={entry.image!} alt="" loading="lazy" />)}</span>
