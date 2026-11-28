/** Interactive Lab 1: Unit Circle, Sine/Cosine Waves & Euler's Formula (2WBB0 C1/C14). */
import { useEffect, useState } from 'react'
import type { UnitCircleLabParams } from '../labParams'

export function UnitCircleLab({ initialParams }: { initialParams?: UnitCircleLabParams }) {
  const [thetaDeg, setThetaDeg] = useState(initialParams?.thetaDeg ?? 55)
  const [radius, setRadius] = useState(initialParams?.radius ?? 1)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      setThetaDeg((d) => (d + dt * 52) % 360)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  const theta = (thetaDeg * Math.PI) / 180
  const cosT = Math.cos(theta)
  const sinT = Math.sin(theta)

  // Left unit circle geometry (SVG viewBox 0 0 640 280)
  const cx = 140
  const cy = 140
  const pxScale = 86
  const rPx = radius * pxScale
  const px = cx + rPx * cosT
  const py = cy - rPx * sinT

  // Right wave panel geometry
  const wx0 = 290
  const wWidth = 315
  const waveX = (rad: number) => wx0 + (rad / (Math.PI * 2)) * wWidth
  const waveY = (val: number) => cy - val * pxScale

  const samples = 96
  const sinPts = Array.from({ length: samples + 1 }, (_, i) => {
    const a = (i / samples) * Math.PI * 2
    return `${waveX(a).toFixed(1)},${waveY(radius * Math.sin(a)).toFixed(1)}`
  }).join(' ')

  const cosPts = Array.from({ length: samples + 1 }, (_, i) => {
    const a = (i / samples) * Math.PI * 2
    return `${waveX(a).toFixed(1)},${waveY(radius * Math.cos(a)).toFixed(1)}`
  }).join(' ')

  const curWaveX = waveX(theta)
  const curSinY = waveY(radius * sinT)
  const curCosY = waveY(radius * cosT)

  const presets = [
    { label: '0', deg: 0 },
    { label: 'π/4', deg: 45 },
    { label: 'π/2 (×i)', deg: 90 },
    { label: 'π (e^{iπ}=-1)', deg: 180 },
    { label: '3π/2', deg: 270 },
  ]

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#04060A] p-3">
        <svg viewBox="0 0 640 280" className="h-auto w-full select-none" role="img" aria-label="Unit circle and sine cosine waves">
          {/* Circle grid & axes */}
          <line x1={cx - 110} y1={cy} x2={cx + 115} y2={cy} stroke="#334155" strokeWidth="1.2" />
          <line x1={cx} y1={cy - 115} x2={cx} y2={cy + 115} stroke="#334155" strokeWidth="1.2" />
          <circle cx={cx} cy={cy} r={pxScale} fill="none" stroke="#1E293B" strokeDasharray="4 4" strokeWidth="1.2" />
          <circle cx={cx} cy={cy} r={rPx} fill="none" stroke="#58C4DD" strokeWidth="2.2" />

          {/* Projection legs */}
          <line x1={cx} y1={cy} x2={px} y2={cy} stroke="#2DD4BF" strokeWidth="3.5" />
          <line x1={px} y1={cy} x2={px} y2={py} stroke="#FB7185" strokeWidth="3.5" />
          <line x1={cx} y1={cy} x2={px} y2={py} stroke="#FACC15" strokeWidth="2.8" />
          <circle cx={px} cy={py} r="5.5" fill="#FACC15" />

          <text x={cx + 96} y={cy + 14} fill="#2DD4BF" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">Re</text>
          <text x={cx + 7} y={cy - 102} fill="#FB7185" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">Im</text>

          {/* Dashed connector to sine wave */}
          <line x1={px} y1={py} x2={curWaveX} y2={curSinY} stroke="#FB7185" strokeWidth="1.3" strokeDasharray="4 4" opacity="0.8" />

          {/* Wave axes */}
          <line x1={wx0} y1={cy} x2={wx0 + wWidth + 14} y2={cy} stroke="#334155" strokeWidth="1.2" />
          <line x1={wx0} y1={cy - 110} x2={wx0} y2={cy + 110} stroke="#334155" strokeWidth="1.2" />
          {[0.5, 1, 1.5, 2].map((k) => {
            const x = waveX(k * Math.PI)
            return (
              <g key={k}>
                <line x1={x} y1={cy - 4} x2={x} y2={cy + 4} stroke="#64748B" />
                <text x={x} y={cy + 17} textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">
                  {k === 0.5 ? 'π/2' : k === 1 ? 'π' : k === 1.5 ? '3π/2' : '2π'}
                </text>
              </g>
            )
          })}

          {/* Full curves */}
          <polyline fill="none" stroke="#2DD4BF" strokeWidth="2" opacity="0.7" points={cosPts} />
          <polyline fill="none" stroke="#FB7185" strokeWidth="2.6" points={sinPts} />

          {/* Active wave markers */}
          <line x1={curWaveX} y1={cy - 105} x2={curWaveX} y2={cy + 105} stroke="#FACC15" strokeWidth="1" opacity="0.35" />
          <circle cx={curWaveX} cy={curSinY} r="5" fill="#FB7185" />
          <circle cx={curWaveX} cy={curCosY} r="4.5" fill="#2DD4BF" />

          <text x={wx0 + wWidth - 52} y={24} fill="#FB7185" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">r·sin θ</text>
          <text x={wx0 + wWidth - 115} y={24} fill="#2DD4BF" fontSize="11" fontFamily="'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif">r·cos θ</text>
        </svg>

        <div className="mt-2 grid gap-2 rounded-lg bg-[#111A2E] px-3 py-2 font-mono text-xs text-slate-200 sm:grid-cols-3">
          <div>
            <span className="text-slate-400">θ = </span>
            <span className="text-amber-300">{thetaDeg.toFixed(0)}° ({(theta / Math.PI).toFixed(2)}π)</span>
          </div>
          <div>
            <span className="text-slate-400">Cartesian: </span>
            <span className="text-teal-300">{(radius * cosT).toFixed(2)}</span>
            <span className="text-slate-400"> {sinT >= 0 ? '+' : '−'} </span>
            <span className="text-rose-300">{Math.abs(radius * sinT).toFixed(2)}i</span>
          </div>
          <div>
            <span className="text-slate-400">Polar: </span>
            <span className="text-violet-300">{radius.toFixed(2)}·e^(i·{(theta / Math.PI).toFixed(2)}π)</span>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-3 rounded-card bg-card p-3.5 surface-ring">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setPlaying(false)
                  setThetaDeg(p.deg)
                }}
                className="rounded-md bg-accent px-2.5 py-1 font-mono text-xs text-text-secondary surface-ring transition duration-160 ease-out hover:bg-selected hover:text-foreground"
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className={`rounded-md px-3 py-1 text-xs font-medium transition duration-160 ease-out ${
              playing
                ? 'bg-primary text-primary-foreground'
                : 'bg-accent text-foreground surface-ring hover:bg-selected'
            }`}
          >
            {playing ? '■ Pause sweep' : '▶ Animate θ'}
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-text-secondary">
              <span>Angle θ</span>
              <span className="font-mono text-muted-foreground">{thetaDeg.toFixed(0)}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              step={1}
              value={thetaDeg}
              onChange={(e) => {
                setPlaying(false)
                setThetaDeg(Number(e.target.value))
              }}
              className="mt-1 w-full accent-primary"
            />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between font-medium text-text-secondary">
              <span>Modulus r = |z|</span>
              <span className="font-mono text-muted-foreground">{radius.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={1.2}
              step={0.05}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="mt-1 w-full accent-primary"
            />
          </label>
        </div>
      </div>
    </div>
  )
}
