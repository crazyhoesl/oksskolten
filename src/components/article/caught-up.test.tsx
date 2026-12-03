import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { LocaleContext } from '../../lib/i18n'

vi.mock('../ui/mascot', () => ({
  Mascot: () => <div data-testid="mascot" />,
}))

import { CaughtUp, CAUGHT_UP_ANIMATION_MS } from './caught-up'

function renderCaughtUp(onRefresh: () => Promise<void>) {
  render(
    <LocaleContext.Provider value={{ locale: 'en', setLocale: vi.fn() }}>
      <CaughtUp mascot="dream-puff" onRefresh={onRefresh} />
    </LocaleContext.Provider>,
  )
  return screen.getByRole('button', { name: "You're all caught up! Tap to refresh" })
}

describe('CaughtUp', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('plays the hop first, then refreshes', async () => {
    const onRefresh = vi.fn(() => Promise.resolve())
    const button = renderCaughtUp(onRefresh)

    fireEvent.click(button)
    expect(screen.getByTestId('caught-up-mascot').className).toContain('animate-mascot-hop')
    expect(screen.getByText('Looking for new articles…')).toBeTruthy()
    expect(onRefresh).not.toHaveBeenCalled()

    await act(async () => { await vi.advanceTimersByTimeAsync(CAUGHT_UP_ANIMATION_MS) })
    expect(onRefresh).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Tap to refresh')).toBeTruthy()
  })

  it('ignores taps while it is already refreshing', async () => {
    const onRefresh = vi.fn(() => Promise.resolve())
    const button = renderCaughtUp(onRefresh)
    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.click(button)
    await act(async () => { await vi.advanceTimersByTimeAsync(CAUGHT_UP_ANIMATION_MS) })
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })
})
