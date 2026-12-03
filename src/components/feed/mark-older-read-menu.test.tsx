import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { LocaleContext } from '../../lib/i18n'

const { mockApiPost, mockToast } = vi.hoisted(() => {
  const toastFn = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() })
  return { mockApiPost: vi.fn(), mockToast: toastFn }
})

vi.mock('../../lib/fetcher', () => ({
  apiPost: mockApiPost,
}))

vi.mock('sonner', () => ({
  toast: mockToast,
}))

import { MarkOlderReadMenu, type MarkOlderScope } from './mark-older-read-menu'

function renderMenu(scope: MarkOlderScope, onDone = vi.fn()) {
  render(
    <LocaleContext.Provider value={{ locale: 'en', setLocale: vi.fn() }}>
      <MarkOlderReadMenu scope={scope} onDone={onDone} />
    </LocaleContext.Provider>,
  )
  return onDone
}

function openMenu() {
  const trigger = screen.getByRole('button', { name: 'Mark as read…' })
  fireEvent.keyDown(trigger, { key: 'Enter' })
}

describe('MarkOlderReadMenu', () => {
  beforeEach(() => {
    mockApiPost.mockReset()
    mockToast.mockReset()
    mockToast.success.mockReset()
    mockToast.error.mockReset()
  })

  it('shows the scope and both age options', () => {
    renderMenu({ feedId: 3, feedName: 'Heise' })
    openMenu()
    expect(screen.getByText('Feed: Heise')).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Older than 1 day' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Older than 5 days' })).toBeTruthy()
  })

  it('posts the feed scope and reports the count', async () => {
    mockApiPost.mockResolvedValue({ updated: 7 })
    const onDone = renderMenu({ feedId: 3, feedName: 'Heise' })
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Older than 5 days' }))

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(mockApiPost).toHaveBeenCalledWith('/api/articles/mark-seen-older', { days: 5, feed_id: 3 })
    expect(mockToast.success).toHaveBeenCalledWith('Marked 7 articles as read')
  })

  it('applies to all feeds when nothing is open', async () => {
    mockApiPost.mockResolvedValue({ updated: 0 })
    const onDone = renderMenu({})
    openMenu()
    expect(screen.getByText('All feeds')).toBeTruthy()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Older than 1 day' }))

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(mockApiPost).toHaveBeenCalledWith('/api/articles/mark-seen-older', { days: 1 })
    expect(mockToast).toHaveBeenCalledWith('No unread articles that old')
  })

  it('reports a failure without refreshing', async () => {
    mockApiPost.mockRejectedValue(new Error('boom'))
    const onDone = renderMenu({ categoryId: 2, categoryName: 'Tech' })
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Older than 1 day' }))

    await waitFor(() => expect(mockToast.error).toHaveBeenCalled())
    expect(mockApiPost).toHaveBeenCalledWith('/api/articles/mark-seen-older', { days: 1, category_id: 2 })
    expect(onDone).not.toHaveBeenCalled()
  })
})
