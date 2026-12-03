import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useSwipeToClose } from './use-swipe-to-close'

function touch(x: number, y: number): Touch {
  return { identifier: 0, target: document, clientX: x, clientY: y } as unknown as Touch
}

function fire(el: Element, type: 'touchstart' | 'touchmove' | 'touchend', x: number, y: number) {
  const list = [touch(x, y)] as unknown as Touch[]
  const e = new TouchEvent(type, {
    bubbles: true,
    cancelable: true,
    touches: type === 'touchend' ? [] : list,
    changedTouches: list,
  })
  el.dispatchEvent(e)
  return e
}

describe('useSwipeToClose', () => {
  let panel: HTMLDivElement
  let onClose: () => void

  beforeEach(() => {
    vi.useFakeTimers()
    panel = document.createElement('div')
    document.body.appendChild(panel)
    panel.getBoundingClientRect = () => ({ width: 300 }) as DOMRect
    onClose = vi.fn()
    renderHook(() => useSwipeToClose(panel, onClose, true))
  })

  afterEach(() => {
    panel.remove()
    vi.useRealTimers()
  })

  it('follows the finger and closes after a long swipe to the right', () => {
    fire(panel, 'touchstart', 20, 300)
    const move = fire(panel, 'touchmove', 140, 305)
    expect(move.defaultPrevented).toBe(true)
    expect(panel.style.transform).toBe('translateX(120px)')
    vi.advanceTimersByTime(500) // a slow swipe, so only the distance counts
    fire(panel, 'touchend', 140, 305)
    expect(panel.dataset.swipe).toBe('closing')
    expect(panel.style.transform).toBe('translateX(100%)')
    vi.advanceTimersByTime(250)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('snaps back after a short slow swipe', () => {
    fire(panel, 'touchstart', 20, 300)
    fire(panel, 'touchmove', 60, 300)
    vi.advanceTimersByTime(500)
    fire(panel, 'touchend', 60, 300)
    expect(panel.style.transform).toBe('translateX(0)')
    vi.advanceTimersByTime(250)
    expect(onClose).not.toHaveBeenCalled()
    expect(panel.style.transform).toBe('')
  })

  it('a quick flick closes even when short', () => {
    fire(panel, 'touchstart', 20, 300)
    fire(panel, 'touchmove', 80, 300)
    vi.advanceTimersByTime(50) // 60px in 50ms
    fire(panel, 'touchend', 80, 300)
    vi.advanceTimersByTime(250)
    expect(onClose).toHaveBeenCalled()
  })

  it('leaves vertical scrolling alone', () => {
    fire(panel, 'touchstart', 100, 300)
    const move = fire(panel, 'touchmove', 115, 200)
    expect(move.defaultPrevented).toBe(false)
    expect(panel.style.transform).toBe('')
    fire(panel, 'touchend', 115, 200)
    vi.advanceTimersByTime(250)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('ignores swipes to the left', () => {
    fire(panel, 'touchstart', 200, 300)
    fire(panel, 'touchmove', 50, 300)
    fire(panel, 'touchend', 50, 300)
    vi.advanceTimersByTime(250)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('attaches once the element appears (portalled dialogs mount late)', () => {
    const late = document.createElement('div')
    late.getBoundingClientRect = () => ({ width: 300 }) as DOMRect
    document.body.appendChild(late)
    const close = vi.fn()
    const { rerender } = renderHook(({ el }) => useSwipeToClose(el, close, true), { initialProps: { el: null as HTMLElement | null } })
    rerender({ el: late })
    fire(late, 'touchstart', 20, 300)
    fire(late, 'touchmove', 200, 300)
    vi.advanceTimersByTime(500)
    fire(late, 'touchend', 200, 300)
    vi.advanceTimersByTime(250)
    expect(close).toHaveBeenCalled()
    late.remove()
  })

  it('leaves content that scrolls sideways (code, tables) alone', () => {
    const code = document.createElement('pre')
    code.style.overflowX = 'auto'
    Object.defineProperty(code, 'scrollWidth', { value: 800 })
    Object.defineProperty(code, 'clientWidth', { value: 300 })
    panel.appendChild(code)
    fire(code, 'touchstart', 20, 300)
    fire(code, 'touchmove', 200, 300)
    fire(code, 'touchend', 200, 300)
    vi.advanceTimersByTime(250)
    expect(panel.style.transform).toBe('')
    expect(onClose).not.toHaveBeenCalled()
  })
})
