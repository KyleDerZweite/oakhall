import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

const listeners = new Set<() => void>()
const notify = () => listeners.forEach(listener => listener())
if (typeof window !== 'undefined') addEventListener('popstate', notify)
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const usePath = () => useSyncExternalStore(subscribe, () => location.pathname.replace(/([^/])$/, '$1/'), () => '/')

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** Fades between two states of the page where the browser supports it. */
export function fade(change: () => void) {
  if (!document.startViewTransition || calm()) return change()
  document.startViewTransition(() => flushSync(change))
}
/** `hash` names the part of the page to scroll to. */
export function go(path: string, hash = '') {
  if (path === location.pathname + location.search) return document.getElementById(hash.slice(1))?.scrollIntoView()
  fade(() => {
    history.pushState(null, '', path + hash)
    notify()
    scrollTo(0, 0)
    if (hash) requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView())
  })
}
/** Links stay plain anchors. Clicks on internal ones change the page without a reload. */
export function follow(event: React.MouseEvent) {
  const link = (event.target as Element).closest?.('a')
  if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  if (link.origin !== location.origin || link.target || link.hasAttribute('download') || link.getAttribute('href')?.startsWith('#')) return
  event.preventDefault()
  go(link.pathname + link.search, link.hash)
}
