export interface KnownMentionUser {
  id?: string
  username: string
  displayName?: string
  avatarUrl?: string | null
  role?: 'admin' | 'editor' | 'moderator' | 'member' | string | null
  uid?: number | null
  isVanityUid?: boolean
}

const knownMentions = new Map<string, KnownMentionUser>()
const SKIP_TAGS = new Set(['a', 'code', 'pre', 'kbd', 'svg', 'script', 'style', 'textarea'])
const MENTION_TEXT_RE = /(^|[^A-Za-z0-9._%+@-])@([a-z0-9][a-z0-9_-]{1,31})(?![A-Za-z0-9_-])/gi
const STAFF_ROLES = new Set(['admin', 'editor', 'moderator'])

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function rememberMentionCandidate(user: KnownMentionUser): void {
  const handle = String(user.username || '').trim()
  if (!handle) return
  const key = handle.toLowerCase()
  const prev = knownMentions.get(key)
  knownMentions.set(key, {
    id: user.id ?? prev?.id,
    username: handle,
    displayName: user.displayName?.trim() || prev?.displayName || handle,
    avatarUrl: user.avatarUrl !== undefined ? user.avatarUrl : prev?.avatarUrl,
    role: user.role !== undefined ? user.role : prev?.role,
    uid: user.uid !== undefined ? user.uid : prev?.uid,
    isVanityUid: user.isVanityUid !== undefined ? user.isVanityUid : prev?.isVanityUid,
  })
}

export function rememberMentionCandidates(list: KnownMentionUser[]): void {
  for (const item of list) rememberMentionCandidate(item)
}

/**
 * Hydrates `@username` mentions in client-side Markdown previews for users that have already
 * been verified/picked via mention autocomplete, keeping unresolved `@tokens` untouched.
 */
export function hydrateKnownMentionsInHtml(html: string): string {
  if (!html || !html.includes('@') || knownMentions.size === 0) return html

  const segments = html.split(/(<[^>]+>)/g)
  const depths: Record<string, number> = Object.create(null)
  let skipCount = 0

  return segments
    .map(seg => {
      if (!seg) return ''
      if (seg.startsWith('<')) {
        const m = /^<\s*(\/?)\s*([a-z][a-z0-9-]*)\b/i.exec(seg)
        if (m) {
          const isClosing = Boolean(m[1])
          const tag = m[2].toLowerCase()
          const isSelfClosing = !isClosing && /\/\s*>$/.test(seg)
          if (SKIP_TAGS.has(tag) && !isSelfClosing) {
            const prev = depths[tag] || 0
            if (isClosing) {
              if (prev > 0) {
                depths[tag] = prev - 1
                if (depths[tag] === 0) skipCount = Math.max(0, skipCount - 1)
              }
            } else {
              if (prev === 0) skipCount += 1
              depths[tag] = prev + 1
            }
          }
        }
        return seg
      }
      if (skipCount > 0 || !seg.includes('@')) return seg
      return seg.replace(MENTION_TEXT_RE, (full, prefix: string, rawHandle: string) => {
        const u = knownMentions.get(rawHandle.toLowerCase())
        if (!u) return full
        const isAi = u.role === 'ai' || u.username.toLowerCase() === 'ai'
        const isStaff = !isAi && Boolean(u.role && STAFF_ROLES.has(u.role))
        const kind = isAi ? 'ai' : isStaff ? 'author' : 'member'
        const href = isAi
          ? '/u/ai'
          : isStaff
            ? `/authors/${encodeURIComponent(u.username)}`
            : `/u/${encodeURIComponent(u.username)}`
        const label = u.displayName || u.username
        const cls = isAi
          ? 'md-mention md-mention-ai'
          : isStaff
            ? 'md-mention md-mention-author'
            : 'md-mention md-mention-member'
        const aria = label !== u.username ? `@${u.username} (${label})` : `@${u.username}`
        const attrs = [
          `href="${escapeHtml(href)}"`,
          `class="${cls}"`,
          `data-mention-handle="${escapeHtml(u.username)}"`,
          `data-mention-kind="${kind}"`,
          `data-mention-name="${escapeHtml(label)}"`,
          `data-mention-role="${escapeHtml(u.role || 'member')}"`,
          `data-mention-seed="${escapeHtml(u.id || u.username)}"`,
        ]
        if (u.uid != null) {
          attrs.push(`data-mention-uid="${escapeHtml(String(u.uid))}"`)
          if (u.isVanityUid) attrs.push('data-mention-vanity="1"')
        }
        if (u.avatarUrl) {
          attrs.push(`data-mention-avatar="${escapeHtml(u.avatarUrl)}"`)
        }
        attrs.push(`aria-label="${escapeHtml(aria)}"`)
        return `${prefix}<a ${attrs.join(' ')}><span class="md-mention-sigil" aria-hidden="true">@</span><span class="md-mention-label">${escapeHtml(label)}</span></a>`
      })
    })
    .join('')
}
