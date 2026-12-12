import { Suspense, lazy, useEffect, useState } from 'react'
import { TRANSLATIONS, type Language } from '../utils/constants'
import { ChunkErrorBoundary } from '../components/ChunkErrorBoundary'

const LazyGuestbookSection = lazy(() =>
  import('./GuestbookSection').then(m => ({ default: m.GuestbookSection })),
)

export function prefetchGuestbook() {
  void import('./GuestbookSection')
}

interface GuestbookSlotProps {
  active: boolean
  language: Language
  forceLoad: boolean
}

function GuestbookWallSkeleton() {
  return (
    <div className="gb-skeleton" aria-busy="true" aria-hidden="true">
      <div className="gb-skeleton-card" />
      <div className="gb-skeleton-card gb-skeleton-tall" />
      <div className="gb-skeleton-card" />
      <div className="gb-skeleton-card" />
      <div className="gb-skeleton-card" />
      <div className="gb-skeleton-card" />
    </div>
  )
}

export function GuestbookSlot({ active, language, forceLoad }: GuestbookSlotProps) {
  const t = TRANSLATIONS[language]
  const [activated, setActivated] = useState(false)

  useEffect(() => {
    if (active || forceLoad) setActivated(true)
  }, [active, forceLoad])

  return (
    <section
      id="guestbook"
      className={`sp-panel sp-traces${active ? ' is-active' : ''}`}
      aria-label={t.nav.guestbook}
      aria-hidden={!active}
    >
      <div className="sp-traces-inner sp-interactive">
        {activated ? (
          <ChunkErrorBoundary language={language}>
            <Suspense fallback={<GuestbookWallSkeleton />}>
              <LazyGuestbookSection active={active} language={language} />
            </Suspense>
          </ChunkErrorBoundary>
        ) : (
          <GuestbookWallSkeleton />
        )}
      </div>
    </section>
  )
}
