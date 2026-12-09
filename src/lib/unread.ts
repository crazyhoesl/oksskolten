import type { FeedWithCounts } from '../../shared/types'

type CountedFeed = Pick<FeedWithCounts, 'disabled' | 'type' | 'unread_count'>

/**
 * Unread articles in the Inbox: every enabled feed except the clip feed.
 * Shared by the sidebar badge and the header so both always show the same number.
 */
export function inboxUnreadCount(feeds: readonly CountedFeed[] | undefined): number {
  if (!feeds) return 0
  return feeds.reduce((sum, f) => sum + (f.disabled || f.type === 'clip' ? 0 : f.unread_count), 0)
}
