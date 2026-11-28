/** Interactive Lab 4: Drag-to-orbit, scroll-to-zoom 3D Surface with step-by-step component reveal. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Surface3DLabParams } from '../labParams'
import { compileSafeExpr } from '../safeExpr'

type SurfaceId = 'gaussian' | 'bowl' | 'saddle' | 'expr'

interface SurfaceDef {
  label: string
  formula: string
  f: (x: number, y: number) => number
  fx: (x: number, y: number) => number
  fy: (x: number, y: number) => number
}

const MATH_FONT = "'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif"

const PRESET_SURFACES: Record<Exclude<SurfaceId, 'expr'>, SurfaceDef> = {
  gaussian: {
    label: 'Gaussian peak',
    formula: 'z = 2.2·exp(-0.34(x²+y²))',
    f: (x, y) => 2.2 * Math.exp(-0.34 * (x * x + y * y)),
    fx: (x, y) => -0.68 * x * 2.2 * Math.exp(-0.34 * (x * x + y * y)),
    fy: (x, y) => -0.68 * y * 2.2 * Math.exp(-0.34 * (x * x + y * y)),
  },
  bowl: {
    label: 'Paraboloid bowl',
    formula: 'z = 0.24(x²+y²) + 0.2',
    f: (x, y) => 0.24 * (x * x + y * y) + 0.2,
    fx: (x) => 0.48 * x,
    fy: (_, y) => 0.48 * y,
  },
  saddle: {
    label: 'Hyperbolic saddle',
    formula: 'z = 0.26(x²-y²) + 1.1',
    f: (x, y) => 0.26 * (x * x - y * y) + 1.1,
    fx: (x) => 0.52 * x,
    fy: (_, y) => -0.52 * y,
  },
}

const EXPR_EXAMPLES = [
  { label: 'Ripple', expr: 'sin(1.4*x)*cos(1.4*y) + 1.2' },
  { label: 'Radial wave', expr: '0.85*cos(2.1*sqrt(x^2 + y^2)) + 1.1' },
  { label: 'Monkey saddle', expr: '0.18*(x^3 - 3*x*y^2) + 1.1' },
  { label: 'Twin peaks', expr: '1.9*exp(-0.8*((x-0.9)^2+y^2)) + 1.7*exp(-0.8*((x+0.9)^2+y^2))' },
]

const CAMERA_VIEWS = [
  { label: '3/4', azim: -46, elev: 28 },
  { label: 'Top', azim: -45, elev: 76 },
  { label: 'Side', azim: -90, elev: 12 },
] as const

const SURFACE_STEPS = [
  { step: 1, label: '1. Surface', surface: true, xSlice: false, ySlice: false, tangent: false, grad: false },
  { step: 2, label: '2. + Slices', surface: true, xSlice: true, ySlice: true, tangent: false, grad: false },
  { step: 3, label: '3. + Tangent', surface: true, xSlice: true, ySlice: true, tangent: true, grad: false },
  { step: 4, label: '4. + Gradient ∇f', surface: true, xSlice: true, ySlice: true, tangent: true, grad: true },
] as const

interface Vec3 {
  x: number
  y: number
  z: number
}

// Multi-stop height colormap: deep ocean -> cyan -> teal -> gold
const COLOR_STOPS: [number, number, number][] = [
  [28, 117, 138], // #1C758A
  [88, 196, 221], // #58C4DD
  [92, 208, 179], // #5CD0B3
  [249, 220, 92], // #F9DC5C
]

function heightColor(tRaw: number): string {
  const t = Math.max(0, Math.min(1, tRaw))
  const scaled = t * (COLOR_STOPS.length - 1)
  const idx = Math.min(COLOR_STOPS.length - 2, Math.floor(scaled))
  const local = scaled - idx
  const c0 = COLOR_STOPS[idx]
  const c1 = COLOR_STOPS[idx + 1]
  const r = Math.round(c0[0] + (c1[0] - c0[0]) * local)
  const g = Math.round(c0[1] + (c1[1] - c0[1]) * local)
  const b = Math.round(c0[2] + (c1[2] - c0[2]) * local)
  return `rgb(${r},${g},${b})`
}

function clampZ(v: number): number | null {
  if (!Number.isFinite(v) || Math.abs(v) > 5.5) return null
  return Math.max(-2.6, Math.min(3.4, v))
}

const clampZoom = (next: number) => Math.max(0.65, Math.min(1.8, Number(next.toFixed(2))))

export function Surface3DLab({ initialParams }: { initialParams?: Surface3DLabParams }) {
  const [surfaceId, setSurfaceId] = useState<SurfaceId>(initialParams?.surfaceId ?? 'gaussian')
  const [exprInput, setExprInput] = useState(initialParams?.expr ?? 'sin(1.4*x)*cos(1.4*y) + 1.2')
  const [azim, setAzim] = useState(initialParams?.azim ?? -46)
  const [elev, setElev] = useState(initialParams?.elev ?? 28)
  const [zoom, setZoom] = useState(initialParams?.zoom ?? 1)
  const [autoOrbit, setAutoOrbit] = useState(false)
  const [x0, setX0] = useState(initialParams?.x0 ?? 0.85)
  const [y0, setY0] = useState(initialParams?.y0 ?? -0.75)

  // Component visibility toggles & step-by-step reveal
  const [showSurface, setShowSurface] = useState(true)
  const [showXSlice, setShowXSlice] = useState(true)
  const [showYSlice, setShowYSlice] = useState(true)
  const [showTangent, setShowTangent] = useState(true)
  const [showGrad, setShowGrad] = useState(true)
  const [activeStep, setActiveStep] = useState<number | null>(4)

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
    const def = SURFACE_STEPS[stepNum - 1]
    if (!def) return
    setActiveStep(stepNum)
    setShowSurface(def.surface)
    setShowXSlice(def.xSlice)
    setShowYSlice(def.ySlice)
    setShowTangent(def.tangent)
    setShowGrad(def.grad)
  }

  const compiledExpr = useMemo(() => {
    try {
      const fn = compileSafeExpr(exprInput, ['x', 'y'])
      return { fn, error: null as string | null }
    } catch (err) {
      return { fn: null, error: err instanceof Error ? err.message : 'Invalid expression' }
    }
  }, [exprInput])

  const surf: SurfaceDef = useMemo(() => {
    if (surfaceId === 'expr' && compiledExpr.fn) {
      const compiled = compiledExpr.fn
      return {
        label: 'Custom f(x, y)',
        formula: `z = ${compiled.raw}`,
        f: (x, y) => compiled.eval2d(x, y),
        fx: (x, y) => compiled.grad2d(x, y)[0],
        fy: (x, y) => compiled.grad2d(x, y)[1],
      }
    }
    return PRESET_SURFACES[surfaceId === 'expr' ? 'gaussian' : surfaceId]
  }, [surfaceId, compiledExpr])

  const azRad = (azim * Math.PI) / 180
  const elRad = (elev * Math.PI) / 180
  const cosA = Math.cos(azRad)
  const sinA = Math.sin(azRad)
  const cosE = Math.cos(elRad)
  const sinE = Math.sin(elRad)

  function project(p: Vec3): { sx: number; sy: number; depth: number } {
    const rx = p.x * cosA - p.y * sinA
    const ry = p.x * sinA + p.y * cosA
    const rz = p.z - 0.9
    const yTilt = ry * sinE - rz * cosE
    const depth = ry * cosE + rz * sinE
    const perspective = 6.8 / (6.8 - depth * 0.42)
    const scale = 68 * zoom * perspective
    return {
      sx: 320 + rx * scale,
      sy: 158 + yTilt * scale,
      depth,
    }
  }

  const gridN = 14
  const range = 2.0
  const step = (2 * range) / gridN
  const zGrid: (number | null)[][] = []
  let zMin = Number.POSITIVE_INFINITY
  let zMax = Number.NEGATIVE_INFINITY

  for (let i = 0; i <= gridN; i++) {
    const row: (number | null)[] = []
    const u = -range + i * step
    for (let j = 0; j <= gridN; j++) {
      const v = -range + j * step
      const zVal = clampZ(surf.f(u, v))
      row.push(zVal)
      if (zVal !== null) {
        if (zVal < zMin) zMin = zVal
        if (zVal > zMax) zMax = zVal
      }
    }
    zGrid.push(row)
  }
  const zSpan = Math.max(0.4, zMax - zMin)

  const quads: { points: string; depth: number; fill: string }[] = []
  if (showSurface) {
    for (let i = 0; i < gridN; i++) {
      for (let j = 0; j < gridN; j++) {
        const z00 = zGrid[i][j]
        const z10 = zGrid[i + 1][j]
        const z11 = zGrid[i + 1][j + 1]
        const z01 = zGrid[i][j + 1]
        if (z00 === null || z10 === null || z11 === null || z01 === null) continue
        const u0 = -range + i * step
        const v0 = -range + j * step
        const corners: Vec3[] = [
          { x: u0, y: v0, z: z00 },
          { x: u0 + step, y: v0, z: z10 },
          { x: u0 + step, y: v0 + step, z: z11 },
          { x: u0, y: v0 + step, z: z01 },
        ]
        const projected = corners.map(project)
        const avgZ = (z00 + z10 + z11 + z01) / 4
        const avgDepth = (projected[0].depth + projected[1].depth + projected[2].depth + projected[3].depth) / 4
        const t = (avgZ - zMin) / zSpan
        quads.push({
          points: projected.map((c) => `${c.sx.toFixed(1)},${c.sy.toFixed(1)}`).join(' '),
          depth: avgDepth,
          fill: heightColor(t),
        })
      }
    }
    quads.sort((a, b) => a.depth - b.depth)
  }

  const sliceSamples = 36
  function buildSliceSegments(sampleAt: (s: number) => Vec3 | null): string[] {
    const segs: string[] = []
    let curr: string[] = []
    for (let i = 0; i <= sliceSamples; i++) {
      const s = -range + (i / sliceSamples) * (2 * range)
      const pt = sampleAt(s)
      if (pt === null) {
        if (curr.length >= 2) segs.push(curr.join(' '))
        curr = []
      } else {
        const p = project(pt)
        curr.push(`${p.sx.toFixed(1)},${p.sy.toFixed(1)}`)
      }
    }
    if (curr.length >= 2) segs.push(curr.join(' '))
    return segs
  }

  const xSliceSegs = showXSlice
    ? buildSliceSegments((u) => {
        const z = clampZ(surf.f(u, y0))
        return z === null ? null : { x: u, y: y0, z }
      })
    : []
  const ySliceSegs = showYSlice
    ? buildSliceSegments((v) => {
        const z = clampZ(surf.f(x0, v))
        return z === null ? null : { x: x0, y: v, z }
      })
    : []

  const rawZ0 = clampZ(surf.f(x0, y0))
  const z0 = rawZ0 ?? 0
  const dfx = rawZ0 === null ? 0 : surf.fx(x0, y0)
  const dfy = rawZ0 === null ? 0 : surf.fy(x0, y0)
  const gradMag = Math.hypot(dfx, dfy)
  const patch = 0.62
  const tanCorners = [
    { x: x0 - patch, y: y0 - patch, z: z0 + dfx * -patch + dfy * -patch },
    { x: x0 + patch, y: y0 - patch, z: z0 + dfx * patch + dfy * -patch },
    { x: x0 + patch, y: y0 + patch, z: z0 + dfx * patch + dfy * patch },
    { x: x0 - patch, y: y0 + patch, z: z0 + dfx * -patch + dfy * patch },
  ].map(project)
  const tanPoints = tanCorners.map((c) => `${c.sx.toFixed(1)},${c.sy.toFixed(1)}`).join(' ')

  const pSurf = project({ x: x0, y: y0, z: z0 })
  const pFloor = project({ x: x0, y: y0, z: 0 })
  const gradScale = gradMag > 1.8 ? 1.35 / gradMag : 0.72
  const pGrad = project({ x: x0 + dfx * gradScale, y: y0 + dfy * gradScale, z: 0 })

  const orig = project({ x: 0, y: 0, z: 0 })
  const axX = project({ x: 2.35, y: 0, z: 0 })
  const axY = project({ x: 0, y: 2.35, z: 0 })
  const axZ = project({ x: 0, y: 0, z: 2.45 })

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#04060A] p-3">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="text-sky-300" style={{ fontFamily: MATH_FONT }}>
            {surf.formula}
          </span>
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
          viewBox="0 0 640 296"
          className="h-auto w-full touch-none cursor-grab select-none active:cursor-grabbing"
          role="img"
          aria-label="Interactive 3D mathematical surface with tangent plane and gradient"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            setAutoOrbit(false)
            dragRef.current = { x: e.clientX, y: e.clientY, az: azim, el: elev }
          }}
          onPointerMove={(e) => {
            const d = dragRef.current
            if (!d) return
            setAzim(d.az + (e.clientX - d.x) * 0.55)
            setElev(Math.max(8, Math.min(78, d.el + (e.clientY - d.y) * 0.4)))
          }}
          onPointerUp={() => {
            dragRef.current = null
          }}
          onPointerCancel={() => {
            dragRef.current = null
          }}
        >
          <defs>
            <filter id="surf3d-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Axes */}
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

          {/* Depth-sorted shaded 3D surface */}
          {quads.map((q, idx) => (
            <polygon
              key={idx}
              points={q.points}
              fill={q.fill}
              fillOpacity="0.68"
              stroke="#58C4DD"
              strokeOpacity="0.22"
              strokeWidth="0.5"
            />
          ))}

          {/* Partial derivative slice curves */}
          {xSliceSegs.map((pts, i) => (
            <polyline key={`xs-${i}`} fill="none" stroke="#5CD0B3" strokeWidth="2.4" points={pts} />
          ))}
          {ySliceSegs.map((pts, i) => (
            <polyline key={`ys-${i}`} fill="none" stroke="#FC6255" strokeWidth="2.4" points={pts} />
          ))}

          {/* Tangent plane patch */}
          {rawZ0 !== null && showTangent && (
            <polygon points={tanPoints} fill="#F9DC5C" fillOpacity="0.30" stroke="#F9DC5C" strokeWidth="1.5" />
          )}

          {/* Drop line & floor gradient vector */}
          {rawZ0 !== null && showGrad && (
            <>
              <line
                x1={pSurf.sx}
                y1={pSurf.sy}
                x2={pFloor.sx}
                y2={pFloor.sy}
                stroke="#F9DC5C"
                strokeWidth="1.4"
                strokeDasharray="4 3"
              />
              <line
                x1={pFloor.sx}
                y1={pFloor.sy}
                x2={pGrad.sx}
                y2={pGrad.sy}
                stroke="#68E39A"
                strokeWidth="3.2"
                filter="url(#surf3d-glow)"
              />
              <circle cx={pGrad.sx} cy={pGrad.sy} r="4.5" fill="#68E39A" />
            </>
          )}

          {rawZ0 !== null && (showXSlice || showYSlice || showTangent || showGrad) && (
            <circle cx={pSurf.sx} cy={pSurf.sy} r="5.5" fill="#F9DC5C" filter="url(#surf3d-glow)" />
          )}

          {showXSlice && (
            <text x={18} y={24} fill="#5CD0B3" fontSize="11.5" fontFamily={MATH_FONT}>
              x-slice (∂f/∂x)
            </text>
          )}
          {showYSlice && (
            <text x={136} y={24} fill="#FC6255" fontSize="11.5" fontFamily={MATH_FONT}>
              y-slice (∂f/∂y)
            </text>
          )}
          {showTangent && (
            <text x={256} y={24} fill="#F9DC5C" fontSize="11.5" fontFamily={MATH_FONT}>
              tangent plane
            </text>
          )}
          {showGrad && (
            <text x={366} y={24} fill="#68E39A" fontSize="11.5" fontFamily={MATH_FONT}>
              ∇f (floor)
            </text>
          )}
          <text x={622} y={284} textAnchor="end" fill="#64748B" fontSize="10" fontFamily={MATH_FONT}>
            Drag to rotate · Scroll to zoom
          </text>
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#0D1322] px-3 py-2 font-mono text-xs text-slate-200 sm:grid-cols-4">
          <div>
            <span className="text-slate-400">z₀ = </span>
            <span className="text-sky-300">{rawZ0 === null ? 'undef' : z0.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-slate-400">∂f/∂x = </span>
            <span className="text-teal-300">{dfx.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-slate-400">∂f/∂y = </span>
            <span className="text-rose-300">{dfy.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-slate-400">‖∇f‖ = </span>
            <span className="text-emerald-300">{gradMag.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-card bg-card p-3.5 surface-ring">
        {/* Step-by-step component reveal */}
        <div className="space-y-2 rounded-lg bg-surface-2 p-2.5 surface-ring">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-text-secondary">Inspect components one by one</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={activeStep === 1}
                onClick={() => applyStep(activeStep ? Math.max(1, activeStep - 1) : 1)}
                className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-medium text-text-secondary surface-ring hover:bg-selected hover:text-foreground disabled:opacity-40"
              >
                ← Prev
              </button>
              <button
                type="button"
                disabled={activeStep === 4}
                onClick={() => applyStep(activeStep ? Math.min(4, activeStep + 1) : 4)}
                className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-medium text-text-secondary surface-ring hover:bg-selected hover:text-foreground disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {SURFACE_STEPS.map((s) => (
              <button
                key={s.step}
                type="button"
                onClick={() => applyStep(s.step)}
                className={`rounded-md px-2 py-0.5 text-xs font-medium transition duration-160 ease-out ${
                  activeStep === s.step
                    ? 'bg-primary/15 text-link ring-1 ring-primary/50'
                    : 'bg-accent text-text-secondary surface-ring hover:bg-selected hover:text-foreground'
                }`}
              >
                {s.label}
              </button>
            ))}
            <span className="mx-1 text-xs text-text-quaternary">|</span>
            {[
              { label: 'Surface', on: showSurface, toggle: () => setShowSurface((v) => !v) },
              { label: 'x-slice', on: showXSlice, toggle: () => setShowXSlice((v) => !v) },
              { label: 'y-slice', on: showYSlice, toggle: () => setShowYSlice((v) => !v) },
              { label: 'Tangent', on: showTangent, toggle: () => setShowTangent((v) => !v) },
              { label: '∇f', on: showGrad, toggle: () => setShowGrad((v) => !v) },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setActiveStep(null)
                  item.toggle()
                }}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition duration-160 ease-out ${
                  item.on
                    ? 'bg-selected text-foreground surface-ring'
                    : 'bg-accent/50 text-muted-foreground hover:text-foreground'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(PRESET_SURFACES) as Exclude<SurfaceId, 'expr'>[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setSurfaceId(id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition duration-160 ease-out ${
                  surfaceId === id
                    ? 'bg-primary/15 text-link ring-1 ring-primary/50'
                    : 'bg-accent text-text-secondary surface-ring hover:bg-selected hover:text-foreground'
                }`}
              >
                {PRESET_SURFACES[id].label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSurfaceId('expr')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition duration-160 ease-out ${
                surfaceId === 'expr'
                  ? 'bg-primary/15 text-link ring-1 ring-primary/50'
                  : 'bg-accent text-text-secondary surface-ring hover:bg-selected hover:text-foreground'
              }`}
            >
              Custom f(x, y)
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setAutoOrbit(false)
              setAzim(-46)
              setElev(28)
              setZoom(1)
            }}
            className="rounded-md bg-accent px-2.5 py-1 text-xs text-muted-foreground surface-ring hover:bg-selected hover:text-foreground"
          >
            Reset camera
          </button>
        </div>

        {surfaceId === 'expr' && (
          <div className="space-y-2 rounded-lg bg-surface-2 p-2.5 surface-ring">
            <label className="block text-xs">
              <span className="font-medium text-text-secondary">Safe 3D expression z = f(x, y)</span>
              <input
                type="text"
                value={exprInput}
                onChange={(e) => setExprInput(e.target.value)}
                placeholder="sin(1.4*x)*cos(1.4*y) + 1.2"
                className="mt-1 w-full rounded-md border border-input bg-card px-2.5 py-1.5 font-mono text-xs text-foreground placeholder:text-text-quaternary focus:border-ring focus:outline-none"
              />
            </label>
            {compiledExpr.error && (
              <p className="text-[11px] font-medium text-destructive-foreground">Expression error: {compiledExpr.error}</p>
            )}
            <div className="flex flex-wrap gap-1.5">
              {EXPR_EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => setExprInput(ex.expr)}
                  className="rounded-md bg-accent px-2 py-0.5 text-[11px] text-muted-foreground surface-ring hover:bg-selected hover:text-foreground"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-text-secondary">
              <span>Point x₀</span>
              <span className="font-mono text-muted-foreground">{x0.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={-1.6}
              max={1.6}
              step={0.05}
              value={x0}
              onChange={(e) => setX0(Number(e.target.value))}
              className="mt-1 w-full accent-primary"
            />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-text-secondary">
              <span>Point y₀</span>
              <span className="font-mono text-muted-foreground">{y0.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={-1.6}
              max={1.6}
              step={0.05}
              value={y0}
              onChange={(e) => setY0(Number(e.target.value))}
              className="mt-1 w-full accent-primary"
            />
          </label>
        </div>
      </div>
    </div>
  )
}
