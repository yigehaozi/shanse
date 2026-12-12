import { useEffect, useState } from 'react'
import {
  normalizeThemeSkin,
  useResolvedTheme,
  useThemeSkin,
  type ResolvedTheme,
  type ThemeSkin,
} from '../hooks/useTheme'

export interface PosterAppearance {
  skin: ThemeSkin
  theme: ResolvedTheme
}

export interface PosterThemeSpec {
  skin: ThemeSkin
  theme: ResolvedTheme
  isDark: boolean
  /** Canvas outer backdrop (equals bg on swiss, tinted margin on minimal/paper) */
  canvasBg: string
  /** Main card/page surface */
  bg: string
  /** Elevated card surface (e.g. right dossier panel) */
  surface: string
  /** Subtle secondary container fill (excerpt/bio/cell) */
  surfaceMuted: string
  /** Slightly deeper fill for schematic accents */
  surfaceDeep: string
  /** Footer / QR chamber fill */
  footerBg: string
  ink: string
  inkSoft: string
  muted: string
  faint: string
  line: string
  lineStrong: string
  frameStroke: string
  accent: string
  accentBright: string
  accent2: string
  accentInk: string
  accentSoft: string
  accentBorder: string
  invertBg: string
  invertInk: string
  invertMuted: string
  /** Header strip inside right-side dossier card */
  headerStripBg: string
  headerStripInk: string
  headerStripLine: string
  /** QR code module & pad colors */
  qrDark: string
  qrLight: string
  qrBorder: string
  /** Background pattern / ambient glow */
  showGrid: boolean
  gridColor: string
  glowColor: string
  /** Concentric radii */
  outerInset: number
  outerRadius: number
  cardRadius: number
  innerRadius: number
  badgeRadius: number
  avatarRadius: number
  avatarInnerRadius: number
  /** Strokes & shadows */
  frameWidth: number
  cardBorderWidth: number
  dividerWidth: number
  shadowMode: 'hard' | 'soft'
  hardShadowOffset: number
  hardShadowColor: string
  softShadowColor: string
  softShadowBlur: number
  softShadowOffsetY: number
  /** Geometric Bauhaus fallback avatar palette */
  bauhaus: string[]
}

export function getDomPosterAppearance(): PosterAppearance {
  if (typeof document === 'undefined') {
    return { skin: 'swiss', theme: 'light' }
  }
  const skin = normalizeThemeSkin(document.documentElement.dataset.skin, 'swiss')
  const rawTheme = document.documentElement.dataset.theme
  const theme: ResolvedTheme = rawTheme === 'dark' ? 'dark' : 'light'
  return { skin, theme }
}

/**
 * Live hook combining useTheme store + DOM MutationObserver on <html>['data-skin', 'data-theme'].
 * Ensures Canvas share cards update immediately on both UI switches and direct attribute changes.
 */
export function usePosterAppearance(): PosterAppearance {
  const storeSkin = useThemeSkin()
  const storeTheme = useResolvedTheme()
  const [domSnap, setDomSnap] = useState<PosterAppearance>(() => getDomPosterAppearance())

  useEffect(() => {
    setDomSnap(prev =>
      prev.skin === storeSkin && prev.theme === storeTheme
        ? prev
        : { skin: storeSkin, theme: storeTheme },
    )
  }, [storeSkin, storeTheme])

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
    const sync = () => {
      const next = getDomPosterAppearance()
      setDomSnap(prev =>
        prev.skin === next.skin && prev.theme === next.theme ? prev : next,
      )
    }
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-skin', 'data-theme'],
    })
    return () => observer.disconnect()
  }, [])

  return domSnap
}

export function getPosterThemeSpec(
  skinOverride?: ThemeSkin,
  themeOverride?: ResolvedTheme,
): PosterThemeSpec {
  const dom = getDomPosterAppearance()
  const skin = skinOverride ?? dom.skin
  const theme = themeOverride ?? dom.theme
  const isDark = theme === 'dark'

  if (skin === 'minimal') {
    if (isDark) {
      return {
        skin,
        theme,
        isDark: true,
        canvasBg: '#0B0E14',
        bg: '#131720',
        surface: '#1A1F2B',
        surfaceMuted: '#1E2433',
        surfaceDeep: '#262E40',
        footerBg: '#161B26',
        ink: '#F1F3F7',
        inkSoft: '#C8CEDB',
        muted: '#8E96A8',
        faint: '#626B7E',
        line: '#283040',
        lineStrong: '#3A4458',
        frameStroke: '#2B3345',
        accent: '#748FFC',
        accentBright: '#91A7FF',
        accent2: '#91A7FF',
        accentInk: '#0F1115',
        accentSoft: 'rgba(116, 143, 252, 0.16)',
        accentBorder: 'rgba(116, 143, 252, 0.36)',
        invertBg: '#E7EBF3',
        invertInk: '#0F1115',
        invertMuted: '#545D70',
        headerStripBg: '#202738',
        headerStripInk: '#DCE2EF',
        headerStripLine: '#2E374B',
        qrDark: '#141821',
        qrLight: '#FFFFFF',
        qrBorder: '#353F54',
        showGrid: false,
        gridColor: 'transparent',
        glowColor: 'rgba(116, 143, 252, 0.10)',
        outerInset: 22,
        outerRadius: 20,
        cardRadius: 14,
        innerRadius: 10,
        badgeRadius: 8,
        avatarRadius: 14,
        avatarInnerRadius: 10,
        frameWidth: 1.5,
        cardBorderWidth: 1.5,
        dividerWidth: 1,
        shadowMode: 'soft',
        hardShadowOffset: 0,
        hardShadowColor: 'transparent',
        softShadowColor: 'rgba(0, 0, 0, 0.42)',
        softShadowBlur: 28,
        softShadowOffsetY: 10,
        bauhaus: ['#E7EBF3', '#64748B', '#232938', '#748FFC', '#475569'],
      }
    }
    return {
      skin,
      theme,
      isDark: false,
      canvasBg: '#EFF2F8',
      bg: '#FFFFFF',
      surface: '#F9FAFD',
      surfaceMuted: '#F2F5FA',
      surfaceDeep: '#E7ECF5',
      footerBg: '#F4F6FB',
      ink: '#18181B',
      inkSoft: '#363944',
      muted: '#646874',
      faint: '#9298A6',
      line: '#E2E6EF',
      lineStrong: '#CBD2DF',
      frameStroke: '#D8DFEC',
      accent: '#3B5BDB',
      accentBright: '#4C6EF5',
      accent2: '#5C7CFA',
      accentInk: '#FFFFFF',
      accentSoft: '#EDF2FF',
      accentBorder: 'rgba(59, 91, 219, 0.28)',
      invertBg: '#1E2433',
      invertInk: '#F8F9FB',
      invertMuted: '#98A2B8',
      headerStripBg: '#EEF2FC',
      headerStripInk: '#253152',
      headerStripLine: '#DAE2F5',
      qrDark: '#181C26',
      qrLight: '#FFFFFF',
      qrBorder: '#D5DCE8',
      showGrid: false,
      gridColor: 'transparent',
      glowColor: 'rgba(59, 91, 219, 0.065)',
      outerInset: 22,
      outerRadius: 20,
      cardRadius: 14,
      innerRadius: 10,
      badgeRadius: 8,
      avatarRadius: 14,
      avatarInnerRadius: 10,
      frameWidth: 1.5,
      cardBorderWidth: 1.5,
      dividerWidth: 1,
      shadowMode: 'soft',
      hardShadowOffset: 0,
      hardShadowColor: 'transparent',
      softShadowColor: 'rgba(15, 23, 42, 0.085)',
      softShadowBlur: 26,
      softShadowOffsetY: 8,
      bauhaus: ['#1E2433', '#64748B', '#E8ECF4', '#3B5BDB', '#475569'],
    }
  }

  if (skin === 'paper') {
    if (isDark) {
      return {
        skin,
        theme,
        isDark: true,
        canvasBg: '#120F0C',
        bg: '#1C1814',
        surface: '#231E19',
        surfaceMuted: '#2A241E',
        surfaceDeep: '#332C24',
        footerBg: '#191511',
        ink: '#EDE5D8',
        inkSoft: '#C8BEB0',
        muted: '#9E9384',
        faint: '#74695C',
        line: '#362F27',
        lineStrong: '#4C4237',
        frameStroke: '#42392F',
        accent: '#58B392',
        accentBright: '#71C8A8',
        accent2: '#D67D5E',
        accentInk: '#121C18',
        accentSoft: 'rgba(88, 179, 146, 0.16)',
        accentBorder: 'rgba(88, 179, 146, 0.36)',
        invertBg: '#E7DFD1',
        invertInk: '#171411',
        invertMuted: '#6D6458',
        headerStripBg: '#232B26',
        headerStripInk: '#E3DDD2',
        headerStripLine: '#38413A',
        qrDark: '#1C1814',
        qrLight: '#FBF8F1',
        qrBorder: '#4C4237',
        showGrid: false,
        gridColor: 'transparent',
        glowColor: 'rgba(88, 179, 146, 0.075)',
        outerInset: 22,
        outerRadius: 12,
        cardRadius: 10,
        innerRadius: 7,
        badgeRadius: 5,
        avatarRadius: 9,
        avatarInnerRadius: 6,
        frameWidth: 1.5,
        cardBorderWidth: 1.5,
        dividerWidth: 1,
        shadowMode: 'soft',
        hardShadowOffset: 0,
        hardShadowColor: 'transparent',
        softShadowColor: 'rgba(0, 0, 0, 0.44)',
        softShadowBlur: 24,
        softShadowOffsetY: 8,
        bauhaus: ['#E7DFD1', '#8E8272', '#2E2820', '#58B392', '#D67D5E'],
      }
    }
    return {
      skin,
      theme,
      isDark: false,
      canvasBg: '#ECE3D3',
      bg: '#FBF8F1',
      surface: '#F7F2E7',
      surfaceMuted: '#EFE8DA',
      surfaceDeep: '#E4DAC7',
      footerBg: '#F3ECE0',
      ink: '#26211B',
      inkSoft: '#433B31',
      muted: '#6D6458',
      faint: '#968C7D',
      line: '#DDD3C1',
      lineStrong: '#C5B8A3',
      frameStroke: '#CFC3AE',
      accent: '#2B6A56',
      accentBright: '#368068',
      accent2: '#B45A3C',
      accentInk: '#FBF8F1',
      accentSoft: '#E6F0EC',
      accentBorder: 'rgba(43, 106, 86, 0.30)',
      invertBg: '#2C261F',
      invertInk: '#F6F1E7',
      invertMuted: '#A89D8D',
      headerStripBg: '#E8EFEA',
      headerStripInk: '#1F3A30',
      headerStripLine: '#C9D9CF',
      qrDark: '#26211B',
      qrLight: '#FFFFFF',
      qrBorder: '#C5B8A3',
      showGrid: false,
      gridColor: 'transparent',
      glowColor: 'rgba(43, 106, 86, 0.05)',
      outerInset: 22,
      outerRadius: 12,
      cardRadius: 10,
      innerRadius: 7,
      badgeRadius: 5,
      avatarRadius: 9,
      avatarInnerRadius: 6,
      frameWidth: 1.5,
      cardBorderWidth: 1.5,
      dividerWidth: 1,
      shadowMode: 'soft',
      hardShadowOffset: 0,
      hardShadowColor: 'transparent',
      softShadowColor: 'rgba(38, 30, 20, 0.11)',
      softShadowBlur: 22,
      softShadowOffsetY: 6,
      bauhaus: ['#2C261F', '#7A6F61', '#EFE8DB', '#2B6A56', '#B45A3C'],
    }
  }

  // Swiss Industrial (classic 0px sharp grid, vermilion #FF4D00)
  if (isDark) {
    return {
      skin: 'swiss',
      theme: 'dark',
      isDark: true,
      canvasBg: '#101010',
      bg: '#101010',
      surface: '#161614',
      surfaceMuted: '#1C1C19',
      surfaceDeep: '#252522',
      footerBg: '#141412',
      ink: '#FCFCFA',
      inkSoft: '#D8D8D0',
      muted: '#9A9A92',
      faint: '#686860',
      line: '#2B2B27',
      lineStrong: '#464640',
      frameStroke: '#383833',
      accent: '#FF4D00',
      accentBright: '#FF6A2B',
      accent2: '#FF6A2B',
      accentInk: '#101010',
      accentSoft: 'rgba(255, 77, 0, 0.16)',
      accentBorder: 'rgba(255, 77, 0, 0.65)',
      invertBg: '#FCFCFA',
      invertInk: '#101010',
      invertMuted: '#5F5F59',
      headerStripBg: '#22221E',
      headerStripInk: '#FCFCFA',
      headerStripLine: '#3D3D37',
      qrDark: '#101010',
      qrLight: '#FFFFFF',
      qrBorder: '#464640',
      showGrid: true,
      gridColor: 'rgba(252, 252, 250, 0.055)',
      glowColor: 'transparent',
      outerInset: 22,
      outerRadius: 0,
      cardRadius: 0,
      innerRadius: 0,
      badgeRadius: 0,
      avatarRadius: 0,
      avatarInnerRadius: 0,
      frameWidth: 2,
      cardBorderWidth: 2,
      dividerWidth: 2,
      shadowMode: 'hard',
      hardShadowOffset: 8,
      hardShadowColor: '#000000',
      softShadowColor: 'transparent',
      softShadowBlur: 0,
      softShadowOffsetY: 0,
      bauhaus: ['#FCFCFA', '#7A7A72', '#262622', '#FF4D00', '#3A3A35'],
    }
  }

  return {
    skin: 'swiss',
    theme: 'light',
    isDark: false,
    canvasBg: '#FCFCFA',
    bg: '#FCFCFA',
    surface: '#FFFFFF',
    surfaceMuted: '#F3F3ED',
    surfaceDeep: '#E8E8E0',
    footerBg: '#F6F6F1',
    ink: '#101010',
    inkSoft: '#3A3A35',
    muted: '#5F5F59',
    faint: '#8C8C84',
    line: '#D6D6CE',
    lineStrong: '#101010',
    frameStroke: '#101010',
    accent: '#FF4D00',
    accentBright: '#FF621F',
    accent2: '#FF4D00',
    accentInk: '#101010',
    accentSoft: '#FFF1EB',
    accentBorder: '#FF4D00',
    invertBg: '#101010',
    invertInk: '#FCFCFA',
    invertMuted: '#9A9A92',
    headerStripBg: '#101010',
    headerStripInk: '#FCFCFA',
    headerStripLine: '#101010',
    qrDark: '#101010',
    qrLight: '#FFFFFF',
    qrBorder: '#101010',
    showGrid: true,
    gridColor: 'rgba(16, 16, 16, 0.055)',
    glowColor: 'transparent',
    outerInset: 22,
    outerRadius: 0,
    cardRadius: 0,
    innerRadius: 0,
    badgeRadius: 0,
    avatarRadius: 0,
    avatarInnerRadius: 0,
    frameWidth: 2.5,
    cardBorderWidth: 2.5,
    dividerWidth: 2,
    shadowMode: 'hard',
    hardShadowOffset: 8,
    hardShadowColor: '#101010',
    softShadowColor: 'transparent',
    softShadowBlur: 0,
    softShadowOffsetY: 0,
    bauhaus: ['#101010', '#71716A', '#F0F0EA', '#FF4D00', '#33332E'],
  }
}

/* ── Shared Canvas Drawing Primitives ── */

export type CornerRadii = number | [number, number, number, number]

export function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: CornerRadii,
) {
  const maxR = Math.max(0, Math.min(w, h) / 2)
  const [tl, tr, br, bl] = Array.isArray(radii)
    ? radii.map(v => Math.max(0, Math.min(v, maxR)))
    : [Math.max(0, Math.min(radii, maxR)), Math.max(0, Math.min(radii, maxR)), Math.max(0, Math.min(radii, maxR)), Math.max(0, Math.min(radii, maxR))]

  ctx.beginPath()
  if (tl === 0 && tr === 0 && br === 0 && bl === 0) {
    ctx.rect(x, y, w, h)
    return
  }
  ctx.moveTo(x + tl, y)
  ctx.lineTo(x + w - tr, y)
  if (tr > 0) ctx.quadraticCurveTo(x + w, y, x + w, y + tr)
  ctx.lineTo(x + w, y + h - br)
  if (br > 0) ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h)
  ctx.lineTo(x + bl, y + h)
  if (bl > 0) ctx.quadraticCurveTo(x, y + h, x, y + h - bl)
  ctx.lineTo(x, y + tl)
  if (tl > 0) ctx.quadraticCurveTo(x, y, x + tl, y)
  ctx.closePath()
}

export function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: CornerRadii,
  fill: string,
) {
  ctx.save()
  traceRoundedRect(ctx, x, y, w, h, radii)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.restore()
}

export function strokeRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: CornerRadii,
  stroke: string,
  lineWidth: number,
) {
  ctx.save()
  traceRoundedRect(ctx, x, y, w, h, radii)
  ctx.strokeStyle = stroke
  ctx.lineWidth = lineWidth
  ctx.stroke()
  ctx.restore()
}

export function drawPosterBackdropAndFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  spec: PosterThemeSpec,
) {
  // Base canvas fill
  ctx.fillStyle = spec.canvasBg
  ctx.fillRect(0, 0, W, H)

  if (spec.skin === 'swiss') {
    // 60px architectural drafting grid
    if (spec.showGrid) {
      ctx.save()
      ctx.strokeStyle = spec.gridColor
      ctx.lineWidth = 1
      for (let x = 0; x <= W; x += 60) {
        ctx.beginPath()
        ctx.moveTo(x + 0.5, 0)
        ctx.lineTo(x + 0.5, H)
        ctx.stroke()
      }
      for (let y = 0; y <= H; y += 60) {
        ctx.beginPath()
        ctx.moveTo(0, y + 0.5)
        ctx.lineTo(W, y + 0.5)
        ctx.stroke()
      }
      ctx.restore()
    }
    const ins = spec.outerInset
    strokeRoundedRect(ctx, ins, ins, W - ins * 2, H - ins * 2, 0, spec.frameStroke, spec.frameWidth)
    // Top-left vermilion industrial index bar
    ctx.fillStyle = spec.accent
    ctx.fillRect(ins, ins, 196, 6)
    return
  }

  // Minimal / Paper subtle ambient wash
  if (spec.glowColor !== 'transparent') {
    ctx.save()
    const grad = ctx.createRadialGradient(W * 0.84, H * 0.16, 20, W * 0.84, H * 0.16, 560)
    grad.addColorStop(0, spec.glowColor)
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }

  const ins = spec.outerInset
  const fw = W - ins * 2
  const fh = H - ins * 2

  // Master floating folio/studio sheet
  ctx.save()
  ctx.shadowColor = spec.softShadowColor
  ctx.shadowBlur = spec.softShadowBlur
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = spec.softShadowOffsetY
  traceRoundedRect(ctx, ins, ins, fw, fh, spec.outerRadius)
  ctx.fillStyle = spec.bg
  ctx.fill()
  ctx.restore()

  strokeRoundedRect(ctx, ins, ins, fw, fh, spec.outerRadius, spec.frameStroke, spec.frameWidth)

  if (spec.skin === 'paper') {
    // Editorial Bookplate double hairline frame inside page margins
    const innerIns = ins + 10
    const innerR = Math.max(4, spec.outerRadius - 5)
    strokeRoundedRect(
      ctx,
      innerIns,
      innerIns,
      W - innerIns * 2,
      H - innerIns * 2,
      innerR,
      spec.line,
      1,
    )
    // Top-left subtle bookplate bookmark ticks (pine + terracotta seal)
    fillRoundedRect(ctx, 64, ins + 1, 56, 4, [0, 0, 2, 2], spec.accent)
    fillRoundedRect(ctx, 126, ins + 1, 14, 4, [0, 0, 2, 2], spec.accent2)
  } else {
    // Minimal Modern subtle studio indicator pill inside top-left edge
    fillRoundedRect(ctx, 64, ins + 14, 44, 4, 2, spec.accent)
  }
}

/**
 * Draws an elevated themed container (e.g. right-side dossier/artwork card)
 * with Swiss hard offset shadow or Minimal/Paper diffused shadow.
 */
export function drawElevatedCardBase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  spec: PosterThemeSpec,
  fillOverride?: string,
) {
  const r = spec.cardRadius
  if (spec.shadowMode === 'hard') {
    ctx.fillStyle = spec.hardShadowColor
    ctx.fillRect(x + spec.hardShadowOffset, y + spec.hardShadowOffset, w, h)
    fillRoundedRect(ctx, x, y, w, h, 0, fillOverride ?? spec.surface)
    strokeRoundedRect(ctx, x, y, w, h, 0, spec.lineStrong, spec.cardBorderWidth)
    return
  }

  ctx.save()
  ctx.shadowColor = spec.softShadowColor
  ctx.shadowBlur = Math.round(spec.softShadowBlur * 0.78)
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = Math.round(spec.softShadowOffsetY * 0.75)
  traceRoundedRect(ctx, x, y, w, h, r)
  ctx.fillStyle = fillOverride ?? spec.surface
  ctx.fill()
  ctx.restore()

  strokeRoundedRect(ctx, x, y, w, h, r, spec.lineStrong, spec.cardBorderWidth)
}

/**
 * Draws an excerpt/bio callout box respecting AGENTS.md concentric rules:
 * - Swiss: 0px sharp box + flush 5px vermilion left bar
 * - Minimal/Paper: rounded box + 1px border + inset rounded vertical accent rail (zero miter clip)
 */
export function drawCalloutBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  spec: PosterThemeSpec,
) {
  fillRoundedRect(ctx, x, y, w, h, spec.innerRadius, spec.surfaceMuted)
  strokeRoundedRect(ctx, x, y, w, h, spec.innerRadius, spec.line, spec.skin === 'swiss' ? 1.5 : 1)
  if (spec.skin === 'swiss') {
    ctx.fillStyle = spec.accent
    ctx.fillRect(x, y, 5, h)
  } else {
    fillRoundedRect(ctx, x + 12, y + 14, 4, h - 28, 2, spec.accent)
  }
}

export function drawBadgeChip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  label: string,
  spec: PosterThemeSpec,
  font: string,
  variant: 'solid-accent' | 'soft-accent' | 'invert' = 'solid-accent',
): number {
  ctx.save()
  ctx.font = font
  const padX = spec.skin === 'swiss' ? 12 : 14
  const w = Math.ceil(ctx.measureText(label).width) + padX * 2
  const r = spec.badgeRadius

  if (variant === 'solid-accent') {
    if (spec.skin === 'swiss') {
      fillRoundedRect(ctx, x, y, w, h, 0, spec.accent)
      ctx.fillStyle = spec.accentInk
    } else {
      fillRoundedRect(ctx, x, y, w, h, r, spec.accentSoft)
      strokeRoundedRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r, spec.accentBorder, 1.2)
      ctx.fillStyle = spec.isDark ? spec.accentBright : spec.accent
    }
  } else if (variant === 'soft-accent') {
    fillRoundedRect(ctx, x, y, w, h, r, spec.accentSoft)
    strokeRoundedRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r, spec.accentBorder, 1.2)
    ctx.fillStyle = spec.isDark ? spec.accentBright : spec.accent
  } else {
    if (spec.skin === 'swiss') {
      fillRoundedRect(ctx, x, y, w, h, 0, spec.invertBg)
      ctx.fillStyle = spec.invertInk
    } else {
      fillRoundedRect(ctx, x, y, w, h, r, spec.surfaceMuted)
      strokeRoundedRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r, spec.lineStrong, 1.2)
      ctx.fillStyle = spec.ink
    }
  }

  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + padX, y + h / 2 + 0.5)
  ctx.restore()
  return w
}

export function drawShanseBrandMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  spec: PosterThemeSpec,
) {
  const s = size / 36
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)

  ctx.fillStyle = spec.ink
  ctx.beginPath()
  ctx.moveTo(5, 17.5)
  ctx.lineTo(15, 7.5)
  ctx.lineTo(24.5, 7.5)
  ctx.lineTo(14.5, 17.5)
  ctx.closePath()
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(11.5, 28.5)
  ctx.lineTo(21.5, 18.5)
  ctx.lineTo(31, 18.5)
  ctx.lineTo(21, 28.5)
  ctx.closePath()
  ctx.fill()

  ctx.save()
  ctx.globalAlpha = 0.34
  ctx.fillStyle = spec.ink
  ctx.beginPath()
  ctx.moveTo(5, 28.5)
  ctx.lineTo(11.5, 22)
  ctx.lineTo(11.5, 28.5)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  ctx.fillStyle = spec.accent
  ctx.fillRect(25.5, 7.5, 5.5, 5.5)

  ctx.restore()
}

function hashSeed(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) {
    h = ((h << 5) - h + name.charCodeAt(i)) | 0
  }
  return Math.abs(h)
}

function digitAt(num: number, ntn: number): number {
  return Math.floor((num / Math.pow(10, ntn)) % 10)
}

function unit(num: number, range: number, idx?: number): number {
  const val = num % range
  return idx && digitAt(num, idx) % 2 === 0 ? -val : val
}

export function drawBauhausSquare(
  ctx: CanvasRenderingContext2D,
  seed: string,
  x: number,
  y: number,
  size: number,
  palette: string[],
  radius = 0,
) {
  const num = hashSeed(seed || 'Shanse')
  const props = Array.from({ length: 4 }, (_, i) => ({
    color: palette[(num + i) % palette.length],
    tx: unit(num * (i + 1), 80 / 2 - (i + 17), 1),
    ty: unit(num * (i + 1), 80 / 2 - (i + 17), 2),
    rot: unit(num * (i + 1), 360),
    isSq: digitAt(num, 2) % 2 === 0,
  }))

  ctx.save()
  traceRoundedRect(ctx, x, y, size, size, radius)
  ctx.clip()

  const scale = size / 80
  ctx.translate(x, y)
  ctx.scale(scale, scale)

  ctx.fillStyle = props[0].color
  ctx.fillRect(0, 0, 80, 80)

  ctx.save()
  ctx.translate(40 + props[1].tx, 40 + props[1].ty)
  ctx.rotate((props[1].rot * Math.PI) / 180)
  ctx.fillStyle = props[1].color
  const h1 = props[1].isSq ? 80 : 10
  ctx.fillRect(-40, -h1 / 2, 80, h1)
  ctx.restore()

  ctx.save()
  ctx.translate(props[2].tx, props[2].ty)
  ctx.fillStyle = props[2].color
  ctx.beginPath()
  ctx.arc(40, 40, 20, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  ctx.save()
  ctx.translate(40 + props[3].tx, 40 + props[3].ty)
  ctx.rotate((props[3].rot * Math.PI) / 180)
  ctx.strokeStyle = props[3].color
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(-40, 0)
  ctx.lineTo(40, 0)
  ctx.stroke()
  ctx.restore()

  ctx.restore()
}

export function drawQrCodeCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  spec: PosterThemeSpec,
  qrImg: HTMLImageElement | null,
) {
  const r = spec.innerRadius
  fillRoundedRect(ctx, x, y, size, size, r, spec.qrLight)
  strokeRoundedRect(ctx, x, y, size, size, r, spec.qrBorder, spec.skin === 'swiss' ? 1.8 : 1.2)
  if (qrImg) {
    const pad = 6
    ctx.save()
    traceRoundedRect(ctx, x + pad, y + pad, size - pad * 2, size - pad * 2, Math.max(0, r - 3))
    ctx.clip()
    ctx.drawImage(qrImg, x + pad, y + pad, size - pad * 2, size - pad * 2)
    ctx.restore()
  }
}

export function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const ir = img.width / Math.max(1, img.height)
  const tr = w / h
  let sx = 0
  let sy = 0
  let sw = img.width
  let sh = img.height
  if (ir > tr) {
    sw = img.height * tr
    sx = (img.width - sw) / 2
  } else {
    sh = img.width / tr
    sy = (img.height - sh) / 2
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

export function wrapPosterLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return []
  const chars = Array.from(clean)
  const lines: string[] = []
  let cur = ''
  for (let i = 0; i < chars.length; i++) {
    const next = cur + chars[i]
    if (ctx.measureText(next).width > maxWidth && cur.length > 0) {
      // Avoid breaking inside an ASCII word when a space exists reasonably close
      const lastSpace = cur.lastIndexOf(' ')
      if (lastSpace > Math.floor(cur.length * 0.45) && /[A-Za-z0-9]/.test(chars[i])) {
        const head = cur.slice(0, lastSpace).trimEnd()
        const tail = cur.slice(lastSpace + 1) + chars[i]
        lines.push(head)
        if (lines.length >= maxLines) {
          lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(1, lines[maxLines - 1].length - 1))}…`
          return lines
        }
        cur = tail
      } else {
        lines.push(cur)
        if (lines.length >= maxLines) {
          const last = lines[maxLines - 1]
          lines[maxLines - 1] = `${last.slice(0, Math.max(1, last.length - 1))}…`
          return lines
        }
        cur = chars[i] === ' ' ? '' : chars[i]
      }
    } else {
      cur = next
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur.trim())
  return lines
}

export const POSTER_SANS_FONT =
  '"HarmonyOS Sans", "HarmonyOS Sans SC", "Helvetica Neue", "PingFang SC", "Microsoft YaHei", -apple-system, sans-serif'
export const POSTER_SYSTEM_SANS_FONT =
  '"Helvetica Neue", -apple-system, BlinkMacSystemFont, "PingFang TC", "Hiragino Sans", "Apple SD Gothic Neo", "Microsoft JhengHei", "Yu Gothic UI", "Malgun Gothic", sans-serif'
export const POSTER_MONO_FONT =
  '"SF Mono", "JetBrains Mono", ui-monospace, Menlo, Monaco, monospace'

export function getPosterSansFont(language?: string): string {
  return language === 'zh' || language === 'en' || !language
    ? POSTER_SANS_FONT
    : POSTER_SYSTEM_SANS_FONT
}

export async function waitForPosterFonts(timeoutMs = 500): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>(resolve => {
        window.setTimeout(resolve, timeoutMs)
      }),
    ])
  } catch {
    /* proceed with available fonts */
  }
}
