import { useEffect } from 'react'
import { findPage, isKind, kinds } from './core/data'
import type { Page } from './core/design'
import { remember } from './core/menu'
import { follow, usePath } from './core/route'
import { Command } from './core/command'
import { Rail } from './core/scroll'
import { Toast } from './core/toast'
import { section, tabTitle } from './core/site'
import { Caught, Days, Overview, PickedItems, PickedPacks, ProgressPage, Project, Runs } from './oakspire'
import { Controls, Details, Problems, Questions, Rating, Statuses } from './faq'
import { download, project } from './core/oakspire'
import { design } from './sheet'
import { Chest, Health, Leveling, Present, Shop } from './sims'

const statsTab = (path: string) => { const link = section('stats').links.find(link => link.path === path); return link?.tab ?? link?.name }
function render(path: string): { page: Page; title: string; view: React.ReactNode; entry?: string } {
  const [, first, second, third] = path.split('/')
  const { Home, SimHome, Combat, WikiHome, Index, Record, StatsHome, Rolls, Compare, Packs, Rewards, Accuracy, Quirks, Exchange, About, Missing } = design
  const missing = (page: Page = 'home') => ({ page, title: 'Page not found', view: <Missing path={path} /> })
  if (first === 'sim') {
    const View = { combat: Combat, shop: Shop, chest: Chest, present: Present, health: Health, leveling: Leveling }[second]
    if (second && !View) return missing('sim')
    return { page: 'sim', title: section('sim').links.find(link => link.path === path)?.name ?? 'Simulator', view: View ? <View /> : <SimHome /> }
  }
  if (first === 'wiki' && isKind(second)) {
    const entry = third ? findPage(second, third) : undefined
    if (third && !entry) return missing('wiki')
    return entry ? { page: 'wiki', title: entry.name, view: <Record key={entry.id} entry={entry} />, entry: entry.id } : { page: 'wiki', title: kinds[second], view: <Index key={second} kind={second} /> }
  }
  if (first === 'wiki') return second ? missing('wiki') : { page: 'wiki', title: 'Wiki', view: <WikiHome /> }
  if (first === 'stats') {
    const View = { rolls: Rolls, items: Compare, packs: Packs, rewards: Rewards, accuracy: Accuracy, quirks: Quirks }[second]
    if (second && !View) return missing('stats')
    return { page: 'stats', title: statsTab(path) ?? 'Stats', view: View ? <View /> : <StatsHome /> }
  }
  if (first === 'oakspire') {
    const View = { items: PickedItems, packs: PickedPacks, days: Days, progress: ProgressPage, runs: Runs, download: Caught, about: Project }[second]
    if (second && !View) return missing('oakspire')
    return { page: 'oakspire', title: section('oakspire').links.find(link => link.path === path)?.name ?? [download, project].find(page => page.path === path)?.title ?? 'Oakspire', view: View ? <View /> : <Overview /> }
  }
  if (first === 'faq') {
    const View = { controls: Controls, status: Statuses, rating: Rating, help: Problems, details: Details }[second]
    if (second && !View) return missing('faq')
    return { page: 'faq', title: section('faq').links.find(link => link.path === path)?.name ?? 'FAQ', view: View ? <View /> : <Questions /> }
  }
  if (first === 'exchange') return second ? missing('exchange') : { page: 'exchange', title: section('exchange').name, view: <Exchange /> }
  if (first && first !== 'about') return missing()
  return first ? { page: 'about', title: 'Method', view: <About /> } : { page: 'home', title: 'Oakhall', view: <Home /> }
}

export default function App() {
  const path = usePath()
  const now = render(path)
  useEffect(() => { document.title = tabTitle(now.title) }, [now.title])
  useEffect(() => { if (now.entry) remember(now.entry) }, [now.entry])
  // The page is built in the browser, so its parts do not exist yet when the browser looks for the hash.
  useEffect(() => { if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView() }, [])
  const { Frame } = design
  return <div className="site sheet" onClick={follow}>
    <Frame page={now.page} path={path}>{now.view}</Frame>
    <Command />
    <Toast />
    <Rail />
  </div>
}
