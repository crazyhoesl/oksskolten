import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { Sparkles } from 'lucide-react'
import { useI18n } from '../../../lib/i18n'
import { fetcher, apiPatch, apiPost } from '../../../lib/fetcher'
import { RadioGroup } from '@/components/ui/radio-group'
import { Button } from '@/components/ui/button'

/** Mirrors server/relevance/ai.ts RelevanceStatus */
export interface RelevanceStatus {
  ai: 'on' | 'off'
  available: boolean
  provider: string | null
  model: string | null
  language: string
  profile: string
  profile_source: 'auto' | 'user'
  profile_at: string | null
  rated_total: number
  pending: number
  usage: { month: string; inputTokens: number; outputTokens: number; articles: number; costUsd: number }
}

/** Settings > AI: the "For you" AI rating and the reader's interest profile (fork feature). */
export function ForYouSection() {
  const { t } = useI18n()
  const { data: status, mutate } = useSWR<RelevanceStatus>('/api/relevance', fetcher)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState<'save' | 'regenerate' | null>(null)

  useEffect(() => { setDraft(status?.profile ?? '') }, [status?.profile])

  if (!status) return null

  const dirty = draft.trim() !== status.profile.trim()

  async function setAi(value: 'on' | 'off') {
    await mutate(await apiPatch('/api/relevance', { ai: value }) as RelevanceStatus, { revalidate: false })
  }

  async function saveProfile() {
    setBusy('save')
    try {
      await mutate(await apiPost('/api/relevance/profile', { profile: draft }) as RelevanceStatus, { revalidate: false })
      toast.success(t('forYou.profileSaved'))
    } catch {
      toast.error(t('forYou.failed'))
    } finally {
      setBusy(null)
    }
  }

  async function regenerate() {
    setBusy('regenerate')
    try {
      await mutate(await apiPost('/api/relevance/profile/regenerate') as RelevanceStatus, { revalidate: false })
      toast.success(t('forYou.profileRegenerated'))
    } catch {
      toast.error(t('forYou.regenerateFailed'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section>
      <h2 className="text-base font-semibold text-text mb-1 flex items-center gap-1.5">
        <Sparkles size={15} strokeWidth={1.75} className="text-accent" />
        {t('forYou.title')}
      </h2>
      <p className="text-xs text-muted mb-4">{t('forYou.desc')}</p>

      <div className="mb-5">
        <p className="text-sm text-text mb-1">{t('forYou.aiRating')}</p>
        <p className="text-xs text-muted mb-2">{t('forYou.aiRatingDesc')}</p>
        <RadioGroup
          name="forYouAi"
          options={[
            { value: 'on' as const, label: 'ON' },
            { value: 'off' as const, label: 'OFF' },
          ]}
          value={status.ai}
          onChange={v => { void setAi(v) }}
        />
        {status.ai === 'on' && (
          <p className="text-xs text-muted mt-2" data-testid="for-you-status">
            {status.available
              ? t('forYou.statusLine', {
                model: status.model ?? '',
                rated: String(status.usage.articles),
                cost: status.usage.costUsd.toFixed(2),
                pending: String(status.pending),
              })
              : t('forYou.unavailable')}
          </p>
        )}
      </div>

      <div>
        <p className="text-sm text-text mb-1">{t('forYou.profile')}</p>
        <p className="text-xs text-muted mb-2">
          {status.profile_source === 'user' ? t('forYou.profileUser') : t('forYou.profileAuto')}
        </p>
        <textarea
          value={draft}
          onChange={e => setDraft(e.target.value)}
          placeholder={t('forYou.profilePlaceholder')}
          rows={8}
          aria-label={t('forYou.profile')}
          className="w-full rounded-lg border border-border bg-bg-input px-3 py-2 text-sm text-text placeholder:text-muted/50 outline-none focus:border-accent resize-y"
        />
        <div className="flex flex-wrap gap-2 mt-2">
          <Button size="sm" onClick={() => { void saveProfile() }} disabled={!dirty || busy !== null}>
            {t('forYou.saveProfile')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => { void regenerate() }} disabled={!status.available || busy !== null}>
            {busy === 'regenerate' ? t('forYou.regenerating') : t('forYou.regenerate')}
          </Button>
        </div>
      </div>
    </section>
  )
}
