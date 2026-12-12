/**
 * Zero-dependency Swiss Industrial SVG Flowchart Renderer.
 * Supports Mermaid `flowchart LR|RL|TD|TB` and `graph LR|RL|TD|TB` subsets:
 *   - Nodes: A[Rect], A["Quoted\nLabel"], B(Rounded/Bracket), C{Decision}, D((Terminal))
 *   - Edges: A --> B, A -->|label| B, A -- label --> B, A -.-> B, A ==> B, A --- B
 *   - Chained statements: A --> B --> C
 * Renders sharp 0px Paper/Carbon + Vermilion (#FF4D00) architectural vector SVG using CSS tokens.
 * Unsupported diagram types (gantt, sequenceDiagram, etc.) return null for graceful code fallback.
 */

type NodeShape = 'rect' | 'bracket' | 'diamond' | 'double'
type EdgeStyle = 'solid' | 'dashed' | 'thick' | 'line'

interface FlowNode {
  id: string
  label: string
  shape: NodeShape
  rank: number
  order: number
  x: number
  y: number
  w: number
  h: number
}

interface FlowEdge {
  from: string
  to: string
  label: string
  style: EdgeStyle
}

export interface SwissDiagramResult {
  svg: string
  direction: 'LR' | 'TD'
  nodeCount: number
  edgeCount: number
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function visualTextWidth(line: string): number {
  let units = 0
  for (const ch of line) {
    units += /[\u2E80-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/.test(ch) ? 1.85 : 1
  }
  return units * 7.6
}

function parseNodeToken(rawToken: string): { id: string; label?: string; shape?: NodeShape } | null {
  const token = rawToken.trim()
  if (!token) return null

  const cleanLabel = (raw: string) =>
    raw
      .trim()
      .replace(/^["']|["']$/g, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/\\n/g, '\n')

  // Double circle/frame: id((label))
  let m = /^([A-Za-z0-9_.-]+)\(\(([\s\S]+)\)\)$/.exec(token)
  if (m) return { id: m[1], label: cleanLabel(m[2]), shape: 'double' }

  // Stadium / bracket: id([label]) or id(label)
  m = /^([A-Za-z0-9_.-]+)\(\[([\s\S]+)\]\)$/.exec(token) || /^([A-Za-z0-9_.-]+)\(([\s\S]+)\)$/.exec(token)
  if (m) return { id: m[1], label: cleanLabel(m[2]), shape: 'bracket' }

  // Decision diamond: id{label}
  m = /^([A-Za-z0-9_.-]+)\{([\s\S]+)\}$/.exec(token)
  if (m) return { id: m[1], label: cleanLabel(m[2]), shape: 'diamond' }

  // Standard rect: id[label]
  m = /^([A-Za-z0-9_.-]+)\[([\s\S]+)\]$/.exec(token)
  if (m) return { id: m[1], label: cleanLabel(m[2]), shape: 'rect' }

  // Bare identifier
  m = /^([A-Za-z0-9_.-]+)$/.exec(token)
  if (m) return { id: m[1] }

  return null
}

const EDGE_RE =
  /\s+(-->|==>|-\.->|---)\s*(?:\|([^|]+)\|)?\s*|\s+--\s+([^-][^>]*?)\s+-->\s+|\s+-\.\s+([^.]+?)\s+\.->\s+|\s+==\s+([^=]+?)\s+==>\s+/g

export function renderSwissFlowchartSvg(source: string): SwissDiagramResult | null {
  const lines = String(source || '')
    .split(/\r?\n/)
    .map(l => l.replace(/%%.*$/, '').trim())
    .filter(Boolean)

  if (lines.length < 2) return null

  const head = /^(?:flowchart|graph)\s+(LR|RL|TD|TB)\b/i.exec(lines[0])
  if (!head) return null

  const rawDir = head[1].toUpperCase()
  const direction: 'LR' | 'TD' = rawDir === 'LR' || rawDir === 'RL' ? 'LR' : 'TD'
  const reversed = rawDir === 'RL'

  const nodeMap = new Map<string, FlowNode>()
  const edges: FlowEdge[] = []

  const upsertNode = (tok: { id: string; label?: string; shape?: NodeShape }) => {
    const prev = nodeMap.get(tok.id)
    if (prev) {
      if (tok.label) prev.label = tok.label
      if (tok.shape) prev.shape = tok.shape
      return prev
    }
    const created: FlowNode = {
      id: tok.id,
      label: tok.label || tok.id,
      shape: tok.shape || 'rect',
      rank: 0,
      order: nodeMap.size,
      x: 0,
      y: 0,
      w: 120,
      h: 44,
    }
    nodeMap.set(tok.id, created)
    return created
  }

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]
    if (/^(?:subgraph\b|end\b|classDef\b|class\b|style\b|linkStyle\b|direction\b)/i.test(line)) {
      continue
    }
    // Split semicolon-separated statements cleanly
    const statements = line.split(';').map(s => s.trim()).filter(Boolean)
    for (const stmt of statements) {
      EDGE_RE.lastIndex = 0
      const parts: Array<{ nodeRaw: string; nextEdge?: { style: EdgeStyle; label: string } }> = []
      let lastIdx = 0
      let match: RegExpExecArray | null
      while ((match = EDGE_RE.exec(stmt)) !== null) {
        const nodeRaw = stmt.slice(lastIdx, match.index).trim()
        let style: EdgeStyle = 'solid'
        let label = ''
        if (match[1]) {
          style =
            match[1] === '-.->' ? 'dashed' : match[1] === '==>' ? 'thick' : match[1] === '---' ? 'line' : 'solid'
          label = (match[2] || '').trim()
        } else if (match[3]) {
          style = 'solid'
          label = match[3].trim()
        } else if (match[4]) {
          style = 'dashed'
          label = match[4].trim()
        } else if (match[5]) {
          style = 'thick'
          label = match[5].trim()
        }
        parts.push({ nodeRaw, nextEdge: { style, label } })
        lastIdx = match.index + match[0].length
      }
      const tail = stmt.slice(lastIdx).trim()
      if (tail) parts.push({ nodeRaw: tail })

      if (parts.length === 1) {
        const parsed = parseNodeToken(parts[0].nodeRaw)
        if (parsed) upsertNode(parsed)
      } else if (parts.length >= 2) {
        for (let k = 0; k < parts.length - 1; k++) {
          const leftGroup = parts[k].nodeRaw.split('&').map(s => s.trim()).filter(Boolean)
          const rightGroup = parts[k + 1].nodeRaw.split('&').map(s => s.trim()).filter(Boolean)
          const edgeMeta = parts[k].nextEdge || { style: 'solid' as EdgeStyle, label: '' }
          for (const lRaw of leftGroup) {
            const lNode = parseNodeToken(lRaw)
            if (!lNode) continue
            upsertNode(lNode)
            for (const rRaw of rightGroup) {
              const rNode = parseNodeToken(rRaw)
              if (!rNode) continue
              upsertNode(rNode)
              edges.push({
                from: reversed ? rNode.id : lNode.id,
                to: reversed ? lNode.id : rNode.id,
                label: edgeMeta.label,
                style: edgeMeta.style,
              })
            }
          }
        }
      }
    }
  }

  const nodes = Array.from(nodeMap.values())
  if (nodes.length === 0 || nodes.length > 36) return null

  // Compute node dimensions from label lines
  for (const node of nodes) {
    const labelLines = node.label.split('\n').map(s => s.trim()).filter(Boolean)
    const maxLineW = Math.max(48, ...labelLines.map(visualTextWidth))
    const padX = node.shape === 'diamond' ? 40 : 28
    const padY = node.shape === 'diamond' ? 24 : 18
    node.w = Math.round(Math.min(240, Math.max(96, maxLineW + padX)))
    node.h = Math.round(Math.max(44, labelLines.length * 18 + padY))
  }

  // Assign topological ranks safely (handles cycles)
  const incomingCount = new Map<string, number>()
  const adj = new Map<string, string[]>()
  for (const n of nodes) {
    incomingCount.set(n.id, 0)
    adj.set(n.id, [])
  }
  for (const e of edges) {
    if (e.from === e.to) continue
    adj.get(e.from)?.push(e.to)
    incomingCount.set(e.to, (incomingCount.get(e.to) || 0) + 1)
  }

  const queue: string[] = nodes.filter(n => (incomingCount.get(n.id) || 0) === 0).map(n => n.id)
  if (queue.length === 0) queue.push(nodes[0].id)

  const visited = new Set<string>()
  let safety = 0
  while (queue.length > 0 && safety < nodes.length * 8) {
    safety++
    const id = queue.shift()!
    const cur = nodeMap.get(id)!
    visited.add(id)
    for (const nextId of adj.get(id) || []) {
      const next = nodeMap.get(nextId)!
      if (next.rank <= cur.rank && next.rank < nodes.length) {
        next.rank = cur.rank + 1
      }
      const rem = (incomingCount.get(nextId) || 1) - 1
      incomingCount.set(nextId, rem)
      if (rem <= 0 && !visited.has(nextId)) {
        queue.push(nextId)
      }
    }
  }

  // Group into layers
  const layers = new Map<number, FlowNode[]>()
  for (const n of nodes) {
    const arr = layers.get(n.rank) || []
    arr.push(n)
    layers.set(n.rank, arr)
  }
  const sortedRanks = Array.from(layers.keys()).sort((a, b) => a - b)

  const PAD = 24
  const maxEdgeLabelW = edges.reduce(
    (m, e) => (e.label ? Math.max(m, visualTextWidth(e.label) + 18) : m),
    0,
  )
  const GAP_MAIN = direction === 'LR' ? Math.max(64, Math.min(148, Math.round(maxEdgeLabelW + 26))) : 56
  const GAP_CROSS = direction === 'LR' ? 30 : 34

  // Measure each layer's span
  const layerMainSizes = sortedRanks.map(r => {
    const group = layers.get(r)!
    return Math.max(...group.map(n => (direction === 'LR' ? n.w : n.h)))
  })
  const layerCrossSizes = sortedRanks.map(r => {
    const group = layers.get(r)!
    const sum = group.reduce((acc, n) => acc + (direction === 'LR' ? n.h : n.w), 0)
    return sum + Math.max(0, group.length - 1) * GAP_CROSS
  })

  const maxCross = Math.max(120, ...layerCrossSizes)
  const totalMain =
    layerMainSizes.reduce((acc, s) => acc + s, 0) + Math.max(0, sortedRanks.length - 1) * GAP_MAIN

  let mainCursor = PAD
  sortedRanks.forEach((r, idx) => {
    const group = layers.get(r)!
    const layerMain = layerMainSizes[idx]
    const layerCross = layerCrossSizes[idx]
    let crossCursor = PAD + Math.round((maxCross - layerCross) / 2)

    for (const node of group) {
      if (direction === 'LR') {
        node.x = mainCursor + Math.round((layerMain - node.w) / 2)
        node.y = crossCursor
        crossCursor += node.h + GAP_CROSS
      } else {
        node.x = crossCursor
        node.y = mainCursor + Math.round((layerMain - node.h) / 2)
        crossCursor += node.w + GAP_CROSS
      }
    }
    mainCursor += layerMain + GAP_MAIN
  })

  const width = Math.round((direction === 'LR' ? totalMain : maxCross) + PAD * 2)
  const height = Math.round((direction === 'LR' ? maxCross : totalMain) + PAD * 2)
  const markerId = `sw-arr-${Math.abs(width * 31 + height * 17 + nodes.length)}`
  const markerAccentId = `${markerId}-acc`

  const edgeSvgs = edges.map(edge => {
    const a = nodeMap.get(edge.from)
    const b = nodeMap.get(edge.to)
    if (!a || !b) return ''

    let x1 = a.x + a.w / 2
    let y1 = a.y + a.h / 2
    let x2 = b.x + b.w / 2
    let y2 = b.y + b.h / 2
    let pathD = ''
    let labelX = (x1 + x2) / 2
    let labelY = (y1 + y2) / 2

    const isBack = direction === 'LR' ? b.rank <= a.rank : b.rank <= a.rank
    if (direction === 'LR') {
      if (!isBack) {
        x1 = a.x + a.w
        y1 = a.y + a.h / 2
        x2 = b.x - 2
        y2 = b.y + b.h / 2
        const midX = Math.round((x1 + x2) / 2)
        pathD =
          Math.abs(y1 - y2) < 2
            ? `M ${x1} ${y1} L ${x2} ${y2}`
            : `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`
        labelX = midX
        labelY = (y1 + y2) / 2
      } else {
        // Loop-back arc along top margin
        x1 = a.x + a.w / 2
        y1 = a.y
        x2 = b.x + b.w / 2
        y2 = b.y - 2
        const topY = Math.max(10, Math.min(a.y, b.y) - 22)
        pathD = `M ${x1} ${y1} L ${x1} ${topY} L ${x2} ${topY} L ${x2} ${y2}`
        labelX = (x1 + x2) / 2
        labelY = topY
      }
    } else {
      if (!isBack) {
        x1 = a.x + a.w / 2
        y1 = a.y + a.h
        x2 = b.x + b.w / 2
        y2 = b.y - 2
        const midY = Math.round((y1 + y2) / 2)
        pathD =
          Math.abs(x1 - x2) < 2
            ? `M ${x1} ${y1} L ${x2} ${y2}`
            : `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`
        labelX = (x1 + x2) / 2
        labelY = midY
      } else {
        x1 = a.x + a.w
        y1 = a.y + a.h / 2
        x2 = b.x + b.w + 2
        y2 = b.y + b.h / 2
        const rightX = Math.min(width - 10, Math.max(a.x + a.w, b.x + b.w) + 22)
        pathD = `M ${x1} ${y1} L ${rightX} ${y1} L ${rightX} ${y2} L ${x2} ${y2}`
        labelX = rightX
        labelY = (y1 + y2) / 2
      }
    }

    const isAccent = edge.style === 'thick'
    const stroke = isAccent ? 'var(--accent)' : 'var(--line-strong)'
    const strokeW = edge.style === 'thick' ? 2.2 : 1.4
    const dashAttr = edge.style === 'dashed' ? ' stroke-dasharray="5 4"' : ''
    const markerAttr = edge.style === 'line' ? '' : ` marker-end="url(#${isAccent ? markerAccentId : markerId})"`

    let labelSvg = ''
    if (edge.label) {
      const lw = Math.max(30, Math.round(visualTextWidth(edge.label) + 12))
      const lh = 18
      labelSvg = `<g class="md-diag-edge-lbl"><rect x="${Math.round(labelX - lw / 2)}" y="${Math.round(labelY - lh / 2)}" width="${lw}" height="${lh}" fill="var(--bg)" stroke="var(--line)" stroke-width="1" /><text x="${Math.round(labelX)}" y="${Math.round(labelY + 3.5)}" text-anchor="middle" font-family="var(--font-mono)" font-size="10" font-weight="600" fill="var(--muted)">${escapeXml(edge.label)}</text></g>`
    }

    return `<g class="md-diag-edge"><path d="${pathD}" fill="none" stroke="${stroke}" stroke-width="${strokeW}"${dashAttr}${markerAttr} />${labelSvg}</g>`
  })

  const nodeSvgs = nodes.map(node => {
    const labelLines = node.label.split('\n').map(s => s.trim()).filter(Boolean)
    const cx = node.x + node.w / 2
    const cy = node.y + node.h / 2
    const lineHeight = 16
    const startY = cy - ((labelLines.length - 1) * lineHeight) / 2 + 4

    const textSpans = labelLines
      .map(
        (ln, idx) =>
          `<tspan x="${Math.round(cx)}" y="${Math.round(startY + idx * lineHeight)}">${escapeXml(ln)}</tspan>`,
      )
      .join('')

    let shapeSvg = ''
    if (node.shape === 'diamond') {
      const pts = `${Math.round(cx)},${node.y} ${node.x + node.w},${Math.round(cy)} ${Math.round(cx)},${node.y + node.h} ${node.x},${Math.round(cy)}`
      shapeSvg = `<polygon points="${pts}" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="1.8" />`
    } else if (node.shape === 'double') {
      shapeSvg = `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" fill="var(--invert-bg)" stroke="var(--border-frame)" stroke-width="1.8" /><rect x="${node.x + 3}" y="${node.y + 3}" width="${node.w - 6}" height="${node.h - 6}" fill="none" stroke="var(--accent)" stroke-width="1" opacity="0.8" />`
    } else if (node.shape === 'bracket') {
      shapeSvg = `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" fill="var(--bg-elevated)" stroke="var(--border-frame)" stroke-width="1.5" /><rect x="${node.x}" y="${node.y}" width="4" height="${node.h}" fill="var(--accent)" />`
    } else {
      shapeSvg = `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" fill="var(--surface)" stroke="var(--border-frame)" stroke-width="1.5" />`
    }

    const textFill = node.shape === 'double' ? 'var(--invert-ink)' : 'var(--ink)'
    return `<g class="md-diag-node">${shapeSvg}<text text-anchor="middle" font-family="var(--font-sans)" font-size="12" font-weight="600" fill="${textFill}">${textSpans}</text></g>`
  })

  const svg = `<svg class="md-diagram-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Architecture Flowchart (${nodes.length} nodes)">
  <defs>
    <marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--line-strong)" />
    </marker>
    <marker id="${markerAccentId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--accent)" />
    </marker>
  </defs>
  ${edgeSvgs.join('\n  ')}
  ${nodeSvgs.join('\n  ')}
</svg>`

  return { svg, direction, nodeCount: nodes.length, edgeCount: edges.length }
}
