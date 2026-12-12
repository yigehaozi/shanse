/**
 * Lazy-loaded Mermaid diagram renderer synced with Shanse 6-appearance tokens
 * (`swiss` / `minimal` / `paper` × `light` / `dark`).
 * Dynamically imports `mermaid` ONLY when a page actually contains a Mermaid diagram.
 */

interface MountedMermaidEntry {
  block: HTMLElement
  canvas: HTMLElement
  source: string
}

const mountedEntries = new Set<MountedMermaidEntry>()
let observerStarted = false
let renderSeq = 0
let mermaidModPromise: Promise<typeof import('mermaid')> | null = null

function loadMermaid() {
  if (!mermaidModPromise) {
    mermaidModPromise = import('mermaid')
  }
  return mermaidModPromise
}

function readToken(style: CSSStyleDeclaration, name: string, fallback: string): string {
  const val = style.getPropertyValue(name).trim()
  return val || fallback
}

function buildMermaidThemeVars() {
  const root = document.documentElement
  const cs = getComputedStyle(root)
  const isDark = root.dataset.theme === 'dark'
  const bg = readToken(cs, '--bg', isDark ? '#101010' : '#FCFCFA')
  const surface = readToken(cs, '--surface-solid', readToken(cs, '--surface', isDark ? '#161614' : '#FFFFFF'))
  const elev = readToken(cs, '--bg-elevated', isDark ? '#1E1E1B' : '#F2F2EC')
  const ink = readToken(cs, '--ink', isDark ? '#FCFCFA' : '#101010')
  const muted = readToken(cs, '--muted', isDark ? '#9A9A92' : '#62625C')
  const line = readToken(cs, '--line-strong', isDark ? '#52524C' : '#101010')
  const accent = readToken(cs, '--accent', '#FF4D00')
  const accentSoft = readToken(cs, '--accent-soft', isDark ? 'rgba(255,77,0,0.16)' : 'rgba(255,77,0,0.08)')
  const fontSans = readToken(cs, '--font-sans', 'sans-serif')

  return {
    darkMode: isDark,
    background: bg,
    fontFamily: fontSans,
    fontSize: '13px',
    primaryColor: surface,
    primaryTextColor: ink,
    primaryBorderColor: line,
    secondaryColor: elev,
    secondaryTextColor: ink,
    secondaryBorderColor: accent,
    tertiaryColor: accentSoft,
    tertiaryTextColor: ink,
    tertiaryBorderColor: line,
    lineColor: line,
    textColor: ink,
    mainBkg: surface,
    nodeBorder: line,
    clusterBkg: elev,
    clusterBorder: line,
    titleColor: ink,
    edgeLabelBackground: bg,
    actorBkg: surface,
    actorBorder: line,
    actorTextColor: ink,
    actorLineColor: muted,
    signalColor: ink,
    signalTextColor: ink,
    labelBoxBkgColor: elev,
    labelBoxBorderColor: line,
    labelTextColor: ink,
    noteBkgColor: accentSoft,
    noteBorderColor: accent,
    noteTextColor: ink,
    activationBkgColor: accentSoft,
    activationBorderColor: accent,
  }
}

async function renderEntry(entry: MountedMermaidEntry) {
  if (!document.body.contains(entry.block)) {
    mountedEntries.delete(entry)
    return
  }
  try {
    const mod = await loadMermaid()
    const mermaid = mod.default
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      themeVariables: buildMermaidThemeVars(),
      flowchart: { htmlLabels: true, curve: document.documentElement.dataset.skin === 'swiss' ? 'linear' : 'basis' },
    })
    renderSeq += 1
    const id = `wwwss-mmd-${renderSeq}`
    const { svg } = await mermaid.render(id, entry.source)
    if (!document.body.contains(entry.block)) {
      mountedEntries.delete(entry)
      return
    }
    entry.canvas.innerHTML = svg
    const svgEl = entry.canvas.querySelector('svg')
    if (svgEl) {
      svgEl.classList.add('md-diagram-svg', 'md-mermaid-svg')
      svgEl.removeAttribute('height')
      svgEl.style.maxWidth = '100%'
      svgEl.style.height = 'auto'
    }
  } catch {
    // Graceful fallback: reveal original source code block if syntax is invalid
    entry.block.classList.add('is-source')
  }
}

function ensureThemeObserver() {
  if (observerStarted || typeof window === 'undefined') return
  observerStarted = true
  let timer: number | null = null
  const obs = new MutationObserver(() => {
    if (mountedEntries.size === 0) return
    if (timer) window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      for (const entry of Array.from(mountedEntries)) {
        void renderEntry(entry)
      }
    }, 60)
  })
  obs.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-skin'],
  })
}

export async function mountLazyMermaidDiagram(
  block: HTMLElement,
  source: string,
  labels: { diagramTab: string; sourceTab: string; diagramBadge: string },
): Promise<boolean> {
  const preEl = block.querySelector('pre')
  const head = block.querySelector<HTMLElement>('.md-code-head')
  if (!preEl) return false

  try {
    const mod = await loadMermaid()
    const mermaid = mod.default
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      themeVariables: buildMermaidThemeVars(),
      flowchart: { htmlLabels: true, curve: document.documentElement.dataset.skin === 'swiss' ? 'linear' : 'basis' },
    })
    renderSeq += 1
    const { svg } = await mermaid.render(`wwwss-mmd-${renderSeq}`, source)
    if (!document.body.contains(block)) return false

    block.dataset.diagramBound = '1'
    block.classList.add('md-diagram-card')
    const langEl = head?.querySelector<HTMLElement>('.md-code-lang')
    if (langEl) langEl.textContent = labels.diagramBadge

    let canvas = block.querySelector<HTMLElement>('.md-diagram-canvas')
    if (!canvas) {
      canvas = document.createElement('div')
      canvas.className = 'md-diagram-canvas md-mermaid-canvas'
      preEl.classList.add('md-diagram-source')
      block.insertBefore(canvas, preEl)
    }
    canvas.innerHTML = svg
    const svgEl = canvas.querySelector('svg')
    if (svgEl) {
      svgEl.classList.add('md-diagram-svg', 'md-mermaid-svg')
      svgEl.removeAttribute('height')
      svgEl.style.maxWidth = '100%'
      svgEl.style.height = 'auto'
    }

    // Wire Diagram / Source toggle button inside .md-code-tools
    const tools = head?.querySelector<HTMLElement>('.md-code-tools')
    if (tools && !tools.querySelector('.md-diag-toggle')) {
      const wrapBtn = tools.querySelector('.md-code-wrap-btn')
      if (wrapBtn) wrapBtn.remove()
      const diagBtn = document.createElement('button')
      diagBtn.type = 'button'
      diagBtn.className = 'md-code-copy md-diag-toggle'
      diagBtn.dataset.lblDiagram = labels.diagramTab
      diagBtn.dataset.lblSource = labels.sourceTab
      diagBtn.textContent = labels.sourceTab
      diagBtn.setAttribute('aria-pressed', 'false')
      diagBtn.addEventListener('click', () => {
        const showingSource = block.classList.toggle('is-source')
        diagBtn.textContent = showingSource ? labels.diagramTab : labels.sourceTab
        diagBtn.setAttribute('aria-pressed', String(showingSource))
      })
      tools.prepend(diagBtn)
    }

    mountedEntries.add({ block, canvas, source })
    ensureThemeObserver()
    return true
  } catch {
    return false
  }
}
