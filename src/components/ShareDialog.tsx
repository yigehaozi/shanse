import { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { SITE_URL, TRANSLATIONS, getBrandDisplayName, type Language } from '../utils/constants'
import { UTILITY_UI_I18N, type ShareCardVariant } from '../utils/i18n-identity'
import {
  getPosterThemeSpec,
  usePosterAppearance,
  type PosterAppearance,
} from '../utils/posterTheme'
import {
  inferShareCardVariant,
  isStaticOgCover,
  renderSiteSharePosterSync,
  renderSiteSharePosterWithOptionalPhoto,
} from './shareCardPoster'
import { ShareIcon } from './ShareIcon'
import {
  ArrowUpRightIcon,
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  ShareBroadcastIcon,
  ShareNetworkIcon,
  ShareTelegramIcon,
  ShareXIcon,
} from './SwissIcons'
import './ShareDialog.css'

export interface SharePayload {
  url: string
  title: string
  description?: string
  coverUrl?: string | null
  variant?: ShareCardVariant
  renderPoster?: (appearance: PosterAppearance) => Promise<string>
}

interface ShareDialogProps {
  open: boolean
  language: Language
  siteTitle?: string
  payload?: SharePayload | null
  onClose: () => void
  onCopy: (value: string) => Promise<boolean>
}

export function ShareDialog({
  open,
  language,
  siteTitle,
  payload,
  onClose,
  onCopy,
}: ShareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [copiedKey, setCopiedKey] = useState<'link' | 'text' | null>(null)
  const [qrSvg, setQrSvg] = useState<string>('')
  const [asyncPoster, setAsyncPoster] = useState<{ identityKey: string; src: string } | null>(null)
  const timerRef = useRef<number | null>(null)
  const t = TRANSLATIONS[language]
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const { skin, theme } = usePosterAppearance()
  const spec = useMemo(() => getPosterThemeSpec(skin, theme), [skin, theme])

  const shareUrl = payload?.url || SITE_URL
  const shareTitle = payload?.title || getBrandDisplayName(siteTitle, language)
  const shareText = payload?.description ? `${shareTitle} — ${payload.description}` : t.share.shareText
  const cardVariant = useMemo(
    () => inferShareCardVariant(payload?.coverUrl, shareUrl, payload?.variant),
    [payload?.coverUrl, payload?.variant, shareUrl],
  )
  const identityKey = `${shareUrl}|${shareTitle}|${payload?.description || ''}`

  // Synchronous themed fallback / generic route poster (zero static Swiss OG flash!)
  const syncSitePoster = useMemo(() => {
    if (!open) return ''
    return renderSiteSharePosterSync({
      variant: cardVariant,
      title: payload?.title,
      description: payload?.description,
      url: shareUrl,
      siteTitle,
      language,
      skin,
      theme,
    })
  }, [open, cardVariant, payload?.title, payload?.description, shareUrl, siteTitle, language, skin, theme])

  // Async custom poster (article/quote/profile posters or custom series photo framed in current theme)
  useEffect(() => {
    if (!open) {
      setAsyncPoster(null)
      return
    }
    let cancelled = false

    const hasCustomRenderer = typeof payload?.renderPoster === 'function'
    const hasCustomPhoto =
      !hasCustomRenderer &&
      Boolean(payload?.coverUrl) &&
      !isStaticOgCover(payload?.coverUrl) &&
      !payload?.coverUrl?.startsWith('data:')

    if (!hasCustomRenderer && !hasCustomPhoto) {
      setAsyncPoster(null)
      return
    }

    const promise = hasCustomRenderer
      ? payload!.renderPoster!({ skin, theme })
      : renderSiteSharePosterWithOptionalPhoto({
          variant: cardVariant,
          title: payload?.title,
          description: payload?.description,
          url: shareUrl,
          siteTitle,
          language,
          skin,
          theme,
          photoUrl: payload?.coverUrl,
        })

    void promise
      .then(src => {
        if (!cancelled && src) {
          setAsyncPoster({ identityKey, src })
        }
      })
      .catch(() => {
        /* fall back smoothly to syncSitePoster */
      })

    return () => {
      cancelled = true
    }
  }, [
    open,
    payload,
    skin,
    theme,
    language,
    cardVariant,
    shareUrl,
    siteTitle,
    identityKey,
  ])

  const previewImg = useMemo(() => {
    if (asyncPoster && asyncPoster.identityKey === identityKey) {
      return asyncPoster.src
    }
    if (payload?.coverUrl?.startsWith('data:')) {
      return payload.coverUrl
    }
    return syncSitePoster || payload?.coverUrl || '/og-image.png'
  }, [asyncPoster, identityKey, payload?.coverUrl, syncSitePoster])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      setCopiedKey(null)
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    QRCode.toString(shareUrl, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: spec.qrDark, light: spec.qrLight },
    })
      .then(svg => {
        if (!cancelled) setQrSvg(svg)
      })
      .catch(() => {
        /* ignore */
      })
    return () => {
      cancelled = true
    }
  }, [open, shareUrl, spec.qrDark, spec.qrLight])

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [])

  const triggerCopy = async (key: 'link' | 'text', value: string) => {
    const ok = await onCopy(value)
    if (!ok) return
    if (timerRef.current) window.clearTimeout(timerRef.current)
    setCopiedKey(key)
    timerRef.current = window.setTimeout(() => setCopiedKey(null), 1800)
  }

  const encodedUrl = encodeURIComponent(shareUrl)
  const encodedText = encodeURIComponent(shareText)

  const channels = [
    {
      id: 'x',
      label: 'X / Twitter',
      href: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedText}`,
      icon: <ShareXIcon size={14} />,
    },
    {
      id: 'telegram',
      label: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      icon: <ShareTelegramIcon size={14} />,
    },
    {
      id: 'weibo',
      label: t.share.weibo,
      href: `https://service.weibo.com/share/share.php?url=${encodedUrl}&title=${encodedText}`,
      icon: <ShareBroadcastIcon size={14} />,
    },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      icon: <ShareNetworkIcon size={14} />,
    },
  ]

  const handleNativeShare = async () => {
    try {
      await navigator.share({ title: shareTitle, text: shareText, url: shareUrl })
      onClose()
    } catch {
      /* user cancelled */
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="ps-dialog nx-share-dialog ed-share-dialog"
      aria-labelledby="share-dialog-title"
      onCancel={e => {
        e.preventDefault()
        onClose()
      }}
      onClick={e => {
        if (e.target === dialogRef.current) onClose()
      }}
    >
      <div className="nx-share-inner">
        <header className="nx-share-head">
          <div className="nx-share-title-group">
            <h2 id="share-dialog-title">{payload?.title || t.share.title}</h2>
          </div>
          <button type="button" className="ps-dialog-close" onClick={onClose} aria-label={t.closeFeedback}>
            <CloseIcon size={14} />
          </button>
        </header>

        <div className="nx-share-body">
          <div className="nx-share-col-preview">
            <div className="nx-share-preview ed-share-preview">
              <img src={previewImg} alt={shareTitle} width={1200} height={630} decoding="async" />
            </div>

            <div className="nx-share-link-row">
              <code className="nx-share-url">{shareUrl}</code>
              <button
                type="button"
                className="ps-btn-primary nx-share-copy-btn ed-share-copy-btn"
                onClick={() => void triggerCopy('link', shareUrl)}
              >
                {copiedKey === 'link' ? (
                  <>
                    <CheckIcon size={12} /> <span>{t.copied}</span>
                  </>
                ) : (
                  t.share.copyLink
                )}
              </button>
            </div>
          </div>

          <div className="nx-share-col-actions">
            <div className="nx-share-channels">
              {canNativeShare && (
                <button
                  type="button"
                  className="nx-share-channel nx-share-channel-native ed-share-channel"
                  onClick={() => void handleNativeShare()}
                >
                  <ShareIcon size={14} />
                  <span>{t.share.nativeShare}</span>
                </button>
              )}
              {channels.map(ch => (
                <a
                  key={ch.id}
                  href={ch.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nx-share-channel ed-share-channel"
                >
                  {ch.icon}
                  <span>{ch.label}</span>
                  <span className="nx-share-ext" aria-hidden="true"><ArrowUpRightIcon size={12} /></span>
                </a>
              ))}
              <button
                type="button"
                className="nx-share-channel ed-share-channel"
                onClick={() => void triggerCopy('text', `${shareText} ${shareUrl}`)}
              >
                {copiedKey === 'text' ? (
                  <>
                    <CheckIcon size={12} /> <span>{t.copied}</span>
                  </>
                ) : (
                  <span>{t.share.copyText}</span>
                )}
              </button>
              <a
                href={previewImg}
                download={`www-ss-share-${shareTitle.slice(0, 24).replace(/[^\w\u4e00-\u9fa5-]+/g, '-')}-${skin}-${theme}.png`}
                className="nx-share-channel ed-share-channel"
              >
                <DownloadIcon size={13} />
                <span>{UTILITY_UI_I18N[language].saveCard}</span>
              </a>
            </div>

            <div className="nx-share-qr-row">
              <div
                className="nx-share-qr-frame ed-share-qr-frame"
                style={{ width: 88, height: 88, background: spec.qrLight }}
                role="img"
                aria-label={t.share.qrLabel}
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
              <div className="nx-share-qr-copy">
                <strong>{t.copyWechat}</strong>
                <p className="nx-share-qr-hint">{t.share.wechatHint}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}
