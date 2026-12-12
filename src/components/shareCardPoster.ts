import { getBrandDisplayName, type Language } from '../utils/languages'
import {
  SHARE_CARD_I18N,
  type ShareCardVariant,
} from '../utils/i18n-identity'
import { getThemeUiCopy } from '../utils/i18n-theme'
import type { ResolvedTheme, ThemeSkin } from '../hooks/useTheme'
import {
  POSTER_MONO_FONT,
  drawBadgeChip,
  drawCoverImage,
  drawElevatedCardBase,
  drawPosterBackdropAndFrame,
  drawShanseBrandMark,
  fillRoundedRect,
  getPosterSansFont,
  getPosterThemeSpec,
  loadImageSafe,
  strokeRoundedRect,
  traceRoundedRect,
  wrapPosterLines,
  type PosterThemeSpec,
} from '../utils/posterTheme'

const STATIC_OG_RE = /^\/og(?:-image|\/[a-z0-9-]+)\.png(?:[?#].*)?$/i

export function isStaticOgCover(url?: string | null): boolean {
  if (!url) return true
  return STATIC_OG_RE.test(url.trim())
}

export function inferShareCardVariant(
  coverUrl?: string | null,
  shareUrl?: string,
  explicit?: ShareCardVariant,
): ShareCardVariant {
  if (explicit) return explicit
  const cover = (coverUrl || '').trim().toLowerCase()
  if (cover.includes('/og/circles.png')) return 'circles'
  if (cover.includes('/og/archive.png')) return 'archive'
  if (cover.includes('/og/links.png')) return 'links'
  if (cover.includes('/og/guestbook.png')) return 'guestbook'
  if (cover.includes('/og/domains.png')) return 'domains'
  if (cover.includes('/og/observatory.png')) return 'observatory'
  if (cover.includes('/og/about.png')) return 'about'
  if (cover.includes('/og/profile.png')) return 'profile'
  if (cover.includes('/og/post.png')) return 'post'

  if (shareUrl) {
    try {
      const path = new URL(shareUrl, 'https://Shanse').pathname.toLowerCase()
      if (path.startsWith('/forum') || path.startsWith('/f/') || path.startsWith('/t/') || path.startsWith('/circles') || path.startsWith('/c/')) return 'circles'
      if (path.startsWith('/series/')) return 'series'
      if (path.startsWith('/archive') || path.startsWith('/categories/') || path.startsWith('/tags/')) return 'archive'
      if (path.startsWith('/links')) return 'links'
      if (path.startsWith('/guestbook')) return 'guestbook'
      if (path.startsWith('/domains')) return 'domains'
      if (path.startsWith('/observatory')) return 'observatory'
      if (path.startsWith('/about')) return 'about'
      if (path.startsWith('/authors/') || path.startsWith('/u/') || path.startsWith('/users/')) return 'profile'
      if (path.startsWith('/posts/')) return 'post'
    } catch {
      /* fall through to home */
    }
  }
  return 'home'
}

/** Clean trailing " · 山色" / " · SHANSE" suffix when a distinct page title precedes it */
function cleanCardTitle(raw: string, brand: string, fallback: string): string {
  const trimmed = raw.replace(/\s+/g, ' ').trim()
  if (!trimmed) return fallback
  const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const stripped = trimmed
    .replace(new RegExp(`\\s*[·—–|-]\\s*${escaped}$`, 'i'), '')
    .replace(/\s*[·—–|-]\s*(?:山色|SHANSE|www\.ss)$/i, '')
    .trim()
  return stripped || trimmed
}

/** Right-side themed schematic artworks (420×420 coordinate space translated to ox, oy) */
function drawVariantArtwork(
  ctx: CanvasRenderingContext2D,
  variant: ShareCardVariant,
  ox: number,
  oy: number,
  spec: PosterThemeSpec,
) {
  const isSwiss = spec.skin === 'swiss'
  const rOuter = spec.cardRadius
  const rTile = isSwiss ? 0 : spec.skin === 'minimal' ? 11 : 7
  const rInner = isSwiss ? 0 : spec.skin === 'minimal' ? 7 : 5
  const rBar = isSwiss ? 0 : 4
  const accent2 = spec.skin === 'paper' ? spec.accent2 : spec.accent
  const bw = isSwiss ? 2 : 1.5

  ctx.save()
  ctx.translate(ox, oy)

  switch (variant) {
    case 'home': {
      // 00 // Publication Modular Bento Grid
      drawElevatedCardBase(ctx, 10, 10, 400, 400, spec, spec.surface)
      ctx.strokeStyle = spec.line
      ctx.lineWidth = isSwiss ? 1.5 : 1
      ctx.beginPath()
      ctx.moveTo(10, 144)
      ctx.lineTo(410, 144)
      ctx.moveTo(10, 278)
      ctx.lineTo(410, 278)
      ctx.moveTo(210, 10)
      ctx.lineTo(210, 144)
      ctx.moveTo(210, 278)
      ctx.lineTo(210, 410)
      ctx.stroke()

      // Top-left mini article card
      fillRoundedRect(ctx, 30, 32, 158, 90, rTile, spec.surfaceMuted)
      strokeRoundedRect(ctx, 30, 32, 158, 90, rTile, spec.lineStrong, bw)
      fillRoundedRect(ctx, 46, 48, 40, 10, rBar, spec.accent)
      fillRoundedRect(ctx, 46, 68, 122, 9, rBar, spec.ink)
      fillRoundedRect(ctx, 46, 86, 92, 7, rBar, spec.muted)

      // Top-right observatory radar ring
      fillRoundedRect(ctx, 232, 32, 158, 90, rTile, spec.surfaceMuted)
      strokeRoundedRect(ctx, 232, 32, 158, 90, rTile, spec.line, 1.5)
      ctx.strokeStyle = spec.ink
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(311, 77, 27, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = spec.accent
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(311, 77, 14, 0, Math.PI * 2)
      ctx.stroke()
      fillRoundedRect(ctx, 306, 72, 10, 10, isSwiss ? 0 : 5, spec.accent)

      // Middle featured spread (inverted or clean highlight band)
      const spreadFill = isSwiss ? spec.invertBg : spec.accentSoft
      const spreadInk = isSwiss ? spec.invertInk : spec.ink
      const spreadSub = isSwiss ? spec.invertMuted : spec.muted
      fillRoundedRect(ctx, 30, 166, 360, 90, rTile, spreadFill)
      if (!isSwiss) {
        strokeRoundedRect(ctx, 30, 166, 360, 90, rTile, spec.accentBorder, 1.5)
      }
      fillRoundedRect(ctx, 50, 186, 12, 50, rBar, spec.accent)
      fillRoundedRect(ctx, 78, 188, 212, 16, rBar, spreadInk)
      fillRoundedRect(ctx, 78, 214, 266, 8, rBar, spreadSub)
      fillRoundedRect(ctx, 78, 228, 186, 8, rBar, spreadSub)

      // Bottom-left catalog tile
      fillRoundedRect(ctx, 30, 300, 158, 88, rTile, spec.surfaceMuted)
      strokeRoundedRect(ctx, 30, 300, 158, 88, rTile, spec.line, 1.5)
      fillRoundedRect(ctx, 46, 318, 120, 10, rBar, spec.ink)
      fillRoundedRect(ctx, 46, 338, 92, 7, rBar, spec.muted)
      fillRoundedRect(ctx, 46, 356, 50, 12, rBar, spec.surfaceDeep)

      // Bottom-right accent tile
      fillRoundedRect(ctx, 232, 300, 158, 88, rTile, spec.accent)
      fillRoundedRect(ctx, 250, 320, 46, 46, rInner, spec.accentInk)
      fillRoundedRect(ctx, 308, 324, 62, 10, rBar, spec.accentInk)
      fillRoundedRect(ctx, 308, 344, 44, 10, rBar, spec.accentInk)
      break
    }

    case 'circles': {
      // 09 // Community Circles + Threaded Floor Card
      drawElevatedCardBase(ctx, 10, 10, 400, 400, spec, spec.surfaceMuted)

      // Top-left circle card
      fillRoundedRect(ctx, 34, 34, 162, 162, rTile, spec.surface)
      strokeRoundedRect(ctx, 34, 34, 162, 162, rTile, spec.lineStrong, bw)
      fillRoundedRect(ctx, 52, 52, 40, 40, rInner, spec.accent)
      fillRoundedRect(ctx, 52, 108, 118, 12, rBar, spec.ink)
      fillRoundedRect(ctx, 52, 132, 88, 8, rBar, spec.muted)
      fillRoundedRect(ctx, 52, 152, 62, 8, rBar, spec.faint)

      // Top-right circle card (accented contrast)
      const c2Fill = isSwiss ? spec.invertBg : spec.surface
      const c2Ink = isSwiss ? spec.invertInk : spec.ink
      const c2Muted = isSwiss ? spec.invertMuted : spec.muted
      fillRoundedRect(ctx, 224, 34, 162, 162, rTile, c2Fill)
      strokeRoundedRect(ctx, 224, 34, 162, 162, rTile, isSwiss ? spec.invertBg : spec.accentBorder, bw)
      fillRoundedRect(ctx, 242, 52, 40, 40, rInner, isSwiss ? spec.invertInk : spec.accentSoft)
      if (!isSwiss) {
        strokeRoundedRect(ctx, 242, 52, 40, 40, rInner, spec.accentBorder, 1.2)
      }
      fillRoundedRect(ctx, 294, 62, 18, 18, isSwiss ? 0 : 9, accent2)
      fillRoundedRect(ctx, 242, 108, 118, 12, rBar, c2Ink)
      fillRoundedRect(ctx, 242, 132, 92, 8, rBar, c2Muted)
      fillRoundedRect(ctx, 242, 152, 68, 8, rBar, c2Muted)

      // Bottom structured thread card
      fillRoundedRect(ctx, 34, 224, 352, 162, rTile, spec.surface)
      strokeRoundedRect(ctx, 34, 224, 352, 162, rTile, spec.lineStrong, bw)
      if (isSwiss) {
        ctx.fillStyle = spec.accent
        ctx.fillRect(34, 224, 10, 162)
      } else {
        fillRoundedRect(ctx, 46, 240, 5, 130, 3, spec.accent)
      }
      fillRoundedRect(ctx, 64, 248, 72, 18, rBar, spec.accent)
      fillRoundedRect(ctx, 148, 250, 198, 14, rBar, spec.ink)
      fillRoundedRect(ctx, 64, 286, 286, 10, rBar, spec.muted)
      fillRoundedRect(ctx, 64, 308, 242, 10, rBar, spec.faint)
      fillRoundedRect(ctx, 64, 340, 92, 20, rInner, spec.surfaceMuted)
      strokeRoundedRect(ctx, 64, 340, 92, 20, rInner, spec.line, 1)
      fillRoundedRect(ctx, 168, 340, 92, 20, rInner, spec.accentSoft)
      strokeRoundedRect(ctx, 168, 340, 92, 20, rInner, spec.accentBorder, 1)
      break
    }

    case 'archive':
    case 'series': {
      // 02 / 10 // Chronological Ledger & Series Path
      drawElevatedCardBase(ctx, 14, 14, 392, 392, spec, spec.surface)
      ctx.strokeStyle = spec.lineStrong
      ctx.lineWidth = isSwiss ? 2 : 1.5
      ctx.beginPath()
      ctx.moveTo(108, 14)
      ctx.lineTo(108, 406)
      ctx.stroke()

      ctx.textBaseline = 'middle'
      ctx.font = `800 22px ${POSTER_MONO_FONT}`
      ctx.fillStyle = spec.accent
      ctx.fillText('2026', 34, 78)
      fillRoundedRect(ctx, 100, 70, 16, 16, isSwiss ? 0 : 8, spec.accent)

      fillRoundedRect(ctx, 136, 58, 240, 40, rInner, spec.accentSoft)
      strokeRoundedRect(ctx, 136, 58, 240, 40, rInner, spec.accentBorder, 1.4)
      fillRoundedRect(ctx, 152, 73, 154, 10, rBar, spec.ink)

      fillRoundedRect(ctx, 102, 128, 12, 12, isSwiss ? 0 : 6, spec.ink)
      fillRoundedRect(ctx, 136, 114, 240, 40, rInner, spec.surfaceMuted)
      strokeRoundedRect(ctx, 136, 114, 240, 40, rInner, spec.line, 1.2)
      fillRoundedRect(ctx, 152, 129, 184, 10, rBar, spec.inkSoft)

      fillRoundedRect(ctx, 102, 182, 12, 12, isSwiss ? 0 : 6, spec.muted)
      fillRoundedRect(ctx, 136, 168, 240, 40, rInner, spec.surfaceMuted)
      strokeRoundedRect(ctx, 136, 168, 240, 40, rInner, spec.line, 1.2)
      fillRoundedRect(ctx, 152, 183, 138, 10, rBar, spec.muted)

      // Mid separator
      ctx.strokeStyle = spec.line
      ctx.lineWidth = isSwiss ? 2 : 1
      ctx.beginPath()
      ctx.moveTo(14, 232)
      ctx.lineTo(406, 232)
      ctx.stroke()

      ctx.fillStyle = spec.ink
      ctx.fillText('2025', 34, 290)
      fillRoundedRect(ctx, 100, 282, 16, 16, isSwiss ? 0 : 8, spec.ink)

      const row4Fill = isSwiss ? spec.invertBg : spec.surfaceDeep
      const row4Bar = isSwiss ? spec.invertInk : spec.ink
      fillRoundedRect(ctx, 136, 270, 240, 40, rInner, row4Fill)
      fillRoundedRect(ctx, 152, 285, 168, 10, rBar, row4Bar)

      fillRoundedRect(ctx, 102, 340, 12, 12, isSwiss ? 0 : 6, accent2)
      fillRoundedRect(ctx, 136, 326, 240, 40, rInner, spec.surfaceMuted)
      strokeRoundedRect(ctx, 136, 326, 240, 40, rInner, spec.lineStrong, 1.2)
      fillRoundedRect(ctx, 152, 341, 130, 10, rBar, spec.inkSoft)
      break
    }

    case 'links': {
      // 03 // Digital Neighbor Mesh Graph
      ctx.strokeStyle = spec.accent
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(104, 104)
      ctx.lineTo(316, 104)
      ctx.stroke()

      ctx.strokeStyle = spec.lineStrong
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.moveTo(104, 104)
      ctx.lineTo(104, 316)
      ctx.moveTo(316, 104)
      ctx.lineTo(316, 316)
      ctx.moveTo(104, 316)
      ctx.lineTo(316, 316)
      ctx.stroke()

      ctx.save()
      ctx.setLineDash([6, 6])
      ctx.strokeStyle = spec.line
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(104, 104)
      ctx.lineTo(316, 316)
      ctx.stroke()
      ctx.strokeStyle = spec.accent
      ctx.beginPath()
      ctx.moveTo(316, 104)
      ctx.lineTo(104, 316)
      ctx.stroke()
      ctx.restore()

      const drawNode = (nx: number, ny: number, fill: string, border: string, avFill: string, bar1: string, bar2: string) => {
        fillRoundedRect(ctx, nx, ny, 128, 128, rTile, fill)
        strokeRoundedRect(ctx, nx, ny, 128, 128, rTile, border, bw)
        fillRoundedRect(ctx, nx + 16, ny + 16, 32, 32, rInner, avFill)
        fillRoundedRect(ctx, nx + 16, ny + 64, 90, 12, rBar, bar1)
        fillRoundedRect(ctx, nx + 16, ny + 86, 64, 8, rBar, bar2)
      }

      drawNode(40, 40, isSwiss ? spec.invertBg : spec.surface, isSwiss ? spec.invertBg : spec.accentBorder, spec.accent, isSwiss ? spec.invertInk : spec.ink, isSwiss ? spec.invertMuted : spec.muted)
      drawNode(252, 40, spec.surface, spec.lineStrong, spec.surfaceDeep, spec.ink, spec.muted)
      drawNode(40, 252, spec.surfaceMuted, spec.lineStrong, spec.surfaceDeep, spec.ink, spec.muted)
      drawNode(252, 252, spec.accent, spec.accent, spec.accentInk, spec.accentInk, spec.accentInk)

      // Center exchange hub
      fillRoundedRect(ctx, 192, 192, 36, 36, isSwiss ? 0 : 10, spec.bg)
      strokeRoundedRect(ctx, 192, 192, 36, 36, isSwiss ? 0 : 10, spec.accent, 2.5)
      fillRoundedRect(ctx, 205, 205, 10, 10, isSwiss ? 0 : 5, accent2)
      break
    }

    case 'guestbook': {
      // 04 // Layered Visitor Dialogue Trace Cards
      drawElevatedCardBase(ctx, 24, 30, 290, 160, spec, spec.surface)
      fillRoundedRect(ctx, 48, 52, 34, 34, rInner, spec.accent)
      fillRoundedRect(ctx, 96, 56, 114, 12, rBar, spec.ink)
      fillRoundedRect(ctx, 96, 76, 74, 8, rBar, spec.muted)
      fillRoundedRect(ctx, 48, 108, 236, 10, rBar, spec.inkSoft)
      fillRoundedRect(ctx, 48, 128, 208, 10, rBar, spec.inkSoft)
      fillRoundedRect(ctx, 48, 148, 142, 10, rBar, spec.muted)

      // Second reply card (inverted in Swiss, elevated accent-tinted in Minimal/Paper)
      const card2Fill = isSwiss ? spec.invertBg : spec.surfaceMuted
      const card2Ink = isSwiss ? spec.invertInk : spec.ink
      const card2Muted = isSwiss ? spec.invertMuted : spec.muted
      drawElevatedCardBase(ctx, 104, 218, 292, 168, spec, card2Fill)
      if (isSwiss) {
        ctx.fillStyle = spec.accent
        ctx.fillRect(104, 218, 292, 8)
      } else {
        strokeRoundedRect(ctx, 104, 218, 292, 168, rOuter, spec.accentBorder, 1.5)
        fillRoundedRect(ctx, 124, 232, 42, 4, 2, spec.accent)
      }
      fillRoundedRect(ctx, 128, 250, 34, 34, rInner, isSwiss ? spec.invertInk : spec.accentSoft)
      fillRoundedRect(ctx, 176, 254, 124, 12, rBar, card2Ink)
      fillRoundedRect(ctx, 176, 274, 84, 8, rBar, card2Muted)
      fillRoundedRect(ctx, 128, 308, 236, 10, rBar, card2Ink)
      fillRoundedRect(ctx, 128, 328, 198, 10, rBar, card2Muted)
      fillRoundedRect(ctx, 128, 348, 96, 10, rBar, accent2)
      break
    }

    case 'domains': {
      // 05 // Geometric Domain Artifact Chamber
      drawElevatedCardBase(ctx, 14, 14, 392, 392, spec, spec.surface)
      strokeRoundedRect(ctx, 56, 56, 308, 308, rTile, spec.lineStrong, 1.8)

      // Center diamond
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(210, 76)
      ctx.lineTo(344, 210)
      ctx.lineTo(210, 344)
      ctx.lineTo(76, 210)
      ctx.closePath()
      ctx.fillStyle = spec.accentSoft
      ctx.fill()
      ctx.strokeStyle = spec.accent
      ctx.lineWidth = 2.5
      ctx.stroke()
      ctx.restore()

      // Dashed orbit ring
      ctx.save()
      ctx.setLineDash([5, 5])
      ctx.strokeStyle = spec.inkSoft
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(210, 210, 86, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      // Nested sigil emblem
      fillRoundedRect(ctx, 180, 180, 60, 60, rInner, spec.ink)
      fillRoundedRect(ctx, 192, 192, 36, 36, Math.max(0, rInner - 3), spec.bg)
      fillRoundedRect(ctx, 204, 204, 12, 12, isSwiss ? 0 : 6, accent2)

      ctx.font = `700 14px ${POSTER_MONO_FONT}`
      ctx.textBaseline = 'middle'
      ctx.fillStyle = spec.muted
      ctx.fillText('01 // SHANSE.DEV', 74, 86)
      ctx.fillStyle = spec.accent
      ctx.fillText('09 ARTIFACTS', 238, 336)
      break
    }

    case 'observatory': {
      // 06 // Meridional Globe & Visitor Arcs
      drawElevatedCardBase(ctx, 14, 14, 392, 392, spec, spec.surface)

      const cx = 210
      const cy = 210
      const R = 152

      ctx.strokeStyle = spec.ink
      ctx.lineWidth = 2.2
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.stroke()

      ctx.strokeStyle = spec.line
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.arc(cx, cy, 110, 0, Math.PI * 2)
      ctx.stroke()

      ctx.strokeStyle = spec.lineStrong
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.ellipse(cx, cy, 72, R, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.ellipse(cx, cy, R, 56, 0, 0, Math.PI * 2)
      ctx.stroke()

      ctx.strokeStyle = spec.line
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(cx, cy - R - 14)
      ctx.lineTo(cx, cy + R + 14)
      ctx.moveTo(cx - R - 14, cy)
      ctx.lineTo(cx + R + 14, cy)
      ctx.stroke()

      // Curved telemetry arcs
      ctx.strokeStyle = spec.accent
      ctx.lineWidth = 2.8
      ctx.beginPath()
      ctx.moveTo(118, 152)
      ctx.quadraticCurveTo(210, 90, 302, 174)
      ctx.stroke()

      ctx.save()
      ctx.setLineDash([5, 4])
      ctx.strokeStyle = accent2
      ctx.lineWidth = 2.2
      ctx.beginPath()
      ctx.moveTo(136, 266)
      ctx.quadraticCurveTo(216, 198, 302, 174)
      ctx.stroke()
      ctx.restore()

      // Nodes + pulse halo
      ctx.strokeStyle = spec.accent
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(302, 174, 22, 0, Math.PI * 2)
      ctx.stroke()
      fillRoundedRect(ctx, 294, 166, 16, 16, isSwiss ? 0 : 8, spec.accent)
      fillRoundedRect(ctx, 112, 146, 12, 12, isSwiss ? 0 : 6, spec.ink)
      fillRoundedRect(ctx, 130, 260, 12, 12, isSwiss ? 0 : 6, spec.ink)
      break
    }

    case 'about': {
      // 07 // Architectural / Editorial Site Dossier Folio
      drawElevatedCardBase(ctx, 14, 14, 392, 392, spec, spec.surface)
      ctx.save()
      traceRoundedRect(ctx, 14, 14, 392, 392, rOuter)
      ctx.clip()

      // Left dossier rail
      ctx.fillStyle = spec.surfaceMuted
      ctx.fillRect(14, 14, 152, 392)
      ctx.strokeStyle = spec.lineStrong
      ctx.lineWidth = isSwiss ? 2 : 1.2
      ctx.beginPath()
      ctx.moveTo(166, 14)
      ctx.lineTo(166, 406)
      ctx.stroke()

      // Brand square inside left rail
      fillRoundedRect(ctx, 40, 46, 58, 58, rInner, spec.ink)
      fillRoundedRect(ctx, 50, 82, 12, 12, isSwiss ? 0 : 3, spec.accent)
      fillRoundedRect(ctx, 40, 128, 96, 12, rBar, spec.ink)
      fillRoundedRect(ctx, 40, 150, 70, 8, rBar, spec.muted)

      ctx.strokeStyle = spec.line
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(40, 184)
      ctx.lineTo(142, 184)
      ctx.moveTo(40, 236)
      ctx.lineTo(142, 236)
      ctx.stroke()

      fillRoundedRect(ctx, 40, 205, 10, 10, isSwiss ? 0 : 5, accent2)
      fillRoundedRect(ctx, 58, 206, 66, 8, rBar, spec.ink)
      fillRoundedRect(ctx, 40, 256, 98, 8, rBar, spec.inkSoft)
      fillRoundedRect(ctx, 40, 278, 80, 8, rBar, spec.muted)
      fillRoundedRect(ctx, 40, 336, 102, 32, rInner, spec.accent)

      // Right prose & callout column
      fillRoundedRect(ctx, 196, 48, 174, 20, rBar, spec.ink)
      fillRoundedRect(ctx, 196, 86, 180, 10, rBar, spec.inkSoft)
      fillRoundedRect(ctx, 196, 106, 162, 10, rBar, spec.inkSoft)
      fillRoundedRect(ctx, 196, 126, 134, 10, rBar, spec.muted)

      fillRoundedRect(ctx, 196, 166, 180, 92, rInner, spec.surfaceMuted)
      strokeRoundedRect(ctx, 196, 166, 180, 92, rInner, spec.lineStrong, 1.2)
      if (isSwiss) {
        ctx.fillStyle = spec.accent
        ctx.fillRect(196, 166, 6, 92)
      } else {
        fillRoundedRect(ctx, 208, 180, 4, 64, 2, spec.accent)
      }
      fillRoundedRect(ctx, 222, 188, 128, 10, rBar, spec.ink)
      fillRoundedRect(ctx, 222, 210, 110, 8, rBar, spec.muted)
      fillRoundedRect(ctx, 222, 228, 88, 8, rBar, spec.muted)

      fillRoundedRect(ctx, 196, 286, 164, 10, rBar, spec.inkSoft)
      fillRoundedRect(ctx, 196, 306, 146, 10, rBar, spec.inkSoft)
      fillRoundedRect(ctx, 196, 326, 118, 10, rBar, spec.muted)
      ctx.restore()
      break
    }

    case 'profile': {
      // 08 // Identity Pass Schematic
      drawElevatedCardBase(ctx, 18, 24, 384, 372, spec, spec.surface)
      ctx.save()
      traceRoundedRect(ctx, 18, 24, 384, 372, rOuter)
      ctx.clip()

      ctx.fillStyle = spec.headerStripBg
      ctx.fillRect(18, 24, 384, 42)
      fillRoundedRect(ctx, 36, 40, 10, 10, isSwiss ? 0 : 5, spec.accent)
      fillRoundedRect(ctx, 56, 41, 138, 8, rBar, spec.headerStripInk)

      fillRoundedRect(ctx, 40, 88, 76, 76, rInner, spec.surfaceMuted)
      strokeRoundedRect(ctx, 40, 88, 76, 76, rInner, spec.lineStrong, bw)
      fillRoundedRect(ctx, 48, 96, 28, 60, isSwiss ? 0 : 4, spec.ink)
      fillRoundedRect(ctx, 80, 96, 28, 28, isSwiss ? 0 : 4, spec.accent)

      fillRoundedRect(ctx, 134, 92, 68, 18, rBar, spec.accent)
      fillRoundedRect(ctx, 134, 120, 190, 22, rBar, spec.ink)
      fillRoundedRect(ctx, 134, 152, 118, 10, rBar, spec.muted)

      ctx.strokeStyle = spec.line
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(18, 190)
      ctx.lineTo(402, 190)
      ctx.moveTo(210, 190)
      ctx.lineTo(210, 294)
      ctx.moveTo(18, 294)
      ctx.lineTo(402, 294)
      ctx.stroke()

      fillRoundedRect(ctx, 42, 210, 72, 8, rBar, spec.muted)
      fillRoundedRect(ctx, 42, 230, 56, 36, rInner, spec.accent)
      fillRoundedRect(ctx, 232, 210, 72, 8, rBar, spec.muted)
      fillRoundedRect(ctx, 232, 230, 98, 36, rInner, spec.ink)

      ctx.fillStyle = spec.footerBg
      ctx.fillRect(18, 295, 384, 101)
      fillRoundedRect(ctx, 42, 314, 58, 58, rInner, spec.qrLight)
      strokeRoundedRect(ctx, 42, 314, 58, 58, rInner, spec.qrBorder, 1.4)
      fillRoundedRect(ctx, 50, 322, 14, 14, isSwiss ? 0 : 2, spec.qrDark)
      fillRoundedRect(ctx, 76, 322, 14, 14, isSwiss ? 0 : 2, spec.qrDark)
      fillRoundedRect(ctx, 50, 348, 14, 14, isSwiss ? 0 : 2, spec.qrDark)
      fillRoundedRect(ctx, 72, 344, 18, 18, isSwiss ? 0 : 3, spec.accent)
      fillRoundedRect(ctx, 118, 324, 146, 12, rBar, spec.ink)
      fillRoundedRect(ctx, 118, 346, 200, 8, rBar, spec.muted)
      ctx.restore()
      break
    }

    case 'post':
    default: {
      // 01 // Editorial Monograph Sheet
      drawElevatedCardBase(ctx, 18, 18, 384, 384, spec, spec.surface)
      ctx.save()
      traceRoundedRect(ctx, 18, 18, 384, 384, rOuter)
      ctx.clip()

      if (isSwiss) {
        ctx.fillStyle = spec.accent
        ctx.fillRect(18, 18, 12, 384)
      } else {
        ctx.fillStyle = spec.headerStripBg
        ctx.fillRect(18, 18, 384, 34)
        fillRoundedRect(ctx, 36, 30, 10, 10, 5, spec.accent)
        fillRoundedRect(ctx, 54, 32, 96, 6, 3, spec.muted)
      }

      fillRoundedRect(ctx, 54, 68, 86, 18, rBar, spec.accent)
      fillRoundedRect(ctx, 54, 104, 304, 22, rBar, spec.ink)
      fillRoundedRect(ctx, 54, 136, 232, 22, rBar, spec.ink)

      ctx.strokeStyle = spec.line
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(54, 180)
      ctx.lineTo(366, 180)
      ctx.stroke()

      fillRoundedRect(ctx, 54, 202, 210, 10, rBar, spec.inkSoft)
      fillRoundedRect(ctx, 54, 222, 230, 10, rBar, spec.inkSoft)
      fillRoundedRect(ctx, 54, 242, 184, 10, rBar, spec.muted)

      // Code block preview
      fillRoundedRect(ctx, 54, 272, 230, 96, rInner, spec.isDark ? spec.surfaceDeep : spec.invertBg)
      fillRoundedRect(ctx, 72, 292, 52, 8, rBar, spec.accent)
      fillRoundedRect(ctx, 72, 312, 174, 8, rBar, spec.isDark ? spec.ink : spec.invertInk)
      fillRoundedRect(ctx, 72, 330, 136, 8, rBar, spec.isDark ? spec.muted : spec.invertMuted)
      fillRoundedRect(ctx, 72, 348, 110, 8, rBar, accent2)

      // Right mini TOC rail
      ctx.strokeStyle = spec.lineStrong
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(306, 200)
      ctx.lineTo(306, 366)
      ctx.stroke()
      fillRoundedRect(ctx, 304, 200, 4, 42, isSwiss ? 0 : 2, spec.accent)
      fillRoundedRect(ctx, 318, 204, 48, 8, rBar, spec.ink)
      fillRoundedRect(ctx, 318, 224, 38, 6, rBar, spec.muted)
      fillRoundedRect(ctx, 318, 242, 42, 6, rBar, spec.muted)
      fillRoundedRect(ctx, 318, 260, 34, 6, rBar, spec.faint)
      ctx.restore()
      break
    }
  }

  ctx.restore()
}

export interface SiteSharePosterOptions {
  variant: ShareCardVariant
  title?: string
  description?: string
  url: string
  siteTitle?: string
  language: Language
  skin?: ThemeSkin
  theme?: ResolvedTheme
  photoImg?: HTMLImageElement | null
}

/**
 * Synchronous 1200×630 themed share card renderer (zero flicker on open & instant theme switching).
 * Adapts layout framing, corners, shadows, colors, and per-route artwork across all 3 skins × 2 modes.
 */
export function renderSiteSharePosterSync(opts: SiteSharePosterOptions): string {
  if (typeof document === 'undefined') return '/og-image.png'

  const W = 1200
  const H = 630
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return '/og-image.png'

  const spec = getPosterThemeSpec(opts.skin, opts.theme)
  const sansFont = getPosterSansFont(opts.language)
  const dict = SHARE_CARD_I18N[opts.language] ?? SHARE_CARD_I18N.en
  const vCopy = dict[opts.variant] ?? dict.home
  const themeCopy = getThemeUiCopy(opts.language)
  const displayBrand = getBrandDisplayName(opts.siteTitle, opts.language)

  // 1. Backdrop + themed outer frame
  drawPosterBackdropAndFrame(ctx, W, H, spec)

  // 2. Top-left header: BrandMark + Brand Name + Route Index Eyebrow
  const bx = 64
  const by = 60
  const markSize = 52
  const markScale = markSize / 36
  drawShanseBrandMark(ctx, bx - 5 * markScale, by - 2, markSize, spec)

  const wordX = bx + 26 * markScale + 14
  const isCjkBrand = /[\u3040-\u30ff\u3400-\u9fff]/.test(displayBrand)
  const brandWord = isCjkBrand ? displayBrand : displayBrand.toUpperCase()
  ctx.textBaseline = 'middle'
  ctx.fillStyle = spec.ink
  ctx.font = isCjkBrand ? `700 26px ${sansFont}` : `800 22px ${POSTER_MONO_FONT}`
  ctx.fillText(brandWord, wordX, by + 25)

  // Route index eyebrow right-aligned inside left column (x <= 684)
  ctx.font = `700 14px ${POSTER_MONO_FONT}`
  const indexW = ctx.measureText(vCopy.index).width
  const indexX = Math.max(wordX + ctx.measureText(brandWord).width + 36, 684 - indexW)
  const dotSize = 9
  fillRoundedRect(
    ctx,
    indexX - dotSize - 10,
    by + 25 - dotSize / 2,
    dotSize,
    dotSize,
    spec.skin === 'swiss' ? 0 : 4.5,
    spec.accent,
  )
  ctx.fillStyle = spec.muted
  ctx.fillText(vCopy.index, indexX, by + 25)

  // 3. Center left column: Category Badge + Headline + Subtitle
  const badgeY = 176
  drawBadgeChip(
    ctx,
    bx,
    badgeY,
    32,
    vCopy.badge,
    spec,
    `800 14px ${POSTER_MONO_FONT}`,
    'solid-accent',
  )

  const heroTitle =
    opts.variant === 'home'
      ? vCopy.defaultTitle
      : cleanCardTitle(opts.title || '', displayBrand, vCopy.defaultTitle)
  const titleChars = Array.from(heroTitle).length
  const titleSize = titleChars > 28 ? 36 : titleChars > 18 ? 42 : 48
  ctx.fillStyle = spec.ink
  ctx.font = `800 ${titleSize}px ${sansFont}`
  const titleLines = wrapPosterLines(ctx, heroTitle, 616, 2)
  const titleGap = Math.round(titleSize * 1.24)
  const titleStartY = 250
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, bx, titleStartY + idx * titleGap)
  })

  const subText = (opts.description || '').trim() || vCopy.defaultSub
  const subTop = titleStartY + titleLines.length * titleGap + 16
  ctx.fillStyle = spec.inkSoft
  ctx.font = `500 21px ${sansFont}`
  const subLines = wrapPosterLines(ctx, subText, 608, 3)
  subLines.forEach((line, idx) => {
    ctx.fillText(line, bx, subTop + idx * 33)
  })

  // 4. Bottom left footer hairline + URL + Active Theme Edition
  const footY = 524
  ctx.strokeStyle = spec.skin === 'swiss' ? spec.frameStroke : spec.line
  ctx.lineWidth = spec.dividerWidth
  ctx.beginPath()
  ctx.moveTo(bx, footY)
  ctx.lineTo(684, footY)
  ctx.stroke()

  const cleanUrl = opts.url.replace(/\/+$/, '') || 'https://Shanse'
  const shortUrl = cleanUrl.length > 38 ? `${cleanUrl.slice(0, 37)}…` : cleanUrl
  ctx.fillStyle = spec.ink
  ctx.font = `700 15px ${POSTER_MONO_FONT}`
  ctx.fillText(shortUrl, bx, footY + 30)

  const skinLabel = `${brandWord} · ${themeCopy.skins[spec.skin].name}`
  ctx.fillStyle = spec.muted
  ctx.font = `700 13px ${POSTER_MONO_FONT}, ${sansFont}`
  const skinLabelW = ctx.measureText(skinLabel).width
  ctx.fillText(skinLabel, 684 - skinLabelW, footY + 30)

  // 5. Right visual chamber (either framed series photo or bespoke per-route themed artwork)
  const rightX = 720
  const rightY = 105
  if (opts.photoImg) {
    drawElevatedCardBase(ctx, rightX + 10, rightY + 10, 400, 400, spec, spec.surface)
    ctx.save()
    traceRoundedRect(ctx, rightX + 10, rightY + 10, 400, 400, spec.cardRadius)
    ctx.clip()
    // Top themed header bar inside photo card
    ctx.fillStyle = spec.headerStripBg
    ctx.fillRect(rightX + 10, rightY + 10, 400, 44)
    fillRoundedRect(
      ctx,
      rightX + 26,
      rightY + 27,
      10,
      10,
      spec.skin === 'swiss' ? 0 : 5,
      spec.accent,
    )
    ctx.fillStyle = spec.headerStripInk
    ctx.font = `700 13px ${POSTER_MONO_FONT}`
    ctx.fillText(vCopy.index, rightX + 46, rightY + 33)
    drawCoverImage(ctx, opts.photoImg, rightX + 10, rightY + 54, 400, 356)
    ctx.restore()
  } else {
    drawVariantArtwork(ctx, opts.variant, rightX, rightY, spec)
  }

  try {
    return canvas.toDataURL('image/png')
  } catch {
    if (opts.photoImg) {
      return renderSiteSharePosterSync({ ...opts, photoImg: null })
    }
    return '/og-image.png'
  }
}

export async function renderSiteSharePosterWithOptionalPhoto(
  opts: Omit<SiteSharePosterOptions, 'photoImg'> & { photoUrl?: string | null },
): Promise<string> {
  const img = opts.photoUrl ? await loadImageSafe(opts.photoUrl) : null
  return renderSiteSharePosterSync({ ...opts, photoImg: img })
}
