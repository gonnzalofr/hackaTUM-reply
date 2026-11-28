/** Interactive Lab 2: Secant to Tangent Limit & Local Linearity (2WBB0 C2/C3). */
import { useState } from 'react'
import type { DerivativeLabParams } from '../labParams'

type BuiltinFnId = 'cubic' | 'quad' | 'sin' | 'exp'
type FnId = BuiltinFnId | 'custom'

const FUNCTIONS: Record<BuiltinFnId, { label: string; f: (x: number) => number; df: (x: number) => number }> = {
  cubic: {
    label: '0.22x³ − 0.85x + 1.3',
    f: (x) => 0.22 * x ** 3 - 0.85 * x + 1.3,
    df: (x) => 0.66 * x ** 2 - 0.85,
  },
  quad: {
    label: '0.45x² + 0.3',
    f: (x) => 0.45 * x * x + 0.3,
    df: (x) => 0.9 * x,
  },
  sin: {
    label: '1.3·sin(x) + 1.4',
    f: (x) => 1.3 * Math.sin(x) + 1.4,
    df: (x) => 1.3 * Math.cos(x),
  },
  exp: {
    label: '0.65·e^(0.55x)',
    f: (x) => 0.65 * Math.exp(0.55 * x),
    df: (x) => 0.65 * 0.55 * Math.exp(0.55 * x),
  },
}

function buildPolyDef(coeffs: number[]) {
  const [c0 = 0, c1 = 0, c2 = 0, c3 = 0] = coeffs
  return {
    label: `Custom poly [${coeffs.map((c) => c.toFixed(1)).join(', ')}]`,
    f: (x: number) => c0 + c1 * x + c2 * x * x + c3 * x ** 3,
    df: (x: number) => c1 + 2 * c2 * x + 3 * c3 * x * x,
  }
}

export function DerivativeLab({ initialParams }: { initialParams?: DerivativeLabParams }) {
  const hasCustom = Boolean(initialParams?.customCoeffs && initialParams.customCoeffs.length > 0)
  const [fnId, setFnId] = useState<FnId>(initialParams?.fnId ?? (hasCustom ? 'custom' : 'cubic'))
  const [x0, setX0] = useState(initialParams?.x0 ?? 0.75)
  const [h, setH] = useState(initialParams?.h ?? 1.2)
  const [showDeriv, setShowDeriv] = useState(initialParams?.showDeriv ?? true)

  const customDef = hasCustom ? buildPolyDef(initialParams!.customCoeffs!) : null
  const { f, df } = fnId === 'custom' && customDef ? customDef : FUNCTIONS[fnId === 'custom' ? 'cubic' : fnId]
  const y0 = f(x0)
  const x1 = x0 + h
  const y1 = f(x1)
  const secSlope = Math.abs(h) > 1e-5 ? (y1 - y0) / h : df(x0)
  const trueSlope = df(x0)
  const err = Math.abs(secSlope - trueSlope)

  // Map x in [-3, 3.4], y in [-1.5, 4.0] -> SVG 640 x 280
  const xMin = -3
  const xMax = 3.4
  const yMin = -1.5
  const yMax = 4.0
  const sx = (x: number) => 42 + ((x - xMin) / (xMax - xMin)) * 565
  const sy = (y: number) => 252 - ((y - yMin) / (yMax - yMin)) * 224

  const samples = 120
  const curvePts = Array.from({ length: samples + 1 }, (_, i) => {
    const x = xMin + (i / samples) * (xMax - xMin)
    return `${sx(x).toFixed(1)},${sy(f(x)).toFixed(1)}`
  }).join(' ')

  const derivPts = Array.from({ length: samples + 1 }, (_, i) => {
    const x = xMin + (i / samples) * (xMax - xMin)
    return `${sx(x).toFixed(1)},${sy(df(x)).toFixed(1)}`
  }).join(' ')

  const lineEndpoints = (slope: number) => {
    const xa = x0 - 2.2
    const xb = x0 + 2.2
    return {
      x1: sx(xa),
      y1: sy(y0 + slope * (xa - x0)),
      x2: sx(xb),
      y2: sy(y0 + slope * (xb - x0)),
    }
  }
  const secLine = lineEndpoints(secSlope)
  const tanLine = lineEndpoints(trueSlope)

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#04060A] p-3">
        <svg viewBox="0 0 640 280" className="h-auto w-full select-none" role="img" aria-label="Secant line converging to tangent line">
          {/* Grid lines */}
          {[-2, -1, 0, 1, 2, 3].map((gx) => (
            <line key={`gx-${gx}`} x1={sx(gx)} y1={24} x2={sx(gx)} y2={256} stroke={gx === 0 ? '#64748B' : '#1E293B'} strokeWidth={gx === 0 ? 1.4 : 1} />
          ))}
          {[-1, 0, 1, 2, 3].map((gy) => (
            <line key={`gy-${gy}`} x1={38} y1={sy(gy)} x2={610} y2={sy(gy)} stroke={gy === 0 ? '#64748B' : '#1E293B'} strokeWidth={gy === 0 ? 1.4 : 1} />
          ))}

          {/* Derivative curve f'(x) */}
          {showDeriv && (
            <polyline fill="none" stroke="#34D399" strokeWidth="1.8" strokeDasharray="5 4" opacity="0.75" points={derivPts} />
          )}

          {/* Main function f(x) */}
          <polyline fill="none" stroke="#58C4DD" strokeWidth="3" points={curvePts} />

          {/* True tangent line */}
          <line x1={tanLine.x1} y1={tanLine.y1} x2={tanLine.x2} y2={tanLine.y2} stroke="#34D399" strokeWidth="1.8" opacity="0.65" />

          {/* Δx / Δy triangle */}
          <line x1={sx(x0)} y1={sy(y0)} x2={sx(x1)} y2={sy(y0)} stroke="#2DD4BF" strokeWidth="2.5" />
          <line x1={sx(x1)} y1={sy(y0)} x2={sx(x1)} y2={sy(y1)} stroke="#FB7185" strokeWidth="2.5" />

          {/* Secant line */}
          <line x1={secLine.x1} y1={secLine.y1} x2={secLine.x2} y2={secLine.y2} stroke="#FACC15" strokeWidth="2.6" />

          {/* Points */}
          <circle cx={sx(x0)} cy={sy(y0)} r="5.5" fill="#FACC15" />
          <circle cx={sx(x1)} cy={sy(y1)} r="5" fill="#FB7185" />
          {showDeriv && <circle cx={sx(x0)} cy={sy(trueSlope)} r="4.5" fill="#34D399" />}

          <text x={52} y={24} fill="#58C4DD" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">f(x)</text>
          <text x={94} y={24} fill="#FACC15" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">secant</text>
          <text x={152} y={24} fill="#34D399" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">tangent &amp; f&apos;(x)</text>
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#111A2E] px-3 py-2 font-mono text-xs text-slate-200 sm:grid-cols-3">
          <div>
            <span className="text-slate-400">Secant Δy/Δx = </span>
            <span className="text-amber-300">{secSlope.toFixed(3)}</span>
          </div>
          <div>
            <span className="text-slate-400">True f&apos;(x₀) = </span>
            <span className="text-emerald-300">{trueSlope.toFixed(3)}</span>
          </div>
          <div>
            <span className="text-slate-400">|error| = </span>
            <span className={err < 0.03 ? 'text-emerald-300' : 'text-rose-300'}>{err.toFixed(4)}</span>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {customDef && (
              <button
                type="button"
                onClick={() => setFnId('custom')}
                className={`rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                  fnId === 'custom'
                    ? 'border-sky-500 bg-sky-50 font-semibold text-sky-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                }`}
              >
                {customDef.label}
              </button>
            )}
            {(Object.keys(FUNCTIONS) as BuiltinFnId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setFnId(id)}
                className={`rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                  fnId === id
                    ? 'border-sky-500 bg-sky-50 font-semibold text-sky-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                }`}
              >
                {FUNCTIONS[id].label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={showDeriv} onChange={(e) => setShowDeriv(e.target.checked)} className="accent-emerald-600" />
            Show f&apos;(x)
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Point x₀</span>
              <span className="font-mono text-slate-500">{x0.toFixed(2)}</span>
            </div>
            <input type="range" min={-2.2} max={2.0} step={0.05} value={x0} onChange={(e) => setX0(Number(e.target.value))} className="mt-1 w-full accent-sky-600" />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Step size h → 0</span>
              <span className="font-mono text-slate-500">{h.toFixed(3)}</span>
            </div>
            <input type="range" min={0.002} max={1.6} step={0.002} value={h} onChange={(e) => setH(Number(e.target.value))} className="mt-1 w-full accent-amber-500" />
          </label>
        </div>
      </div>
    </div>
  )
}
