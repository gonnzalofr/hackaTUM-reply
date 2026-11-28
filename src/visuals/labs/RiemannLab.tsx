/** Interactive Lab 3: Riemann Sums & Fundamental Theorem Accumulation (2WBB0 C5). */
import { useState } from 'react'
import type { RiemannLabParams } from '../labParams'

type Rule = 'left' | 'mid' | 'right'

function makeIntegrand(customCoeffs?: number[]) {
  if (customCoeffs && customCoeffs.length > 0) {
    const [c0 = 0, c1 = 0, c2 = 0, c3 = 0] = customCoeffs
    const g = (x: number) => Math.max(0, c0 + c1 * x + c2 * x * x + c3 * x ** 3)
    const anti = (u: number) => c0 * u + 0.5 * c1 * u * u + (c2 / 3) * u ** 3 + 0.25 * c3 * u ** 4
    return { g, exactIntegral: (a: number, b: number) => anti(b) - anti(a) }
  }
  const g = (x: number) => 0.65 + 0.55 * Math.sin(1.25 * x) + 0.14 * x
  const anti = (u: number) => 0.65 * u - (0.55 / 1.25) * Math.cos(1.25 * u) + 0.07 * u * u
  return { g, exactIntegral: (a: number, b: number) => anti(b) - anti(a) }
}

export function RiemannLab({ initialParams }: { initialParams?: RiemannLabParams }) {
  const [n, setN] = useState(initialParams?.n ?? 8)
  const [rule, setRule] = useState<Rule>(initialParams?.rule ?? 'mid')
  const [upperB, setUpperB] = useState(initialParams?.upperB ?? 4.2)
  const { g, exactIntegral } = makeIntegrand(initialParams?.customCoeffs)

  const a = 0.4
  const dx = (upperB - a) / n
  const rects = Array.from({ length: n }, (_, i) => {
    const xL = a + i * dx
    const sampleX = rule === 'left' ? xL : rule === 'right' ? xL + dx : xL + dx / 2
    return { xL, h: g(sampleX) }
  })
  const approx = rects.reduce((acc, r) => acc + r.h * dx, 0)
  const exact = exactIntegral(a, upperB)
  const err = Math.abs(approx - exact)

  const sx = (x: number) => 44 + (x / 5.0) * 560
  const syTop = (y: number) => 152 - (y / 2.2) * 124
  const syBot = (y: number) => 264 - (y / 5.5) * 86

  const curvePts = Array.from({ length: 100 }, (_, i) => {
    const x = 0.1 + (i / 99) * 4.7
    return `${sx(x).toFixed(1)},${syTop(g(x)).toFixed(1)}`
  }).join(' ')

  const accPts = Array.from({ length: 80 }, (_, i) => {
    const x = a + (i / 79) * Math.max(0.05, upperB - a)
    return `${sx(x).toFixed(1)},${syBot(exactIntegral(a, x)).toFixed(1)}`
  }).join(' ')

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#04060A] p-3">
        <svg viewBox="0 0 640 280" className="h-auto w-full select-none" role="img" aria-label="Riemann sum rectangles and accumulated area curve">
          {/* Top panel: f(t) and rectangles */}
          <line x1={40} y1={152} x2={610} y2={152} stroke="#475569" strokeWidth="1.3" />
          <line x1={44} y1={22} x2={44} y2={156} stroke="#475569" strokeWidth="1.3" />

          {rects.map((r, i) => {
            const x = sx(r.xL)
            const w = Math.max(1, sx(r.xL + dx) - x)
            const y = syTop(r.h)
            const hPx = Math.max(0, 152 - y)
            return (
              <rect
                key={i}
                x={x}
                y={y}
                width={w}
                height={hPx}
                fill="#2DD4BF"
                fillOpacity="0.38"
                stroke="#58C4DD"
                strokeWidth={n > 30 ? 0.5 : 1.1}
              />
            )
          })}

          <polyline fill="none" stroke="#58C4DD" strokeWidth="2.8" points={curvePts} />
          <line x1={sx(upperB)} y1={syTop(g(upperB))} x2={sx(upperB)} y2={syBot(exact)} stroke="#FACC15" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.8" />
          <text x={52} y={28} fill="#58C4DD" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">f(t)  [a = 0.4, b = {upperB.toFixed(1)}]</text>

          {/* Bottom panel: accumulation curve F(x) */}
          <line x1={40} y1={264} x2={610} y2={264} stroke="#475569" strokeWidth="1.3" />
          <line x1={44} y1={174} x2={44} y2={268} stroke="#475569" strokeWidth="1.3" />
          <polyline fill="none" stroke="#A78BFA" strokeWidth="3" points={accPts} />
          <circle cx={sx(upperB)} cy={syBot(exact)} r="5" fill="#FACC15" />
          <text x={52} y={188} fill="#A78BFA" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">F(x) = ∫ₐˣ f(t) dt</text>
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#111A2E] px-3 py-2 font-mono text-xs text-slate-200 sm:grid-cols-3">
          <div>
            <span className="text-slate-400">Riemann Σ = </span>
            <span className="text-teal-300">{approx.toFixed(4)}</span>
          </div>
          <div>
            <span className="text-slate-400">Exact ∫ = </span>
            <span className="text-violet-300">{exact.toFixed(4)}</span>
          </div>
          <div>
            <span className="text-slate-400">|error| = </span>
            <span className={err < 0.01 ? 'text-emerald-300' : 'text-amber-300'}>{err.toFixed(4)}</span>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-card bg-card p-3.5 surface-ring">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-muted-foreground">Sample rule:</span>
          {(['left', 'mid', 'right'] as Rule[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRule(r)}
              className={`rounded-md px-2.5 py-1 font-medium capitalize transition duration-160 ease-out ${
                rule === r
                  ? 'bg-primary/15 text-link ring-1 ring-primary/50'
                  : 'bg-accent text-text-secondary surface-ring hover:bg-selected hover:text-foreground'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-text-secondary">
              <span>Rectangles n</span>
              <span className="font-mono text-muted-foreground">{n} (Δt = {dx.toFixed(3)})</span>
            </div>
            <input type="range" min={2} max={60} step={1} value={n} onChange={(e) => setN(Number(e.target.value))} className="mt-1 w-full accent-primary" />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-text-secondary">
              <span>Upper limit b</span>
              <span className="font-mono text-muted-foreground">{upperB.toFixed(2)}</span>
            </div>
            <input type="range" min={0.8} max={4.6} step={0.1} value={upperB} onChange={(e) => setUpperB(Number(e.target.value))} className="mt-1 w-full accent-primary" />
          </label>
        </div>
      </div>
    </div>
  )
}
