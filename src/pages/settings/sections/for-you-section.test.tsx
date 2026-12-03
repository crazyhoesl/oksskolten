import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { SWRConfig } from 'swr'
import { LocaleContext } from '../../../lib/i18n'
import type { RelevanceStatus } from './for-you-section'

const { mockFetcher, mockApiPost, mockApiPatch } = vi.hoisted(() => ({
  mockFetcher: vi.fn(),
  mockApiPost: vi.fn(),
  mockApiPatch: vi.fn(),
}))

vi.mock('../../../lib/fetcher', () => ({
  fetcher: mockFetcher,
  apiPost: mockApiPost,
  apiPatch: mockApiPatch,
}))

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}))

import { ForYouSection } from './for-you-section'

function status(overrides: Partial<RelevanceStatus> = {}): RelevanceStatus {
  return {
    ai: 'on',
    available: true,
    provider: 'anthropic',
    model: 'claude-haiku-4-5-20251001',
    language: 'de',
    profile: '- Meilen',
    profile_source: 'auto',
    profile_at: null,
    rated_total: 12,
    pending: 3,
    usage: { month: '2026-12', inputTokens: 1000, outputTokens: 100, articles: 12, costUsd: 0.0123 },
    ...overrides,
  }
}

function renderSection(s: RelevanceStatus) {
  mockFetcher.mockResolvedValue(s)
  render(
    <LocaleContext.Provider value={{ locale: 'en', setLocale: vi.fn() }}>
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <ForYouSection />
      </SWRConfig>
    </LocaleContext.Provider>,
  )
}

describe('ForYouSection', () => {
  beforeEach(() => {
    mockFetcher.mockReset()
    mockApiPost.mockReset()
    mockApiPatch.mockReset()
  })

  it('shows model, rated articles, cost and the profile', async () => {
    renderSection(status())
    expect(await screen.findByTestId('for-you-status')).toBeTruthy()
    expect(screen.getByTestId('for-you-status').textContent)
      .toBe('claude-haiku-4-5-20251001 · 12 articles rated this month · about $0.01 · 3 waiting')
    expect((screen.getByLabelText('Interest profile') as HTMLTextAreaElement).value).toBe('- Meilen')
  })

  it('says so when no AI key is configured', async () => {
    renderSection(status({ available: false }))
    expect((await screen.findByTestId('for-you-status')).textContent).toBe('No API key for your AI provider, so nothing is rated.')
  })

  it('saves an edited profile', async () => {
    mockApiPost.mockResolvedValue(status({ profile: '- Uhren', profile_source: 'user' }))
    renderSection(status())
    const box = await screen.findByLabelText('Interest profile')
    fireEvent.change(box, { target: { value: '- Uhren' } })
    fireEvent.click(screen.getByText('Save profile'))
    await waitFor(() => expect(mockApiPost).toHaveBeenCalledWith('/api/relevance/profile', { profile: '- Uhren' }))
  })

  it('switches the AI rating off', async () => {
    mockApiPatch.mockResolvedValue(status({ ai: 'off' }))
    renderSection(status())
    await screen.findByTestId('for-you-status')
    fireEvent.click(screen.getByText('OFF'))
    await waitFor(() => expect(mockApiPatch).toHaveBeenCalledWith('/api/relevance', { ai: 'off' }))
  })
})
