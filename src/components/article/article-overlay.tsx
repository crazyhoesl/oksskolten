import { useEffect, useRef, useState } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { Dialog, DialogPortal, DialogOverlay, DialogTitle } from '../ui/dialog'
import { ArticleDetail } from './article-detail'
import { useSwipeToClose } from '../../hooks/use-swipe-to-close'

interface ArticleOverlayProps {
  articleUrl: string | null
  onClose: () => void
}

const HISTORY_KEY = 'articleOverlay'

/**
 * While the overlay is open it owns one history entry, so the browser's back
 * gesture / Android back button closes the article instead of leaving the
 * list. Closing it any other way (X, swipe, Esc) takes that entry back out.
 */
function useOverlayHistory(open: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const path = window.location.pathname
    history.pushState({ ...(history.state ?? {}), [HISTORY_KEY]: true }, '')
    let closedByBack = false
    const onPop = () => {
      closedByBack = true
      onCloseRef.current()
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      // only undo our own entry, and only if nothing navigated meanwhile
      if (!closedByBack && history.state?.[HISTORY_KEY] && window.location.pathname === path) {
        history.back()
      }
    }
  }, [open])
}

export function ArticleOverlay({ articleUrl, onClose }: ArticleOverlayProps) {
  const open = !!articleUrl
  // state, not a ref: the portal mounts the panel one render after `open`
  const [panel, setPanel] = useState<HTMLDivElement | null>(null)
  useOverlayHistory(open, onClose)
  useSwipeToClose(panel, onClose, open)

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogPortal>
        <DialogOverlay className="duration-300" />
        <DialogPrimitive.Content
          ref={setPanel}
          className="fixed inset-y-0 right-0 z-[70] w-full md:w-2/3 bg-bg shadow-2xl overflow-y-auto overscroll-contain data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right duration-300 data-[swipe=closing]:!animate-none"
          aria-describedby={undefined}
          data-keyboard-nav-passthrough=""
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <DialogTitle className="sr-only">Article</DialogTitle>
          {/* Close button. The bar grows by the safe-area inset (iPhone status bar)
              instead of squeezing the button into it. */}
          <div
            className="sticky top-0 z-10 flex items-center px-2 bg-bg/80 backdrop-blur-sm border-b border-border"
            style={{ paddingTop: 'var(--safe-area-inset-top)', height: 'calc(3rem + var(--safe-area-inset-top, 0px))' }}
          >
            <button
              onClick={onClose}
              className="flex items-center justify-center w-11 h-11 rounded-full hover:bg-hover active:bg-hover transition-colors"
              aria-label="Close"
            >
              <X className="w-6 h-6 text-muted" />
            </button>
          </div>
          {articleUrl && <ArticleDetail articleUrl={articleUrl} />}
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  )
}
