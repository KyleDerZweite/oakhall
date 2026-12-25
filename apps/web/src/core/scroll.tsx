import { useEffect, useRef, type HTMLAttributes, type RefObject } from 'react'

/** A scrollbar drawn by the site. It follows a scroll area, or the page without `of`. Wheel, touch and keys stay native. */
export function Rail({ of, axis = 'y' }: { of?: RefObject<HTMLElement | null>; axis?: 'x' | 'y' }) {
  const track = useRef<HTMLDivElement>(null)
  const across = axis === 'x'
  const area = () => of ? of.current! : document.scrollingElement as HTMLElement
  const measure = () => {
    const box = area()
    return across ? { size: box.clientWidth, full: box.scrollWidth, at: box.scrollLeft } : { size: box.clientHeight, full: box.scrollHeight, at: box.scrollTop }
  }
  useEffect(() => {
    const box = area()
    let frame = 0
    const paint = () => {
      frame = 0
      const rail = track.current
      if (!rail) return
      const { size, full, at } = measure()
      rail.hidden = full - size < 2
      const length = across ? rail.clientWidth : rail.clientHeight
      const thumb = Math.max(36, size / full * length)
      rail.style.setProperty('--thumb', thumb + 'px')
      rail.style.setProperty('--shift', at / Math.max(1, full - size) * (length - thumb) + 'px')
    }
    const later = () => { frame ||= requestAnimationFrame(paint) }
    const source = of ? box : window
    source.addEventListener('scroll', later, { passive: true })
    const sizes = new ResizeObserver(later)
    sizes.observe(of ? box : document.body)
    addEventListener('resize', later)
    const content = new MutationObserver(later)
    if (of) content.observe(box, { childList: true, subtree: true })
    paint()
    return () => { cancelAnimationFrame(frame); source.removeEventListener('scroll', later); removeEventListener('resize', later); sizes.disconnect(); content.disconnect() }
  }, [])
  const grab = (event: React.PointerEvent) => {
    if (event.button) return
    event.preventDefault()
    const rail = track.current!
    const box = rail.getBoundingClientRect()
    const thumb = rail.firstElementChild!.getBoundingClientRect()
    const point = (each: { clientX: number; clientY: number }) => across ? each.clientX - box.left : each.clientY - box.top
    const [start, length, width] = across ? [thumb.left - box.left, box.width, thumb.width] : [thumb.top - box.top, box.height, thumb.height]
    // A click beside the thumb centers it there first.
    const held = event.target === rail ? width / 2 : point(event) - start
    const to = (each: { clientX: number; clientY: number }) => {
      const { size, full } = measure()
      area().scrollTo({ [across ? 'left' : 'top']: (point(each) - held) / Math.max(1, length - width) * (full - size), behavior: 'instant' })
    }
    rail.setPointerCapture(event.pointerId)
    rail.dataset.held = ''
    to(event)
    rail.onpointermove = to
    rail.onpointerup = rail.onpointercancel = () => { rail.onpointermove = null; delete rail.dataset.held }
  }
  return <div ref={track} className="rail" data-axis={axis} data-page={of ? undefined : ''} aria-hidden onPointerDown={grab}><i /></div>
}

/** A scroll area with the scrollbar of the site. */
export function Scroll({ axis = 'y', children, className = '', ...rest }: HTMLAttributes<HTMLDivElement> & { axis?: 'x' | 'y' }) {
  const ref = useRef<HTMLDivElement>(null)
  return <div className="scroll"><div ref={ref} className={`scroll-view ${className}`} data-axis={axis} {...rest}>{children}</div><Rail of={ref} axis={axis} /></div>
}
