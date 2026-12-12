import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { toast } from '../components/SwissToast'
import { ArrowRightIcon, CloseIcon, PasskeyDeviceIcon, PasskeyKeyIcon } from '../components/SwissIcons'
import { getPasskeyUiCopy } from '../utils/i18n-passkeys'
import { getLocaleTag, type Language } from '../utils/languages'
import { getAccountCenterCopy } from './accountCenterI18n'
import {
  deleteMyPasskey,
  detectDevicePasskeyCapabilities,
  getLocalhostSwitchUrl,
  getPasskeyContextIssue,
  listMyPasskeys,
  registerNewPasskey,
  type DetectedPasskeyCapabilities,
  type PasskeyAttachmentChoice,
  type PasskeyItem,
} from './passkeyClient'

export function AccountPasskeysPanel({
  language,
  onCountChange,
}: {
  language: Language
  onCountChange?: (count: number) => void
}) {
  const copy = getPasskeyUiCopy(language)
  const centerCopy = getAccountCenterCopy(language)
  const locale = getLocaleTag(language)
  const contextIssue = getPasskeyContextIssue()
  const readyToBind = contextIssue === 'ok'

  const [items, setItems] = useState<PasskeyItem[]>([])
  const [loading, setLoading] = useState(true)
  const [detecting, setDetecting] = useState(readyToBind)
  const [caps, setCaps] = useState<DetectedPasskeyCapabilities | null>(null)
  const [selectedChoice, setSelectedChoice] = useState<PasskeyAttachmentChoice>('platform')
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const next = await listMyPasskeys()
      setItems(next)
      onCountChange?.(next.length)
    } finally {
      setLoading(false)
    }
  }, [onCountChange])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    if (!readyToBind) {
      setDetecting(false)
      return
    }
    let alive = true
    setDetecting(true)
    void detectDevicePasskeyCapabilities()
      .then((result) => {
        if (!alive) return
        setCaps(result)
        setSelectedChoice(result.platformAvailable ? 'platform' : 'cross-platform')
      })
      .finally(() => {
        if (alive) setDetecting(false)
      })
    return () => {
      alive = false
    }
  }, [readyToBind])

  const platformName = copy.platformNames[caps?.platformKind ?? 'unknown']
  const detectedAutoLabel =
    caps?.platformAvailable && selectedChoice === 'platform'
      ? caps.browserName
        ? `${platformName} (${caps.browserName})`
        : platformName
      : copy.crossPlatformTitle
  const inlineDefaultName =
    caps?.platformAvailable && selectedChoice === 'platform' ? platformName : copy.modeCrossShort

  const handleRegister = async (e?: FormEvent) => {
    if (e) e.preventDefault()
    if (!readyToBind || busy) return
    setBusy(true)
    try {
      const attachment: PasskeyAttachmentChoice | null = caps?.platformAvailable
        ? selectedChoice
        : null
      const created = await registerNewPasskey({
        label: label.trim(),
        detectedLabel: detectedAutoLabel,
        authenticatorAttachment: attachment,
      })
      setItems((prev) => {
        const next = [created, ...prev]
        onCountChange?.(next.length)
        return next
      })
      setLabel('')
      toast.success(copy.addedToast)
    } catch (err) {
      const eObj = err as Error & { code?: string }
      const errName = eObj?.name || ''
      const errCode = eObj?.code || eObj?.message || ''
      if (errName === 'NotAllowedError' || errCode === 'cancelled') {
        toast.warning(copy.cancelledToast)
      } else if (
        errName === 'SecurityError' ||
        errCode === 'passkey_ip_origin_unsupported' ||
        errCode === 'passkey_origin_mismatch' ||
        errCode === 'passkey_rpid_mismatch'
      ) {
        toast.warning(copy.originErrorToast)
      } else if (errName === 'InvalidStateError' || errCode === 'passkey_already_registered') {
        toast.warning(copy.alreadyBoundToast)
      } else {
        toast.warning(copy.failedToast)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteMyPasskey(id)
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== id)
        onCountChange?.(next.length)
        return next
      })
      toast.success(copy.deletedToast)
    } catch {
      toast.error(copy.failedToast)
    }
  }

  const fmtDate = (iso: string | null) => {
    if (!iso) return copy.neverUsed
    try {
      return new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(iso))
    } catch {
      return iso.slice(0, 10)
    }
  }

  return (
    <section id="acc-sec-passkeys" className="acc-card">
      <div className="acc-card-head">
        <div className="acc-card-head-main">
          <span className="acc-card-ico" aria-hidden="true">
            <PasskeyKeyIcon size={14} />
          </span>
          <div className="acc-card-head-text">
            <h3>{copy.sectionTitle}</h3>
            <p className="acc-card-desc">{copy.sectionDesc}</p>
          </div>
        </div>
        <span className={`acc-status-pill${items.length > 0 ? ' is-ok' : ' is-muted'}`}>
          <i className="acc-status-dot" aria-hidden="true" />
          <span>
            {items.length > 0
              ? centerCopy.security.passkeyCount(items.length)
              : centerCopy.security.passkeyEmpty}
          </span>
        </span>
      </div>

      {contextIssue === 'ip_loopback' ? (
        <div className="acc-pk-origin-bar">
          <span className="acc-pk-origin-text">{copy.ipLoopbackHint}</span>
          <a href={getLocalhostSwitchUrl()} className="auth-btn is-primary acc-pk-switch-btn">
            <span>{copy.switchToLocalhostBtn}</span>
            <ArrowRightIcon size={12} />
          </a>
        </div>
      ) : contextIssue === 'ip_host' || contextIssue === 'insecure' ? (
        <div className="auth-hint" style={{ margin: 0 }}>
          {copy.ipOrInsecureHint}
        </div>
      ) : contextIssue === 'unsupported' ? (
        <div className="auth-hint" style={{ margin: 0 }}>
          {copy.unsupportedHint}
        </div>
      ) : detecting ? (
        <div className="auth-hint" style={{ margin: 0 }}>
          {copy.detectingHint}
        </div>
      ) : (
        <form onSubmit={handleRegister} className="acc-pk-bar">
          {caps?.platformAvailable && (
            <div className="acc-pk-seg" role="radiogroup" aria-label={copy.sectionTitle}>
              <button
                type="button"
                role="radio"
                aria-checked={selectedChoice === 'platform'}
                className={`acc-pk-seg-btn${selectedChoice === 'platform' ? ' is-active' : ''}`}
                onClick={() => setSelectedChoice('platform')}
              >
                <PasskeyDeviceIcon size={13} />
                <span>{platformName}</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={selectedChoice === 'cross-platform'}
                className={`acc-pk-seg-btn${selectedChoice === 'cross-platform' ? ' is-active' : ''}`}
                onClick={() => setSelectedChoice('cross-platform')}
              >
                <PasskeyKeyIcon size={13} />
                <span>{copy.modeCrossShort}</span>
              </button>
            </div>
          )}

          <input
            type="text"
            className="auth-input acc-passkey-input"
            value={label}
            maxLength={60}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={
              caps?.platformAvailable
                ? copy.labelInlinePlaceholder(inlineDefaultName)
                : copy.labelPlaceholder
            }
            aria-label={copy.labelPlaceholder}
          />

          <button
            type="submit"
            className="auth-btn is-primary acc-passkey-add-btn"
            disabled={busy}
          >
            {busy ? copy.addingBtn : copy.addBtn}
          </button>
        </form>
      )}

      {!loading && items.length > 0 && (
        <div className="acc-list-stack">
          {items.map((pk) => (
            <div key={pk.id} className="acc-list-row">
              <div className="acc-list-row-main">
                <span className="acc-list-row-title">{pk.label}</span>
                <span className="acc-list-row-meta">
                  {copy.createdLabel}: {fmtDate(pk.createdAt)} · {copy.lastUsedLabel}:{' '}
                  {fmtDate(pk.lastUsedAt)} · #{pk.credentialIdPreview}
                </span>
              </div>
              <div className="acc-list-row-actions">
                <button
                  type="button"
                  className="auth-btn is-sm is-quiet"
                  onClick={() => void handleDelete(pk.id)}
                  aria-label={copy.deleteBtn}
                >
                  <CloseIcon size={11} />
                  <span>{copy.deleteBtn}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
