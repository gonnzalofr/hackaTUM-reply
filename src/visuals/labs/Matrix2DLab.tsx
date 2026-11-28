/** Interactive Lab 5: 2x2 Linear Transformation, Basis Vectors & Determinant (5EZA0 Math 1). */
import { useState } from 'react'
import type { Matrix2DLabParams } from '../labParams'

type Mat2 = [number, number, number, number] // [a, b, c, d] -> [[a, b], [c, d]]

const PRESETS: { label: string; m: Mat2 }[] = [
  { label: 'Demo A (det=2.5)', m: [2.0, 1.0, 0.5, 1.5] },
  { label: 'Singular (det=0)', m: [1.8, 0.9, 0.9, 0.45] },
  { label: 'Rotate 45°', m: [0.71, -0.71, 0.71, 0.71] },
  { label: 'Shear', m: [1.0, 1.2, 0.0, 1.0] },
  { label: 'Reflect (det=-1)', m: [1.0, 0.0, 0.0, -1.0] },
]

export function Matrix2DLab({ initialParams }: { initialParams?: Matrix2DLabParams }) {
  const [mat, setMat] = useState<Mat2>(initialParams?.matrix ?? [2.0, 1.0, 0.5, 1.5])
  const [t, setT] = useState(initialParams?.t ?? 1.0)

  // Interpolated matrix M(t) = (1 - t)I + tA
  const a = 1 - t + t * mat[0]
  const b = t * mat[1]
  const c = t * mat[2]
  const d = 1 - t + t * mat[3]

  const det = a * d - b * c
  const singular = Math.abs(det) < 0.05
  const cx = 320
  const cy = 148
  const scale = 42

  const mapPt = (x: number, y: number) => ({
    x: cx + (a * x + b * y) * scale,
    y: cy - (c * x + d * y) * scale,
  })
  const rawPt = (x: number, y: number) => ({ x: cx + x * scale, y: cy - y * scale })

  const gridRange = [-4, -3, -2, -1, 0, 1, 2, 3, 4]
  const o = mapPt(0, 0)
  const iEnd = mapPt(1, 0)
  const jEnd = mapPt(0, 1)
  const ijEnd = mapPt(1, 1)

  function updateEntry(idx: 0 | 1 | 2 | 3, val: number) {
    const next: Mat2 = [...mat]
    next[idx] = val
    setMat(next)
  }

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#04060A] p-3">
        <svg viewBox="0 0 640 290" className="h-auto w-full select-none" role="img" aria-label="2D linear transformation of coordinate grid and basis vectors">
          {/* Ghost original grid */}
          {gridRange.map((k) => {
            const v1 = rawPt(k, -4)
            const v2 = rawPt(k, 4)
            const h1 = rawPt(-4, k)
            const h2 = rawPt(4, k)
            return (
              <g key={`ghost-${k}`} opacity="0.32">
                <line x1={v1.x} y1={v1.y} x2={v2.x} y2={v2.y} stroke="#334155" strokeWidth="1" />
                <line x1={h1.x} y1={h1.y} x2={h2.x} y2={h2.y} stroke="#334155" strokeWidth="1" />
              </g>
            )
          })}

          {/* Transformed grid */}
          {gridRange.map((k) => {
            const v1 = mapPt(k, -4)
            const v2 = mapPt(k, 4)
            const h1 = mapPt(-4, k)
            const h2 = mapPt(4, k)
            return (
              <g key={`tr-${k}`}>
                <line x1={v1.x} y1={v1.y} x2={v2.x} y2={v2.y} stroke="#58C4DD" strokeWidth={k === 0 ? 1.8 : 1} opacity={k === 0 ? 0.85 : 0.4} />
                <line x1={h1.x} y1={h1.y} x2={h2.x} y2={h2.y} stroke="#58C4DD" strokeWidth={k === 0 ? 1.8 : 1} opacity={k === 0 ? 0.85 : 0.4} />
              </g>
            )
          })}

          {/* Transformed unit square parallelogram */}
          <polygon
            points={`${o.x},${o.y} ${iEnd.x},${iEnd.y} ${ijEnd.x},${ijEnd.y} ${jEnd.x},${jEnd.y}`}
            fill={det < 0 ? '#FB7185' : '#FACC15'}
            fillOpacity="0.28"
            stroke={det < 0 ? '#FB7185' : '#FACC15'}
            strokeWidth="2"
          />

          {/* Basis vectors i-hat, j-hat and sample vector v = (1, 1) */}
          <line x1={o.x} y1={o.y} x2={iEnd.x} y2={iEnd.y} stroke="#2DD4BF" strokeWidth="3.8" />
          <circle cx={iEnd.x} cy={iEnd.y} r="4.5" fill="#2DD4BF" />
          <line x1={o.x} y1={o.y} x2={jEnd.x} y2={jEnd.y} stroke="#FB7185" strokeWidth="3.8" />
          <circle cx={jEnd.x} cy={jEnd.y} r="4.5" fill="#FB7185" />
          <line x1={o.x} y1={o.y} x2={ijEnd.x} y2={ijEnd.y} stroke="#A78BFA" strokeWidth="2.8" strokeDasharray="5 3" />
          <circle cx={ijEnd.x} cy={ijEnd.y} r="4" fill="#A78BFA" />

          <text x={18} y={24} fill="#2DD4BF" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">A·î = ({a.toFixed(1)}, {c.toFixed(1)})</text>
          <text x={165} y={24} fill="#FB7185" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">A·ĵ = ({b.toFixed(1)}, {d.toFixed(1)})</text>
          <text x={320} y={24} fill="#A78BFA" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">A·(1,1)ᵀ</text>
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#111A2E] px-3 py-2 font-mono text-xs text-slate-200 sm:grid-cols-3">
          <div>
            <span className="text-slate-400">det(M) = </span>
            <span className={singular ? 'text-rose-400 font-bold' : det < 0 ? 'text-rose-300' : 'text-amber-300'}>
              {det.toFixed(2)}
            </span>
          </div>
          <div>
            <span className="text-slate-400">Area factor: </span>
            <span className="text-sky-300">{Math.abs(det).toFixed(2)}×{det < -0.05 ? ' (flipped)' : ''}</span>
          </div>
          <div>
            <span className="text-slate-400">Invertible: </span>
            <span className={singular ? 'text-rose-400' : 'text-emerald-300'}>
              {singular ? 'No (rank < 2)' : 'Yes (rank 2)'}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-card bg-card p-3.5 surface-ring">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setMat(p.m)
                setT(1)
              }}
              className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-text-secondary surface-ring transition duration-160 ease-out hover:bg-selected hover:text-foreground"
            >
              {p.label}
            </button>
          ))}
        </div>

        <label className="block text-xs">
          <div className="flex justify-between font-medium text-text-secondary">
            <span>Morph interpolation t (I → A)</span>
            <span className="font-mono text-muted-foreground">{Math.round(t * 100)}%</span>
          </div>
          <input type="range" min={0} max={1} step={0.02} value={t} onChange={(e) => setT(Number(e.target.value))} className="mt-1 w-full accent-primary" />
        </label>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(['a (îₓ)', 'b (ĵₓ)', 'c (îᵧ)', 'd (ĵᵧ)'] as const).map((label, idx) => (
            <label key={label} className="block text-xs">
              <div className="flex justify-between font-mono text-text-secondary">
                <span>{label}</span>
                <span className="text-muted-foreground">{mat[idx].toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={-2.2}
                max={2.2}
                step={0.05}
                value={mat[idx]}
                onChange={(e) => updateEntry(idx as 0 | 1 | 2 | 3, Number(e.target.value))}
                className="mt-1 w-full accent-primary"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  )
}
