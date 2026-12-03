import { Sparkles } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import type { RelevanceReason } from '../../../shared/types'

/** Why "For you" ranked an article where it is, as one short muted line (fork feature). */
export function RelevanceLine({ reasons }: { reasons?: RelevanceReason[] }) {
  const { t } = useI18n()
  if (!reasons || reasons.length === 0) return null
  const text = reasons.map(r => {
    switch (r.kind) {
      case 'ai': return r.text
      case 'topic': return t('relevance.topic', { word: r.word })
      case 'sources': return t('relevance.sources', { count: String(r.count) })
      case 'feed': return t('relevance.feed')
    }
  }).join(' · ')
  return (
    <div className="flex items-center gap-1 text-[11px] text-accent/80 mt-1 min-w-0" data-testid="relevance-line">
      <Sparkles size={11} strokeWidth={1.75} className="shrink-0" />
      <span className="truncate">{text}</span>
    </div>
  )
}
