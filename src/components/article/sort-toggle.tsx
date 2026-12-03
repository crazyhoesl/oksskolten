import { Sparkles, Clock } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import type { SortMode } from '../../hooks/use-sort-mode'

interface SortToggleProps {
  value: SortMode
  onChange: (mode: SortMode) => void
}

/** "For you" / "Newest" switch above the article list (fork feature). */
export function SortToggle({ value, onChange }: SortToggleProps) {
  const { t } = useI18n()
  const options: { mode: SortMode; label: string; Icon: typeof Sparkles }[] = [
    { mode: 'relevance', label: t('sort.forYou'), Icon: Sparkles },
    { mode: 'newest', label: t('sort.newest'), Icon: Clock },
  ]
  return (
    <div className="flex justify-end px-4 md:px-6 pb-2" role="radiogroup" aria-label={t('sort.label')}>
      <div className="inline-flex rounded-lg border border-border p-0.5 text-xs select-none">
        {options.map(({ mode, label, Icon }) => {
          const selected = value === mode
          return (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(mode)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                selected ? 'bg-hover text-accent font-medium' : 'text-muted hover:text-text'
              }`}
            >
              <Icon size={12} strokeWidth={1.75} />
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
