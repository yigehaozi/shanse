import { useState } from 'react'
import Avatar from 'boring-avatars'
import { AiAssistantAvatar } from '../components/SwissIcons'
import { useThemeSkin, type ThemeSkin } from '../hooks/useTheme'
import '../components/avatar-frame.css'

const AVATAR_PALETTES: Record<ThemeSkin, string[]> = {
  swiss: ['#101010', '#71716A', '#F0F0EA', '#FF4D00', '#33332E'],
  minimal: ['#1E2433', '#64748B', '#E8ECF4', '#3B5BDB', '#475569'],
  paper: ['#2C261F', '#7A6F61', '#EFE8DB', '#2B6A56', '#B45A3C'],
}

export interface PublicMessage {
  id: string
  name: string
  body: string
  seed: string
  avatarUrl: string | null
  avatarFrame?: string
  nameStyle?: string
  floorStyle?: string
  createdAt: string
  publishedAt: string | null
  aiReply?: {
    bodyMd: string
    bodyHtml: string
    model: string
    displayName: string
    repliedAt: string
  } | null
  aiPending?: import('../utils/i18n-ai').PendingAiInvocation | null
}
export interface AdminMessage extends PublicMessage {
  email: string
  status: 'pending' | 'published' | 'rejected'
  matches: string[]
}
export interface Word { id: string; text: string; enabled: boolean }

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
    public detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code)
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const body = options.body ?? (options.method && options.method !== 'GET' ? '{}' : undefined)
  const response = await fetch(`/api/guestbook${path}`, {
    ...options, body, credentials: 'same-origin',
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(data.error || 'unavailable', response.status)
  return data as T
}

export function GuestbookAvatar({
  seed,
  avatarUrl,
  size = 36,
  frame,
}: {
  seed: string
  avatarUrl?: string | null
  size?: number
  frame?: string | null
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const skin = useThemeSkin()
  const normalizedSeed = String(seed || '').trim().toLowerCase()
  if (!avatarUrl && (normalizedSeed === 'system-ai-assistant' || normalizedSeed === 'ai')) {
    return <AiAssistantAvatar size={size} />
  }
  const cleanFrame = (frame || '').trim()
  const avatarRadius = cleanFrame
    ? size <= 24
      ? 'var(--radius-avatar-xs-inner)'
      : size <= 36
        ? 'var(--radius-avatar-sm-inner)'
        : 'var(--radius-avatar-inner)'
    : size <= 24
      ? 'var(--radius-avatar-xs)'
      : size <= 36
        ? 'var(--radius-avatar-sm)'
        : 'var(--radius-avatar)'
  const avatarEl = (
    <span
      className="sw-avatar"
      style={{
        width: size,
        height: size,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        lineHeight: 0,
        overflow: 'hidden',
        borderRadius: avatarRadius,
        border: cleanFrame ? '1px solid var(--line)' : '1px solid var(--line-strong)',
        background: 'var(--bg-elevated)',
        boxSizing: 'border-box',
      }}
      aria-hidden="true"
    >
      {avatarUrl && failed !== avatarUrl ? (
        <img
          src={avatarUrl}
          alt=""
          width={size}
          height={size}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          referrerPolicy="no-referrer"
          onError={() => setFailed(avatarUrl)}
        />
      ) : (
        <Avatar
          name={seed}
          variant="bauhaus"
          size={size}
          square
          colors={AVATAR_PALETTES[skin] ?? AVATAR_PALETTES.swiss}
        />
      )}
    </span>
  )

  if (!cleanFrame) return avatarEl
  const sizeCls = size <= 24 ? ' is-xs' : size <= 34 ? ' is-sm' : ''
  return (
    <span className={`eco-avatar-frame is-${cleanFrame}${sizeCls}`}>
      {avatarEl}
      <i className="eco-af-tl" aria-hidden="true" />
      <i className="eco-af-tr" aria-hidden="true" />
      <i className="eco-af-bl" aria-hidden="true" />
      <i className="eco-af-br" aria-hidden="true" />
    </span>
  )
}
