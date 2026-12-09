import { describe, it, expect } from 'vitest'
import { inboxUnreadCount } from './unread'

describe('inboxUnreadCount', () => {
  it('sums unread counts of enabled feeds', () => {
    expect(inboxUnreadCount([
      { disabled: 0, type: 'rss', unread_count: 3 },
      { disabled: 0, type: 'rss', unread_count: 4 },
    ])).toBe(7)
  })

  it('skips disabled feeds and the clip feed', () => {
    expect(inboxUnreadCount([
      { disabled: 0, type: 'rss', unread_count: 2 },
      { disabled: 1, type: 'rss', unread_count: 5 },
      { disabled: 0, type: 'clip', unread_count: 9 },
    ])).toBe(2)
  })

  it('returns 0 before the feeds are loaded', () => {
    expect(inboxUnreadCount(undefined)).toBe(0)
    expect(inboxUnreadCount([])).toBe(0)
  })
})
