/** Interactive Lab 6: Eigenvector Direction Sweep & Orthogonal Projection (5EZA0 Math 1). */
import { useState } from 'react'
import type { EigenProjLabParams } from '../labParams'

type Mode = 'eigen' | 'projection'

interface EigenPreset {
  id: string
  label: string
  m: [number, number, number, number]
}

const EIGEN_PRESETS: EigenPreset[] = [
  { id: 'sym', label: 'Symmetric [[1.75,0.75],[0.75,1.75]]', m: [1.75, 0.75, 0.75, 1.75] },
  { id: 'diag', label: 'Anisotropic [[2.1,0],[0,0.8]]', m: [2.1, 0, 0, 0.8] },
  { id: 'shear', label: 'Shear [[1,1.1],[0,1]]', m: [1, 1.1, 0, 1] },
  { id: 'rot', label: 'Rotation 60° (no real eigen)', m: [0.5, -0.866, 0.866, 0.5] },
]

export function EigenProjLab({ initialParams }: { initialParams?: EigenProjLabParams }) {
  const customPreset: EigenPreset | null = initialParams?.customMatrix
    ? {
        id: 'custom',
        label: `Custom [[${initialParams.customMatrix[0]},${initialParams.customMatrix[1]}],[${initialParams.customMatrix[2]},${initialParams.customMatrix[3]}]]`,
        m: initialParams.customMatrix,
      }
    : null
  const allPresets = customPreset ? [customPreset, ...EIGEN_PRESETS] : EIGEN_PRESETS

  const [mode, setMode] = useState<Mode>(initialParams?.mode ?? 'eigen')
  const [presetId, setPresetId] = useState(customPreset ? 'custom' : 'sym')
  const [angleDeg, setAngleDeg] = useState(initialParams?.angleDeg ?? 20)
  const [uDeg, setUDeg] = useState(initialParams?.uDeg ?? 22)
  const [vx, setVx] = useState(initialParams?.vx ?? 1.2)
  const [vy, setVy] = useState(initialParams?.vy ?? 2.2)

  const cx = 320
  const cy = 145
  const scale = 54
  const pt = (x: number, y: number) => ({ x: cx + x * scale, y: cy - y * scale })

  const preset = allPresets.find((p) => p.id === presetId) ?? allPresets[0]
  const [a, b, c, d] = preset.m

  // Eigen mode calculations
  const rad = (angleDeg * Math.PI) / 180
  const ux = Math.cos(rad)
  const uy = Math.sin(rad)
  const avx = a * ux + b * uy
  const avy = c * ux + d * uy
  const avLen = Math.hypot(avx, avy)
  const cross = Math.abs(ux * avy - uy * avx)
  const dot = ux * avx + uy * avy
  const sinMisalign = avLen > 1e-6 ? cross / avLen : 1
  const misalignDeg = (Math.asin(Math.min(1, sinMisalign)) * 180) / Math.PI
  const isEigen = misalignDeg < 3.0 && avLen > 1e-4

  // Projection mode calculations
  const uRad = (uDeg * Math.PI) / 180
  const uhx = Math.cos(uRad)
  const uhy = Math.sin(uRad)
  const projScalar = vx * uhx + vy * uhy
  const px = projScalar * uhx
  const py = projScalar * uhy
  const ex = vx - px
  const ey = vy - py
  const errNorm = Math.hypot(ex, ey)
  const dotCheck = ex * uhx + ey * uhy

  const o = pt(0, 0)
  const vPt = pt(ux, uy)
  const avPt = pt(avx, avy)
  const spanA = pt(-3.5 * ux, -3.5 * uy)
  const spanB = pt(3.5 * ux, 3.5 * uy)

  const subA = pt(-3.6 * uhx, -3.6 * uhy)
  const subB = pt(3.6 * uhx, 3.6 * uhy)
  const rawVPt = pt(vx, vy)
  const projPt = pt(px, py)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setMode('eigen')}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition duration-160 ease-out ${
            mode === 'eigen'
              ? 'bg-primary text-primary-foreground'
              : 'bg-accent text-text-secondary surface-ring hover:bg-selected hover:text-foreground'
          }`}
        >
          1. Eigenvector Sweep (Av = λv)
        </button>
        <button
          type="button"
          onClick={() => setMode('projection')}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition duration-160 ease-out ${
            mode === 'projection'
              ? 'bg-primary text-primary-foreground'
              : 'bg-accent text-text-secondary surface-ring hover:bg-selected hover:text-foreground'
          }`}
        >
          2. Orthogonal Projection (e ⊥ u)
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#04060A] p-3">
        <svg viewBox="0 0 640 290" className="h-auto w-full select-none" role="img" aria-label="Eigenvector and orthogonal projection visualization">
          {/* Subtle grid */}
          {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => (
            <g key={k}>
              <line x1={cx + k * scale} y1={14} x2={cx + k * scale} y2={276} stroke={k === 0 ? '#475569' : '#1E293B'} strokeWidth={k === 0 ? 1.4 : 1} />
              <line x1={40} y1={cy - k * scale} x2={600} y2={cy - k * scale} stroke={k === 0 ? '#475569' : '#1E293B'} strokeWidth={k === 0 ? 1.4 : 1} />
            </g>
          ))}

          {mode === 'eigen' ? (
            <>
              <circle cx={cx} cy={cy} r={scale} fill="none" stroke="#334155" strokeDasharray="4 4" />
              {/* Span of test vector v */}
              <line
                x1={spanA.x}
                y1={spanA.y}
                x2={spanB.x}
                y2={spanB.y}
                stroke={isEigen ? '#34D399' : '#FACC15'}
                strokeWidth={isEigen ? 2.4 : 1.4}
                strokeDasharray="6 5"
                opacity={isEigen ? 0.95 : 0.6}
              />
              {/* Output Av */}
              <line x1={o.x} y1={o.y} x2={avPt.x} y2={avPt.y} stroke={isEigen ? '#34D399' : '#FB7185'} strokeWidth="4.2" />
              <circle cx={avPt.x} cy={avPt.y} r="5.5" fill={isEigen ? '#34D399' : '#FB7185'} />
              {/* Input unit vector v */}
              <line x1={o.x} y1={o.y} x2={vPt.x} y2={vPt.y} stroke="#FACC15" strokeWidth="3.4" />
              <circle cx={vPt.x} cy={vPt.y} r="5" fill="#FACC15" />

              <text x={18} y={24} fill="#FACC15" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">unit v(θ)</text>
              <text x={100} y={24} fill={isEigen ? '#34D399' : '#FB7185'} fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">
                Av {isEigen ? 'ALIGNED (EIGENVECTOR!)' : '(rotated off span)'}
              </text>
            </>
          ) : (
            <>
              {/* Subspace line span(u) */}
              <line x1={subA.x} y1={subA.y} x2={subB.x} y2={subB.y} stroke="#58C4DD" strokeWidth="2.4" opacity="0.85" />
              {/* Residual error e */}
              <line x1={projPt.x} y1={projPt.y} x2={rawVPt.x} y2={rawVPt.y} stroke="#FB7185" strokeWidth="2.8" strokeDasharray="5 4" />
              {/* Projection v-hat */}
              <line x1={o.x} y1={o.y} x2={projPt.x} y2={projPt.y} stroke="#34D399" strokeWidth="4.5" />
              <circle cx={projPt.x} cy={projPt.y} r="5" fill="#34D399" />
              {/* Original vector v */}
              <line x1={o.x} y1={o.y} x2={rawVPt.x} y2={rawVPt.y} stroke="#A78BFA" strokeWidth="3.8" />
              <circle cx={rawVPt.x} cy={rawVPt.y} r="5.5" fill="#A78BFA" />

              <text x={18} y={24} fill="#A78BFA" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">v</text>
              <text x={44} y={24} fill="#34D399" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">v̂ = proj_u(v)</text>
              <text x={165} y={24} fill="#FB7185" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">e = v − v̂ (⊥ u)</text>
            </>
          )}
        </svg>

        {mode === 'eigen' ? (
          <div className="mt-2 grid gap-2 rounded-lg bg-[#111A2E] px-3 py-2 font-mono text-xs text-slate-200 sm:grid-cols-3">
            <div>
              <span className="text-slate-400">Angle θ = </span>
              <span className="text-amber-300">{angleDeg}°</span>
            </div>
            <div>
              <span className="text-slate-400">∠(v, Av) = </span>
              <span className={isEigen ? 'text-emerald-300 font-bold' : 'text-rose-300'}>{misalignDeg.toFixed(1)}°</span>
            </div>
            <div>
              <span className="text-slate-400">Status: </span>
              <span className={isEigen ? 'text-emerald-300 font-bold' : 'text-slate-400'}>
                {isEigen ? `λ ≈ ${dot.toFixed(2)}` : 'Keep sweeping θ'}
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-2 grid gap-2 rounded-lg bg-[#111A2E] px-3 py-2 font-mono text-xs text-slate-200 sm:grid-cols-3">
            <div>
              <span className="text-slate-400">v̂ = </span>
              <span className="text-emerald-300">({px.toFixed(2)}, {py.toFixed(2)})</span>
            </div>
            <div>
              <span className="text-slate-400">‖e‖ = </span>
              <span className="text-rose-300">{errNorm.toFixed(2)}</span>
            </div>
            <div>
              <span className="text-slate-400">e · û = </span>
              <span className="text-amber-300">{dotCheck.toFixed(4)}</span>
            </div>
          </div>
        )}
      </div>

      {mode === 'eigen' ? (
        <div className="space-y-3 rounded-card bg-card p-3.5 surface-ring">
          <div className="flex flex-wrap gap-1.5">
            {allPresets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPresetId(p.id)}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] transition duration-160 ease-out ${
                  presetId === p.id
                    ? 'bg-primary/15 font-medium text-link ring-1 ring-primary/50'
                    : 'bg-accent text-text-secondary surface-ring hover:bg-selected hover:text-foreground'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-text-secondary">
              <span>Sweep test direction θ (try 45° and 135° on Symmetric)</span>
              <span className="font-mono text-muted-foreground">{angleDeg}°</span>
            </div>
            <input type="range" min={0} max={360} step={1} value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="mt-1 w-full accent-primary" />
          </label>
        </div>
      ) : (
        <div className="grid gap-3 rounded-card bg-card p-3.5 surface-ring sm:grid-cols-3">
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-text-secondary">
              <span>Subspace angle u</span>
              <span className="font-mono text-muted-foreground">{uDeg}°</span>
            </div>
            <input type="range" min={-80} max={80} step={2} value={uDeg} onChange={(e) => setUDeg(Number(e.target.value))} className="mt-1 w-full accent-primary" />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-text-secondary">
              <span>vₓ</span>
              <span className="font-mono text-muted-foreground">{vx.toFixed(1)}</span>
            </div>
            <input type="range" min={-2.5} max={2.5} step={0.1} value={vx} onChange={(e) => setVx(Number(e.target.value))} className="mt-1 w-full accent-primary" />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-text-secondary">
              <span>vᵧ</span>
              <span className="font-mono text-muted-foreground">{vy.toFixed(1)}</span>
            </div>
            <input type="range" min={-2.2} max={2.4} step={0.1} value={vy} onChange={(e) => setVy(Number(e.target.value))} className="mt-1 w-full accent-primary" />
          </label>
        </div>
      )}
    </div>
  )
}
