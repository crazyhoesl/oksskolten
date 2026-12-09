import { useState } from 'react'
import useSWR from 'swr'
import { useI18n } from '../../../lib/i18n'
import { fetcher } from '../../../lib/fetcher'
import { inboxUnreadCount } from '../../../lib/unread'
import { appBadgeState, applyAppBadge, requestAppBadgePermission, type AppBadgeState } from '../../../lib/app-badge'
import { Button } from '@/components/ui/button'
import type { FeedWithCounts } from '../../../../shared/types'

export function AppBadgeSection() {
  const { t } = useI18n()
  const [state, setState] = useState<AppBadgeState>(() => appBadgeState())
  const [asking, setAsking] = useState(false)
  const { data } = useSWR<{ feeds: FeedWithCounts[] }>(state === 'unsupported' ? null : '/api/feeds', fetcher)

  const allow = async () => {
    setAsking(true)
    const next = await requestAppBadgePermission()
    setState(next)
    setAsking(false)
    if (next === 'granted') await applyAppBadge(inboxUnreadCount(data?.feeds))
  }

  return (
    <section>
      <h2 className="text-base font-semibold text-text mb-4">{t('settings.appBadge')}</h2>
      <p className="text-xs text-muted mb-3">{t('settings.appBadgeDesc')}</p>

      {state === 'unsupported' && (
        <p className="text-sm text-muted" data-testid="app-badge-status">{t('settings.appBadgeUnsupported')}</p>
      )}
      {state === 'default' && (
        <div className="flex items-center gap-3">
          <Button size="sm" onClick={() => { void allow() }} disabled={asking}>
            {t('settings.appBadgeAllow')}
          </Button>
          <span className="text-xs text-muted">{t('settings.appBadgeAllowHint')}</span>
        </div>
      )}
      {state === 'granted' && (
        <p className="text-sm text-text" data-testid="app-badge-status">{t('settings.appBadgeActive')}</p>
      )}
      {state === 'denied' && (
        <p className="text-sm text-muted" data-testid="app-badge-status">{t('settings.appBadgeDenied')}</p>
      )}
    </section>
  )
}
