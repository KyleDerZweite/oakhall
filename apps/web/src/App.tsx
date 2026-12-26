import { useEffect } from 'react'
import { findPage, isKind, kinds } from './core/data'
import type { Page } from './core/design'
import { remember } from './core/menu'
import { follow, usePath } from './core/route'
import { Command } from './core/command'
import { Rail } from './core/scroll'
import { section, tabTitle } from './core/site'
import { design } from './sheet'
import { Chest, Health, Present, Shop } from './sims'

const statsTab = (path: string) => { const link = section('stats').links.find(link => link.path === path); return link?.tab ?? link?.name }
function render(path: string): { page: Page; title: string; view: React.ReactNode; entry?: string } {
  const [, first, second, third] = path.split('/')
  const { Home, SimHome, Combat, WikiHome, Index, Record, StatsHome, Rolls, Compare, Rewards, Accuracy, Quirks, About } = design
  if (first === 'sim') {
    const View = { combat: Combat, shop: Shop, chest: Chest, present: Present, health: Health }[second] ?? SimHome
    return { page: 'sim', title: section('sim').links.find(link => link.path === path)?.name ?? 'Simulator', view: <View /> }
  }
  if (first === 'wiki' && isKind(second)) {
    const entry = third ? findPage(second, third) : undefined
    return entry ? { page: 'wiki', title: entry.name, view: <Record key={entry.id} entry={entry} />, entry: entry.id } : { page: 'wiki', title: kinds[second], view: <Index key={second} kind={second} /> }
  }
  if (first === 'wiki') return { page: 'wiki', title: 'Wiki', view: <WikiHome /> }
  if (first === 'stats') {
    const View = { rolls: Rolls, items: Compare, rewards: Rewards, accuracy: Accuracy, quirks: Quirks }[second] ?? StatsHome
    return { page: 'stats', title: statsTab(path) ?? 'Stats', view: <View /> }
  }
  return first === 'about' ? { page: 'about', title: 'Method', view: <About /> } : { page: 'home', title: 'Oakhall', view: <Home /> }
}

export default function App() {
  const path = usePath()
  const now = render(path)
  useEffect(() => { document.title = tabTitle(now.title) }, [now.title])
  useEffect(() => { if (now.entry) remember(now.entry) }, [now.entry])
  const { Frame } = design
  return <div className="site sheet" onClick={follow}>
    <Frame page={now.page} path={path}>{now.view}</Frame>
    <Command />
    <Rail />
  </div>
}
