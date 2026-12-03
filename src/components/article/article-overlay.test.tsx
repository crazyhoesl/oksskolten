import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

vi.mock('./article-detail', () => ({
  ArticleDetail: ({ articleUrl }: { articleUrl: string }) => <div>{articleUrl}</div>,
}))

import { ArticleOverlay } from './article-overlay'

describe('ArticleOverlay', () => {
  let pushSpy: ReturnType<typeof vi.spyOn>
  let backSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    history.replaceState({}, '')
    pushSpy = vi.spyOn(history, 'pushState')
    backSpy = vi.spyOn(history, 'back').mockImplementation(() => {})
  })

  afterEach(() => {
    pushSpy.mockRestore()
    backSpy.mockRestore()
  })

  it('adds a history entry while open, so the back gesture closes the article', () => {
    const onClose = vi.fn()
    render(<ArticleOverlay articleUrl="https://example.com/a" onClose={onClose} />)
    expect(pushSpy).toHaveBeenCalledWith(expect.objectContaining({ articleOverlay: true }), '')

    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(onClose).toHaveBeenCalled()
  })

  it('closing with the button takes its history entry back out', () => {
    const onClose = vi.fn()
    const { rerender } = render(<ArticleOverlay articleUrl="https://example.com/a" onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
    rerender(<ArticleOverlay articleUrl={null} onClose={onClose} />)
    expect(backSpy).toHaveBeenCalledTimes(1)
  })

  it('closing by the back gesture does not go back a second time', () => {
    const onClose = vi.fn()
    const { rerender } = render(<ArticleOverlay articleUrl="https://example.com/a" onClose={onClose} />)
    window.dispatchEvent(new PopStateEvent('popstate'))
    rerender(<ArticleOverlay articleUrl={null} onClose={onClose} />)
    expect(backSpy).not.toHaveBeenCalled()
  })

  it('a swipe to the right on the open article closes it (through the real dialog portal)', async () => {
    const onClose = vi.fn()
    render(<ArticleOverlay articleUrl="https://example.com/a" onClose={onClose} />)
    const panel = await screen.findByRole('dialog')
    panel.getBoundingClientRect = () => ({ width: 375 }) as DOMRect
    const t = (x: number) => [{ identifier: 0, target: panel, clientX: x, clientY: 400 }] as unknown as Touch[]
    panel.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: t(20), changedTouches: t(20) }))
    panel.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: t(260), changedTouches: t(260) }))
    expect(panel.style.transform).toBe('translateX(240px)')
    panel.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: t(260) }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('the close button bar makes room for the iPhone status bar', () => {
    render(<ArticleOverlay articleUrl="https://example.com/a" onClose={vi.fn()} />)
    const bar = screen.getByRole('button', { name: 'Close' }).parentElement!
    expect(bar.style.height).toBe('calc(3rem + var(--safe-area-inset-top, 0px))')
    expect(screen.getByRole('button', { name: 'Close' }).className).toContain('w-11 h-11')
  })
})
