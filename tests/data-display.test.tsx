import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { AreaChart, BarChart, BarList, ChartFooter, ComposedChart, InteractiveBarChart, LineChart, PieChart, RadarChart, RadialBarList, RadialChart, RadialProgress, SeriesAreaChart, SeriesBarChart, SeriesLineChart, SeriesRadarChart, Sparkline, StackedRadialChart, StatTile, StateDistributionBar, StateHeatmap } from '../src/components/data'
import { CHART_COLOR, niceScale, niceTicks, TONE, tickFormat, toneColor } from '../src/components/data/chart-utils'

// Lets one test pin the interactive pie's picked index (a server render cannot click or re-render with shrunk data).
const forced: { picked?: number } = {}
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  const useState = ((init: unknown) => (forced.picked === undefined ? actual.useState(init) : [forced.picked, () => {}])) as typeof actual.useState
  return { ...actual, default: { ...actual, useState }, useState }
})

const render = (el: React.ReactElement) => renderToStaticMarkup(el)
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const series = days.map((label, i) => ({ label, value: [12, 18, 15, 22, 31, 9, 14][i] }))
const zeros = days.map((label) => ({ label, value: 0 }))

describe('data display components', () => {
  it('StatTile renders value, signed delta and an accessible summary', () => {
    const out = render(<StatTile label="Students ready" value={17} unit="/ 24" delta={{ value: -3, unit: '%', goodDirection: 'up', label: 'vs last lecture' }} trend={[3, 5, 4, 9]} />)
    expect(out).toContain('aria-label="Students ready: 17 / 24, down 3% vs last lecture"')
    expect(out).toContain('−3%')
    expect(out).toContain('text-destructive-foreground') // down, and up is good: bad is red
    expect(render(<StatTile label="x" value={2} delta={{ value: 5, goodDirection: 'down' }} />)).toContain('text-destructive-foreground')
    expect(render(<StatTile label="x" value={2} delta={{ value: 5, goodDirection: 'up' }} />)).toContain('text-success-foreground')
  })
  it('StatTile shows its empty and loading states without NaN', () => {
    for (const v of [null, undefined, Number.NaN]) {
      const out = render(<StatTile label="Answers" value={v} />)
      expect(out).toContain('—')
      expect(out).toContain('aria-label="Answers: no data"')
      expect(out).not.toContain('NaN')
    }
    expect(render(<StatTile label="Answers" loading />)).toContain('aria-busy="true"')
  })

  it('StateDistributionBar lists the counts in its aria-label, in the fixed order', () => {
    const out = render(<StateDistributionBar label="Limits" counts={{ upcoming: 3, introduced: 5, struggling: 4, consolidated: 12 }} />)
    expect(out).toContain('aria-label="Limits: 12 consolidated, 5 introduced, 4 struggling, 3 upcoming of 24 students"')
    expect(out).toContain('Struggling: 4 of 24 students (17%)')
  })
  it('StateDistributionBar draws no segment for a zero count and an empty track for zero total', () => {
    const out = render(<StateDistributionBar counts={{ consolidated: 4, introduced: 0 }} />)
    expect(out).not.toContain('Introduced: 0')
    const empty = render(<StateDistributionBar counts={{}} />)
    expect(empty).toContain('aria-label="No students yet"')
    expect(empty).not.toContain('NaN')
    expect(render(<StateDistributionBar variant="legend" counts={{ upcoming: 0 }} />)).toContain('No students yet')
    expect(render(<StateDistributionBar loading />)).toContain('aria-busy="true"')
  })
  it('StateDistributionBar legend prints count and share per state', () => {
    const out = render(<StateDistributionBar variant="legend" counts={{ consolidated: 12, upcoming: 12 }} />)
    expect(out).toContain('50%')
    expect(out).not.toContain('NaN')
  })

  it('BarList ranks rows, caps them at maxRows with a show-all button, and labels each row', () => {
    const items = Array.from({ length: 7 }, (_, i) => ({ label: `Concept ${i}`, value: 20 - i }))
    const out = render(<BarList label="Most missed" items={items} maxRows={3} />)
    expect(out).toContain('aria-label="Concept 0: 20"')
    expect(out).not.toContain('Concept 3')
    expect(out).toContain('Show all (7)')
  })
  it('BarList handles empty, loading and zero values without NaN', () => {
    expect(render(<BarList items={[]} label="Most missed" />)).toContain('aria-label="Most missed: Nothing to rank yet"')
    expect(render(<BarList loading />)).toContain('aria-busy="true"')
    const zero = render(<BarList items={[{ label: 'a', value: 0 }, { label: 'b', value: 0 }]} />)
    expect(zero).not.toContain('NaN')
  })

  it('Sparkline is a chart-colour container with its label, and a flat hairline for fewer than two values', () => {
    // Recharts draws nothing into a server render (ResponsiveContainer has no size), so the SVG itself is checked in the gallery.
    const out = render(<Sparkline data={[1, 3, 2, 5]} ariaLabel="trend" tone="blue" />)
    expect(out).toContain('data-slot="sparkline"')
    expect(out).toContain('aria-label="trend"')
    expect(out).toContain('--color-value: var(--chart-2)')
    expect(render(<Sparkline data={[1, 3]} />)).toContain('aria-hidden="true"')
    const flat = render(<Sparkline data={[4]} />)
    expect(flat).toContain('<line')
    expect(flat).not.toContain('--color-value')
    expect(flat).not.toContain('NaN')
    expect(render(<Sparkline data={[2, 2, 2]} />)).not.toContain('NaN')
  })

  const sr = (out: string) => out.match(/<table class="sr-only">.*?<\/table>/s)?.[0] ?? ''
  for (const [name, Chart] of [['LineChart', LineChart], ['AreaChart', AreaChart], ['BarChart', BarChart]] as const) {
    it(`${name} renders the chart, hides it from screen readers, and lists every value in one sr-only table`, () => {
      const out = render(<Chart label="Answers per day" data={series} />)
      expect(out).toContain('aria-hidden="true"')
      expect(out).toContain('data-chart=') // Recharts draws nothing into a server render; the SVG is checked in the gallery
      expect(out).not.toContain('role="application"')
      expect((out.match(/<table/g) ?? []).length).toBe(1)
      const table = sr(out)
      expect(table).toContain('<caption>Answers per day</caption>')
      for (const p of series) expect(table).toContain(`<th scope="row">${p.label}</th><td>${p.value}</td>`)
      expect(out).not.toContain('NaN')
    })
    it(`${name} applies valueFormat to the table, empty, loading and all-zero data render without NaN`, () => {
      expect(sr(render(<Chart label="Accuracy" data={[{ label: 'a', value: 71 }]} valueFormat={(n) => `${n}%`} />))).toContain('<td>71%</td>')
      expect(render(<Chart label="Answers" data={[]} />)).toContain('aria-label="Answers: No data yet"')
      expect(render(<Chart label="Answers" data={[{ label: 'x', value: Number.NaN }]} />)).toContain('No data yet')
      expect(render(<Chart label="Answers" emptyLabel="Nobody yet" />)).toContain('Nobody yet')
      expect(render(<Chart label="Answers" loading />)).toContain('aria-busy="true"')
      const out = render(<Chart label="Answers" data={zeros} />)
      expect(out).not.toContain('NaN')
      expect(out).not.toContain('Infinity')
    })
    it(`${name} never uses the indigo primary for data, and each tone is a --chart-n colour (bad is red)`, () => {
      expect(render(<Chart data={series} />)).not.toMatch(/primary|indigo|brand/)
      for (const tone of ['teal', 'blue', 'orange', 'bad'] as const) {
        const out = render(<Chart data={series} tone={tone} />)
        expect(out).toContain(`--color-s0: ${CHART_COLOR[tone]}`)
        expect(out).not.toMatch(/--color-s0: var\(--(primary|ring|link|brand)/)
      }
    })
  }

  it('the series tones map to --chart-1, --chart-2, --chart-3 and the red token', () => {
    expect(CHART_COLOR).toEqual({ teal: 'var(--chart-1)', blue: 'var(--chart-2)', orange: 'var(--chart-3)', bad: 'var(--red)' })
  })

  it('RadarChart renders its concepts on the axes and in the sr-only table, and clamps values to the axis', () => {
    const concepts = [{ label: 'Functions', value: 88 }, { label: 'Limits', value: 35 }, { label: 'Secant', value: 140 }]
    const out = render(<RadarChart label="Sam's mastery" data={concepts} />)
    expect(out).toContain('aria-hidden="true"')
    const table = sr(out)
    for (const c of ['Functions', 'Limits', 'Secant']) expect(table).toContain(`<th scope="row">${c}</th>`)
    expect(table).toContain('<td>88%</td>')
    expect(table).toContain('<td>140%</td>') // the table states the real value; only the drawn polygon is clamped
    expect(out).toContain(`--color-s0: ${CHART_COLOR.teal}`)
    expect(out).not.toContain('NaN')
  })
  it('RadialChart states value and total for screen readers and clamps, and shows empty and loading states', () => {
    const out = render(<RadialChart label="Key concepts consolidated" value={17} total={72} caption="consolidated" title="Key concepts" />)
    expect(out).toContain('aria-label="Key concepts consolidated: 17 of 72 consolidated"')
    expect(out).toContain('aria-hidden="true"')
    expect(out).toContain('--color-value: var(--chart-1)')
    expect(render(<RadialChart label="x" value={90} total={72} />)).toContain('aria-label="x: 72 of 72"')
    for (const bad of [{ value: 3, total: 0 }, { value: Number.NaN, total: 5 }, {}]) expect(render(<RadialChart label="x" {...bad} />)).toContain('aria-label="x: No data yet"')
    expect(render(<RadialChart label="x" loading />)).toContain('aria-busy="true"')
  })
  it('a chart with a title, description or footer is a Card; without them it is the bare chart', () => {
    const card = render(<BarChart data={series} title="Accuracy" description="Share correct" footer={<ChartFooter trend="down">Dipping</ChartFooter>} />)
    expect(card).toContain('data-slot="chart-card"')
    expect(card).toContain('Accuracy')
    expect(card).toContain('Dipping')
    expect(render(<BarChart data={series} />)).not.toContain('data-slot="chart-card"')
    expect(render(<LineChart data={[]} title="Answers" />)).toContain('data-slot="chart-card"')
  })
  it('RadarChart shows its empty and loading states', () => {
    expect(render(<RadarChart label="Sam" data={[]} />)).toContain('aria-label="Sam: No data yet"')
    expect(render(<RadarChart label="Sam" loading />)).toContain('aria-busy="true"')
  })

  it('StateDistributionBar shares add up to 100 (largest remainder) and a tiny drawn segment reads <1%', () => {
    const out = render(<StateDistributionBar variant="legend" counts={{ consolidated: 1, introduced: 1, struggling: 1 }} />)
    const shares = [...out.matchAll(/\((\d+)%\)/g)].map((m) => Number(m[1]))
    expect(shares).toHaveLength(3)
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100)
    const tiny = render(<StateDistributionBar variant="legend" counts={{ consolidated: 299, introduced: 1 }} />)
    expect(tiny).toContain('Introduced: 1 of 300 students (&lt;1%)')
    expect(tiny).toContain('&lt;1%</span>')
    expect(tiny).toContain('Consolidated: 299 of 300 students (100%)')
  })
  it('StateDistributionBar has one tab stop and each segment is an img with its label', () => {
    const out = render(<StateDistributionBar counts={{ consolidated: 5, introduced: 3, struggling: 2 }} />)
    expect((out.match(/tabindex="0"/g) ?? []).length).toBe(1)
    expect((out.match(/role="img"/g) ?? []).length).toBe(3)
  })

  it('series tones are teal, blue, orange and an explicit bad (red); each maps to its own classes', () => {
    expect(Object.keys(TONE).sort()).toEqual(['bad', 'blue', 'orange', 'teal'])
    for (const [tone, color] of [['teal', 'teal'], ['blue', 'blue'], ['orange', 'orange'], ['bad', 'red']] as const) {
      expect(TONE[tone as keyof typeof TONE]).toEqual({ bg: `bg-${color}`, wash: `bg-${color}/15`, stroke: `stroke-${color}`, fill: `fill-${color}` })
    }
    const forbidden = /^(primary|primary-foreground|ring|link|indigo|chart-1|brand)$/
    const items = [{ label: 'a', value: 3 }]
    for (const tone of ['teal', 'blue', 'orange', 'bad'] as const) {
      const out = render(<BarList items={items} tone={tone} />)
      const classes = [...out.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/))
      const colours = classes.map((c) => c.split(':').pop()!.match(/^(?:fill|stroke|bg|text|border)-([a-z0-9-]+?)(?:\/\d+)?$/)?.[1]).filter(Boolean) as string[]
      expect(colours.length).toBeGreaterThan(0)
      for (const c of colours) expect(c).not.toMatch(forbidden)
      expect(classes).toContain(TONE[tone].wash)
    }
  })

  it('StatTile shows a delta that rounds to zero as a muted 0% with no sign and no arrow, and "" as a dash', () => {
    const out = render(<StatTile label="x" value={3} delta={{ value: 0.004, unit: '%', goodDirection: 'up' }} />)
    expect(out).toContain('0%')
    expect(out).not.toMatch(/[+−-]0%/)
    expect(out).not.toContain('lucide-arrow')
    expect(out).toContain('text-muted-foreground')
    expect(out).not.toContain('text-success-foreground')
    expect(render(<StatTile label="x" value="" />)).toContain('aria-label="x: no data"')
  })
  it('BarList titles truncated labels, announces Show all as expanded, and maxRows 0 means no limit', () => {
    const items = Array.from({ length: 7 }, (_, i) => ({ label: `Concept ${i}`, value: 20 - i }))
    const out = render(<BarList items={items} maxRows={3} />)
    expect(out).toContain('title="Concept 0"')
    expect(out).toContain('aria-expanded="false"')
    const all = render(<BarList items={items} maxRows={0} />)
    expect(all).toContain('Concept 6')
    expect(all).not.toContain('Show all')
  })

  it('niceTicks rounds the axis and survives a zero or bad max', () => {
    expect(niceTicks(31)).toEqual([0, 10, 20, 30, 40])
    expect(niceTicks(0)).toEqual([0, 1, 2, 3, 4])
    for (const bad of [0, -5, Number.NaN, Infinity]) expect(niceTicks(bad).every(Number.isFinite)).toBe(true)
  })

  describe('multi-series charts', () => {
    const rows = [
      { label: 'Mon', visual: 40, socratic: 25, practice: 10 },
      { label: 'Tue', visual: 55, socratic: 35, practice: 20 },
      { label: 'Wed', visual: 80, socratic: 60, practice: 30 },
    ]
    const modes = [
      { key: 'visual', label: 'Visual' },
      { key: 'socratic', label: 'Socratic' },
      { key: 'practice', label: 'Practice' },
    ]
    const cartesian = [
      ['SeriesAreaChart', (p: object) => <SeriesAreaChart data={rows} series={modes} {...p} />],
      ['SeriesAreaChart stacked', (p: object) => <SeriesAreaChart variant="stacked" data={rows} series={modes} {...p} />],
      ['SeriesAreaChart expand', (p: object) => <SeriesAreaChart variant="expand" data={rows} series={modes} {...p} />],
      ['SeriesBarChart', (p: object) => <SeriesBarChart data={rows} series={modes} {...p} />],
      ['SeriesBarChart horizontal stacked', (p: object) => <SeriesBarChart horizontal stacked data={rows} series={modes} {...p} />],
      ['SeriesLineChart', (p: object) => <SeriesLineChart data={rows} series={modes} {...p} />],
      ['ComposedChart', (p: object) => <ComposedChart data={rows} series={[{ key: 'visual', label: 'Visual' }, { key: 'socratic', label: 'Socratic', kind: 'line' }]} {...p} />],
      ['InteractiveBarChart', (p: object) => <InteractiveBarChart data={rows} series={modes} {...p} />],
    ] as const
    for (const [name, make] of cartesian) {
      it(`${name} lists every value of every series in one sr-only table and paints each series from --chart-n`, () => {
        const out = render(make({ label: 'Minutes per mode' }))
        expect((out.match(/<table/g) ?? []).length).toBe(1)
        const table = sr(out)
        expect(table).toContain('<caption>Minutes per mode</caption>')
        for (const s of name === 'ComposedChart' ? ['Visual', 'Socratic'] : ['Visual', 'Socratic', 'Practice']) expect(table).toContain(`<th scope="col">${s}</th>`)
        if (name !== 'ComposedChart') {
          for (const r of rows) expect(table).toContain(`<th scope="row">${r.label}</th><td>${r.visual}</td><td>${r.socratic}</td><td>${r.practice}</td>`)
          expect(out).toContain('--color-s2: var(--chart-3)')
        } else {
          expect(table).not.toContain('Practice')
        }
        expect(out).toContain('--color-s0: var(--chart-1)')
        expect(out).toContain('--color-s1: var(--chart-2)')
        expect(out).toContain('aria-hidden="true"')
        expect(out).not.toMatch(/--color-\w+: var\(--(primary|ring|link|brand)/)
        expect(out).not.toContain('NaN')
      })
      it(`${name} shows empty and loading states and survives a non-finite value`, () => {
        expect(render(make({ label: 'Minutes', data: [] }))).toContain('aria-label="Minutes: No data yet"')
        expect(render(make({ label: 'Minutes', loading: true }))).toContain('aria-busy="true"')
        expect(render(make({ label: 'Minutes', emptyLabel: 'Nobody yet', data: [{ label: 'x', visual: Number.NaN, socratic: null, practice: undefined }] }))).toContain('Nobody yet')
      })
    }
    it('an explicit tone wins over the series position, a repeated colour falls to the next free one; 6 series show the cap notice', () => {
      const out = render(<SeriesBarChart data={[{ label: 'a', x: 1, y: 2 }]} series={[{ key: 'x', label: 'X', tone: 'bad' }, { key: 'y', label: 'Y', tone: 'struggling' }]} />)
      expect(out).toContain('--color-s0: var(--red)')
      // 'struggling' is also red: never two series in one colour, so it takes the first free chart colour
      expect(out).toContain('--color-s1: var(--chart-1)')
      const many = Array.from({ length: 6 }, (_, i) => ({ key: `k${i}`, label: `S${i}` }))
      const six = render(<SeriesBarChart data={[{ label: 'a', ...Object.fromEntries(many.map((m) => [m.key, 1])) }]} series={many} />)
      expect(six).toContain('Too many series (6)')
      expect(six).not.toContain('--color-s')
      expect(toneColor(undefined, 3)).toBe('var(--chart-4)')
    })
    it('the interactive bar chart has a header button per series with its total, the first pressed, and an sr-only table of all series', () => {
      const out = render(<InteractiveBarChart data={rows} series={modes} title="Minutes" />)
      expect(out).toContain('data-slot="chart-card"')
      expect((out.match(/<button/g) ?? []).length).toBe(3)
      expect(out).toMatch(/aria-pressed="true"[^>]*data-active="true"/)
      expect(out).toContain('175') // 40 + 55 + 80
      expect(sr(out)).toContain('Practice')
    })
    it('a category that is called like a series key still reaches the table untouched (tooltip label uses labelFormatter, not the config lookup)', () => {
      const out = render(<SeriesBarChart data={[{ label: 'value', value: 3 }, { label: 'b', value: 4 }]} series={[{ key: 'value', label: 'Answers' }]} />)
      expect(sr(out)).toContain('<th scope="row">value</th><td>3</td>')
    })
    it('negative values extend the axis below zero; fractional data gets decimals from the tick step', () => {
      const s = niceScale(-12, 6)
      expect(s.domain[0]).toBeLessThan(0)
      expect(s.ticks).toContain(0)
      expect(niceScale(0, 1.5).ticks).toEqual([0, 0.5, 1, 1.5])
      expect(niceScale(0, 1.5).decimals).toBe(1)
      expect(niceScale(0, 31).decimals).toBe(0)
      expect(tickFormat(1)(1)).toBe('1.0')
      expect(niceScale(0, 0.2).ticks.every((t) => Number.isFinite(t))).toBe(true)
      for (const bad of [Number.NaN, Infinity]) expect(niceScale(bad, bad).ticks.every(Number.isFinite)).toBe(true)
      const out = render(<SeriesBarChart data={[{ label: 'a', v: -4 }, { label: 'b', v: 9.5 }]} series={[{ key: 'v', label: 'V' }]} />)
      expect(sr(out)).toContain('<td>-4</td>')
      expect(sr(out)).toContain('<td>9.5</td>')
    })
    it('SeriesRadarChart draws several profiles and falls back to an empty state with a reason below 3 axes', () => {
      const axes = [{ label: 'A', sam: 80, cls: 50 }, { label: 'B', sam: 30, cls: 60 }, { label: 'C', sam: 55, cls: 40 }]
      const series = [{ key: 'sam', label: 'Sam' }, { key: 'cls', label: 'Class average' }]
      const out = render(<SeriesRadarChart label="Sam against the class" data={axes} series={series} />)
      expect(sr(out)).toContain('<th scope="row">A</th><td>80%</td><td>50%</td>')
      expect(out).toContain('--color-s1: var(--chart-2)')
      expect(render(<SeriesRadarChart label="x" data={axes.slice(0, 2)} series={series} />)).toContain('Needs 3 or more concepts')
      expect(render(<RadarChart label="x" data={[{ label: 'a', value: 1 }, { label: 'b', value: 2 }]} />)).toContain('Needs 3 or more concepts')
    })
    it('PieChart lists value and share per slice, takes state tones, folds beyond 5 slices into Other, and has states', () => {
      const out = render(<PieChart label="Time per mode" donut data={[{ label: 'Visual', value: 45 }, { label: 'Socratic', value: 35 }, { label: 'Practice', value: 20 }]} />)
      expect(sr(out)).toContain('<th scope="row">Visual</th><td>45</td><td>45%</td>')
      expect(out).toContain('aria-hidden="true"')
      const states = render(<PieChart label="States" data={[{ label: 'Done', value: 3, tone: 'consolidated' }, { label: 'Stuck', value: 1, tone: 'struggling' }]} />)
      expect(states).toContain('Done')
      const many = render(<PieChart label="Many" data={Array.from({ length: 8 }, (_, i) => ({ label: `P${i}`, value: i + 1 }))} />)
      expect(sr(many)).toContain('<th scope="row">Other</th>')
      expect((many.match(/<tr>/g) ?? []).length).toBe(1 + 5)
      expect(render(<PieChart label="x" data={[]} />)).toContain('aria-label="x: No data yet"')
      expect(render(<PieChart label="x" data={[{ label: 'a', value: 0 }]} />)).toContain('No data yet')
      expect(render(<PieChart label="x" loading />)).toContain('aria-busy="true"')
      const ia = render(<PieChart label="x" interactive donut data={[{ label: 'a', value: 1 }, { label: 'b', value: 3 }]} />)
      expect((ia.match(/<button/g) ?? []).length).toBe(2)
      expect(ia).toContain('aria-pressed="true"')
    })
    it('the radial charts state their values and show empty and loading states', () => {
      const progress = render(<RadialProgress label="Ready" value={17} max={24} caption="students" />)
      expect(progress).toContain('aria-label="Ready: 17 of 24 students"')
      expect(progress).toContain('--color-value: var(--chart-1)')
      expect(render(<RadialProgress label="Ready" value={Number.NaN} />)).toContain('No data yet')
      const items = [{ key: 'a', label: 'Correct', value: 5 }, { key: 'b', label: 'Wrong', value: 2, tone: 'bad' as const }]
      expect(sr(render(<StackedRadialChart label="Outcomes" items={items} />))).toContain('<th scope="row">Correct</th><td>5</td>')
      expect(sr(render(<RadialBarList label="Mastery" items={items} />))).toContain('<th scope="row">Wrong</th><td>2%</td>')
      for (const C of [RadialProgress, StackedRadialChart, RadialBarList]) expect(render(<C label="x" loading />)).toContain('aria-busy="true"')
      expect(render(<StackedRadialChart label="x" items={[]} />)).toContain('No data yet')
    })
    it('StateHeatmap labels every cell with its state, lists them in an sr-only table, and has empty and loading states', () => {
      const out = render(<StateHeatmap columns={[{ key: 'a', label: 'Limits' }]} rows={[{ label: 'Sam', states: { a: 'struggling' } }, { label: 'Ana', states: {} }]} />)
      expect(out).toContain('title="Sam, Limits: Struggling"')
      expect(out).toContain('title="Ana, Limits: Upcoming"')
      expect(sr(out)).toContain('<th scope="row">Sam</th><td>Struggling</td>')
      expect(out).toContain('1 struggling, 1 upcoming')
      expect(render(<StateHeatmap rows={[]} />)).toContain('No students yet')
      expect(render(<StateHeatmap loading />)).toContain('aria-busy="true"')
    })
    it('StateHeatmap reads an unknown state as upcoming and survives duplicate student names without a key warning', () => {
      const warn = vi.spyOn(console, 'error').mockImplementation(() => {})
      const out = render(<StateHeatmap columns={[{ key: 'a', label: 'Limits' }]} rows={[{ label: 'Sam', states: { a: 'mastered' as never } }, { label: 'Sam', states: { a: 'struggling' } }]} />)
      expect(out).toContain('title="Sam, Limits: Upcoming"')
      expect(sr(out)).toContain('<th scope="row">Sam</th><td>Upcoming</td>')
      expect(warn).not.toHaveBeenCalled()
      warn.mockRestore()
    })
    it('series keys may be any string: dots, spaces and duplicates map to distinct internal colours and all reach the table', () => {
      const keys = [{ key: 'a.b c', label: 'First' }, { key: 'a.b c', label: 'Twin' }, { key: 'x/y', label: 'Third' }]
      const data = [{ label: 'Mon', 'a.b c': 5, 'x/y': 2 }]
      for (const out of [render(<SeriesBarChart data={data} series={keys} />), render(<SeriesRadarChart data={[...data, { ...data[0], label: 'Tue' }, { ...data[0], label: 'Wed' }]} series={keys} />)]) {
        expect(out).toContain('--color-s0: var(--chart-1)')
        expect(out).toContain('--color-s1: var(--chart-2)')
        expect(out).toContain('--color-s2: var(--chart-3)')
        expect(out).not.toContain('--color-a.b')
        expect(sr(out)).toContain('<th scope="row">Mon</th>')
      }
      expect(sr(render(<SeriesBarChart data={data} series={keys} />))).toContain('<td>5</td><td>5</td><td>2</td>')
      const radial = [{ key: 'a b', label: 'One', value: 3 }, { key: 'a b', label: 'Two', value: 4 }]
      expect(render(<StackedRadialChart items={radial} />)).toContain('--color-r1: var(--chart-2)')
    })
    it('an interactive pie keeps exactly one slice pressed when its data shrinks under the pick', () => {
      forced.picked = 4
      try {
        const out = render(<PieChart label="x" interactive donut data={[{ label: 'a', value: 1 }, { label: 'b', value: 3 }]} />)
        expect((out.match(/aria-pressed="true"/g) ?? []).length).toBe(1)
        expect(out).toMatch(/aria-pressed="true"[^>]*>(?:<span[^>]*><\/span>)b</)
      } finally {
        forced.picked = undefined
      }
    })
    it('InteractiveBarChart falls back to the first series when defaultKey matches none', () => {
      const out = render(<InteractiveBarChart data={rows} series={modes} defaultKey="nope" title="Minutes" />)
      expect((out.match(/aria-pressed="true"/g) ?? []).length).toBe(1)
      expect(out).toMatch(/aria-pressed="true"[^>]*data-active="true"[\s\S]*?Visual/)
    })
    it('a zero, negative or non-finite max falls back to the data instead of an empty or NaN chart', () => {
      const items = [{ key: 'a', label: 'Correct', value: 5 }, { key: 'b', label: 'Wrong', value: 2 }]
      for (const max of [0, -1, Number.NaN]) {
        expect(sr(render(<RadialBarList label="Mastery" items={items} max={max} />))).toContain('<th scope="row">Correct</th><td>5%</td>')
        for (const out of [render(<StackedRadialChart items={items} max={max} />), render(<SeriesRadarChart max={max} data={[{ label: 'A', v: 1 }, { label: 'B', v: 2 }, { label: 'C', v: 3 }]} series={[{ key: 'v', label: 'V' }]} />)]) expect(out).not.toContain('NaN')
      }
    })
  })
})

describe('series colours never repeat (MAX_SERIES)', () => {
  it('assigns distinct colours to up to 5 series, even when tones are given twice', async () => {
    const { distinctColors, MAX_SERIES } = await import('../src/components/data/chart-utils')
    expect(MAX_SERIES).toBe(5)
    const auto = distinctColors([undefined, undefined, undefined, undefined, undefined])
    expect(new Set(auto).size).toBe(5)
    const dup = distinctColors(['teal', 'teal', 'blue'])
    expect(new Set(dup).size).toBe(3)
  })

  it('shows a "too many series" state for 6 series instead of drawing or cycling colours', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server')
    const { SeriesLineChart, SeriesRadarChart, RadialBarList } = await import('../src/components/data')
    const series = Array.from({ length: 6 }, (_, i) => ({ key: `k${i}`, label: `S${i}` }))
    const data = [{ label: 'A', k0: 1, k1: 2, k2: 3, k3: 4, k4: 5, k5: 6 }, { label: 'B', k0: 1, k1: 2, k2: 3, k3: 4, k4: 5, k5: 6 }, { label: 'C', k0: 1, k1: 2, k2: 3, k3: 4, k4: 5, k5: 6 }]
    for (const html of [
      renderToStaticMarkup(<SeriesLineChart data={data} series={series} />),
      renderToStaticMarkup(<SeriesRadarChart data={data} series={series} />),
      renderToStaticMarkup(<RadialBarList items={series.map((s, i) => ({ key: s.key, label: s.label, value: 10 + i }))} />),
    ]) {
      expect(html).toContain('Too many series')
    }
  })
})
