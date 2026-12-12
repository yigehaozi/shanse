import QRCode from 'qrcode'
import { getBrandDisplayName, type Language } from '../utils/languages'
import {
  PROFILE_TELEMETRY_I18N,
  USER_PROFILE_I18N,
  formatProfileSerial,
  localizeDefaultAuthorBio,
} from '../utils/i18n-identity'
import { getThemeUiCopy } from '../utils/i18n-theme'
import { getAiProfileCopy } from '../utils/i18n-ai-profile'
import type { ResolvedTheme, ThemeSkin } from '../hooks/useTheme'
import {
  POSTER_MONO_FONT,
  drawBadgeChip,
  drawBauhausSquare,
  drawCalloutBox,
  drawCoverImage,
  drawElevatedCardBase,
  drawPosterBackdropAndFrame,
  drawQrCodeCard,
  drawShanseBrandMark,
  fillRoundedRect,
  getPosterSansFont,
  getPosterThemeSpec,
  loadImageSafe,
  strokeRoundedRect,
  traceRoundedRect,
  waitForPosterFonts,
  wrapPosterLines,
} from '../utils/posterTheme'
import type { UserProfilePayload } from './types'

function compactNum(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, '')}w`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return String(n)
}

function drawZhishanAiEmblemCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  skin: ThemeSkin,
  radius: number,
) {
  const palettes: Record<
    ThemeSkin,
    { bgTop: string; bgBottom: string; mBack: string; mFront: string; ridge: string; orbit: string; core: string; inner: string }
  > = {
    swiss: {
      bgTop: '#161614',
      bgBottom: '#0C0C0B',
      mBack: '#262623',
      mFront: '#1C1C1A',
      ridge: '#F0F0EA',
      orbit: 'rgba(255,77,0,0.62)',
      core: '#FF4D00',
      inner: '#FCFCFA',
    },
    minimal: {
      bgTop: '#162040',
      bgBottom: '#0E1428',
      mBack: '#223264',
      mFront: '#1A274E',
      ridge: '#DBE4FF',
      orbit: 'rgba(116,143,252,0.66)',
      core: '#5C7CFA',
      inner: '#F8FAFC',
    },
    paper: {
      bgTop: '#1B2822',
      bgBottom: '#111A16',
      mBack: '#263A31',
      mFront: '#1E3028',
      ridge: '#EFE7D6',
      orbit: 'rgba(88,179,146,0.66)',
      core: '#4FA886',
      inner: '#F6F1E7',
    },
  }
  const p = palettes[skin] || palettes.swiss
  const s = size / 64

  ctx.save()
  traceRoundedRect(ctx, x, y, size, size, radius)
  ctx.clip()

  const grad = ctx.createLinearGradient(x, y, x + size, y + size)
  grad.addColorStop(0, p.bgTop)
  grad.addColorStop(1, p.bgBottom)
  ctx.fillStyle = grad
  ctx.fillRect(x, y, size, size)

  // Back mountain
  ctx.beginPath()
  ctx.moveTo(x, y + 54 * s)
  ctx.lineTo(x + 15 * s, y + 35 * s)
  ctx.lineTo(x + 29 * s, y + 46 * s)
  ctx.lineTo(x + 46 * s, y + 31 * s)
  ctx.lineTo(x + 64 * s, y + 49 * s)
  ctx.lineTo(x + 64 * s, y + 64 * s)
  ctx.lineTo(x, y + 64 * s)
  ctx.closePath()
  ctx.fillStyle = p.mBack
  ctx.fill()

  // Front mountain
  ctx.beginPath()
  ctx.moveTo(x, y + 64 * s)
  ctx.lineTo(x, y + 56 * s)
  ctx.lineTo(x + 22 * s, y + 39 * s)
  ctx.lineTo(x + 36 * s, y + 50 * s)
  ctx.lineTo(x + 49 * s, y + 38 * s)
  ctx.lineTo(x + 64 * s, y + 52 * s)
  ctx.lineTo(x + 64 * s, y + 64 * s)
  ctx.closePath()
  ctx.fillStyle = p.mFront
  ctx.fill()

  // Ridge stroke
  ctx.beginPath()
  ctx.moveTo(x, y + 56 * s)
  ctx.lineTo(x + 22 * s, y + 39 * s)
  ctx.lineTo(x + 36 * s, y + 50 * s)
  ctx.lineTo(x + 49 * s, y + 38 * s)
  ctx.lineTo(x + 64 * s, y + 52 * s)
  ctx.strokeStyle = p.ridge
  ctx.lineWidth = 1.8 * s
  ctx.stroke()

  // Orbit ring
  ctx.save()
  ctx.translate(x + 32 * s, y + 22 * s)
  ctx.rotate((-16 * Math.PI) / 180)
  ctx.beginPath()
  ctx.ellipse(0, 0, 16.5 * s, 5.8 * s, 0, 0, Math.PI * 2)
  ctx.strokeStyle = p.orbit
  ctx.lineWidth = 1.5 * s
  ctx.stroke()
  ctx.restore()

  // Prism neural core
  const drawDiamond = (r: number, fill: string) => {
    ctx.beginPath()
    ctx.moveTo(x + 32 * s, y + (22 - r) * s)
    ctx.lineTo(x + (32 + r * 0.88) * s, y + 22 * s)
    ctx.lineTo(x + 32 * s, y + (22 + r) * s)
    ctx.lineTo(x + (32 - r * 0.88) * s, y + 22 * s)
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
  }
  drawDiamond(12, p.core)
  drawDiamond(7.5, p.bgTop)
  drawDiamond(4.2, p.inner)

  ctx.restore()
}

export async function renderProfileSharePoster(opts: {
  profile: UserProfilePayload
  qrDataUrl?: string
  siteTitle?: string
  origin?: string
  language?: Language
  skin?: ThemeSkin
  theme?: ResolvedTheme
}): Promise<string> {
  if (typeof document === 'undefined') return '/og/profile.png'
  const { profile, siteTitle, origin = 'https://example.com', language = 'zh', skin, theme } = opts
  const displaySiteTitle = getBrandDisplayName(siteTitle, language)

  const W = 1200
  const H = 630
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return '/og/profile.png'

  const spec = getPosterThemeSpec(skin, theme)
  const sansFont = getPosterSansFont(language)
  const isSwiss = spec.skin === 'swiss'
  await waitForPosterFonts()
  const cleanOrigin = origin.replace(/\/$/, '')
  const cardFullUrl = `${cleanOrigin}${profile.profileUrl}`

  // Generate theme-matched QR code directly (always matches current skin ink)
  let effectiveQr = opts.qrDataUrl || ''
  if (!effectiveQr) {
    try {
      effectiveQr = await QRCode.toDataURL(cardFullUrl, {
        width: 180,
        margin: 0,
        color: { dark: spec.qrDark, light: spec.qrLight },
      })
    } catch {
      /* ignore */
    }
  }

  // 1. Backdrop + themed outer frame
  drawPosterBackdropAndFrame(ctx, W, H, spec)

  // 2. Top Header: Shanse BrandMark + Single-line Wordmark + Eyebrow
  const bx = 64
  const by = 60
  const markSize = 54
  const markScale = markSize / 36
  drawShanseBrandMark(ctx, bx - 5 * markScale, by - 2, markSize, spec)

  const wordX = bx + 26 * markScale + 14
  const isCjkTitle = /[\u3040-\u30ff\u3400-\u9fff]/.test(displaySiteTitle)
  const wordText = isCjkTitle ? displaySiteTitle : displaySiteTitle.toUpperCase()
  ctx.fillStyle = spec.ink
  ctx.textBaseline = 'middle'
  ctx.font = isCjkTitle ? `700 26px ${sansFont}` : `800 22px ${POSTER_MONO_FONT}`
  ctx.fillText(wordText, wordX, by + 26)
  const wordEndX = wordX + ctx.measureText(wordText).width

  const cp = USER_PROFILE_I18N[language] ?? USER_PROFILE_I18N.en
  const tp = PROFILE_TELEMETRY_I18N[language] ?? PROFILE_TELEMETRY_I18N.en
  const aiCp = getAiProfileCopy(language)
  const themeCopy = getThemeUiCopy(language)

  const isAi = profile.kind === 'ai'
  const isAuthor = profile.kind === 'author'
  const isMember = profile.kind === 'member'

  // Eyebrow right of left-col header
  const eyebrowX = Math.max(280, Math.min(420, Math.round(wordEndX + 36)))
  fillRoundedRect(ctx, eyebrowX, by + 21, 10, 10, isSwiss ? 0 : 5, spec.accent)
  ctx.fillStyle = spec.muted
  ctx.font = `700 15px ${POSTER_MONO_FONT}, ${sansFont}`
  ctx.fillText(isAi ? aiCp.protocol : cp.specCode, eyebrowX + 20, by + 26)

  const numericUid = isAuthor
    ? profile.author.uid ?? null
    : isMember
      ? profile.member.uid ?? null
      : null
  const isVanityUid = isAuthor
    ? Boolean(profile.author.isVanityUid)
    : isMember
      ? Boolean(profile.member.isVanityUid)
      : false
  const dispName = isAi
    ? profile.ai.displayName
    : isAuthor
      ? profile.author.displayName
      : isMember
        ? profile.member.displayName
        : profile.visitor.displayName
  const subHandle = isAi
    ? `@ai · ${profile.ai.online ? aiCp.statusOnline : aiCp.statusStandby}`
    : isAuthor
      ? `@${profile.author.username}${numericUid ? ` · /u/${numericUid}` : ''}`
      : isMember
        ? `@${profile.member.username}${numericUid ? ` · /u/${numericUid}` : ''}`
        : profile.visitor.website
          ? profile.visitor.website.replace(/^https?:\/\//i, '').replace(/\/$/, '')
          : formatProfileSerial(profile.serial, language)

  const roleBadge = isAi
    ? aiCp.posterRoleLabel
    : isAuthor
      ? profile.author.role === 'admin'
        ? cp.posterRoleFounder
        : cp.posterRoleAuthor
      : isMember
        ? cp.posterRoleMember
        : cp.posterRoleVisitor

  const bioText = isAi
    ? profile.ai.bio || aiCp.shareDesc(dispName, displaySiteTitle)
    : isAuthor
      ? localizeDefaultAuthorBio(profile.author.bio, language) || cp.posterDefaultBio
      : isMember
        ? profile.member.bio || cp.posterDefaultBio
        : cp.posterVisitorBio(displaySiteTitle, profile.stats.totalTraces, profile.stats.discussedPostsCount)

  // 3. Left Identity Column (x = 64..664)
  const avatarUrl = isAi
    ? null
    : isAuthor
      ? profile.author.avatarUrl
      : isMember
        ? profile.member.avatarUrl
        : profile.visitor.avatarUrl
  const seed = isAi
    ? profile.ai.id
    : isAuthor
      ? profile.author.id
      : isMember
        ? profile.member.id
        : profile.visitor.seed

  // Role badge + optional themed UID stamp or AI model stamp (same-row height 30px + shared badgeRadius!)
  const badgeY = 154
  const badgeW = drawBadgeChip(
    ctx,
    64,
    badgeY,
    30,
    roleBadge,
    spec,
    `800 14px ${POSTER_MONO_FONT}`,
    isAuthor || isAi ? 'solid-accent' : 'invert',
  )

  if (isAi && profile.ai.model) {
    drawBadgeChip(
      ctx,
      64 + badgeW + 10,
      badgeY,
      30,
      profile.ai.model,
      spec,
      `700 13px ${POSTER_MONO_FONT}`,
      'invert',
    )
  }

  if (numericUid) {
    const uidText = `UID ${numericUid}`
    ctx.font = `800 14px ${POSTER_MONO_FONT}`
    const iconLead = isVanityUid ? 20 : 0
    const uidW = Math.ceil(ctx.measureText(uidText).width) + 24 + iconLead
    const uidX = 64 + badgeW + 10
    const br = spec.badgeRadius

    fillRoundedRect(
      ctx,
      uidX,
      badgeY,
      uidW,
      30,
      br,
      isVanityUid ? spec.accentSoft : spec.surfaceMuted,
    )
    strokeRoundedRect(
      ctx,
      uidX + 0.5,
      badgeY + 0.5,
      uidW - 1,
      29,
      br,
      isVanityUid ? (isSwiss ? spec.accent : spec.accentBorder) : spec.lineStrong,
      isVanityUid ? (isSwiss ? 2 : 1.4) : 1.2,
    )
    if (isVanityUid) {
      const cx = uidX + 16
      const cy = badgeY + 15
      const diaColor = spec.isDark ? spec.accentBright : spec.accent
      ctx.beginPath()
      ctx.moveTo(cx, cy - 6)
      ctx.lineTo(cx + 6, cy)
      ctx.lineTo(cx, cy + 6)
      ctx.lineTo(cx - 6, cy)
      ctx.closePath()
      ctx.strokeStyle = diaColor
      ctx.lineWidth = 1.6
      ctx.stroke()
      ctx.fillStyle = diaColor
      ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3)
    }
    ctx.fillStyle = isVanityUid ? (spec.isDark ? spec.accentBright : spec.accent) : spec.ink
    ctx.fillText(uidText, uidX + 12 + iconLead, badgeY + 16)
  }

  // Framed Avatar (96x96) with concentric radius
  const avX = 64
  const avY = 208
  const avOuter = 96
  fillRoundedRect(ctx, avX, avY, avOuter, avOuter, spec.avatarRadius, spec.surfaceMuted)

  const avatarImg = avatarUrl ? await loadImageSafe(avatarUrl) : null
  if (isAi) {
    drawZhishanAiEmblemCanvas(ctx, avX + 4, avY + 4, avOuter - 8, spec.skin, spec.avatarInnerRadius)
  } else if (avatarImg) {
    ctx.save()
    traceRoundedRect(ctx, avX + 4, avY + 4, avOuter - 8, avOuter - 8, spec.avatarInnerRadius)
    ctx.clip()
    drawCoverImage(ctx, avatarImg, avX + 4, avY + 4, avOuter - 8, avOuter - 8)
    ctx.restore()
  } else {
    drawBauhausSquare(
      ctx,
      seed,
      avX + 4,
      avY + 4,
      avOuter - 8,
      spec.bauhaus,
      spec.avatarInnerRadius,
    )
  }
  strokeRoundedRect(
    ctx,
    avX,
    avY,
    avOuter,
    avOuter,
    spec.avatarRadius,
    spec.lineStrong,
    isSwiss ? 2.5 : 1.6,
  )

  // Name & Handle next to avatar
  const nameX = avX + avOuter + 24
  const maxNameW = 670 - nameX
  let nameFontSize = dispName.length > 10 ? 38 : 48
  ctx.font = `800 ${nameFontSize}px ${sansFont}`
  while (ctx.measureText(dispName).width > maxNameW && nameFontSize > 26) {
    nameFontSize -= 2
    ctx.font = `800 ${nameFontSize}px ${sansFont}`
  }
  ctx.fillStyle = spec.ink
  ctx.fillText(dispName, nameX, avY + 38)

  ctx.fillStyle = spec.muted
  ctx.font = `700 18px ${POSTER_MONO_FONT}`
  ctx.fillText(subHandle, nameX, avY + 78)

  // Bio block (Swiss flush bar vs Minimal/Paper rounded inset rail)
  const bioY = 336
  drawCalloutBox(ctx, 64, bioY, 600, 108, spec)

  ctx.fillStyle = spec.inkSoft
  ctx.font = `500 21px ${sansFont}`
  const bioLines = wrapPosterLines(ctx, bioText, 552, 2)
  bioLines.forEach((line, idx) => {
    ctx.fillText(line, isSwiss ? 88 : 92, bioY + 38 + idx * 34)
  })

  // Left Footer Hairline
  const footY = 532
  ctx.strokeStyle = isSwiss ? spec.frameStroke : spec.line
  ctx.lineWidth = spec.dividerWidth
  ctx.beginPath()
  ctx.moveTo(64, footY)
  ctx.lineTo(664, footY)
  ctx.stroke()

  ctx.fillStyle = spec.ink
  ctx.font = `700 15px ${POSTER_MONO_FONT}`
  ctx.fillText(cardFullUrl.length > 42 ? `${cardFullUrl.slice(0, 41)}…` : cardFullUrl, 64, footY + 28)

  ctx.fillStyle = spec.muted
  ctx.font = `700 13px ${POSTER_MONO_FONT}, ${sansFont}`
  const skinEditionLabel = `${wordText} · ${themeCopy.skins[spec.skin].name}`
  const protoW = ctx.measureText(skinEditionLabel).width
  ctx.fillText(skinEditionLabel, 664 - protoW, footY + 28)

  // 4. Right Telemetry & QR Card (x = 708..1136, y = 60..564)
  const rx = 708
  const ry = 60
  const rw = 428
  const rh = 504
  const cardR = spec.cardRadius

  drawElevatedCardBase(ctx, rx, ry, rw, rh, spec, spec.surface)

  ctx.save()
  traceRoundedRect(ctx, rx + 0.75, ry + 0.75, rw - 1.5, rh - 1.5, Math.max(0, cardR - 0.75))
  ctx.clip()

  // Card top themed header strip
  ctx.fillStyle = spec.headerStripBg
  ctx.fillRect(rx, ry, rw, 46)
  fillRoundedRect(ctx, rx + 18, ry + 18, 10, 10, isSwiss ? 0 : 5, spec.accent)
  ctx.fillStyle = spec.headerStripInk
  ctx.font = `700 13px ${POSTER_MONO_FONT}, ${sansFont}`
  ctx.fillText(formatProfileSerial(profile.serial, language), rx + 38, ry + 24)

  ctx.strokeStyle = spec.headerStripLine
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(rx, ry + 46)
  ctx.lineTo(rx + rw, ry + 46)
  ctx.stroke()

  // 2x2 Telemetry Cells (y = ry + 46 .. ry + 342)
  const cells = isAi
    ? [
        { num: compactNum(profile.stats.totalReplies), lbl: aiCp.statTotalReplies, accent: true },
        {
          num:
            profile.stats.avgLatencyMs > 0
              ? `${(profile.stats.avgLatencyMs / 1000).toFixed(1)}s`
              : '—',
          lbl: aiCp.statLatency,
          accent: false,
        },
        { num: compactNum(profile.stats.circleReplies), lbl: aiCp.statCircleReplies, accent: false },
        {
          num:
            profile.ai.policy.coinCost > 0
              ? `${profile.ai.policy.coinCost} ${profile.ai.policy.currencySymbol}`
              : aiCp.costFree,
          lbl: aiCp.statFee,
          accent: false,
        },
      ]
    : isAuthor
      ? [
          { num: String(profile.stats.postCount), lbl: cp.statPosts, accent: true },
          { num: compactNum(profile.stats.totalWords), lbl: cp.statWords, accent: false },
          { num: compactNum(profile.stats.totalViews), lbl: cp.statViews, accent: false },
          { num: compactNum(profile.stats.totalLikes), lbl: cp.statLikes, accent: false },
        ]
      : isMember
        ? [
            { num: String(profile.stats.threadCount), lbl: tp.statThreads, accent: true },
            { num: String(profile.stats.circleCount), lbl: tp.statCircles, accent: false },
            { num: String(profile.stats.replyCount), lbl: tp.statReplies, accent: false },
            { num: String(profile.stats.commentCount), lbl: tp.statComments, accent: false },
          ]
        : [
            { num: String(profile.stats.totalTraces), lbl: cp.statTraces, accent: true },
            { num: String(profile.stats.commentCount), lbl: cp.statComments, accent: false },
            { num: String(profile.stats.guestbookCount), lbl: cp.statGuestbook, accent: false },
            { num: String(profile.stats.discussedPostsCount), lbl: cp.statDiscussed, accent: false },
          ]

  const gridTop = ry + 46
  const cellW = rw / 2
  const cellH = 148

  ctx.strokeStyle = spec.line
  ctx.lineWidth = isSwiss ? 1.5 : 1
  ctx.beginPath()
  ctx.moveTo(rx + cellW, gridTop)
  ctx.lineTo(rx + cellW, gridTop + cellH * 2)
  ctx.moveTo(rx, gridTop + cellH)
  ctx.lineTo(rx + rw, gridTop + cellH)
  ctx.stroke()

  ctx.strokeStyle = isSwiss ? spec.lineStrong : spec.line
  ctx.lineWidth = isSwiss ? 2 : 1
  ctx.beginPath()
  ctx.moveTo(rx, gridTop + cellH * 2)
  ctx.lineTo(rx + rw, gridTop + cellH * 2)
  ctx.stroke()

  cells.forEach((cell, i) => {
    const cx = rx + (i % 2) * cellW
    const cy = gridTop + Math.floor(i / 2) * cellH
    ctx.fillStyle = spec.muted
    ctx.font = `700 13px ${POSTER_MONO_FONT}, ${sansFont}`
    ctx.fillText(cell.lbl, cx + 24, cy + 36)

    ctx.fillStyle = cell.accent ? (spec.isDark ? spec.accentBright : spec.accent) : spec.ink
    ctx.font = `800 44px ${POSTER_MONO_FONT}`
    ctx.fillText(cell.num, cx + 24, cy + 98)
  })

  // QR Footer inside right card
  const qrZoneY = gridTop + cellH * 2
  ctx.fillStyle = spec.footerBg
  ctx.fillRect(rx, qrZoneY + 1, rw, rh - 46 - cellH * 2 - 1)

  const qrSize = 112
  const qrX = rx + 24
  const qrY = qrZoneY + 24
  const qrImg = effectiveQr ? await loadImageSafe(effectiveQr) : null
  drawQrCodeCard(ctx, qrX, qrY, qrSize, spec, qrImg)

  const qtX = qrX + qrSize + 20
  ctx.fillStyle = spec.ink
  ctx.font = `800 16px ${POSTER_MONO_FONT}, ${sansFont}`
  ctx.fillText(cp.qrTitle, qtX, qrY + 32)

  ctx.fillStyle = spec.muted
  ctx.font = `500 15px ${sansFont}`
  const scanLines = wrapPosterLines(ctx, cp.posterScan, rw - (qtX - rx) - 18, 2)
  scanLines.forEach((line, idx) => {
    ctx.fillText(line, qtX, qrY + 62 + idx * 21)
  })

  ctx.fillStyle = spec.isDark ? spec.accentBright : spec.accent
  ctx.font = `700 13px ${POSTER_MONO_FONT}, ${sansFont}`
  ctx.fillText(cp.protocol, qtX, qrY + 98)

  ctx.restore()

  // Crisp outer border over clipped content
  strokeRoundedRect(ctx, rx, ry, rw, rh, cardR, spec.lineStrong, spec.cardBorderWidth)

  try {
    return canvas.toDataURL('image/png')
  } catch {
    if (avatarImg && profile.kind !== 'ai') {
      return renderProfileSharePoster({
        ...opts,
        profile:
          profile.kind === 'author'
            ? { ...profile, author: { ...profile.author, avatarUrl: null } }
            : profile.kind === 'member'
              ? { ...profile, member: { ...profile.member, avatarUrl: null } }
              : { ...profile, visitor: { ...profile.visitor, avatarUrl: null } },
      })
    }
    return '/og/profile.png'
  }
}
