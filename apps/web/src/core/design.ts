import type { ReactNode } from 'react'
import type { Entry,Kind } from './data'

export type Page = 'home' | 'sim' | 'wiki' | 'stats' | 'labs' | 'exchange' | 'about'
/** The frame and every page of the site. */
export type Design = {
  /** Header with the menu, and the page inside <main>. `path` is the current URL path. */
  Frame: (props: { page: Page; path: string; children: ReactNode }) => ReactNode
  /** Every address without a page. */
  Missing: (props: { path: string }) => ReactNode
  /** / */
  Home: () => ReactNode
  /** /sim/ */
  SimHome: () => ReactNode
  /** /sim/combat/ */
  Combat: () => ReactNode
  /** /wiki/ */
  WikiHome: () => ReactNode
  /** /wiki/item/ and the index of every other kind */
  Index: (props: { kind: Kind }) => ReactNode
  /** /wiki/item/fire_orb/ and every other entry */
  Record: (props: { entry: Entry }) => ReactNode
  /** /stats/ */
  StatsHome: () => ReactNode
  /** /stats/rolls/ */
  Rolls: () => ReactNode
  /** /stats/items/ */
  Compare: () => ReactNode
  /** /stats/packs/ */
  Packs: () => ReactNode
  /** /stats/rewards/ */
  Rewards: () => ReactNode
  /** /stats/accuracy/ */
  Accuracy: () => ReactNode
  /** /stats/quirks/ */
  Quirks: () => ReactNode
  /** /labs/ */
  Labs: () => ReactNode
  /** /exchange/ */
  Exchange: () => ReactNode
  /** /about/ */
  About: () => ReactNode
}
