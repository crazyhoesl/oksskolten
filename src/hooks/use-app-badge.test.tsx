import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, waitFor, act } from '@testing-library/react'
import { SWRConfig } from 'swr'

const { mockFetcher } = vi.hoisted(() => ({ mockFetcher: vi.fn() }))
vi.mock('../lib/fetcher', () => ({ fetcher: mockFetcher }))

import { AppBadgeSync } from './use-app-badge'

const feeds = (unread: number[]) => ({
  feeds: unread.map((n, i) => ({ id: i + 1, disabled: 0, type: 'rss', unread_count: n })),
})

function renderSync() {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <AppBadgeSync />
    </SWRConfig>,
  )
}

describe('AppBadgeSync', () => {
  let setAppBadge: ReturnType<typeof vi.fn>

  beforeEach(() => {
    mockFetcher.mockReset()
    setAppBadge = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'setAppBadge', { value: setAppBadge, configurable: true })
    Object.defineProperty(navigator, 'clearAppBadge', { value: vi.fn().mockResolvedValue(undefined), configurable: true })
  })

  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).setAppBadge
    delete (navigator as unknown as Record<string, unknown>).clearAppBadge
  })

  it('puts the Inbox unread count on the app icon', async () => {
    mockFetcher.mockResolvedValue(feeds([3, 4]))
    renderSync()
    await waitFor(() => expect(setAppBadge).toHaveBeenCalledWith(7))
    expect(mockFetcher).toHaveBeenCalledWith('/api/feeds')
  })

  it('refreshes the count when the app comes back to the foreground', async () => {
    mockFetcher.mockResolvedValueOnce(feeds([3])).mockResolvedValue(feeds([3, 5]))
    renderSync()
    await waitFor(() => expect(setAppBadge).toHaveBeenCalledWith(3))

    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    await waitFor(() => expect(setAppBadge).toHaveBeenCalledWith(8))
  })

  it('does nothing where the Badging API is missing', async () => {
    delete (navigator as unknown as Record<string, unknown>).setAppBadge
    renderSync()
    await new Promise(r => setTimeout(r, 20))
    expect(mockFetcher).not.toHaveBeenCalled()
  })
})
