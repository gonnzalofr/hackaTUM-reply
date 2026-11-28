/** Interactive Lab 4: Drag-to-orbit 3D Surface, Partial Slices, Tangent Plane & Gradient. */
import { useRef, useState } from 'react'
import type { Surface3DLabParams } from '../labParams'

type SurfaceId = 'gaussian' | 'bowl' | 'saddle'

interface SurfaceDef {
  label: string
  formula: string
  f: (x: number, y: number) => number
  fx: (x: number, y: number) => number
  fy: (x: number, y: number) => number
}

const SURFACES: Record<SurfaceId, SurfaceDef> = {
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

interface Vec3 {
  x: number
  y: number
  z: number
}

export function Surface3DLab({ initialParams }: { initialParams?: Surface3DLabParams }) {
  const [surfaceId, setSurfaceId] = useState<SurfaceId>(initialParams?.surfaceId ?? 'gaussian')
  const [azim, setAzim] = useState(initialParams?.azim ?? -46)
  const [elev, setElev] = useState(initialParams?.elev ?? 28)
  const [x0, setX0] = useState(initialParams?.x0 ?? 0.85)
  const [y0, setY0] = useState(initialParams?.y0 ?? -0.75)

  const dragRef = useRef<{ x: number; y: number; az: number; el: number } | null>(null)
  const surf = SURFACES[surfaceId]

  const azRad = (azim * Math.PI) / 180
  const elRad = (elev * Math.PI) / 180
  const cosA = Math.cos(azRad)
  const sinA = Math.sin(azRad)
  const cosE = Math.cos(elRad)
  const sinE = Math.sin(elRad)

  function project(p: Vec3): { sx: number; sy: number; depth: number } {
    // Rotate around Z (azimuth), then tilt by elevation
    const rx = p.x * cosA - p.y * sinA
    const ry = p.x * sinA + p.y * cosA
    const rz = p.z - 0.9
    const yTilt = ry * sinE - rz * cosE
    const depth = ry * cosE + rz * sinE
    const perspective = 6.8 / (6.8 - depth * 0.42)
    return {
      sx: 320 + rx * 68 * perspective,
      sy: 158 + yTilt * 68 * perspective,
      depth,
    }
  }

  // Build painter-sorted surface quads
  const gridN = 12
  const range = 2.0
  const step = (2 * range) / gridN
  const quads: { points: string; depth: number; fill: string }[] = []

  for (let i = 0; i < gridN; i++) {
    for (let j = 0; j < gridN; j++) {
      const u0 = -range + i * step
      const v0 = -range + j * step
      const corners: Vec3[] = [
        { x: u0, y: v0, z: surf.f(u0, v0) },
        { x: u0 + step, y: v0, z: surf.f(u0 + step, v0) },
        { x: u0 + step, y: v0 + step, z: surf.f(u0 + step, v0 + step) },
        { x: u0, y: v0 + step, z: surf.f(u0, v0 + step) },
      ]
      const projected = corners.map(project)
      const avgZ = (corners[0].z + corners[1].z + corners[2].z + corners[3].z) / 4
      const avgDepth = (projected[0].depth + projected[1].depth + projected[2].depth + projected[3].depth) / 4
      const t = Math.max(0, Math.min(1, avgZ / 2.3))
      const hue = Math.round(218 - t * 32)
      const light = Math.round(24 + t * 28)
      quads.push({
        points: projected.map((c) => `${c.sx.toFixed(1)},${c.sy.toFixed(1)}`).join(' '),
        depth: avgDepth,
        fill: `hsl(${hue}, 74%, ${light}%)`,
      })
    }
  }
  quads.sort((a, b) => a.depth - b.depth)

  // Slice curves through (x0, y0)
  const sliceSamples = 32
  const xSlicePts = Array.from({ length: sliceSamples + 1 }, (_, i) => {
    const u = -range + (i / sliceSamples) * (2 * range)
    const p = project({ x: u, y: y0, z: surf.f(u, y0) })
    return `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`
  }).join(' ')

  const ySlicePts = Array.from({ length: sliceSamples + 1 }, (_, i) => {
    const v = -range + (i / sliceSamples) * (2 * range)
    const p = project({ x: x0, y: v, z: surf.f(x0, v) })
    return `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`
  }).join(' ')

  // Tangent plane patch at (x0, y0)
  const z0 = surf.f(x0, y0)
  const dfx = surf.fx(x0, y0)
  const dfy = surf.fy(x0, y0)
  const gradMag = Math.hypot(dfx, dfy)
  const patch = 0.65
  const tanCorners = [
    { x: x0 - patch, y: y0 - patch, z: z0 + dfx * -patch + dfy * -patch },
    { x: x0 + patch, y: y0 - patch, z: z0 + dfx * patch + dfy * -patch },
    { x: x0 + patch, y: y0 + patch, z: z0 + dfx * patch + dfy * patch },
    { x: x0 - patch, y: y0 + patch, z: z0 + dfx * -patch + dfy * patch },
  ].map(project)
  const tanPoints = tanCorners.map((c) => `${c.sx.toFixed(1)},${c.sy.toFixed(1)}`).join(' ')

  const pSurf = project({ x: x0, y: y0, z: z0 })
  const pFloor = project({ x: x0, y: y0, z: 0 })
  const pGrad = project({ x: x0 + dfx * 0.75, y: y0 + dfy * 0.75, z: 0 })

  // 3D coordinate axes
  const orig = project({ x: 0, y: 0, z: 0 })
  const axX = project({ x: 2.35, y: 0, z: 0 })
  const axY = project({ x: 0, y: 2.35, z: 0 })
  const axZ = project({ x: 0, y: 0, z: 2.45 })

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#04060A] p-3">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
          <span className="font-mono text-sky-300">{surf.formula}</span>
          <span>Drag canvas to orbit 3D view</span>
        </div>
        <svg
          viewBox="0 0 640 290"
          className="h-auto w-full cursor-grab select-none active:cursor-grabbing"
          role="img"
          aria-label="Interactive 3D mathematical surface with tangent plane and gradient"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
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
          {/* Axes */}
          <line x1={orig.sx} y1={orig.sy} x2={axX.sx} y2={axX.sy} stroke="#64748B" strokeWidth="1.4" />
          <line x1={orig.sx} y1={orig.sy} x2={axY.sx} y2={axY.sy} stroke="#64748B" strokeWidth="1.4" />
          <line x1={orig.sx} y1={orig.sy} x2={axZ.sx} y2={axZ.sy} stroke="#64748B" strokeWidth="1.4" />
          <text x={axX.sx + 6} y={axX.sy + 4} fill="#94A3B8" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">x</text>
          <text x={axY.sx + 6} y={axY.sy + 4} fill="#94A3B8" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">y</text>
          <text x={axZ.sx + 6} y={axZ.sy + 4} fill="#94A3B8" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">z</text>

          {/* Depth-sorted shaded 3D surface */}
          {quads.map((q, idx) => (
            <polygon key={idx} points={q.points} fill={q.fill} fillOpacity="0.72" stroke="#58C4DD" strokeOpacity="0.32" strokeWidth="0.6" />
          ))}

          {/* Partial derivative slice curves */}
          <polyline fill="none" stroke="#2DD4BF" strokeWidth="2.4" points={xSlicePts} />
          <polyline fill="none" stroke="#FB7185" strokeWidth="2.4" points={ySlicePts} />

          {/* Tangent plane patch */}
          <polygon points={tanPoints} fill="#FACC15" fillOpacity="0.32" stroke="#FACC15" strokeWidth="1.5" />

          {/* Drop line & floor gradient vector */}
          <line x1={pSurf.sx} y1={pSurf.sy} x2={pFloor.sx} y2={pFloor.sy} stroke="#FACC15" strokeWidth="1.4" strokeDasharray="4 3" />
          <line x1={pFloor.sx} y1={pFloor.sy} x2={pGrad.sx} y2={pGrad.sy} stroke="#34D399" strokeWidth="3.2" />
          <circle cx={pGrad.sx} cy={pGrad.sy} r="4.5" fill="#34D399" />
          <circle cx={pSurf.sx} cy={pSurf.sy} r="5.5" fill="#FACC15" />

          <text x={18} y={24} fill="#2DD4BF" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">x-slice (∂f/∂x)</text>
          <text x={138} y={24} fill="#FB7185" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">y-slice (∂f/∂y)</text>
          <text x={258} y={24} fill="#FACC15" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">tangent plane</text>
          <text x={368} y={24} fill="#34D399" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">∇f (floor)</text>
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#111A2E] px-3 py-2 font-mono text-xs text-slate-200 sm:grid-cols-3">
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

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(SURFACES) as SurfaceId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setSurfaceId(id)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                  surfaceId === id ? 'border-sky-500 bg-sky-50 text-sky-800' : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {SURFACES[id].label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setAzim(-46)
              setElev(28)
            }}
            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
          >
            Reset camera
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Point x₀</span>
              <span className="font-mono text-slate-500">{x0.toFixed(2)}</span>
            </div>
            <input type="range" min={-1.6} max={1.6} step={0.05} value={x0} onChange={(e) => setX0(Number(e.target.value))} className="mt-1 w-full accent-teal-600" />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Point y₀</span>
              <span className="font-mono text-slate-500">{y0.toFixed(2)}</span>
            </div>
            <input type="range" min={-1.6} max={1.6} step={0.05} value={y0} onChange={(e) => setY0(Number(e.target.value))} className="mt-1 w-full accent-rose-500" />
          </label>
        </div>
      </div>
    </div>
  )
}
