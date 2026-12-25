import { useEffect } from 'react'
import { findPage, isKind, kinds, sourceUrl, version } from './core/data'
import type { Page } from './core/design'
import { remember } from './core/menu'
import { soon, type SoonId } from './core/parts'
import { follow, usePath } from './core/route'
import { Rail } from './core/scroll'
import { section, sections } from './core/site'
import { useSlash } from './core/ui'
import { design } from './sheet'

function render(path: string): { page: Page; title: string; view: React.ReactNode; entry?: string } {
  const [, first, second, third] = path.split('/')
  const { Home, SimHome, Combat, Soon, WikiHome, Index, Record, StatsHome, Rolls, Compare, Rewards, Accuracy, About } = design
  if (first === 'sim') return second in soon ? { page: 'sim', title: soon[second as SoonId].name + ' simulator', view: <Soon key={second} id={second as SoonId} /> }
    : second === 'combat' ? { page: 'sim', title: 'Combat simulator', view: <Combat /> } : { page: 'sim', title: 'Simulator', view: <SimHome /> }
  if (first === 'wiki' && isKind(second)) {
    const entry = third ? findPage(second, third) : undefined
    return entry ? { page: 'wiki', title: entry.name, view: <Record key={entry.id} entry={entry} />, entry: entry.id } : { page: 'wiki', title: kinds[second], view: <Index key={second} kind={second} /> }
  }
  if (first === 'wiki') return { page: 'wiki', title: 'Wiki', view: <WikiHome /> }
  if (first === 'stats') {
    const View = { rolls: Rolls, items: Compare, rewards: Rewards, accuracy: Accuracy }[second] ?? StatsHome
    return { page: 'stats', title: section('stats').links.find(link => link.path === path)?.name ?? 'Stats', view: <View /> }
  }
  return first === 'about' ? { page: 'about', title: 'Method and limits', view: <About /> } : { page: 'home', title: 'Oaken Tower in numbers', view: <Home /> }
}

export default function App() {
  const path = usePath()
  useSlash()
  const now = render(path)
  useEffect(() => { document.title = now.title + ' · Oakhall' }, [now.title])
  useEffect(() => { if (now.entry) remember(now.entry) }, [now.entry])
  const { Frame } = design
  return <div className="site sheet" onClick={follow}>
    <Frame page={now.page} path={path}>{now.view}</Frame>
    <footer className="credits"><nav aria-label="All sections">{sections.map(each => <a key={each.id} href={each.path}>{each.name}</a>)}<a href="/about/">Method and limits</a></nav>
      <p>Data and simulator from <a href={sourceUrl} target="_blank" rel="noreferrer">oakentower-rs</a>, game {version}. Catalog contributions <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noreferrer">CC BY-NC 4.0</a>. Game assets © Bocary.</p></footer>
    <Rail />
  </div>
}
