import { useEffect } from 'react'
import useSWR from 'swr'
import { fetcher } from '../lib/fetcher'
import { inboxUnreadCount } from '../lib/unread'
import { appBadgeSupported, applyAppBadge } from '../lib/app-badge'
import type { FeedWithCounts } from '../../shared/types'

/**
 * Keeps the app icon badge at the Inbox unread count (same number as the
 * sidebar and the header), and refreshes the counts whenever the app comes
 * back to the foreground, e.g. when the iPhone web app is reopened.
 */
export function useAppBadge(): void {
  const supported = appBadgeSupported()
  const { data, mutate } = useSWR<{ feeds: FeedWithCounts[] }>(supported ? '/api/feeds' : null, fetcher)
  const count = data ? inboxUnreadCount(data.feeds) : null

  useEffect(() => {
    if (count != null) void applyAppBadge(count)
  }, [count])

  useEffect(() => {
    if (!supported) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') void mutate()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [supported, mutate])
}

/** Mount once inside the signed-in app. */
export function AppBadgeSync(): null {
  useAppBadge()
  return null
}
