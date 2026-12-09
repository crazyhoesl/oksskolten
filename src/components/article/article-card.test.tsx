import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LocaleContext } from '../../lib/i18n'
import type { ArticleListItem } from '../../../shared/types'
import type { LayoutName } from '../../data/layouts'

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return { ...actual, useNavigate: () => mockNavigate }
})

import { ArticleCard } from './article-card'

const article = {
  id: 42,
  feed_id: 1,
  feed_name: 'Example',
  title: 'A headline',
  url: 'https://example.com/post',
  published_at: '2026-12-01T10:00:00Z',
  seen_at: null,
  og_image: null,
  excerpt: 'Teaser',
} as unknown as ArticleListItem

function renderCard(layout: LayoutName, props: { onClick?: () => void; onOpenOriginal?: (id: number) => void } = {}) {
  render(
    <MemoryRouter>
      <LocaleContext.Provider value={{ locale: 'en', setLocale: vi.fn() }}>
        <ArticleCard
          article={article}
          layout={layout}
          dateMode="relative"
          indicatorStyle="dot"
          showUnreadIndicator
          showThumbnails={false}
          {...props}
        />
      </LocaleContext.Provider>
    </MemoryRouter>,
  )
  return screen.getByRole('link')
}

describe('ArticleCard clicks', () => {
  let openSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mockNavigate.mockReset()
    openSpy = vi.spyOn(window, 'open').mockReturnValue(null)
  })

  afterEach(() => {
    openSpy.mockRestore()
  })

  it.each<LayoutName>(['card', 'list', 'compact', 'magazine'])('Cmd+click opens the source page in a new tab (%s)', (layout) => {
    const onClick = vi.fn()
    const onOpenOriginal = vi.fn()
    const link = renderCard(layout, { onClick, onOpenOriginal })

    fireEvent.click(link, { metaKey: true })

    expect(openSpy).toHaveBeenCalledWith('https://example.com/post', '_blank', 'noopener,noreferrer')
    expect(onOpenOriginal).toHaveBeenCalledWith(42)
    expect(onClick).not.toHaveBeenCalled()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('Ctrl+click opens the source page too', () => {
    const link = renderCard('card')
    fireEvent.click(link, { ctrlKey: true })
    expect(openSpy).toHaveBeenCalledWith('https://example.com/post', '_blank', 'noopener,noreferrer')
  })

  it('middle-click opens the source page', () => {
    const onOpenOriginal = vi.fn()
    const link = renderCard('card', { onOpenOriginal })
    fireEvent(link, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }))
    expect(openSpy).toHaveBeenCalledWith('https://example.com/post', '_blank', 'noopener,noreferrer')
    expect(onOpenOriginal).toHaveBeenCalledWith(42)
  })

  it('a plain click still uses the in-app handler', () => {
    const onClick = vi.fn()
    const link = renderCard('card', { onClick })
    fireEvent.click(link)
    expect(onClick).toHaveBeenCalled()
    expect(openSpy).not.toHaveBeenCalled()
  })

  it.each<LayoutName>(['card', 'list', 'compact', 'magazine'])('the link points at the source page for the context menu (%s)', (layout) => {
    const link = renderCard(layout)
    expect(link.getAttribute('href')).toBe('https://example.com/post')
  })

  it('middle-click does not let the browser open the link a second time', () => {
    const link = renderCard('card')
    const event = new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 })
    fireEvent(link, event)
    expect(event.defaultPrevented).toBe(true)
    expect(openSpy).toHaveBeenCalledTimes(1)
  })

  it('a plain click does not follow the source link', () => {
    const link = renderCard('card')
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    fireEvent(link, event)
    expect(event.defaultPrevented).toBe(true)
    expect(mockNavigate).toHaveBeenCalledWith('/example.com/post')
  })

  it('a plain click without handler navigates in-app', () => {
    const link = renderCard('card')
    fireEvent.click(link)
    expect(mockNavigate).toHaveBeenCalledWith('/example.com/post')
    expect(openSpy).not.toHaveBeenCalled()
  })
})
