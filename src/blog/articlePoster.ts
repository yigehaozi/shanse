import QRCode from 'qrcode'
import { getBrandDisplayName, type Language } from '../utils/languages'
import { ARTICLE_POSTER_I18N, UTILITY_UI_I18N } from '../utils/i18n-identity'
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
import type { PostDetail } from './types'

export async function renderArticleSharePoster(opts: {
  post: PostDetail
  siteTitle?: string
  origin?: string
  language?: Language
  quoteText?: string
  skin?: ThemeSkin
  theme?: ResolvedTheme
}): Promise<string> {
  if (typeof document === 'undefined') return opts.post.coverUrl || '/og/post.png'
  const { post, siteTitle, origin = 'https://example.com', language = 'zh', quoteText, skin, theme } = opts
  const displaySiteTitle = getBrandDisplayName(siteTitle, language)

  const W = 1200
  const H = 630
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return post.coverUrl || '/og/post.png'

  const spec = getPosterThemeSpec(skin, theme)
  const sansFont = getPosterSansFont(language)
  const isSwiss = spec.skin === 'swiss'
  await waitForPosterFonts()
  const cleanOrigin = origin.replace(/\/$/, '')
  const postUrl = `${cleanOrigin}/posts/${encodeURIComponent(post.slug)}`

  let qrDataUrl = ''
  try {
    qrDataUrl = await QRCode.toDataURL(postUrl, {
      width: 180,
      margin: 0,
      color: { dark: spec.qrDark, light: spec.qrLight },
    })
  } catch {
    /* ignore */
  }

  // 1. Backdrop + themed outer frame (Swiss grid / Minimal floating card / Paper bookplate)
  drawPosterBackdropAndFrame(ctx, W, H, spec)

  // 2. Top Header: Shanse BrandMark + Single-line Wordmark + Eyebrow
  const bx = 64
  const by = 58
  const markSize = 54
  const markScale = markSize / 36
  drawShanseBrandMark(ctx, bx - 5 * markScale, by - 2, markSize, spec)

  const wordX = bx + 26 * markScale + 14
  const isCjkTitle = /[\u3040-\u30ff\u3400-\u9fff]/.test(displaySiteTitle)
  const wordText = isCjkTitle ? displaySiteTitle : displaySiteTitle.toUpperCase()
  ctx.fillStyle = spec.ink
  ctx.textBaseline = 'middle'
  ctx.font = isCjkTitle ? `700 26px ${sansFont}` : `800 21px ${POSTER_MONO_FONT}`
  ctx.fillText(wordText, wordX, by + 26)
  const wordEndX = wordX + ctx.measureText(wordText).width

  const ap = ARTICLE_POSTER_I18N[language] ?? ARTICLE_POSTER_I18N.en
  const eyebrow = quoteText ? ap.quoteEyebrow : ap.monographEyebrow
  const eyebrowX = Math.max(260, Math.min(400, Math.round(wordEndX + 36)))
  fillRoundedRect(ctx, eyebrowX, by + 21, 10, 10, isSwiss ? 0 : 5, spec.accent)
  ctx.fillStyle = spec.muted
  ctx.font = `700 14px ${POSTER_MONO_FONT}`
  ctx.fillText(eyebrow, eyebrowX + 20, by + 26)

  const pubDate = String(post.publishedAt || post.createdAt || '').slice(0, 10)
  const catLabel = post.category?.name || ap.defaultCategory

  if (quoteText) {
    // ── QUOTE CARD MODE ──
    ctx.fillStyle = spec.accent
    ctx.font = `900 92px ${sansFont}`
    ctx.fillText('“', 58, 174)

    // Left accent rail beside quote
    fillRoundedRect(ctx, 64, 198, 6, 210, isSwiss ? 0 : 3, spec.accent)

    const qLen = Array.from(quoteText).length
    const qFontSize = qLen > 120 ? 26 : qLen > 68 ? 31 : 37
    ctx.fillStyle = spec.ink
    ctx.font = `700 ${qFontSize}px ${sansFont}`
    const qLines = wrapPosterLines(ctx, quoteText, 990, 5)
    const lineGap = Math.round(qFontSize * 1.52)
    qLines.forEach((line, idx) => {
      ctx.fillText(line, 92, 220 + idx * lineGap)
    })

    // Bottom attribution & QR bar
    const footTop = 454
    ctx.strokeStyle = isSwiss ? spec.frameStroke : spec.line
    ctx.lineWidth = spec.dividerWidth
    ctx.beginPath()
    ctx.moveTo(64, footTop)
    ctx.lineTo(1136, footTop)
    ctx.stroke()

    if (post.author) {
      const avR = spec.avatarRadius
      const avInR = spec.avatarInnerRadius
      fillRoundedRect(ctx, 64, footTop + 26, 66, 66, avR, spec.surfaceMuted)
      drawBauhausSquare(ctx, post.author.id, 67, footTop + 29, 60, spec.bauhaus, avInR)
      strokeRoundedRect(ctx, 64, footTop + 26, 66, 66, avR, spec.lineStrong, isSwiss ? 2 : 1.5)
    }

    const metaX = post.author ? 148 : 64
    ctx.fillStyle = spec.ink
    ctx.font = `800 22px ${sansFont}`
    const titleShort =
      Array.from(post.title).length > 32
        ? `${Array.from(post.title).slice(0, 31).join('')}…`
        : post.title
    ctx.fillText(`《${titleShort}》`, metaX, footTop + 44)

    ctx.fillStyle = spec.muted
    ctx.font = `700 15px ${POSTER_MONO_FONT}`
    const authorPart = post.author ? `@${post.author.displayName} · ` : ''
    ctx.fillText(`${authorPart}${pubDate} · ${postUrl.slice(0, 52)}`, metaX, footTop + 78)

    if (qrDataUrl) {
      const qrImg = await loadImageSafe(qrDataUrl)
      if (qrImg) {
        drawQrCodeCard(ctx, 1042, footTop + 18, 94, spec, qrImg)
      }
    }
  } else {
    // ── FULL ARTICLE MONOGRAPH POSTER MODE ──
    const catW = drawBadgeChip(
      ctx,
      64,
      138,
      30,
      catLabel,
      spec,
      `800 14px ${POSTER_MONO_FONT}`,
      'solid-accent',
    )

    ctx.fillStyle = spec.muted
    ctx.font = `700 15px ${POSTER_MONO_FONT}`
    ctx.fillText(
      `${pubDate}  ·  ${post.wordCount} ${ap.wordsUnit}  ·  ${post.readingMinutes} ${ap.minUnit}`,
      64 + catW + 16,
      154,
    )

    // Title (left col x = 64..688)
    const titleChars = Array.from(post.title).length
    const tSize = titleChars > 28 ? 36 : titleChars > 18 ? 42 : 48
    ctx.fillStyle = spec.ink
    ctx.font = `800 ${tSize}px ${sansFont}`
    const tLines = wrapPosterLines(ctx, post.title, 624, 3)
    const tGap = Math.round(tSize * 1.28)
    tLines.forEach((line, idx) => {
      ctx.fillText(line, 64, 214 + idx * tGap)
    })

    // Excerpt callout box (theme-adapted: flush bar in swiss, inset rounded rail in minimal/paper)
    const exTop = Math.max(338, 206 + tLines.length * tGap + 18)
    const posterExcerpt = post.locked
      ? UTILITY_UI_I18N[language].lockedExcerpt(post.passwordHint)
      : post.excerpt
    if (posterExcerpt && exTop <= 390) {
      drawCalloutBox(ctx, 64, exTop, 620, 92, spec)
      ctx.fillStyle = spec.inkSoft
      ctx.font = `500 19px ${sansFont}`
      const exLines = wrapPosterLines(ctx, posterExcerpt, 574, 2)
      exLines.forEach((line, idx) => {
        ctx.fillText(line, isSwiss ? 86 : 90, exTop + 32 + idx * 30)
      })
    }

    // Bottom author lockup
    const footY = 516
    ctx.strokeStyle = isSwiss ? spec.frameStroke : spec.line
    ctx.lineWidth = spec.dividerWidth
    ctx.beginPath()
    ctx.moveTo(64, footY)
    ctx.lineTo(684, footY)
    ctx.stroke()

    if (post.author) {
      const avR = Math.min(spec.avatarRadius, 10)
      const avInR = Math.max(0, avR - 3)
      fillRoundedRect(ctx, 64, footY + 18, 42, 42, avR, spec.surfaceMuted)
      drawBauhausSquare(ctx, post.author.id, 66, footY + 20, 38, spec.bauhaus, avInR)
      strokeRoundedRect(ctx, 64, footY + 18, 42, 42, avR, spec.lineStrong, isSwiss ? 1.8 : 1.3)

      ctx.fillStyle = spec.ink
      ctx.font = `800 17px ${sansFont}`
      ctx.fillText(post.author.displayName, 118, footY + 32)
      ctx.fillStyle = spec.muted
      ctx.font = `700 13px ${POSTER_MONO_FONT}`
      ctx.fillText(`@${post.author.username}`, 118, footY + 52)
    }

    ctx.fillStyle = spec.ink
    ctx.font = `700 14px ${POSTER_MONO_FONT}`
    const shortUrl = postUrl.replace(/^https?:\/\//, '')
    const urlStr = shortUrl.length > 36 ? `${shortUrl.slice(0, 35)}…` : shortUrl
    const urlW = ctx.measureText(urlStr).width
    ctx.fillText(urlStr, 684 - urlW, footY + 40)

    // Right Column Dossier Card (x = 724..1136, y = 58..564)
    const rx = 724
    const ry = 58
    const rw = 412
    const rh = 506
    const cardR = spec.cardRadius
    const innerR = spec.innerRadius
    const barR = isSwiss ? 0 : 4

    drawElevatedCardBase(ctx, rx, ry, rw, rh, spec, spec.surface)

    // Clip all interior layers concentrically inside the right card frame
    ctx.save()
    traceRoundedRect(ctx, rx + 0.75, ry + 0.75, rw - 1.5, rh - 1.5, Math.max(0, cardR - 0.75))
    ctx.clip()

    // Top header strip inside right card
    ctx.fillStyle = spec.headerStripBg
    ctx.fillRect(rx, ry, rw, 42)
    fillRoundedRect(ctx, rx + 16, ry + 16, 10, 10, isSwiss ? 0 : 5, spec.accent)
    ctx.fillStyle = spec.headerStripInk
    ctx.font = `700 13px ${POSTER_MONO_FONT}`
    ctx.fillText(`${post.lang.toUpperCase()} · ${post.readingMinutes} ${ap.minUnit}`, rx + 36, ry + 22)

    ctx.strokeStyle = spec.headerStripLine
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(rx, ry + 42)
    ctx.lineTo(rx + rw, ry + 42)
    ctx.stroke()

    // Upper visual chamber (cover image if available, else themed editorial composition)
    const mediaY = ry + 42
    const mediaH = 294
    const coverImg = post.coverUrl ? await loadImageSafe(post.coverUrl) : null
    if (coverImg) {
      drawCoverImage(ctx, coverImg, rx, mediaY, rw, mediaH)
    } else {
      ctx.fillStyle = spec.surfaceMuted
      ctx.fillRect(rx, mediaY, rw, mediaH)

      const illX = rx + 26
      const illY = mediaY + 26
      const illW = rw - 52
      const illH = mediaH - 52
      fillRoundedRect(ctx, illX, illY, illW, illH, innerR, spec.surface)
      strokeRoundedRect(ctx, illX, illY, illW, illH, innerR, spec.line, 1.4)

      // Left feature column inside illustration
      const leftBlockFill = isSwiss ? spec.invertBg : spec.accentSoft
      const leftNumInk = isSwiss ? spec.invertInk : spec.ink
      const leftSubInk = isSwiss ? spec.invertMuted : spec.muted
      fillRoundedRect(ctx, illX, illY, 130, illH, [innerR, 0, 0, innerR], leftBlockFill)
      if (!isSwiss) {
        ctx.strokeStyle = spec.accentBorder
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(illX + 130, illY)
        ctx.lineTo(illX + 130, illY + illH)
        ctx.stroke()
      }
      fillRoundedRect(ctx, illX + 24, illY + 26, 40, 40, isSwiss ? 0 : 8, spec.accent)
      ctx.fillStyle = leftNumInk
      ctx.font = `900 34px ${POSTER_MONO_FONT}`
      ctx.fillText('01', illX + 24, illY + 106)
      ctx.fillStyle = leftSubInk
      ctx.font = `700 12px ${POSTER_MONO_FONT}, ${sansFont}`
      ctx.fillText(ap.defaultCategory.slice(0, 10).toUpperCase(), illX + 24, illY + 138)

      // Simulated editorial lines on right half
      fillRoundedRect(ctx, illX + 154, illY + 30, 170, 15, barR, spec.ink)
      fillRoundedRect(ctx, illX + 154, illY + 56, 128, 15, barR, spec.ink)
      fillRoundedRect(ctx, illX + 154, illY + 92, 174, 8, barR, spec.muted)
      fillRoundedRect(ctx, illX + 154, illY + 110, 156, 8, barR, spec.muted)
      fillRoundedRect(ctx, illX + 154, illY + 128, 132, 8, barR, spec.faint)
      fillRoundedRect(ctx, illX + 154, illY + 164, 78, 24, isSwiss ? 0 : 6, spec.accent)
    }

    // Divider before QR chamber
    const qrTop = mediaY + mediaH
    ctx.strokeStyle = isSwiss ? spec.lineStrong : spec.line
    ctx.lineWidth = isSwiss ? 2 : 1
    ctx.beginPath()
    ctx.moveTo(rx, qrTop)
    ctx.lineTo(rx + rw, qrTop)
    ctx.stroke()

    // QR chamber (height = 170)
    ctx.fillStyle = spec.footerBg
    ctx.fillRect(rx, qrTop + 1, rw, rh - 42 - mediaH - 1)

    if (qrDataUrl) {
      const qrImg = await loadImageSafe(qrDataUrl)
      if (qrImg) {
        drawQrCodeCard(ctx, rx + 24, qrTop + 26, 116, spec, qrImg)
      }
    }

    const qtx = rx + 160
    ctx.fillStyle = spec.ink
    ctx.font = `800 16px ${POSTER_MONO_FONT}, ${sansFont}`
    ctx.fillText(ap.scanTitle, qtx, qrTop + 56)

    ctx.fillStyle = spec.muted
    ctx.font = `500 15px ${sansFont}`
    const scanSubLines = wrapPosterLines(ctx, ap.scanSub, rw - 178, 2)
    scanSubLines.forEach((line, idx) => {
      ctx.fillText(line, qtx, qrTop + 86 + idx * 21)
    })

    ctx.fillStyle = spec.isDark ? spec.accentBright : spec.accent
    ctx.font = `700 13px ${POSTER_MONO_FONT}, ${sansFont}`
    ctx.fillText(`${wordText} // ${post.wordCount} ${ap.wordsUnit}`, qtx, qrTop + 126)

    ctx.restore()

    // Re-stroke crisp card outline on top of clipped content
    strokeRoundedRect(ctx, rx, ry, rw, rh, cardR, spec.lineStrong, spec.cardBorderWidth)
  }

  try {
    return canvas.toDataURL('image/png')
  } catch {
    if (post.coverUrl && !quoteText) {
      return renderArticleSharePoster({
        ...opts,
        post: { ...post, coverUrl: null },
      })
    }
    return post.coverUrl || '/og/post.png'
  }
}
