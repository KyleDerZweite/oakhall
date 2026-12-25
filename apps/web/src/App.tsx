import { useEffect } from 'react'
import { findPage, isKind, kinds } from './core/data'
import type { Page } from './core/design'
import { remember } from './core/menu'
import { soon, type SoonId } from './core/parts'
import { follow, usePath } from './core/route'
import { Command } from './core/command'
import { Rail } from './core/scroll'
import { section } from './core/site'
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
  const now = render(path)
  useEffect(() => { document.title = now.title + ' · Oakhall' }, [now.title])
  useEffect(() => { if (now.entry) remember(now.entry) }, [now.entry])
  const { Frame } = design
  return <div className="site sheet" onClick={follow}>
    <Frame page={now.page} path={path}>{now.view}</Frame>
    <Command />
    <Rail />
  </div>
}
