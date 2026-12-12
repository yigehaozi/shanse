import { useEffect, useMemo, useRef, useState } from 'react'
import { getBrandDisplayName, type Language } from '../utils/languages'
import { UPGRADE_I18N } from '../utils/i18n-upgrades'
import { toast } from '../components/SwissToast'
import { CloseIcon } from '../components/SwissIcons'

type CiteFormat = 'Markdown' | 'APA' | 'BibTeX'

interface CiteDialogProps {
  open: boolean
  language: Language
  title: string
  slug: string
  authorName: string
  siteTitle: string
  url: string
  publishedAt: string | null
  onClose: () => void
}

function toBibtexKey(slug: string, year: string): string {
  const clean = slug
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32)
  return `wwwss_${clean || 'article'}_${year}`
}

export function CiteDialog({
  open,
  language,
  title,
  slug,
  authorName,
  siteTitle,
  url,
  publishedAt,
  onClose,
}: CiteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [format, setFormat] = useState<CiteFormat>('BibTeX')
  const copy = UPGRADE_I18N[language].cite

  useEffect(() => {
    const dlg = dialogRef.current
    if (!dlg) return
    if (open) {
      if (!dlg.open) dlg.showModal()
    } else if (dlg.open) {
      dlg.close()
    }
  }, [open])

  const snippets = useMemo<Record<CiteFormat, string>>(() => {
    const dateObj = publishedAt ? new Date(publishedAt) : new Date()
    const safeDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj
    const isoDate = safeDate.toISOString().slice(0, 10)
    const year = String(safeDate.getUTCFullYear())
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ]
    const apaDate = `${year}, ${monthNames[safeDate.getUTCMonth()]} ${safeDate.getUTCDate()}`
    const todayIso = new Date().toISOString().slice(0, 10)
    const displaySiteTitle = siteTitle || getBrandDisplayName(undefined, language)
    const cleanAuthor = authorName || displaySiteTitle
    const cleanTitle = title.replace(/\s+/g, ' ').trim()
    const bibTitle = cleanTitle.replace(/[{}]/g, '')
    const bibAuthor = cleanAuthor.replace(/[{}]/g, '')

    return {
      Markdown: `[${cleanTitle}](${url}) — ${cleanAuthor}, *${displaySiteTitle}* (${isoDate})`,
      APA: `${cleanAuthor}. (${apaDate}). ${cleanTitle}. ${displaySiteTitle}. ${url}`,
      BibTeX: [
        `@online{${toBibtexKey(slug, year)},`,
        `  author  = {${bibAuthor}},`,
        `  title   = {{${bibTitle}}},`,
        `  year    = {${year}},`,
        `  date    = {${isoDate}},`,
        `  journal = {${displaySiteTitle}},`,
        `  url     = {${url}},`,
        `  urldate = {${todayIso}}`,
        `}`,
      ].join('\n'),
    }
  }, [title, slug, authorName, siteTitle, url, publishedAt, language])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippets[format])
      toast.success(copy.copiedToast(format), 2200)
    } catch {
      /* ignore clipboard error */
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="ps-dialog bl-cite-dialog"
      aria-labelledby="bl-cite-heading"
      onClose={onClose}
      onClick={e => {
        if (e.target === dialogRef.current) onClose()
      }}
    >
      <div className="bl-cite-shell">
        <header className="bl-cite-head">
          <div className="bl-cite-title-group">
            <h2 id="bl-cite-heading">{copy.title}</h2>
          </div>
          <button type="button" className="ps-dialog-close" onClick={onClose} aria-label={copy.close}>
            <CloseIcon size={14} />
          </button>
        </header>

        <div className="bl-cite-tabs" role="tablist" aria-label={copy.title}>
          {(['BibTeX', 'APA', 'Markdown'] as const).map(fmt => (
            <button
              key={fmt}
              type="button"
              role="tab"
              aria-selected={format === fmt}
              className={`bl-cite-tab${format === fmt ? ' is-active' : ''}`}
              onClick={() => setFormat(fmt)}
            >
              {fmt}
            </button>
          ))}
        </div>

        <div className="bl-cite-body">
          <pre className="bl-cite-code">
            <code>{snippets[format]}</code>
          </pre>
        </div>

        <footer className="bl-cite-foot">
          <button type="button" className="ps-btn-glass" onClick={onClose}>
            {copy.close}
          </button>
          <button type="button" className="ps-btn-primary" onClick={() => void handleCopy()}>
            {copy.copyFormat(format)}
          </button>
        </footer>
      </div>
    </dialog>
  )
}
