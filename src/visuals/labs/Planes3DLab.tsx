/** Interactive Lab 7: Drag-to-orbit, scroll-to-zoom 3D Linear System (3 Intersecting Planes in R³). */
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

const MATH_FONT = "'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif"

const PLANE_COLORS = [
  { name: 'P₁', stroke: '#58C4DD', fill: '#58C4DD', badge: 'text-sky-300 border-sky-500/40 bg-sky-500/10' },
  { name: 'P₂', stroke: '#5CD0B3', fill: '#5CD0B3', badge: 'text-teal-300 border-teal-500/40 bg-teal-500/10' },
  { name: 'P₃', stroke: '#FC6255', fill: '#FC6255', badge: 'text-rose-300 border-rose-500/40 bg-rose-500/10' },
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
      [1, 0.5, 0.4],
      [-0.4, 1, 0.3],
      [0.2, -0.3, 1],
    ],
    rhs: [1.2, 0.8, 0.7],
  },
  {
    id: 'line',
    label: 'Line (∞ solutions)',
    matrix: [
      [1, 0.5, 0.4],
      [-0.4, 1, 0.3],
      [0.6, 1.5, 0.7],
    ],
    rhs: [0.6, 0.4, 1.0],
  },
  {
    id: 'parallel',
    label: 'Parallel (no solution)',
    matrix: [
      [1, 0.5, 0.4],
      [-0.4, 1, 0.3],
      [1, 0.5, 0.4],
    ],
    rhs: [1.1, 0.5, -1.1],
  },
  {
    id: 'prism',
    label: 'Triangular prism',
    matrix: [
      [1, 0.5, 0.4],
      [-0.4, 1, 0.3],
      [0.6, 1.5, 0.7],
    ],
    rhs: [0.9, 0.6, -0.7],
  },
]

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

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z)
  return len < 1e-9 ? { x: 0, y: 0, z: 1 } : { x: v.x / len, y: v.y / len, z: v.z / len }
}

/** Intersect two planes n1·x = b1, n2·x = b2 and clip the resulting 3D line to [-box, box]³. */
function planePairLine(n1: Vec3, b1: number, n2: Vec3, b2: number, box = 2.05): [Vec3, Vec3] | null {
  const dir = cross(n1, n2)
  const dirLen2 = dot(dir, dir)
  if (dirLen2 < 1e-6) return null
  // Point on line closest to origin: p0 = ((b1*(n2·n2) - b2*(n1·n2))*n1 + (b2*(n1·n1) - b1*(n1·n2))*n2) / |n1 x n2|^2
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

  // Liang-Barsky clip to [-box, box]^3
  let tMin = -10
  let tMax = 10
  const axes: [number, number][] = [
    [p0.x, d.x],
    [p0.y, d.y],
    [p0.z, d.z],
  ]
  for (const [o, comp] of axes) {
    if (Math.abs(comp) < 1e-8) {
      if (o < -box || o > box) return null
    } else {
      const t1 = (-box - o) / comp
      const t2 = (box - o) / comp
      tMin = Math.max(tMin, Math.min(t1, t2))
      tMax = Math.min(tMax, Math.max(t1, t2))
    }
  }
  if (tMin >= tMax) return null
  return [
    { x: p0.x + d.x * tMin, y: p0.y + d.y * tMin, z: p0.z + d.z * tMin },
    { x: p0.x + d.x * tMax, y: p0.y + d.y * tMax, z: p0.z + d.z * tMax },
  ]
}

function fmtPlaneEq(row: Vec3Arr, rhs: number): string {
  const vars = ['x', 'y', 'z'] as const
  const parts: string[] = []
  row.forEach((c, idx) => {
    if (Math.abs(c) < 1e-4) return
    const sign = c < 0 ? '−' : '+'
    const mag = Math.abs(c)
    const coef = Math.abs(mag - 1) < 1e-3 ? '' : mag.toFixed(1)
    if (parts.length === 0) {
      parts.push(`${c < 0 ? '−' : ''}${coef}${vars[idx]}`)
    } else {
      parts.push(` ${sign} ${coef}${vars[idx]}`)
    }
  })
  return `${parts.length ? parts.join('') : '0'} = ${rhs.toFixed(1)}`
}

export function Planes3DLab({ initialParams }: { initialParams?: Planes3DLabParams }) {
  const [matrix, setMatrix] = useState<Mat3>(initialParams?.matrix ?? PRESETS[0].matrix)
  const [rhs, setRhs] = useState<Vec3Arr>(initialParams?.rhs ?? PRESETS[0].rhs)
  const [visible, setVisible] = useState<[boolean, boolean, boolean]>([true, true, true])
  const [azim, setAzim] = useState(initialParams?.azim ?? -42)
  const [elev, setElev] = useState(initialParams?.elev ?? 24)
  const [zoom, setZoom] = useState(initialParams?.zoom ?? 1)
  const [autoOrbit, setAutoOrbit] = useState(false)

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

  const solved = useMemo(() => solveLinear3x3(matrix, rhs), [matrix, rhs])

  const azRad = (azim * Math.PI) / 180
  const elRad = (elev * Math.PI) / 180
  const cosA = Math.cos(azRad)
  const sinA = Math.sin(azRad)
  const cosE = Math.cos(elRad)
  const sinE = Math.sin(elRad)

  // Center camera around unique solution when close to origin
  const center: Vec3 =
    solved.solution && Math.hypot(...solved.solution) <= 2.2
      ? { x: solved.solution[0] * 0.45, y: solved.solution[1] * 0.45, z: solved.solution[2] * 0.45 }
      : { x: 0, y: 0, z: 0 }

  function project(p: Vec3): { sx: number; sy: number; depth: number } {
    const px = p.x - center.x
    const py = p.y - center.y
    const pz = p.z - center.z
    const rx = px * cosA - py * sinA
    const ry = px * sinA + py * cosA
    const yTilt = ry * sinE - pz * cosE
    const depth = ry * cosE + pz * sinE
    const perspective = 7.2 / (7.2 - depth * 0.42)
    const scale = 64 * zoom * perspective
    return {
      sx: 320 + rx * scale,
      sy: 156 + yTilt * scale,
      depth,
    }
  }

  // Subdivide each visible plane into 7x7 painter-sorted quads so plane intersections slice cleanly
  const quads: { points: string; depth: number; fill: string; stroke: string }[] = []
  const subN = 7
  const halfExtent = 1.75
  const step = (2 * halfExtent) / subN

  const normals: Vec3[] = matrix.map((r) => ({ x: r[0], y: r[1], z: r[2] }))

  for (let pIdx = 0; pIdx < 3; pIdx++) {
    if (!visible[pIdx]) continue
    const n = normals[pIdx]
    const nLen2 = dot(n, n)
    if (nLen2 < 1e-6) continue
    const nHat = normalize(n)
    // Project anchor point onto plane so patch centers cleanly near the intersection
    const tShift = (rhs[pIdx] - dot(n, center)) / nLen2
    const p0: Vec3 = {
      x: center.x + tShift * n.x,
      y: center.y + tShift * n.y,
      z: center.z + tShift * n.z,
    }
    const helper: Vec3 = Math.abs(nHat.z) < 0.85 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }
    const uVec = normalize(cross(nHat, helper))
    const vVec = normalize(cross(nHat, uVec))
    const col = PLANE_COLORS[pIdx]

    const gridPts: Vec3[][] = []
    for (let i = 0; i <= subN; i++) {
      const rowPts: Vec3[] = []
      const u = -halfExtent + i * step
      for (let j = 0; j <= subN; j++) {
        const v = -halfExtent + j * step
        rowPts.push({
          x: p0.x + u * uVec.x + v * vVec.x,
          y: p0.y + u * uVec.y + v * vVec.y,
          z: p0.z + u * uVec.z + v * vVec.z,
        })
      }
      gridPts.push(rowPts)
    }

    for (let i = 0; i < subN; i++) {
      for (let j = 0; j < subN; j++) {
        const corners = [gridPts[i][j], gridPts[i + 1][j], gridPts[i + 1][j + 1], gridPts[i][j + 1]]
        const proj = corners.map(project)
        const avgDepth = (proj[0].depth + proj[1].depth + proj[2].depth + proj[3].depth) / 4
        quads.push({
          points: proj.map((c) => `${c.sx.toFixed(1)},${c.sy.toFixed(1)}`).join(' '),
          depth: avgDepth,
          fill: col.fill,
          stroke: col.stroke,
        })
      }
    }
  }
  quads.sort((a, b) => a.depth - b.depth)

  // Pairwise intersection lines between visible planes
  const pairIndices: [number, number][] = [
    [0, 1],
    [1, 2],
    [0, 2],
  ]
  const interLines: { p1: { sx: number; sy: number }; p2: { sx: number; sy: number }; highlight: boolean }[] = []
  for (const [i, j] of pairIndices) {
    if (!visible[i] || !visible[j]) continue
    const seg = planePairLine(normals[i], rhs[i], normals[j], rhs[j], 2.15)
    if (seg) {
      interLines.push({
        p1: project(seg[0]),
        p2: project(seg[1]),
        highlight: solved.status === 'infinite' && i === 0 && j === 1,
      })
    }
  }

  // Axes
  const orig = project({ x: 0, y: 0, z: 0 })
  const axX = project({ x: 2.35, y: 0, z: 0 })
  const axY = project({ x: 0, y: 2.35, z: 0 })
  const axZ = project({ x: 0, y: 0, z: 2.35 })

  const solProj = solved.solution
    ? project({ x: solved.solution[0], y: solved.solution[1], z: solved.solution[2] })
    : null
  const solFloor = solved.solution ? project({ x: solved.solution[0], y: solved.solution[1], z: 0 }) : null

  const statusMeta =
    solved.status === 'unique'
      ? { label: 'Unique intersection x*', cls: 'border-amber-400/40 bg-amber-400/15 text-amber-200' }
      : solved.status === 'infinite'
        ? { label: '∞ solutions (shared line)', cls: 'border-teal-400/40 bg-teal-400/15 text-teal-200' }
        : { label: 'Inconsistent (no common point)', cls: 'border-rose-400/40 bg-rose-400/15 text-rose-200' }

  const clampZoom = (next: number) => Math.max(0.65, Math.min(1.8, Number(next.toFixed(2))))

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#04060A] p-3">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className={`rounded-full border px-2 py-0.5 font-medium ${statusMeta.cls}`}>{statusMeta.label}</span>
          <div className="flex items-center gap-1.5">
            <span className="hidden sm:inline">Drag to orbit · Scroll to zoom</span>
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z - 0.15))}
              className="rounded border border-slate-700 bg-slate-900/80 px-1.5 py-0.5 text-slate-200 hover:border-sky-500"
              aria-label="Zoom out"
            >
              −
            </button>
            <span className="w-9 text-center font-mono text-[10px] text-slate-300">{Math.round(zoom * 100)}%</span>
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
          viewBox="0 0 640 296"
          className="h-auto w-full cursor-grab select-none active:cursor-grabbing"
          role="img"
          aria-label="Interactive 3D linear system of three planes in R3"
          onWheel={(e) => {
            e.preventDefault()
            setZoom((z) => clampZoom(z + (e.deltaY < 0 ? 0.1 : -0.1)))
          }}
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
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* 3D coordinate axes */}
          <line x1={orig.sx} y1={orig.sy} x2={axX.sx} y2={axX.sy} stroke="#64748B" strokeWidth="1.4" />
          <line x1={orig.sx} y1={orig.sy} x2={axY.sx} y2={axY.sy} stroke="#64748B" strokeWidth="1.4" />
          <line x1={orig.sx} y1={orig.sy} x2={axZ.sx} y2={axZ.sy} stroke="#64748B" strokeWidth="1.4" />
          <text x={axX.sx + 6} y={axX.sy + 4} fill="#94A3B8" fontSize="12" fontStyle="italic" fontFamily={MATH_FONT}>
            x
          </text>
          <text x={axY.sx + 6} y={axY.sy + 4} fill="#94A3B8" fontSize="12" fontStyle="italic" fontFamily={MATH_FONT}>
            y
          </text>
          <text x={axZ.sx + 6} y={axZ.sy + 4} fill="#94A3B8" fontSize="12" fontStyle="italic" fontFamily={MATH_FONT}>
            z
          </text>

          {/* Painter-sorted subdivided plane quads */}
          {quads.map((q, idx) => (
            <polygon
              key={idx}
              points={q.points}
              fill={q.fill}
              fillOpacity="0.28"
              stroke={q.stroke}
              strokeOpacity="0.24"
              strokeWidth="0.6"
            />
          ))}

          {/* Pairwise intersection lines */}
          {interLines.map((ln, idx) => (
            <line
              key={idx}
              x1={ln.p1.sx}
              y1={ln.p1.sy}
              x2={ln.p2.sx}
              y2={ln.p2.sy}
              stroke={ln.highlight ? '#F9DC5C' : '#E2E8F0'}
              strokeOpacity={ln.highlight ? 0.95 : 0.45}
              strokeWidth={ln.highlight ? 2.8 : 1.2}
              strokeDasharray={ln.highlight ? undefined : '4 3'}
              filter={ln.highlight ? 'url(#planes3d-glow)' : undefined}
            />
          ))}

          {/* Unique intersection point */}
          {solProj && solFloor && (
            <>
              <line
                x1={solProj.sx}
                y1={solProj.sy}
                x2={solFloor.sx}
                y2={solFloor.sy}
                stroke="#F9DC5C"
                strokeOpacity="0.65"
                strokeWidth="1.3"
                strokeDasharray="3 3"
              />
              <circle cx={solProj.sx} cy={solProj.sy} r="6" fill="#F9DC5C" filter="url(#planes3d-glow)" />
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

          {/* Legend */}
          <text x={18} y={24} fill="#58C4DD" fontSize="11.5" fontFamily={MATH_FONT}>
            P₁: {fmtPlaneEq(matrix[0], rhs[0])}
          </text>
          <text x={18} y={40} fill="#5CD0B3" fontSize="11.5" fontFamily={MATH_FONT}>
            P₂: {fmtPlaneEq(matrix[1], rhs[1])}
          </text>
          <text x={18} y={56} fill="#FC6255" fontSize="11.5" fontFamily={MATH_FONT}>
            P₃: {fmtPlaneEq(matrix[2], rhs[2])}
          </text>
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#0D1322] px-3 py-2 font-mono text-xs text-slate-200 sm:grid-cols-3">
          <div>
            <span className="text-slate-400">det(A) = </span>
            <span className={Math.abs(solved.det) < 1e-4 ? 'text-rose-300' : 'text-sky-300'}>
              {solved.det.toFixed(2)}
            </span>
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

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setMatrix(p.matrix)
                  setRhs([...p.rhs] as Vec3Arr)
                  setVisible([true, true, true])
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
              setAzim(-42)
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
              <div className="mb-1 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setVisible((prev) => {
                      const next = [...prev] as [boolean, boolean, boolean]
                      next[i] = !next[i]
                      return next
                    })
                  }
                  className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                    visible[i]
                      ? i === 0
                        ? 'border-sky-400 bg-sky-50 text-sky-700'
                        : i === 1
                          ? 'border-teal-400 bg-teal-50 text-teal-700'
                          : 'border-rose-400 bg-rose-50 text-rose-700'
                      : 'border-slate-300 bg-white text-slate-400 line-through'
                  }`}
                >
                  {PLANE_COLORS[i].name}
                </button>
                <span className="font-mono text-[11px] text-slate-600">b{i + 1} = {rhs[i].toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={-2.5}
                max={2.5}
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
