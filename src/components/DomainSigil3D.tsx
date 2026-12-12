import { useEffect, useRef } from 'react'
import type { SigilKind } from '../utils/constants'

interface DomainSigil3DProps {
  kind: SigilKind
}

interface Vec3 {
  x: number
  y: number
  z: number
}

interface Mesh {
  verts: Vec3[]
  edges: [number, number][]
  faces: number[][]
  accentVerts?: number[]
}

function norm(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1
  return { x: v.x / len, y: v.y / len, z: v.z / len }
}

function rotate3(v: Vec3, rx: number, ry: number, rz: number): Vec3 {
  // Y rotation
  const cy = Math.cos(ry)
  const sy = Math.sin(ry)
  const x1 = v.x * cy + v.z * sy
  const z1 = -v.x * sy + v.z * cy
  // X rotation
  const cx = Math.cos(rx)
  const sx = Math.sin(rx)
  const y2 = v.y * cx - z1 * sx
  const z2 = v.y * sx + z1 * cx
  // Z rotation
  const cz = Math.cos(rz)
  const sz = Math.sin(rz)
  return {
    x: x1 * cz - y2 * sz,
    y: x1 * sz + y2 * cz,
    z: z2,
  }
}

function makeTubeCurve(
  steps: number,
  closed: boolean,
  fn: (t: number) => Vec3,
): { verts: Vec3[]; edges: [number, number][] } {
  const verts: Vec3[] = []
  const edges: [number, number][] = []
  for (let i = 0; i < steps; i++) {
    const t = (i / (closed ? steps : steps - 1)) * Math.PI * 2
    verts.push(fn(t))
    if (i > 0) edges.push([i - 1, i])
  }
  if (closed && steps > 2) edges.push([steps - 1, 0])
  return { verts, edges }
}

function buildSigilMesh(kind: SigilKind): Mesh {
  switch (kind) {
    case 'torus-link': {
      // Interlocking figure-eight double infinity rings (SHANSE.DEV)
      const verts: Vec3[] = []
      const edges: [number, number][] = []
      const n = 44
      const a = makeTubeCurve(n, true, t => ({
        x: Math.cos(t) * 0.92 - 0.34,
        y: Math.sin(t) * 0.62,
        z: Math.sin(2 * t) * 0.28,
      }))
      verts.push(...a.verts)
      edges.push(...a.edges)
      const offset = verts.length
      const b = makeTubeCurve(n, true, t => ({
        x: Math.cos(t) * 0.92 + 0.34,
        y: Math.sin(t) * 0.28,
        z: Math.sin(t) * 0.68,
      }))
      verts.push(...b.verts)
      edges.push(...b.edges.map(([u, v]) => [u + offset, v + offset] as [number, number]))
      const offset2 = verts.length
      const c = makeTubeCurve(36, true, t => ({
        x: Math.sin(t) * 1.18,
        y: Math.sin(2 * t) * 0.42,
        z: Math.cos(t) * 0.48,
      }))
      verts.push(...c.verts)
      edges.push(...c.edges.map(([u, v]) => [u + offset2, v + offset2] as [number, number]))
      return { verts, edges, faces: [], accentVerts: [0, 22, offset, offset + 22, offset2 + 9] }
    }

    case 'singularity': {
      // Faceted Octahedron Diamond inside a singular orbit ring (01.EXAMPLE)
      const verts: Vec3[] = [
        { x: 0, y: -1.08, z: 0 },
        { x: 0.88, y: 0, z: 0 },
        { x: 0, y: 0, z: 0.88 },
        { x: -0.88, y: 0, z: 0 },
        { x: 0, y: 0, z: -0.88 },
        { x: 0, y: 1.08, z: 0 },
      ]
      const faces = [
        [0, 1, 2],
        [0, 2, 3],
        [0, 3, 4],
        [0, 4, 1],
        [5, 2, 1],
        [5, 3, 2],
        [5, 4, 3],
        [5, 1, 4],
      ]
      const edges: [number, number][] = [
        [0, 1], [0, 2], [0, 3], [0, 4],
        [5, 1], [5, 2], [5, 3], [5, 4],
        [1, 2], [2, 3], [3, 4], [4, 1],
      ]
      const base = verts.length
      const ring = makeTubeCurve(40, true, t => ({
        x: Math.cos(t) * 1.24,
        y: Math.sin(t) * 0.34,
        z: Math.sin(t) * 1.16,
      }))
      verts.push(...ring.verts)
      edges.push(...ring.edges.map(([u, v]) => [u + base, v + base] as [number, number]))
      return { verts, edges, faces, accentVerts: [0, 5, 1, 3, base] }
    }

    case 'lattice': {
      // Nested Tesseract-style Hypercube Lattice (GRID.EXAMPLE)
      const verts: Vec3[] = []
      const edges: [number, number][] = []
      const faces: number[][] = []
      const addCube = (s: number) => {
        const base = verts.length
        for (const x of [-s, s]) {
          for (const y of [-s, s]) {
            for (const z of [-s, s]) {
              verts.push({ x, y, z })
            }
          }
        }
        const pairs: [number, number][] = [
          [0, 1], [2, 3], [4, 5], [6, 7],
          [0, 2], [1, 3], [4, 6], [5, 7],
          [0, 4], [1, 5], [2, 6], [3, 7],
        ]
        for (const [a, b] of pairs) edges.push([base + a, base + b])
        return base
      }
      const outer = addCube(0.84)
      const inner = addCube(0.42)
      for (let i = 0; i < 8; i++) edges.push([outer + i, inner + i])
      faces.push(
        [inner + 0, inner + 1, inner + 3, inner + 2],
        [inner + 4, inner + 5, inner + 7, inner + 6],
        [inner + 0, inner + 4, inner + 6, inner + 2],
        [inner + 1, inner + 5, inner + 7, inner + 3],
      )
      return { verts, edges, faces, accentVerts: [0, 3, 5, 6, inner, inner + 7] }
    }

    case 'icosahedron': {
      // Geodesic Icosahedron Neural Core (MONO.EXAMPLE)
      const phi = (1 + Math.sqrt(5)) / 2
      const raw: [number, number, number][] = [
        [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
        [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
        [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
      ]
      const verts = raw.map(([x, y, z]) => {
        const n = norm({ x, y, z })
        return { x: n.x * 1.06, y: n.y * 1.06, z: n.z * 1.06 }
      })
      const faces = [
        [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
        [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
        [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
      ]
      const edgeSet = new Set<string>()
      const edges: [number, number][] = []
      for (const [a, b, c] of faces) {
        for (const [u, v] of [[a, b], [b, c], [c, a]] as [number, number][]) {
          const key = u < v ? `${u}-${v}` : `${v}-${u}`
          if (!edgeSet.has(key)) {
            edgeSet.add(key)
            edges.push([u, v])
          }
        }
      }
      return { verts, edges, faces, accentVerts: [0, 3, 5, 6, 8, 11] }
    }

    case 'star-prism': {
      // Luminous Stellated Bi-Pyramid Star Prism (LIGHT.EXAMPLE)
      const verts: Vec3[] = [
        { x: 0, y: -1.18, z: 0 },
        { x: 0, y: 1.18, z: 0 },
      ]
      const pts = 10
      for (let i = 0; i < pts; i++) {
        const a = (i / pts) * Math.PI * 2
        const r = i % 2 === 0 ? 1.1 : 0.46
        verts.push({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r })
      }
      const edges: [number, number][] = []
      const faces: number[][] = []
      for (let i = 0; i < pts; i++) {
        const cur = 2 + i
        const next = 2 + ((i + 1) % pts)
        edges.push([0, cur], [1, cur], [cur, next])
        faces.push([0, cur, next], [1, next, cur])
      }
      return { verts, edges, faces, accentVerts: [0, 1, 2, 4, 6, 8, 10] }
    }

    case 'helix': {
      // Twin DNA-like Phonetic Double Helix (VOICE.EXAMPLE)
      const verts: Vec3[] = []
      const edges: [number, number][] = []
      const steps = 28
      for (let i = 0; i < steps; i++) {
        const u = i / (steps - 1)
        const angle = u * Math.PI * 3.2
        const y = (u - 0.5) * 1.95
        const r = 0.68
        verts.push({ x: Math.cos(angle) * r, y, z: Math.sin(angle) * r })
        verts.push({ x: Math.cos(angle + Math.PI) * r, y, z: Math.sin(angle + Math.PI) * r })
        if (i > 0) {
          edges.push([(i - 1) * 2, i * 2])
          edges.push([(i - 1) * 2 + 1, i * 2 + 1])
        }
        if (i % 3 === 0) edges.push([i * 2, i * 2 + 1])
      }
      return { verts, edges, faces: [], accentVerts: [0, 1, 18, 19, 36, 37, 54, 55] }
    }

    case 'gyro-rings': {
      // Minimalist Gyroscopic Tri-Ring Sphere (AXIS.EXAMPLE)
      const verts: Vec3[] = []
      const edges: [number, number][] = []
      const addRing = (r: number, fn: (t: number, r: number) => Vec3) => {
        const base = verts.length
        const seg = makeTubeCurve(44, true, t => fn(t, r))
        verts.push(...seg.verts)
        edges.push(...seg.edges.map(([u, v]) => [u + base, v + base] as [number, number]))
        return base
      }
      const r1 = addRing(1.12, (t, r) => ({ x: Math.cos(t) * r, y: Math.sin(t) * r, z: 0 }))
      const r2 = addRing(0.92, (t, r) => ({ x: Math.cos(t) * r, y: 0, z: Math.sin(t) * r }))
      const r3 = addRing(0.72, (t, r) => ({ x: 0, y: Math.cos(t) * r, z: Math.sin(t) * r }))
      return { verts, edges, faces: [], accentVerts: [r1, r1 + 22, r2 + 11, r3 + 33] }
    }

    case 'torus-knot': {
      // Sculptural (3, 2) Trefoil Torus Knot (CLOUD.EXAMPLE)
      const steps = 84
      const knot = makeTubeCurve(steps, true, t => {
        const r = 0.72 + 0.34 * Math.cos(3 * t)
        return {
          x: r * Math.cos(2 * t),
          y: 0.48 * Math.sin(3 * t),
          z: r * Math.sin(2 * t),
        }
      })
      // Add parallel inner echo curve for volumetric depth
      const base = knot.verts.length
      const echo = makeTubeCurve(steps, true, t => {
        const r = 0.56 + 0.26 * Math.cos(3 * t)
        return {
          x: r * Math.cos(2 * t),
          y: 0.36 * Math.sin(3 * t),
          z: r * Math.sin(2 * t),
        }
      })
      const verts = [...knot.verts, ...echo.verts]
      const edges: [number, number][] = [
        ...knot.edges,
        ...echo.edges.map(([u, v]) => [u + base, v + base] as [number, number]),
      ]
      for (let i = 0; i < steps; i += 4) edges.push([i, base + i])
      return { verts, edges, faces: [], accentVerts: [0, 28, 56, base + 14, base + 42] }
    }

    case 'crystal':
    default: {
      // Architectural Elongated Hexagonal Crystal Prism (PRISM.EXAMPLE)
      const verts: Vec3[] = [
        { x: 0, y: -1.24, z: 0 },
        { x: 0, y: 1.24, z: 0 },
      ]
      const sides = 6
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2
        verts.push({ x: Math.cos(a) * 0.76, y: -0.5, z: Math.sin(a) * 0.76 })
      }
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 + Math.PI / sides
        verts.push({ x: Math.cos(a) * 0.76, y: 0.5, z: Math.sin(a) * 0.76 })
      }
      const edges: [number, number][] = []
      const faces: number[][] = []
      for (let i = 0; i < sides; i++) {
        const tCur = 2 + i
        const tNext = 2 + ((i + 1) % sides)
        const bCur = 2 + sides + i
        const bNext = 2 + sides + ((i + 1) % sides)
        edges.push([0, tCur], [tCur, tNext], [tCur, bCur], [tNext, bCur], [bCur, bNext], [1, bCur])
        faces.push([0, tCur, tNext], [tCur, bCur, tNext], [tNext, bCur, bNext], [1, bNext, bCur])
      }
      return { verts, edges, faces, accentVerts: [0, 1, 2, 5, 8, 11] }
    }
  }
}

export function DomainSigil3D({ kind }: DomainSigil3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const meshRef = useRef<Mesh>(buildSigilMesh(kind))
  const impulseRef = useRef(0.08)

  useEffect(() => {
    meshRef.current = buildSigilMesh(kind)
    impulseRef.current = 0.085
  }, [kind])

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reduced = motionQuery.matches
    let inView = true
    let tabVisible = !document.hidden
    let raf = 0

    let rx = 0.35
    let ry = 0.45
    let rz = 0.12
    let vx = 0
    let vy = 0
    let dragging = false
    let lx = 0
    let ly = 0

    let width = 220
    let height = 220
    let dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      width = Math.max(160, Math.round(rect.width))
      height = Math.max(160, Math.round(rect.height || width))
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
    }
    resize()

    const draw = () => {
      raf = 0
      const mesh = meshRef.current
      const isLight = document.documentElement.dataset.theme === 'light'

      if (!dragging) {
        ry += vy + impulseRef.current
        rx += vx
        impulseRef.current *= 0.91
        if (impulseRef.current < 0.0005) impulseRef.current = 0
        vx *= 0.92
        vy *= 0.92
        if (Math.abs(vx) < 0.0001) vx = 0
        if (Math.abs(vy) < 0.0001) vy = 0
        if (!reduced) {
          ry += 0.0095
          rx += Math.sin(ry * 0.5) * 0.0018
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const cx = width * 0.5
      const cy = height * 0.5
      const scale = Math.min(width, height) * 0.34
      const fov = 4.1

      // Transform & project all vertices
      const transformed = mesh.verts.map(v => {
        const r = rotate3(v, rx, ry, rz)
        const p = fov / (fov - r.z)
        return {
          x: cx + r.x * scale * p,
          y: cy + r.y * scale * p,
          z: r.z,
          p,
          rx: r.x,
          ry: r.y,
          rz: r.z,
        }
      })

      // Utility Protocol calibration axes (#101010 / #FCFCFA)
      ctx.save()
      ctx.strokeStyle = isLight ? 'rgba(16, 16, 16, 0.1)' : 'rgba(252, 252, 250, 0.09)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(cx - scale * 1.48, cy)
      ctx.lineTo(cx + scale * 1.48, cy)
      ctx.moveTo(cx, cy - scale * 1.48)
      ctx.lineTo(cx, cy + scale * 1.48)
      ctx.stroke()
      ctx.setLineDash([2, 5])
      ctx.beginPath()
      ctx.arc(cx, cy, scale * 1.24, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      // Depth-sorted matte architectural monochrome facets
      if (mesh.faces.length > 0) {
        const sortedFaces = mesh.faces
          .map(face => {
            const avgZ = face.reduce((acc, idx) => acc + transformed[idx].z, 0) / face.length
            const p0 = transformed[face[0]]
            const p1 = transformed[face[1]]
            const p2 = transformed[face[2]]
            const ux = p1.rx - p0.rx
            const uy = p1.ry - p0.ry
            const uz = p1.rz - p0.rz
            const wx = p2.rx - p0.rx
            const wy = p2.ry - p0.ry
            const wz = p2.rz - p0.rz
            const nx = uy * wz - uz * wy
            const ny = uz * wx - ux * wz
            const nz = ux * wy - uy * wx
            const nLen = Math.hypot(nx, ny, nz) || 1
            const light = Math.abs((nx * -0.45 + ny * -0.6 + nz * 0.66) / nLen)
            return { face, avgZ, light }
          })
          .sort((a, b) => a.avgZ - b.avgZ)

        for (let fi = 0; fi < sortedFaces.length; fi++) {
          const item = sortedFaces[fi]
          ctx.beginPath()
          item.face.forEach((idx, i) => {
            const pt = transformed[idx]
            if (i === 0) ctx.moveTo(pt.x, pt.y)
            else ctx.lineTo(pt.x, pt.y)
          })
          ctx.closePath()
          if (isLight) {
            const alpha = 0.03 + item.light * 0.09
            ctx.fillStyle = `rgba(16, 16, 16, ${alpha.toFixed(3)})`
          } else {
            const alpha = 0.035 + item.light * 0.11
            ctx.fillStyle = `rgba(252, 252, 250, ${alpha.toFixed(3)})`
          }
          ctx.fill()
        }
      }

      // Depth-shaded monochrome wireframe edges
      for (let ei = 0; ei < mesh.edges.length; ei++) {
        const [u, v] = mesh.edges[ei]
        const a = transformed[u]
        const b = transformed[v]
        const depth = Math.max(0.18, Math.min(1, ((a.z + b.z) * 0.5 + 1.3) / 2.2))
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        if (isLight) {
          ctx.strokeStyle = `rgba(16, 16, 16, ${(0.22 + depth * 0.7).toFixed(3)})`
        } else {
          ctx.strokeStyle = `rgba(252, 252, 250, ${(0.2 + depth * 0.72).toFixed(3)})`
        }
        ctx.lineWidth = 0.8 + depth * 0.75
        ctx.stroke()
      }

      // Theme-aware precision vertex nodes
      if (mesh.accentVerts) {
        const signalAccent =
          getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#FF4D00'
        for (let i = 0; i < mesh.accentVerts.length; i++) {
          const pt = transformed[mesh.accentVerts[i]]
          if (!pt) continue
          const r = 2.7 * pt.p
          ctx.fillStyle = signalAccent
          ctx.fillRect(pt.x - r, pt.y - r, r * 2, r * 2)
        }
      }

      if (
        inView &&
        tabVisible &&
        (!reduced || dragging || impulseRef.current > 0.0005 || Math.abs(vx) > 0.0001 || Math.abs(vy) > 0.0001)
      ) {
        raf = requestAnimationFrame(draw)
      }
    }

    const schedule = () => {
      if (!raf && inView && tabVisible) raf = requestAnimationFrame(draw)
    }

    const onDown = (e: PointerEvent) => {
      e.stopPropagation()
      dragging = true
      lx = e.clientX
      ly = e.clientY
      vx = 0
      vy = 0
      canvas.setPointerCapture(e.pointerId)
      schedule()
    }

    const onMove = (e: PointerEvent) => {
      if (!dragging) return
      e.stopPropagation()
      const dx = e.clientX - lx
      const dy = e.clientY - ly
      ry += dx * 0.011
      rx += dy * 0.011
      vy = dx * 0.0035
      vx = dy * 0.0035
      lx = e.clientX
      ly = e.clientY
      schedule()
    }

    const onUp = () => {
      dragging = false
      schedule()
    }

    const ro = new ResizeObserver(() => {
      resize()
      schedule()
    })
    ro.observe(wrap)

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            entries => {
              inView = entries.some(entry => entry.isIntersecting)
              if (inView) schedule()
              else if (raf) {
                cancelAnimationFrame(raf)
                raf = 0
              }
            },
            { rootMargin: '100px 0px' },
          )
        : null
    io?.observe(wrap)

    const onVisibility = () => {
      tabVisible = !document.hidden
      if (tabVisible) schedule()
      else if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    }

    const onMotion = (e: MediaQueryListEvent) => {
      reduced = e.matches
      schedule()
    }

    const themeObs = new MutationObserver(schedule)
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] })

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    document.addEventListener('visibilitychange', onVisibility)
    motionQuery.addEventListener('change', onMotion)

    schedule()

    return () => {
      if (raf) cancelAnimationFrame(raf)
      themeObs.disconnect()
      ro.disconnect()
      io?.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      document.removeEventListener('visibilitychange', onVisibility)
      motionQuery.removeEventListener('change', onMotion)
    }
  }, [kind])

  return (
    <div ref={wrapRef} className="nx-sigil-stage">
      <canvas ref={canvasRef} className="nx-sigil-canvas" aria-hidden="true" />
    </div>
  )
}
