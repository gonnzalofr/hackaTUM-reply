/**
 * Interactive Lab 7: Drag-to-orbit, scroll-to-zoom 3D Linear System inside a consistent
 * bounding cube [-2, 2]³ with exact Sutherland-Hodgman box clipping, 3-plane BSP splitting
 * for razor-sharp intersection seams, and step-by-step component isolation.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Planes3DLabParams } from '../labParams'
import { solveLinear3x3 } from '../safeExpr'

type Mat3 = [[number, number, number], [number, number, number], [number, number, number]]
type Vec3Arr = [number, number, number]

interface Vec3 {
  x: number
  y: number
  z: number
}

const BOX = 2.0
const MATH_FONT = "'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif"

// High-contrast 3-color palette (cyan, warm amber, orchid violet) so planes never blend together
const PLANE_COLORS = [
  { name: 'P₁', stroke: '#38BDF8', fill: '#38BDF8', activeCls: 'border-sky-400 bg-sky-50 text-sky-800' },
  { name: 'P₂', stroke: '#F0AC5F', fill: '#F0AC5F', activeCls: 'border-amber-400 bg-amber-50 text-amber-800' },
  { name: 'P₃', stroke: '#C084FC', fill: '#C084FC', activeCls: 'border-purple-400 bg-purple-50 text-purple-800' },
] as const

interface PlanePreset {
  id: string
  label: string
  matrix: Mat3
  rhs: Vec3Arr
}

const PRESETS: PlanePreset[] = [
  {
    id: 'unique',
    label: 'Unique point',
    matrix: [
      [1, 0.5, 0.45],
      [-0.45, 1, 0.35],
      [0.25, -0.35, 1],
    ],
    rhs: [0.85, 0.55, 0.45],
  },
  {
    id: 'line',
    label: 'Line (∞ solutions)',
    matrix: [
      [1, 0.5, 0.45],
      [-0.45, 1, 0.35],
      [0.55, 1.5, 0.8],
    ],
    rhs: [0.55, 0.35, 0.9],
  },
  {
    id: 'parallel',
    label: 'Parallel (no solution)',
    matrix: [
      [1, 0.5, 0.45],
      [-0.45, 1, 0.35],
      [1, 0.5, 0.45],
    ],
    rhs: [0.95, 0.45, -1.15],
  },
  {
    id: 'prism',
    label: 'Triangular prism',
    matrix: [
      [1, 0.5, 0.45],
      [-0.45, 1, 0.35],
      [0.55, 1.5, 0.8],
    ],
    rhs: [0.8, 0.55, -0.75],
  },
]

const CAMERA_VIEWS = [
  { label: '3/4', azim: -40, elev: 24 },
  { label: 'Top', azim: -45, elev: 76 },
  { label: 'Front', azim: 0, elev: 8 },
  { label: 'Side', azim: -90, elev: 8 },
] as const

const BUILD_STEPS = [
  { step: 1, label: '1. Plane P₁', desc: 'Single equation clipped to [-2, 2]³', visible: [true, false, false] as [boolean, boolean, boolean], lines: false, point: false },
  { step: 2, label: '2. P₁ ∩ P₂ (Line)', desc: 'Two planes meet along a 1D line inside the box', visible: [true, true, false] as [boolean, boolean, boolean], lines: true, point: false },
  { step: 3, label: '3. All 3 Planes', desc: 'Third plane cuts the line at x* (or goes parallel)', visible: [true, true, true] as [boolean, boolean, boolean], lines: true, point: true },
] as const

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z)
  return len < 1e-9 ? { x: 0, y: 0, z: 1 } : { x: v.x / len, y: v.y / len, z: v.z / len }
}

function polyArea3D(verts: Vec3[]): number {
  if (verts.length < 3) return 0
  let sum = 0
  const o = verts[0]
  for (let i = 1; i < verts.length - 1; i++) {
    const c = cross(sub(verts[i], o), sub(verts[i + 1], o))
    sum += 0.5 * Math.hypot(c.x, c.y, c.z)
  }
  return sum
}

/** Exact Sutherland-Hodgman 3D convex polygon clip against `normal · p >= rhs` (or `<=`). */
function clipPolyHalfspace(verts: Vec3[], normal: Vec3, rhs: number, keepGe: boolean): Vec3[] {
  if (verts.length < 3) return []
  const sign = keepGe ? 1 : -1
  const eps = 1e-7
  const dist = (p: Vec3) => sign * (dot(normal, p) - rhs)
  const out: Vec3[] = []

  for (let i = 0; i < verts.length; i++) {
    const a = verts[i]
    const b = verts[(i + 1) % verts.length]
    const da = dist(a)
    const db = dist(b)
    const aIn = da >= -eps
    const bIn = db >= -eps
    if (aIn && bIn) {
      out.push(b)
    } else if (aIn && !bIn) {
      const denom = da - db
      if (Math.abs(denom) > 1e-12) {
        const t = Math.max(0, Math.min(1, da / denom))
        out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: a.z + t * (b.z - a.z) })
      }
    } else if (!aIn && bIn) {
      const denom = da - db
      if (Math.abs(denom) > 1e-12) {
        const t = Math.max(0, Math.min(1, da / denom))
        out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: a.z + t * (b.z - a.z) })
      }
      out.push(b)
    }
  }

  const cleaned: Vec3[] = []
  for (const v of out) {
    const prev = cleaned[cleaned.length - 1]
    if (!prev || Math.hypot(v.x - prev.x, v.y - prev.y, v.z - prev.z) > 1e-5) {
      cleaned.push(v)
    }
  }
  if (cleaned.length >= 2) {
    const first = cleaned[0]
    const last = cleaned[cleaned.length - 1]
    if (Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z) <= 1e-5) cleaned.pop()
  }
  return cleaned.length >= 3 ? cleaned : []
}

const BOX_HALFSPACES: [Vec3, number][] = [
  [{ x: 1, y: 0, z: 0 }, -BOX],
  [{ x: -1, y: 0, z: 0 }, -BOX],
  [{ x: 0, y: 1, z: 0 }, -BOX],
  [{ x: 0, y: -1, z: 0 }, -BOX],
  [{ x: 0, y: 0, z: 1 }, -BOX],
  [{ x: 0, y: 0, z: -1 }, -BOX],
]

/** Clip a plane `normal · x = rhs` flush against the shared bounding cube `[-BOX, BOX]³`. */
function clipPlaneToBox(normal: Vec3, rhs: number): Vec3[] {
  const nLen2 = dot(normal, normal)
  if (nLen2 < 1e-8) return []
  const nHat = normalize(normal)
  const p0: Vec3 = { x: (rhs / nLen2) * normal.x, y: (rhs / nLen2) * normal.y, z: (rhs / nLen2) * normal.z }
  const helper: Vec3 = Math.abs(nHat.z) < 0.85 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }
  const e1 = normalize(cross(nHat, helper))
  const e2 = normalize(cross(nHat, e1))
  const big = BOX * 6
  let poly: Vec3[] = [
    { x: p0.x - big * e1.x - big * e2.x, y: p0.y - big * e1.y - big * e2.y, z: p0.z - big * e1.z - big * e2.z },
    { x: p0.x + big * e1.x - big * e2.x, y: p0.y + big * e1.y - big * e2.y, z: p0.z + big * e1.z - big * e2.z },
    { x: p0.x + big * e1.x + big * e2.x, y: p0.y + big * e1.y + big * e2.y, z: p0.z + big * e1.z + big * e2.z },
    { x: p0.x - big * e1.x + big * e2.x, y: p0.y - big * e1.y + big * e2.y, z: p0.z - big * e1.z + big * e2.z },
  ]
  for (const [bn, br] of BOX_HALFSPACES) {
    poly = clipPolyHalfspace(poly, bn, br, true)
    if (poly.length < 3) return []
  }
  return polyArea3D(poly) > 1e-4 ? poly : []
}

/** Intersect two planes and clip the resulting 3D line flush to `[-BOX, BOX]³`. */
function planePairLine(n1: Vec3, b1: number, n2: Vec3, b2: number): [Vec3, Vec3] | null {
  const dir = cross(n1, n2)
  const dirLen2 = dot(dir, dir)
  if (dirLen2 < 1e-6) return null
  const n1n1 = dot(n1, n1)
  const n2n2 = dot(n2, n2)
  const n1n2 = dot(n1, n2)
  const c1 = (b1 * n2n2 - b2 * n1n2) / dirLen2
  const c2 = (b2 * n1n1 - b1 * n1n2) / dirLen2
  const p0: Vec3 = {
    x: c1 * n1.x + c2 * n2.x,
    y: c1 * n1.y + c2 * n2.y,
    z: c1 * n1.z + c2 * n2.z,
  }
  const d = normalize(dir)

  let tMin = -1e4
  let tMax = 1e4
  const axes: [number, number][] = [
    [p0.x, d.x],
    [p0.y, d.y],
    [p0.z, d.z],
  ]
  for (const [o, comp] of axes) {
    if (Math.abs(comp) < 1e-8) {
      if (o < -BOX - 1e-5 || o > BOX + 1e-5) return null
    } else {
      const t1 = (-BOX - o) / comp
      const t2 = (BOX - o) / comp
      tMin = Math.max(tMin, Math.min(t1, t2))
      tMax = Math.min(tMax, Math.max(t1, t2))
    }
  }
  if (tMax - tMin <= 1e-5) return null
  return [
    { x: p0.x + d.x * tMin, y: p0.y + d.y * tMin, z: p0.z + d.z * tMin },
    { x: p0.x + d.x * tMax, y: p0.y + d.y * tMax, z: p0.z + d.z * tMax },
  ]
}

// 12 edges of [-BOX, BOX]^3 paired with the 2 adjacent face normals for clean back/front edge layering
const CUBE_CORNERS: Vec3[] = [
  { x: -BOX, y: -BOX, z: -BOX }, // 0
  { x: -BOX, y: -BOX, z: BOX }, // 1
  { x: -BOX, y: BOX, z: -BOX }, // 2
  { x: -BOX, y: BOX, z: BOX }, // 3
  { x: BOX, y: -BOX, z: -BOX }, // 4
  { x: BOX, y: -BOX, z: BOX }, // 5
  { x: BOX, y: BOX, z: -BOX }, // 6
  { x: BOX, y: BOX, z: BOX }, // 7
]

const CUBE_EDGE_DEFS: { a: number; b: number; f1: Vec3; f2: Vec3 }[] = [
  // z-edges
  { a: 0, b: 1, f1: { x: -1, y: 0, z: 0 }, f2: { x: 0, y: -1, z: 0 } },
  { a: 2, b: 3, f1: { x: -1, y: 0, z: 0 }, f2: { x: 0, y: 1, z: 0 } },
  { a: 4, b: 5, f1: { x: 1, y: 0, z: 0 }, f2: { x: 0, y: -1, z: 0 } },
  { a: 6, b: 7, f1: { x: 1, y: 0, z: 0 }, f2: { x: 0, y: 1, z: 0 } },
  // y-edges
  { a: 0, b: 2, f1: { x: -1, y: 0, z: 0 }, f2: { x: 0, y: 0, z: -1 } },
  { a: 1, b: 3, f1: { x: -1, y: 0, z: 0 }, f2: { x: 0, y: 0, z: 1 } },
  { a: 4, b: 6, f1: { x: 1, y: 0, z: 0 }, f2: { x: 0, y: 0, z: -1 } },
  { a: 5, b: 7, f1: { x: 1, y: 0, z: 0 }, f2: { x: 0, y: 0, z: 1 } },
  // x-edges
  { a: 0, b: 4, f1: { x: 0, y: -1, z: 0 }, f2: { x: 0, y: 0, z: -1 } },
  { a: 1, b: 5, f1: { x: 0, y: -1, z: 0 }, f2: { x: 0, y: 0, z: 1 } },
  { a: 2, b: 6, f1: { x: 0, y: 1, z: 0 }, f2: { x: 0, y: 0, z: -1 } },
  { a: 3, b: 7, f1: { x: 0, y: 1, z: 0 }, f2: { x: 0, y: 0, z: 1 } },
]

function fmtPlaneEq(row: Vec3Arr, rhs: number): string {
  const vars = ['x', 'y', 'z'] as const
  const parts: string[] = []
  row.forEach((c, idx) => {
    if (Math.abs(c) < 1e-4) return
    const sign = c < 0 ? '−' : '+'
    const mag = Math.abs(c)
    const coef = Math.abs(mag - 1) < 1e-3 ? '' : mag.toFixed(2).replace(/0$/, '')
    if (parts.length === 0) {
      parts.push(`${c < 0 ? '−' : ''}${coef}${vars[idx]}`)
    } else {
      parts.push(` ${sign} ${coef}${vars[idx]}`)
    }
  })
  return `${parts.length ? parts.join('') : '0'} = ${rhs.toFixed(2).replace(/0$/, '')}`
}

const clampZoom = (next: number) => Math.max(0.65, Math.min(1.8, Number(next.toFixed(2))))

export function Planes3DLab({ initialParams }: { initialParams?: Planes3DLabParams }) {
  const [matrix, setMatrix] = useState<Mat3>(initialParams?.matrix ?? PRESETS[0].matrix)
  const [rhs, setRhs] = useState<Vec3Arr>(initialParams?.rhs ?? PRESETS[0].rhs)
  const [visible, setVisible] = useState<[boolean, boolean, boolean]>([true, true, true])
  const [showBox, setShowBox] = useState(true)
  const [showFloor, setShowFloor] = useState(true)
  const [showLines, setShowLines] = useState(true)
  const [showSolution, setShowSolution] = useState(true)
  const [activeStep, setActiveStep] = useState<number | null>(3)

  const [azim, setAzim] = useState(initialParams?.azim ?? -40)
  const [elev, setElev] = useState(initialParams?.elev ?? 24)
  const [zoom, setZoom] = useState(initialParams?.zoom ?? 1)
  const [autoOrbit, setAutoOrbit] = useState(false)

  const svgRef = useRef<SVGSVGElement | null>(null)
  const dragRef = useRef<{ x: number; y: number; az: number; el: number } | null>(null)

  useEffect(() => {
    if (!autoOrbit) return
    let rafId = 0
    const tick = () => {
      setAzim((prev) => (prev + 0.35) % 360)
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [autoOrbit])

  // Non-passive native wheel listener so scroll-to-zoom never scrolls the page
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setZoom((z) => clampZoom(z + (e.deltaY < 0 ? 0.1 : -0.1)))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  function applyStep(stepNum: number) {
    const def = BUILD_STEPS[stepNum - 1]
    if (!def) return
    setActiveStep(stepNum)
    setVisible([...def.visible] as [boolean, boolean, boolean])
    setShowLines(def.lines)
    setShowSolution(def.point)
  }

  function soloPlane(idx: 0 | 1 | 2) {
    setActiveStep(null)
    setVisible([idx === 0, idx === 1, idx === 2])
    setShowLines(false)
    setShowSolution(false)
  }

  const solved = useMemo(() => solveLinear3x3(matrix, rhs), [matrix, rhs])

  const azRad = (azim * Math.PI) / 180
  const elRad = (elev * Math.PI) / 180
  const cosA = Math.cos(azRad)
  const sinA = Math.sin(azRad)
  const cosE = Math.cos(elRad)
  const sinE = Math.sin(elRad)

  // Camera view vector (points toward viewer in world coordinates for back/front cube face classification)
  const viewDir: Vec3 = {
    x: sinA * cosE,
    y: cosA * cosE,
    z: sinE,
  }

  function project(p: Vec3): { sx: number; sy: number; depth: number } {
    const rx = p.x * cosA - p.y * sinA
    const ry = p.x * sinA + p.y * cosA
    const yTilt = ry * sinE - p.z * cosE
    const depth = ry * cosE + p.z * sinE
    const perspective = 8.4 / (8.4 - depth * 0.42)
    const scale = 54 * zoom * perspective
    return {
      sx: 328 + rx * scale,
      sy: 158 + yTilt * scale,
      depth,
    }
  }

  // Exact box-clipped polygons + exact BSP splitting against every other visible plane
  const normals: Vec3[] = matrix.map((r) => ({ x: r[0], y: r[1], z: r[2] }))
  const visibleIndices = ([0, 1, 2] as const).filter((i) => visible[i])

  const bspPolys: { points: string; depth: number; fill: string; opacity: number }[] = []
  const outerBorders: { points: string; stroke: string }[] = []

  for (const pIdx of visibleIndices) {
    const fullPoly = clipPlaneToBox(normals[pIdx], rhs[pIdx])
    if (fullPoly.length < 3) continue
    const col = PLANE_COLORS[pIdx]
    const nHat = normalize(normals[pIdx])
    // Subtle directional lighting variation so plane tilt reads clearly in 3D
    const shade = 0.46 + 0.16 * Math.abs(dot(nHat, viewDir))

    outerBorders.push({
      points: fullPoly
        .map(project)
        .map((c) => `${c.sx.toFixed(1)},${c.sy.toFixed(1)}`)
        .join(' '),
      stroke: col.stroke,
    })

    let frags: Vec3[][] = [fullPoly]
    for (const otherIdx of visibleIndices) {
      if (otherIdx === pIdx) continue
      const nextFrags: Vec3[][] = []
      for (const frag of frags) {
        const pos = clipPolyHalfspace(frag, normals[otherIdx], rhs[otherIdx], true)
        const neg = clipPolyHalfspace(frag, normals[otherIdx], rhs[otherIdx], false)
        if (pos.length >= 3 && polyArea3D(pos) > 1e-4) nextFrags.push(pos)
        if (neg.length >= 3 && polyArea3D(neg) > 1e-4) nextFrags.push(neg)
      }
      if (nextFrags.length > 0) frags = nextFrags
    }

    for (const frag of frags) {
      const proj = frag.map(project)
      const avgDepth = proj.reduce((acc, c) => acc + c.depth, 0) / proj.length
      bspPolys.push({
        points: proj.map((c) => `${c.sx.toFixed(1)},${c.sy.toFixed(1)}`).join(' '),
        depth: avgDepth,
        fill: col.fill,
        opacity: shade,
      })
    }
  }
  bspPolys.sort((a, b) => a.depth - b.depth)

  // Classify 12 bounding-cube edges into back (behind planes) vs front (in front of planes)
  const projCorners = CUBE_CORNERS.map(project)
  const backCubeEdges: { p1: { sx: number; sy: number }; p2: { sx: number; sy: number } }[] = []
  const frontCubeEdges: { p1: { sx: number; sy: number }; p2: { sx: number; sy: number } }[] = []
  for (const edge of CUBE_EDGE_DEFS) {
    const f1Front = dot(edge.f1, viewDir) > 0
    const f2Front = dot(edge.f2, viewDir) > 0
    const item = { p1: projCorners[edge.a], p2: projCorners[edge.b] }
    if (!f1Front && !f2Front) backCubeEdges.push(item)
    else frontCubeEdges.push(item)
  }

  // Pairwise intersection seams clipped flush to [-BOX, BOX]³
  const pairIndices: [number, number][] = [
    [0, 1],
    [1, 2],
    [0, 2],
  ]
  const interLines: { p1: { sx: number; sy: number }; p2: { sx: number; sy: number }; highlight: boolean }[] = []
  if (showLines) {
    for (const [i, j] of pairIndices) {
      if (!visible[i] || !visible[j]) continue
      const seg = planePairLine(normals[i], rhs[i], normals[j], rhs[j])
      if (seg) {
        const isPrimaryLine = i === 0 && j === 1 && (solved.status === 'infinite' || !visible[2])
        interLines.push({
          p1: project(seg[0]),
          p2: project(seg[1]),
          highlight: isPrimaryLine,
        })
      }
    }
  }

  // z = 0 reference floor grid lines inside [-BOX, BOX]²
  const floorLines: { p1: { sx: number; sy: number }; p2: { sx: number; sy: number }; axis: boolean }[] = []
  if (showFloor) {
    for (let k = -2; k <= 2; k++) {
      floorLines.push({
        p1: project({ x: -BOX, y: k, z: 0 }),
        p2: project({ x: BOX, y: k, z: 0 }),
        axis: k === 0,
      })
      floorLines.push({
        p1: project({ x: k, y: -BOX, z: 0 }),
        p2: project({ x: k, y: BOX, z: 0 }),
        axis: k === 0,
      })
    }
  }
  const zSpineA = project({ x: 0, y: 0, z: -BOX })
  const zSpineB = project({ x: 0, y: 0, z: BOX })

  // Cube edge labels (x, y, z + domain endpoints) placed cleanly outside the box
  const lblX = project({ x: 0, y: -BOX - 0.35, z: -BOX - 0.1 })
  const lblY = project({ x: BOX + 0.35, y: 0, z: -BOX - 0.1 })
  const lblZ = project({ x: -BOX - 0.3, y: -BOX - 0.2, z: 0 })
  const lblDomLo = project({ x: -BOX, y: -BOX - 0.25, z: -BOX - 0.08 })
  const lblDomHi = project({ x: BOX, y: -BOX - 0.25, z: -BOX - 0.08 })

  const allThreeVisible = visible[0] && visible[1] && visible[2]
  const inBox =
    solved.solution !== null &&
    Math.abs(solved.solution[0]) <= BOX + 0.05 &&
    Math.abs(solved.solution[1]) <= BOX + 0.05 &&
    Math.abs(solved.solution[2]) <= BOX + 0.05
  const solProj =
    showSolution && allThreeVisible && solved.solution && inBox
      ? project({ x: solved.solution[0], y: solved.solution[1], z: solved.solution[2] })
      : null
  const solFloor =
    showSolution && allThreeVisible && solved.solution && inBox
      ? project({ x: solved.solution[0], y: solved.solution[1], z: 0 })
      : null

  const statusMeta =
    solved.status === 'unique'
      ? { label: 'Unique intersection x*', cls: 'border-amber-400/40 bg-amber-400/15 text-amber-200' }
      : solved.status === 'infinite'
        ? { label: '∞ solutions (shared line)', cls: 'border-teal-400/40 bg-teal-400/15 text-teal-200' }
        : { label: 'Inconsistent (no common point)', cls: 'border-rose-400/40 bg-rose-400/15 text-rose-200' }

  const currentStepDef = activeStep ? BUILD_STEPS[activeStep - 1] : null

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#04060A] p-3">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className={`rounded-full border px-2 py-0.5 font-medium ${statusMeta.cls}`}>{statusMeta.label}</span>
          <div className="flex flex-wrap items-center gap-1">
            {CAMERA_VIEWS.map((v) => (
              <button
                key={v.label}
                type="button"
                onClick={() => {
                  setAutoOrbit(false)
                  setAzim(v.azim)
                  setElev(v.elev)
                }}
                className="rounded border border-slate-800 bg-slate-900/80 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-sky-500 hover:text-sky-200"
              >
                {v.label}
              </button>
            ))}
            <span className="mx-0.5 text-slate-700">|</span>
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z - 0.15))}
              className="rounded border border-slate-700 bg-slate-900/80 px-1.5 py-0.5 text-slate-200 hover:border-sky-500"
              aria-label="Zoom out"
            >
              −
            </button>
            <span className="w-8 text-center font-mono text-[10px] text-slate-300">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z + 0.15))}
              className="rounded border border-slate-700 bg-slate-900/80 px-1.5 py-0.5 text-slate-200 hover:border-sky-500"
              aria-label="Zoom in"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => setAutoOrbit((o) => !o)}
              className={`rounded border px-2 py-0.5 text-[10px] font-medium ${
                autoOrbit
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-slate-500'
              }`}
            >
              {autoOrbit ? 'Orbiting' : 'Auto-orbit'}
            </button>
          </div>
        </div>

        <svg
          ref={svgRef}
          viewBox="0 0 640 310"
          className="h-auto w-full touch-none cursor-grab select-none active:cursor-grabbing"
          role="img"
          aria-label="Interactive 3D linear system of three planes clipped to a shared bounding cube"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            setAutoOrbit(false)
            dragRef.current = { x: e.clientX, y: e.clientY, az: azim, el: elev }
          }}
          onPointerMove={(e) => {
            const d = dragRef.current
            if (!d) return
            setAzim(d.az + (e.clientX - d.x) * 0.55)
            setElev(Math.max(-65, Math.min(78, d.el + (e.clientY - d.y) * 0.4)))
          }}
          onPointerUp={() => {
            dragRef.current = null
          }}
          onPointerCancel={() => {
            dragRef.current = null
          }}
        >
          <defs>
            <filter id="planes3d-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Back bounding-cube edges (drawn behind planes) */}
          {showBox &&
            backCubeEdges.map((e, idx) => (
              <line
                key={`be-${idx}`}
                x1={e.p1.sx}
                y1={e.p1.sy}
                x2={e.p2.sx}
                y2={e.p2.sy}
                stroke="#475569"
                strokeOpacity="0.45"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
            ))}

          {/* z = 0 reference floor plane & central z spine */}
          {showFloor && (
            <>
              {floorLines.map((ln, idx) => (
                <line
                  key={`fl-${idx}`}
                  x1={ln.p1.sx}
                  y1={ln.p1.sy}
                  x2={ln.p2.sx}
                  y2={ln.p2.sy}
                  stroke={ln.axis ? '#64748B' : '#334155'}
                  strokeOpacity={ln.axis ? '0.45' : '0.28'}
                  strokeWidth={ln.axis ? '1.1' : '0.7'}
                />
              ))}
              <line
                x1={zSpineA.sx}
                y1={zSpineA.sy}
                x2={zSpineB.sx}
                y2={zSpineB.sy}
                stroke="#64748B"
                strokeOpacity="0.38"
                strokeWidth="1.1"
              />
            </>
          )}

          {/* Depth-sorted exact BSP plane fragments (razor-sharp seams, zero stair-stepping) */}
          {bspPolys.map((poly, idx) => (
            <polygon
              key={`bsp-${idx}`}
              points={poly.points}
              fill={poly.fill}
              fillOpacity={poly.opacity.toFixed(2)}
              stroke="none"
            />
          ))}

          {/* Flush outer plane edges resting on the bounding cube walls */}
          {outerBorders.map((b, idx) => (
            <polygon
              key={`rim-${idx}`}
              points={b.points}
              fill="none"
              stroke={b.stroke}
              strokeOpacity="0.88"
              strokeWidth="1.5"
            />
          ))}

          {/* Exact pairwise intersection seams inside [-2, 2]³ */}
          {interLines.map((ln, idx) => (
            <line
              key={`seam-${idx}`}
              x1={ln.p1.sx}
              y1={ln.p1.sy}
              x2={ln.p2.sx}
              y2={ln.p2.sy}
              stroke={ln.highlight ? '#F9DC5C' : '#F8FAFC'}
              strokeOpacity={ln.highlight ? 0.96 : 0.72}
              strokeWidth={ln.highlight ? 2.6 : 1.3}
              filter={ln.highlight ? 'url(#planes3d-glow)' : undefined}
            />
          ))}

          {/* Front bounding-cube edges & domain labels */}
          {showBox && (
            <>
              {frontCubeEdges.map((e, idx) => (
                <line
                  key={`fe-${idx}`}
                  x1={e.p1.sx}
                  y1={e.p1.sy}
                  x2={e.p2.sx}
                  y2={e.p2.sy}
                  stroke="#94A3B8"
                  strokeOpacity="0.58"
                  strokeWidth="1.15"
                />
              ))}
              <text x={lblX.sx} y={lblX.sy} fill="#94A3B8" fontSize="12" fontStyle="italic" fontFamily={MATH_FONT}>
                x
              </text>
              <text x={lblY.sx} y={lblY.sy} fill="#94A3B8" fontSize="12" fontStyle="italic" fontFamily={MATH_FONT}>
                y
              </text>
              <text x={lblZ.sx} y={lblZ.sy} fill="#94A3B8" fontSize="12" fontStyle="italic" fontFamily={MATH_FONT}>
                z
              </text>
              <text x={lblDomLo.sx} y={lblDomLo.sy} fill="#64748B" fontSize="9.5" fontFamily={MATH_FONT}>
                −2
              </text>
              <text x={lblDomHi.sx} y={lblDomHi.sy} fill="#64748B" fontSize="9.5" fontFamily={MATH_FONT}>
                2
              </text>
            </>
          )}

          {/* Glowing unique intersection point x* */}
          {solProj && solFloor && (
            <>
              <line
                x1={solProj.sx}
                y1={solProj.sy}
                x2={solFloor.sx}
                y2={solFloor.sy}
                stroke="#F9DC5C"
                strokeOpacity="0.7"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <circle cx={solProj.sx} cy={solProj.sy} r="6.2" fill="#F9DC5C" filter="url(#planes3d-glow)" />
              <circle cx={solProj.sx} cy={solProj.sy} r="2.6" fill="#FFFFFF" />
              <text
                x={solProj.sx + 10}
                y={solProj.sy - 6}
                fill="#F9DC5C"
                fontSize="13"
                fontStyle="italic"
                fontFamily={MATH_FONT}
              >
                x*
              </text>
            </>
          )}

          {/* Active plane equations */}
          {visible[0] && (
            <text x={16} y={24} fill="#38BDF8" fontSize="11.5" fontFamily={MATH_FONT}>
              P₁: {fmtPlaneEq(matrix[0], rhs[0])}
            </text>
          )}
          {visible[1] && (
            <text x={16} y={40} fill="#F0AC5F" fontSize="11.5" fontFamily={MATH_FONT}>
              P₂: {fmtPlaneEq(matrix[1], rhs[1])}
            </text>
          )}
          {visible[2] && (
            <text x={16} y={56} fill="#C084FC" fontSize="11.5" fontFamily={MATH_FONT}>
              P₃: {fmtPlaneEq(matrix[2], rhs[2])}
            </text>
          )}
          <text x={624} y={298} textAnchor="end" fill="#64748B" fontSize="10" fontFamily={MATH_FONT}>
            Domain [-2, 2]³ · Drag to rotate · Scroll to zoom
          </text>
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#0D1322] px-3 py-2 font-mono text-xs text-slate-200 sm:grid-cols-3">
          <div>
            <span className="text-slate-400">det(A) = </span>
            <span className={solved.rankA < 3 ? 'text-rose-300' : 'text-sky-300'}>{solved.det.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-slate-400">rank(A) / rank([A|b]) = </span>
            <span className="text-teal-300">
              {solved.rankA} / {solved.rankAug}
            </span>
          </div>
          <div>
            <span className="text-slate-400">x* = </span>
            <span className="text-amber-300">
              {solved.solution
                ? `(${solved.solution.map((v) => v.toFixed(2)).join(', ')})`
                : solved.status === 'infinite'
                  ? '1D line (1 free var)'
                  : '∅ (none)'}
            </span>
          </div>
        </div>
      </div>

      {/* Step-by-step component inspector */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/80 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Inspect components one by one
              {currentStepDef && <span className="ml-2 font-normal text-slate-500">— {currentStepDef.desc}</span>}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={activeStep === 1}
                onClick={() => applyStep(activeStep ? Math.max(1, activeStep - 1) : 1)}
                className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                ← Prev
              </button>
              <button
                type="button"
                disabled={activeStep === 3}
                onClick={() => applyStep(activeStep ? Math.min(3, activeStep + 1) : 3)}
                className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {BUILD_STEPS.map((s) => (
              <button
                key={s.step}
                type="button"
                onClick={() => applyStep(s.step)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                  activeStep === s.step
                    ? 'border-sky-500 bg-sky-50 text-sky-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                {s.label}
              </button>
            ))}
            <span className="mx-1 text-xs text-slate-300">|</span>
            <button
              type="button"
              onClick={() => setShowBox((v) => !v)}
              className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                showBox ? 'border-slate-400 bg-slate-100 text-slate-800' : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              Box
            </button>
            <button
              type="button"
              onClick={() => setShowFloor((v) => !v)}
              className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                showFloor ? 'border-slate-400 bg-slate-100 text-slate-800' : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              Floor z=0
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveStep(null)
                setShowLines((v) => !v)
              }}
              className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                showLines ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              Seams
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveStep(null)
                setShowSolution((v) => !v)
              }}
              className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                showSolution ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              Point x*
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setMatrix(p.matrix)
                  setRhs([...p.rhs] as Vec3Arr)
                  applyStep(3)
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-sky-400 hover:bg-sky-50 hover:text-sky-800"
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setAutoOrbit(false)
              setAzim(-40)
              setElev(24)
              setZoom(1)
            }}
            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
          >
            Reset camera
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {([0, 1, 2] as const).map((i) => (
            <div key={i} className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
              <div className="mb-1 flex items-center justify-between gap-1 text-xs">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveStep(null)
                      setVisible((prev) => {
                        const next = [...prev] as [boolean, boolean, boolean]
                        next[i] = !next[i]
                        return next
                      })
                    }}
                    className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                      visible[i] ? PLANE_COLORS[i].activeCls : 'border-slate-300 bg-white text-slate-400 line-through'
                    }`}
                  >
                    {PLANE_COLORS[i].name}
                  </button>
                  <button
                    type="button"
                    onClick={() => soloPlane(i)}
                    className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-500 hover:border-sky-400 hover:text-sky-700"
                    title={`Show only ${PLANE_COLORS[i].name}`}
                  >
                    Solo
                  </button>
                </div>
                <span className="font-mono text-[11px] text-slate-600">b{i + 1} = {rhs[i].toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={-2.2}
                max={2.2}
                step={0.1}
                value={rhs[i]}
                onChange={(e) => {
                  const val = Number(e.target.value)
                  setRhs((prev) => {
                    const next = [...prev] as Vec3Arr
                    next[i] = val
                    return next
                  })
                }}
                className="w-full accent-sky-600"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
