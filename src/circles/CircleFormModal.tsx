import { useEffect, useRef, useState, type FormEvent } from 'react'
import { SwissConfirmDialog } from '../components/SwissDialogs'
import { SwissFileUpload } from '../components/SwissFileUpload'
import { SwissSelect } from '../components/SwissSelect'
import { toast } from '../components/SwissToast'
import { CloseIcon } from '../components/SwissIcons'
import { ApiError } from '../guestbook/shared'
import { getCirclesI18n } from '../utils/i18n-circles'
import type { Language } from '../utils/languages'
import {
  createCircle,
  updateCircle,
  uploadCircleImage,
  type CircleJoinMode,
  type CircleSummary,
  type CircleVisibility,
} from './circlesApi'
import '../auth/auth.css'
import './circles.css'

export function CircleFormModal({
  language,
  existing = null,
  onClose,
  onSaved,
}: {
  language: Language
  existing?: CircleSummary | null
  onClose: () => void
  onSaved: (circle: CircleSummary, pendingApproval?: boolean) => void
}) {
  const dict = getCirclesI18n(language)
  const f = dict.circle.form
  const dialogRef = useRef<HTMLDialogElement | null>(null)

  const [slug, setSlug] = useState(existing?.slug || '')
  const [name, setName] = useState(existing?.name || '')
  const [tagline, setTagline] = useState(existing?.tagline || '')
  const [descriptionMd, setDescriptionMd] = useState(existing?.descriptionMd || '')
  const [rulesMd, setRulesMd] = useState(existing?.rulesMd || '')
  const [avatarUrl, setAvatarUrl] = useState(existing?.avatarUrl || '')
  const [bannerUrl, setBannerUrl] = useState(existing?.bannerUrl || '')
  const [visibility, setVisibility] = useState<CircleVisibility>(existing?.visibility || 'public')
  const [joinMode, setJoinMode] = useState<CircleJoinMode>(existing?.joinMode || 'open')
  const [allowMemberThreads, setAllowMemberThreads] = useState(existing ? existing.allowMemberThreads : true)
  const [allowNonMemberInteract, setAllowNonMemberInteract] = useState(
    existing ? (existing.allowNonMemberInteract ?? true) : true,
  )
  const [busy, setBusy] = useState(false)
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null)

  useEffect(() => {
    const dlg = dialogRef.current
    if (dlg && !dlg.open) {
      try {
        dlg.showModal()
      } catch {
        /* ignore */
      }
    }
    const handleCancel = (e: Event) => {
      e.preventDefault()
      onClose()
    }
    dlg?.addEventListener('cancel', handleCancel)
    return () => dlg?.removeEventListener('cancel', handleCancel)
  }, [onClose])

  const handleUploadFile = async (kind: 'avatar' | 'banner', file: File) => {
    setUploading(kind)
    try {
      const res = await uploadCircleImage(file, existing?.slug)
      if (kind === 'avatar') setAvatarUrl(res.url)
      else setBannerUrl(res.url)
      toast.success(dict.profile.saved)
    } catch (err) {
      const msg = (err as ApiError).message || dict.auth.errors.generic
      toast.error(msg)
    } finally {
      setUploading(null)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      if (existing) {
        const res = await updateCircle(existing.slug, {
          name: name.trim(),
          tagline: tagline.trim(),
          descriptionMd,
          rulesMd,
          avatarUrl,
          bannerUrl,
          visibility,
          joinMode,
          allowMemberThreads,
          allowNonMemberInteract,
        })
        toast.success(dict.profile.saved)
        onSaved(res.circle, false)
      } else {
        const res = await createCircle({
          slug: slug.trim().toLowerCase(),
          name: name.trim(),
          tagline: tagline.trim(),
          descriptionMd,
          rulesMd,
          avatarUrl,
          bannerUrl,
          visibility,
          joinMode,
          allowMemberThreads,
          allowNonMemberInteract,
        })
        toast.success(res.pendingApproval ? dict.circle.status.pending_approval : dict.profile.saved)
        onSaved(res.circle, res.pendingApproval)
      }
    } catch (err) {
      const msg = (err as ApiError).message || dict.auth.errors.generic
      toast.error(msg)
    } finally {
      setBusy(false)
    }
  }

  const handleArchiveConfirmed = async () => {
    if (!existing) return
    setBusy(true)
    try {
      const res = await updateCircle(existing.slug, {
        status: existing.status === 'archived' ? 'active' : 'archived',
      })
      setArchiveConfirmOpen(false)
      toast.success(dict.profile.saved)
      onSaved(res.circle, false)
    } catch (err) {
      const msg = (err as ApiError).message || dict.auth.errors.generic
      toast.error(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
    <dialog
      ref={dialogRef}
      className="cr-dialog"
      aria-labelledby="circle-form-title"
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose()
      }}
    >
      <div className="auth-dialog-head">
        <h2 id="circle-form-title" className="auth-dialog-title">
          {existing ? f.editTitle : f.title}
        </h2>
        <button type="button" className="auth-dialog-close" onClick={onClose} aria-label="Close">
          <CloseIcon size={14} />
        </button>
      </div>
      <form className="auth-dialog-body" onSubmit={handleSubmit}>
        {!existing && (
          <div className="auth-field">
            <label className="auth-label" htmlFor="cf-slug">
              {f.slugLabel}
            </label>
            <input
              id="cf-slug"
              className="auth-input"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="systems-lab"
            />
            <span className="auth-hint">{f.slugHint}</span>
          </div>
        )}

        <div className="acc-grid-2">
          <div className="auth-field">
            <label className="auth-label" htmlFor="cf-name">
              {f.nameLabel}
            </label>
            <input
              id="cf-name"
              className="auth-input"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <label className="auth-label" htmlFor="cf-tagline">
              {f.taglineLabel}
            </label>
            <input
              id="cf-tagline"
              className="auth-input"
              maxLength={160}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
            />
          </div>
        </div>

        <div className="acc-grid-2">
          <div className="auth-field">
            <label className="auth-label" htmlFor="cf-vis">
              {f.visibilityLabel}
            </label>
            <SwissSelect
              id="cf-vis"
              ariaLabel={f.visibilityLabel}
              value={visibility}
              onChange={(v) => setVisibility(v as CircleVisibility)}
              options={[
                { value: 'public', label: dict.circle.visibility.public },
                { value: 'restricted', label: dict.circle.visibility.restricted },
                { value: 'private', label: dict.circle.visibility.private },
              ]}
            />
          </div>
          <div className="auth-field">
            <label className="auth-label" htmlFor="cf-join">
              {f.joinModeLabel}
            </label>
            <SwissSelect
              id="cf-join"
              ariaLabel={f.joinModeLabel}
              value={joinMode}
              onChange={(v) => setJoinMode(v as CircleJoinMode)}
              options={[
                { value: 'open', label: dict.circle.joinMode.open },
                { value: 'approval', label: dict.circle.joinMode.approval },
                { value: 'invite_only', label: dict.circle.joinMode.invite_only },
              ]}
            />
          </div>
        </div>

        <div className="acc-grid-2">
          <div className="auth-field">
            <label className="auth-label" htmlFor="cf-avatar">
              {f.avatarLabel}
            </label>
            <SwissFileUpload
              id="cf-avatar"
              value={avatarUrl}
              aspect="square"
              uploading={uploading === 'avatar'}
              disabled={uploading !== null}
              uploadLabel={dict.composer.uploadImage}
              uploadingLabel={dict.composer.uploading}
              hint="1:1 · PNG / WebP ≤ 2MB"
              onFileSelect={(file) => void handleUploadFile('avatar', file)}
              onClear={() => setAvatarUrl('')}
            />
          </div>
          <div className="auth-field">
            <label className="auth-label" htmlFor="cf-banner">
              {f.bannerLabel}
            </label>
            <SwissFileUpload
              id="cf-banner"
              value={bannerUrl}
              aspect="banner"
              uploading={uploading === 'banner'}
              disabled={uploading !== null}
              uploadLabel={dict.composer.uploadImage}
              uploadingLabel={dict.composer.uploading}
              hint="16:5 · PNG / WebP ≤ 2MB"
              onFileSelect={(file) => void handleUploadFile('banner', file)}
              onClear={() => setBannerUrl('')}
            />
          </div>
        </div>

        <div className="auth-field">
          <label className="auth-label" htmlFor="cf-desc">
            {f.descriptionLabel}
          </label>
          <textarea
            id="cf-desc"
            className="auth-textarea"
            value={descriptionMd}
            onChange={(e) => setDescriptionMd(e.target.value)}
            maxLength={4000}
          />
        </div>

        <div className="auth-field">
          <label className="auth-label" htmlFor="cf-rules">
            {f.rulesLabel}
          </label>
          <textarea
            id="cf-rules"
            className="auth-textarea"
            value={rulesMd}
            onChange={(e) => setRulesMd(e.target.value)}
            maxLength={4000}
          />
        </div>

        <div className="acc-check-row">
          <span>{f.allowMemberThreadsLabel}</span>
          <button
            type="button"
            role="switch"
            aria-checked={allowMemberThreads}
            className={`sw-toggle${allowMemberThreads ? ' is-on' : ''}`}
            onClick={() => setAllowMemberThreads((v) => !v)}
          >
            <span className="sw-toggle-thumb" />
          </button>
        </div>

        <div
          className="acc-check-row"
          style={{
            borderBottom: 0,
            opacity: visibility === 'public' ? 1 : 0.62,
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div>{f.allowNonMemberInteractLabel}</div>
            <div className="auth-hint" style={{ marginTop: 2 }}>
              {f.allowNonMemberInteractHint}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            disabled={visibility !== 'public'}
            aria-checked={visibility === 'public' && allowNonMemberInteract}
            className={`sw-toggle${visibility === 'public' && allowNonMemberInteract ? ' is-on' : ''}`}
            onClick={() => setAllowNonMemberInteract((v) => !v)}
          >
            <span className="sw-toggle-thumb" />
          </button>
        </div>

        <div className="auth-actions">
          <div>
            {existing && (
              <button
                type="button"
                className="auth-btn is-danger"
                disabled={busy}
                onClick={() => setArchiveConfirmOpen(true)}
              >
                {f.archiveBtn}
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="auth-btn" onClick={onClose}>
              {dict.composer.cancel}
            </button>
            <button type="submit" className="auth-btn is-primary" disabled={busy || uploading !== null}>
              {existing ? f.saveBtn : f.createBtn}
            </button>
          </div>
        </div>
      </form>
    </dialog>
    <SwissConfirmDialog
      open={archiveConfirmOpen}
      title={f.archiveBtn}
      message={f.archiveConfirm}
      confirmLabel={f.archiveBtn}
      cancelLabel={dict.composer.cancel}
      danger
      busy={busy}
      onConfirm={handleArchiveConfirmed}
      onClose={() => setArchiveConfirmOpen(false)}
    />
    </>
  )
}
