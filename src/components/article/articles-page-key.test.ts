import { describe, it, expect, vi } from 'vitest'

vi.mock('../../lib/fetcher', () => ({ fetcher: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn() }))

import { articlesPageKey } from './article-list'

const params = (key: string | null) => new URL(`http://x${key}`).searchParams

describe('articlesPageKey', () => {
  it('first page carries no snapshot', () => {
    const key = articlesPageKey({ unread: true }, 0, null)
    expect(params(key).get('as_of')).toBeNull()
    expect(params(key).get('offset')).toBe('0')
    expect(params(key).get('unread')).toBe('1')
  })

  it('later pages send back the snapshot of the previous page', () => {
    const key = articlesPageKey({ unread: true, feedId: 4 }, 2, { has_more: true, as_of: '2026-12-03 09:00:00' })
    expect(params(key).get('as_of')).toBe('2026-12-03 09:00:00')
    expect(params(key).get('offset')).toBe('40')
    expect(params(key).get('feed_id')).toBe('4')
  })

  it('asks for the For you ranking when set', () => {
    expect(params(articlesPageKey({ unread: true, sort: 'relevance' }, 0, null)).get('sort')).toBe('relevance')
    expect(params(articlesPageKey({ unread: true }, 0, null)).get('sort')).toBeNull()
  })

  it('stops when the previous page had no more', () => {
    expect(articlesPageKey({}, 1, { has_more: false, as_of: '2026-12-03 09:00:00' })).toBeNull()
  })
})
