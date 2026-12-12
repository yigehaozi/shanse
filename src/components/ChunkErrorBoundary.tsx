import { Component, Fragment, type ReactNode } from 'react'
import { TRANSLATIONS, type Language } from '../utils/constants'
import { ErrorPage } from './ErrorPage'

const CHUNK_RELOAD_KEY = 'wwwss:chunk-reload-ts'
const CHUNK_RELOAD_COOLDOWN_MS = 15_000

export function isChunkLoadError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : ''
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|ChunkLoadError|Loading chunk \d+ failed/i.test(
    msg,
  )
}

/**
 * When a new production build replaces hashed JS/CSS chunks while a visitor still has an
 * older tab open, automatically reload once (with a 15s cooldown guard so offline tabs
 * never loop) to pick up the fresh entry HTML and asset manifest seamlessly.
 */
export function tryAutoReloadStaleChunk(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0')
    const now = Date.now()
    if (Number.isFinite(last) && last > 0 && now - last < CHUNK_RELOAD_COOLDOWN_MS) {
      return false
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now))
  } catch {
    /* private mode / storage blocked: fall through to manual reload UI */
    return false
  }
  window.location.reload()
  return true
}

interface ChunkErrorBoundaryProps {
  language: Language
  compact?: boolean
  children: ReactNode
}

interface ChunkErrorBoundaryState {
  failed: boolean
  isChunkError: boolean
  errorMessage: string
  attempt: number
}

export class ChunkErrorBoundary extends Component<ChunkErrorBoundaryProps, ChunkErrorBoundaryState> {
  state: ChunkErrorBoundaryState = { failed: false, isChunkError: false, errorMessage: '', attempt: 0 }

  static getDerivedStateFromError(error: unknown): Partial<ChunkErrorBoundaryState> {
    const errorMessage =
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : typeof error === 'string'
          ? error
          : ''
    return { failed: true, isChunkError: isChunkLoadError(error), errorMessage }
  }

  componentDidCatch(error: unknown) {
    if (isChunkLoadError(error)) {
      tryAutoReloadStaleChunk()
    }
  }

  private handleRetry = () => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload()
      return
    }
    this.setState(prev => ({ failed: false, isChunkError: false, errorMessage: '', attempt: prev.attempt + 1 }))
  }

  render() {
    if (this.state.failed) {
      const { language, compact } = this.props
      if (!compact) {
        return (
          <main id="main-content" className="bl-page">
            <div className="bl-container">
              <ErrorPage
                code={500}
                language={language}
                errorDetail={this.state.errorMessage || undefined}
                onRetry={this.handleRetry}
              />
            </div>
          </main>
        )
      }
      const errT = TRANSLATIONS[language].chunkError
      return (
        <div
          className={`ps-chunk-fallback${compact ? ' is-compact' : ''}`}
          role="alert"
        >
          <p>{errT.message}</p>
          <button type="button" className="ps-btn-glass" onClick={this.handleRetry}>
            {errT.retry}
          </button>
        </div>
      )
    }
    return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>
  }
}
