import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { SWRConfig } from 'swr'
import { LocaleContext } from '../../../lib/i18n'

const { mockFetcher } = vi.hoisted(() => ({ mockFetcher: vi.fn() }))
vi.mock('../../../lib/fetcher', () => ({ fetcher: mockFetcher }))

import { AppBadgeSection } from './app-badge-section'

function renderSection() {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <LocaleContext.Provider value={{ locale: 'en', setLocale: vi.fn() }}>
        <AppBadgeSection />
      </LocaleContext.Provider>
    </SWRConfig>,
  )
}

function stubBadging(permission: NotificationPermission, requestPermission = vi.fn().mockResolvedValue(permission)) {
  const setAppBadge = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'setAppBadge', { value: setAppBadge, configurable: true })
  Object.defineProperty(navigator, 'clearAppBadge', { value: vi.fn().mockResolvedValue(undefined), configurable: true })
  vi.stubGlobal('Notification', { permission, requestPermission })
  return { setAppBadge, requestPermission }
}

describe('AppBadgeSection', () => {
  beforeEach(() => {
    mockFetcher.mockReset()
    mockFetcher.mockResolvedValue({ feeds: [{ id: 1, disabled: 0, type: 'rss', unread_count: 9 }] })
  })

  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).setAppBadge
    delete (navigator as unknown as Record<string, unknown>).clearAppBadge
    vi.unstubAllGlobals()
  })

  it('explains that it needs the installed app', () => {
    renderSection()
    expect(screen.getByTestId('app-badge-status').textContent).toContain('Only in the installed app')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('asks for permission on tap and sets the badge right away', async () => {
    const { setAppBadge, requestPermission } = stubBadging('default', vi.fn().mockResolvedValue('granted'))
    renderSection()
    await waitFor(() => expect(mockFetcher).toHaveBeenCalledWith('/api/feeds'))

    fireEvent.click(screen.getByRole('button', { name: 'Allow badge' }))

    await waitFor(() => expect(screen.getByTestId('app-badge-status').textContent).toContain('Active'))
    expect(requestPermission).toHaveBeenCalledOnce()
    expect(setAppBadge).toHaveBeenCalledWith(9)
  })

  it('shows where to turn it off once allowed', () => {
    stubBadging('granted')
    renderSection()
    expect(screen.getByTestId('app-badge-status').textContent).toContain('Notifications → Oksskolten → Badges')
  })

  it('tells how to unblock a denied permission', () => {
    stubBadging('denied')
    renderSection()
    expect(screen.getByTestId('app-badge-status').textContent).toContain('Blocked')
  })
})
