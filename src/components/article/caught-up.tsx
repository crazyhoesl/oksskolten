import { useState } from 'react'
import { RotateCw } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { Mascot } from '../ui/mascot'
import type { MascotChoice } from '../../hooks/use-mascot'

/** How long the hop plays before the list jumps back to the top */
export const CAUGHT_UP_ANIMATION_MS = 900

const SPARKS = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2 - Math.PI / 2
  const distance = 46 + (i % 3) * 10
  return { dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance - 14, delay: (i % 4) * 40 }
})

interface CaughtUpProps {
  mascot: MascotChoice
  onRefresh: () => Promise<void> | void
}

/**
 * End of the list (fork feature): "You're all caught up" becomes a button.
 * Tapping it lets the mascot hop with a little burst of sparks, then the list
 * starts over from the top with fresh articles.
 */
export function CaughtUp({ mascot, onRefresh }: CaughtUpProps) {
  const { t } = useI18n()
  const [playing, setPlaying] = useState(false)
  // a new key restarts the CSS animation on every tap
  const [run, setRun] = useState(0)

  async function handleClick() {
    if (playing) return
    setPlaying(true)
    setRun(n => n + 1)
    await new Promise(resolve => setTimeout(resolve, CAUGHT_UP_ANIMATION_MS))
    try {
      await onRefresh()
    } finally {
      setPlaying(false)
    }
  }

  return (
    <button
      type="button"
      onClick={() => { void handleClick() }}
      aria-label={`${t('articles.allCaughtUp')} ${t('articles.tapToRefresh')}`}
      aria-busy={playing}
      className="group flex flex-col items-center pt-8 pb-4 px-8 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-accent/40 select-none"
    >
      <div className="relative">
        {playing && (
          <div key={`sparks-${run}`} className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden>
            {SPARKS.map((s, i) => (
              <span
                key={i}
                className="absolute block w-1.5 h-1.5 -ml-[3px] -mt-[3px] rounded-full bg-accent animate-sparkle-burst motion-reduce:hidden"
                style={{ '--dx': `${s.dx}px`, '--dy': `${s.dy}px`, animationDelay: `${s.delay}ms` } as React.CSSProperties}
              />
            ))}
          </div>
        )}
        <div
          key={`mascot-${run}`}
          className={`origin-bottom transition-transform group-hover:-translate-y-0.5 ${playing ? 'animate-mascot-hop motion-reduce:animate-none' : ''}`}
          data-testid="caught-up-mascot"
        >
          <Mascot choice={mascot} />
        </div>
      </div>
      <p className="text-muted/60 text-xs mt-4">{t('articles.allCaughtUp')}</p>
      <p className="flex items-center gap-1 text-[11px] text-muted/50 mt-1 group-hover:text-accent transition-colors">
        <RotateCw size={11} strokeWidth={1.75} className={playing ? 'animate-spin motion-reduce:animate-none' : ''} />
        {playing ? t('articles.refreshing') : t('articles.tapToRefresh')}
      </p>
    </button>
  )
}
