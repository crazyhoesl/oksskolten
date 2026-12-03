import { useState } from 'react'
import { CheckCheck } from 'lucide-react'
import { toast } from 'sonner'
import { apiPost } from '../../lib/fetcher'
import { useI18n } from '../../lib/i18n'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '../ui/dropdown-menu'

/** Age thresholds offered in the menu, in days. */
export const MARK_OLDER_DAYS = [1, 5] as const

export interface MarkOlderScope {
  feedId?: number
  feedName?: string
  categoryId?: number
  categoryName?: string
}

interface MarkOlderReadMenuProps {
  scope: MarkOlderScope
  /** Called after articles were marked, to refresh counts and lists. */
  onDone: () => void
}

/**
 * Sidebar entry "Mark as read…": marks every unread article older than N days
 * as read. Applies to the feed or category that is open, otherwise to all feeds.
 */
export function MarkOlderReadMenu({ scope, onDone }: MarkOlderReadMenuProps) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)

  const scopeLabel = scope.feedId != null
    ? t('feeds.markOlderScopeFeed', { name: scope.feedName ?? '' })
    : scope.categoryId != null
      ? t('feeds.markOlderScopeCategory', { name: scope.categoryName ?? '' })
      : t('feeds.markOlderScopeAll')

  async function markOlder(days: number) {
    setBusy(true)
    try {
      const result = await apiPost('/api/articles/mark-seen-older', {
        days,
        ...(scope.feedId != null ? { feed_id: scope.feedId } : {}),
        ...(scope.categoryId != null ? { category_id: scope.categoryId } : {}),
      }) as { updated: number }
      if (result.updated > 0) {
        toast.success(t('toast.markedOlderRead', { count: String(result.updated) }))
      } else {
        toast(t('toast.nothingOlderToMark'))
      }
      onDone()
    } catch {
      toast.error(t('toast.markOlderFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          disabled={busy}
          className="w-full text-left px-2 py-1.5 rounded-lg text-sm flex items-center gap-2 outline-none transition-colors hover:bg-hover-sidebar text-text disabled:opacity-50"
        >
          <CheckCheck size={16} strokeWidth={1.5} />
          <span>{t('feeds.markOlderRead')}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="start" className="w-56">
        <DropdownMenuLabel className="text-xs font-normal text-muted truncate">{scopeLabel}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {MARK_OLDER_DAYS.map(days => (
          <DropdownMenuItem key={days} onSelect={() => { void markOlder(days) }}>
            {days === 1 ? t('feeds.markOlderOneDay') : t('feeds.markOlderDays', { days: String(days) })}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
