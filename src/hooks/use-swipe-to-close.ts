import { useEffect, useRef } from 'react'

/** How far (share of the panel width) a swipe must travel to close */
const CLOSE_DISTANCE = 0.33
/** ...or how fast it must be released (px/ms) */
const CLOSE_VELOCITY = 0.5
/** Movement before the gesture decides between horizontal swipe and vertical scroll */
const DECIDE_AFTER_PX = 10
const ANIMATION_MS = 200

/** True if the touch started inside something that scrolls sideways itself (code, tables, carousels). */
function startsInHorizontalScroller(target: EventTarget | null, root: HTMLElement): boolean {
  let el = target instanceof Element ? target : null
  while (el && el !== root) {
    if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 1) {
      const overflowX = getComputedStyle(el).overflowX
      if (overflowX === 'auto' || overflowX === 'scroll') return true
    }
    el = el.parentElement
  }
  return false
}

/**
 * Swipe right to close a panel that slid in from the right (iOS-style back
 * gesture). The panel follows the finger; releasing far or fast enough slides
 * it out and calls `onClose`, otherwise it snaps back. Vertical scrolling and
 * sideways-scrolling content are left alone.
 *
 * While the panel is being dragged or dismissed it carries
 * `data-swipe="dragging" | "closing"`, so its own exit animation can be
 * switched off for a swipe close.
 *
 * Takes the element itself (from a callback ref / state), not a ref object:
 * portalled dialogs mount their content one render later, after a plain ref
 * would already have been read as null.
 */
export function useSwipeToClose(el: HTMLElement | null, onClose: () => void, enabled: boolean) {
  // a ref, so a re-render of the parent mid-swipe does not reset the gesture
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!el || !enabled) return

    let start: { x: number; y: number; t: number } | null = null
    let mode: 'undecided' | 'swipe' | 'scroll' = 'undecided'
    let dx = 0

    const reset = () => {
      el.style.transition = ''
      el.style.transform = ''
      delete el.dataset.swipe
    }

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || startsInHorizontalScroller(e.target, el)) {
        start = null
        return
      }
      const t = e.touches[0]
      start = { x: t.clientX, y: t.clientY, t: performance.now() }
      mode = 'undecided'
      dx = 0
    }

    const onMove = (e: TouchEvent) => {
      if (!start || mode === 'scroll') return
      const t = e.touches[0]
      const mx = t.clientX - start.x
      const my = t.clientY - start.y
      if (mode === 'undecided') {
        if (Math.abs(mx) < DECIDE_AFTER_PX && Math.abs(my) < DECIDE_AFTER_PX) return
        mode = mx > 0 && Math.abs(mx) > Math.abs(my) * 1.2 ? 'swipe' : 'scroll'
        if (mode === 'scroll') return
        el.dataset.swipe = 'dragging'
        el.style.transition = 'none'
      }
      e.preventDefault() // no vertical scroll while swiping sideways
      dx = Math.max(0, mx)
      el.style.transform = `translateX(${dx}px)`
    }

    const onEnd = () => {
      if (!start || mode !== 'swipe') {
        start = null
        return
      }
      const velocity = dx / Math.max(1, performance.now() - start.t)
      start = null
      const width = el.getBoundingClientRect().width || window.innerWidth
      el.style.transition = `transform ${ANIMATION_MS}ms ease-out`
      if (dx > width * CLOSE_DISTANCE || (velocity > CLOSE_VELOCITY && dx > 40)) {
        el.dataset.swipe = 'closing'
        el.style.transform = 'translateX(100%)'
        window.setTimeout(() => onCloseRef.current(), ANIMATION_MS)
      } else {
        el.style.transform = 'translateX(0)'
        window.setTimeout(reset, ANIMATION_MS)
      }
    }

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd, { passive: true })
    el.addEventListener('touchcancel', onEnd, { passive: true })
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
      reset()
    }
  }, [el, enabled])
}
