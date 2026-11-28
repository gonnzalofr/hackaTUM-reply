/**
 * "Chart catalogue" of /debug/gallery: every chart component of src/components/data/ on Vitruvian data (the demo
 * lecture "Limits & Derivatives Intuition", 24 students), grouped by family. The figures add up within a card.
 */
import {
  AreaChart,
  BarChart,
  ChartFooter,
  ComposedChart,
  InteractiveBarChart,
  LineChart,
  PieChart,
  RadarChart,
  RadialBarList,
  RadialProgress,
  SeriesAreaChart,
  SeriesBarChart,
  SeriesLineChart,
  SeriesRadarChart,
  StackedRadialChart,
  StateHeatmap,
  type HeatmapRow,
} from '@/components/data'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/* answers per day and how they went (correct + partly + wrong = answers) */
const DAILY = DAYS.map((label, i) => {
  const correct = [9, 15, 20, 17, 30, 40, 45][i]
  const partly = [3, 4, 6, 5, 8, 9, 11][i]
  const answers = [14, 22, 31, 27, 45, 58, 64][i]
  return { label, answers, correct, partly, wrong: answers - correct - partly, active: [6, 9, 13, 12, 17, 21, 22][i], avg7: [16, 18, 21, 23, 28, 34, 40][i] }
})
/* minutes per day in each mode */
const MODES_DAILY = DAYS.map((label, i) => ({ label, visual: [40, 55, 80, 70, 120, 150, 160][i], socratic: [25, 35, 60, 50, 90, 110, 125][i], practice: [10, 20, 30, 40, 55, 75, 90][i] }))
const MODE_SERIES = [
  { key: 'visual', label: 'Visual' },
  { key: 'socratic', label: 'Socratic' },
  { key: 'practice', label: 'Practice' },
]
const CONCEPTS = ['Functions', 'Avg rate', 'Limits', 'Secant → tangent']
/* students per concept state; each row adds up to 24 */
const STATES = CONCEPTS.map((label, i) => ({
  label,
  consolidated: [18, 11, 5, 1][i],
  introduced: [4, 7, 8, 4][i],
  struggling: [1, 4, 6, 5][i],
  upcoming: [1, 2, 5, 14][i],
}))
const STATE_SERIES = [
  { key: 'consolidated', label: 'Consolidated', tone: 'consolidated' as const },
  { key: 'introduced', label: 'Introduced', tone: 'introduced' as const },
  { key: 'struggling', label: 'Struggling', tone: 'struggling' as const },
  { key: 'upcoming', label: 'Upcoming', tone: 'upcoming' as const },
]
const ACCURACY = CONCEPTS.map((label, i) => ({ label, value: [86, 69, 54, 50][i] }))
const ACCURACY_DELTA = CONCEPTS.map((label, i) => ({ label, value: [6, -3, -12, 2][i] }))
const MISCONCEPTIONS = [
  { label: 'The limit is the value of f at the point', value: 14 },
  { label: 'A secant slope is the tangent slope', value: 9 },
  { label: 'No value at the point means no limit', value: 6 },
  { label: 'Dividing by zero ends the problem', value: 4 },
]
const SHORT_MISCONCEPTIONS = [
  { label: 'Limit = value', value: 14 },
  { label: 'Secant = tangent', value: 9 },
  { label: 'No value, no limit', value: 6 },
  { label: 'Divide by zero', value: 4 },
]
/* students per confidence level and whether they were right (confidence vs correctness) */
const CONFIDENCE = [
  { label: 'Guessing', right: 12, wrong: 31 },
  { label: 'Unsure', right: 34, wrong: 22 },
  { label: 'Fairly sure', right: 58, wrong: 18 },
  { label: 'Certain', right: 71, wrong: 9 },
]
const CONFIDENCE_SERIES = [
  { key: 'right', label: 'Right', tone: 'teal' as const },
  { key: 'wrong', label: 'Wrong', tone: 'bad' as const },
]
const MASTERY = ['Functions', 'Avg rate', 'Limits', 'Secant → tangent', 'Continuity'].map((label, i) => ({ label, sam: [88, 64, 35, 22, 41][i], cls: [78, 62, 48, 36, 44][i] }))
const MASTERY_SERIES = [
  { key: 'sam', label: 'Sam' },
  { key: 'cls', label: 'Class average' },
]
const TIME_BY_MODE = [
  { label: 'Visual', value: 675 },
  { label: 'Socratic', value: 495 },
  { label: 'Practice', value: 320 },
]
const OUTCOME = [
  { key: 'correct', label: 'Correct', value: 176, tone: 'teal' as const },
  { key: 'partly', label: 'Partly', value: 46, tone: 'orange' as const },
  { key: 'wrong', label: 'Wrong', value: 45, tone: 'bad' as const },
]
const NAMES = ['Sam', 'Ana', 'Lukas', 'Mia', 'Omar', 'Eva', 'Noah', 'Lea', 'Ravi', 'Zoe']
const HEAT_COLS = [
  { key: 'f', label: 'Functions' },
  { key: 'r', label: 'Avg rate' },
  { key: 'l', label: 'Limits' },
  { key: 's', label: 'Secant' },
]
const HEAT_ROWS: HeatmapRow[] = NAMES.map((label, i) => {
  const pick = (a: string) => a.split(' ') as ('consolidated' | 'introduced' | 'struggling' | 'upcoming')[]
  const s = pick(['consolidated consolidated introduced upcoming', 'consolidated introduced struggling upcoming', 'consolidated consolidated consolidated introduced', 'introduced struggling struggling upcoming', 'consolidated consolidated introduced introduced', 'consolidated introduced introduced upcoming', 'introduced introduced struggling struggling', 'consolidated consolidated consolidated consolidated', 'consolidated struggling upcoming upcoming', 'introduced upcoming upcoming upcoming'][i])
  return { label, states: { f: s[0], r: s[1], l: s[2], s: s[3] } }
})
const pct = (n: number) => `${n}%`
const min = (n: number) => `${n} min`
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} pts`

function Group({ title, note, cols = 3, children }: { title: string; note: string; cols?: 2 | 3; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline gap-3">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        <p className="text-sm text-muted-foreground">{note}</p>
      </div>
      <div className={cols === 3 ? 'grid gap-3 md:grid-cols-2 xl:grid-cols-3' : 'grid gap-3 md:grid-cols-2'}>{children}</div>
    </div>
  )
}

export function ChartCatalogue() {
  return (
    <div className="flex flex-col gap-10">
      <Group title="Area" note="how much, over time">
        <AreaChart data={DAILY.map((d) => ({ label: d.label, value: d.answers }))} label="Answers per day" title="Default" description="Answers per day, last 7 days" footer={<ChartFooter trend="up" note="Sunday to Saturday">Answers up 24% on last week</ChartFooter>} />
        <SeriesAreaChart variant="stacked" data={MODES_DAILY} series={MODE_SERIES} valueFormat={min} label="Minutes per mode and day" title="Stacked" description="Minutes spent per mode, whole class" footer={<ChartFooter trend="up" note="Visual stays the biggest share">Practice time tripled since Sunday</ChartFooter>} />
        <SeriesAreaChart variant="expand" data={MODES_DAILY} series={MODE_SERIES} label="Share of time per mode" title="Stacked 100%" description="Share of the day's minutes per mode" footer={<ChartFooter note="Practice grows from 13% to 24%">The mix shifts towards practice</ChartFooter>} />
        <SeriesAreaChart curve="step" data={DAILY.map((d, i) => ({ label: d.label, ready: [1, 2, 4, 6, 9, 13, 17][i] }))} series={[{ key: 'ready', label: 'Students ready', tone: 'blue' }]} label="Students ready, cumulative" title="Step" description="Students with every key concept consolidated" footer={<ChartFooter note="17 of 24 students">Steps up when a student finishes</ChartFooter>} />
        <SeriesAreaChart gradient data={DAILY.map((d) => ({ label: d.label, active: d.active }))} series={[{ key: 'active', label: 'Active students' }]} label="Active students per day" title="Gradient" description="Students active per day" footer={<ChartFooter trend="up" note="Peak 22 of 24 on Saturday">Active students up 3x since Sunday</ChartFooter>} />
        <SeriesAreaChart data={DAILY} series={[{ key: 'answers', label: 'Answers' }, { key: 'correct', label: 'Correct', tone: 'orange' }]} label="Answers and correct answers" title="With legend" description="Overlaid series name themselves in the legend" footer={<ChartFooter note="Correct answers keep pace with volume">Accuracy holds at about 69%</ChartFooter>} />
      </Group>

      <Group title="Bar" note="a comparison across categories">
        <BarChart data={ACCURACY} valueFormat={pct} label="Accuracy by concept" title="Vertical" description="Share of answers correct" footer={<ChartFooter trend="down" note="Limits and secant fall below 55%">Accuracy dips as concepts get harder</ChartFooter>} />
        <SeriesBarChart horizontal data={MISCONCEPTIONS} series={[{ key: 'value', label: 'Students', tone: 'orange' }]} label="Most picked misconceptions" title="Horizontal" description="Students who picked each misconception" footer={<ChartFooter note="Long names are cut and keep a tooltip title">The limit is not the value at the point</ChartFooter>} />
        <SeriesBarChart data={CONFIDENCE} series={CONFIDENCE_SERIES} label="Confidence against correctness" title="Grouped" description="Answers by how sure the student was" footer={<ChartFooter note="Wrong answers fall as confidence rises">Confidence tracks correctness</ChartFooter>} />
        <SeriesBarChart stacked data={STATES} series={STATE_SERIES} label="Students per concept state" title="Stacked" description="24 students, by concept state" footer={<ChartFooter note="Concept states keep the state colours">Secant is where the class is least ready</ChartFooter>} />
        <SeriesBarChart valueLabels data={ACCURACY} series={[{ key: 'value', label: 'Accuracy', tone: 'blue' }]} valueFormat={pct} label="Accuracy with value labels" title="Value labels" description="Four bars, each with its value" footer={<ChartFooter note="Labels suit a handful of bars">Functions at 86%, secant at 50%</ChartFooter>} />
        <SeriesBarChart data={ACCURACY_DELTA} series={[{ key: 'value', label: 'Change in accuracy', tone: 'teal' }]} valueFormat={signed} label="Change in accuracy" title="Negative values" description="Points gained or lost since the last lecture" footer={<ChartFooter trend="down" note="The axis runs below zero">Limits lost 12 points</ChartFooter>} />
        <div className="md:col-span-2 xl:col-span-3">
          <InteractiveBarChart data={DAILY} series={[{ key: 'answers', label: 'Answers' }, { key: 'active', label: 'Active students', tone: 'blue' }]} label="Answers and active students per day" title="Interactive" description="Pick a series in the header; the totals are the whole week" height={220} />
        </div>
      </Group>

      <Group title="Line" note="a trend">
        <LineChart data={DAILY.map((d) => ({ label: d.label, value: d.answers }))} label="Answers per day" title="Single" description="Answers per day, last 7 days" footer={<ChartFooter trend="up" note="Sunday to Saturday">Answers up 24% on last week</ChartFooter>} />
        <SeriesLineChart data={MODES_DAILY} series={MODE_SERIES} dots={false} valueFormat={min} label="Minutes per mode" title="Multiple series" description="Minutes per day in each mode" footer={<ChartFooter note="Three modes, three colours">Visual leads every day</ChartFooter>} />
        <SeriesLineChart data={DAILY} series={[{ key: 'correct', label: 'Correct' }, { key: 'wrong', label: 'Wrong', tone: 'bad' }]} label="Correct and wrong answers" title="With dots" description="Correct against wrong answers per day" footer={<ChartFooter trend="up" note="Wrong answers grow slower">Correct answers up 5x</ChartFooter>} />
        <SeriesLineChart curve="step" data={DAILY.map((d, i) => ({ label: d.label, left: [24, 23, 21, 20, 17, 11, 7][i] }))} series={[{ key: 'left', label: 'Students not ready', tone: 'orange' }]} label="Students not ready" title="Step" description="Students who still need the roadmap" footer={<ChartFooter trend="down" note="Lecture in 18 h">7 students left</ChartFooter>} />
        <SeriesLineChart valueLabels data={ACCURACY} series={[{ key: 'value', label: 'Accuracy', tone: 'blue' }]} valueFormat={pct} label="Accuracy with value labels" title="Value labels" description="Accuracy per concept in lecture order" footer={<ChartFooter trend="down" note="A line across concepts is an order, not a time">Accuracy falls along the lecture</ChartFooter>} />
      </Group>

      <Group title="Pie and donut" note="how a whole splits">
        <PieChart data={TIME_BY_MODE} valueFormat={min} label="Time per mode" title="Pie" description="Minutes spent in each mode" footer={<ChartFooter note="1,490 minutes in all">Visual takes 45% of the time</ChartFooter>} />
        <PieChart donut totalLabel="minutes" data={TIME_BY_MODE} label="Time per mode" title="Donut with total" description="The total sits in the middle" footer={<ChartFooter note="Same data as the pie">Three modes, 1,490 minutes</ChartFooter>} />
        <PieChart labels="value" data={SHORT_MISCONCEPTIONS} valueFormat={(n) => String(n)} label="Misconceptions" title="With labels" description="Students per misconception, value on each slice" footer={<ChartFooter note="Names are in the legend">33 picks in all</ChartFooter>} />
        <PieChart donut legend totalLabel="pairs" data={STATE_SERIES.map((s) => ({ label: s.label, value: STATES.reduce((sum, row) => sum + row[s.key as 'consolidated'], 0), tone: s.tone }))} label="Concept states" title="With legend, state colours" description="Student-concept pairs by state" footer={<ChartFooter note="96 pairs: 24 students, 4 concepts">Concept states keep their own colours</ChartFooter>} />
        <PieChart interactive donut data={TIME_BY_MODE} label="Time per mode" title="Interactive donut" description="Minutes per mode; pick a slice with the mouse or the buttons" />
        <PieChart interactive data={OUTCOME.map(({ label, value, tone }) => ({ label, value, tone }))} label="Answer outcomes" title="Interactive pie" description="Correct, partly right and wrong answers" />
      </Group>

      <Group title="Radar" note="a profile across concepts">
        <RadarChart data={MASTERY.map((m) => ({ label: m.label, value: m.sam }))} label="Sam's mastery" title="Single" description="Per concept, 0 to 100" footer={<ChartFooter note="Limits and secant need practice">Strong on functions, weak on limits</ChartFooter>} />
        <SeriesRadarChart data={MASTERY} series={MASTERY_SERIES} label="Sam against the class" title="Multiple series" description="One student against the class average" footer={<ChartFooter note="Sam is above average on two concepts">Sam trails the class on limits</ChartFooter>} />
        <SeriesRadarChart grid="circle" data={MASTERY} series={MASTERY_SERIES} label="Sam against the class" title="Circle grid" description="Rings instead of polygons" footer={<ChartFooter note="Same data as the card before">Rings read as distance from the centre</ChartFooter>} />
        <SeriesRadarChart grid="lines" filled={false} data={MASTERY} series={MASTERY_SERIES} label="Sam against the class" title="Lines, outlines" description="Spokes only, profiles as outlines" footer={<ChartFooter note="Outlines keep overlaps readable">Where the two lines cross, Sam matches the class</ChartFooter>} />
        <SeriesRadarChart dots={false} max={50} data={MASTERY.map((m) => ({ label: m.label, sam: m.sam / 2, cls: m.cls / 2 }))} series={MASTERY_SERIES} valueFormat={(n) => String(n)} label="Points out of 50" title="No dots, scale 0 to 50" description="`max` sets the radius of the outer ring" footer={<ChartFooter note="Outer ring is 50">A profile never fills more than its share</ChartFooter>} />
        <RadarChart data={MASTERY.slice(0, 2).map((m) => ({ label: m.label, value: m.sam }))} label="Two concepts" title="Too few axes" description="Under 3 concepts is not a shape" />
      </Group>

      <Group title="Radial" note="shares as rings">
        <RadialProgress value={17} max={24} caption="students ready" label="Students ready" title="Progress ring" description="Students with all key concepts consolidated" footer={<ChartFooter note="17 of 24 students">71% ready, lecture in 18 h</ChartFooter>} />
        <StackedRadialChart items={OUTCOME} totalLabel="answers" label="Answer outcomes" title="Stacked" description="Correct, partly right and wrong answers" footer={<ChartFooter note="176 correct, 46 partly, 45 wrong">66% of answers are correct</ChartFooter>} />
        <RadialBarList items={MASTERY.slice(0, 4).map((m) => ({ key: m.label.slice(0, 3), label: m.label, value: m.cls }))} label="Class mastery" title="Several items" description="Class mastery per concept, a full ring is 100%" footer={<ChartFooter note="Innermost ring is Functions">Mastery drops ring by ring</ChartFooter>} />
        <RadialProgress value={4} max={4} tone="consolidated" centerLabel="4 / 4" caption="done" label="Roadmap steps done" title="Ring in a state colour" description="Concept state colour for a state-bound value" />
      </Group>

      <Group title="Composed" note="bars and a line on one axis (same unit, never two scales)" cols={2}>
        <ComposedChart data={DAILY} series={[{ key: 'answers', label: 'Answers', kind: 'bar' }, { key: 'avg7', label: '7-day average', kind: 'line', tone: 'orange' }]} label="Answers against their average" title="Bar and line" description="Answers per day with the 7-day average on the same axis" yAxis dots={false} footer={<ChartFooter trend="up" note="Weekend days beat the average by 50%">Answers rise faster than the average</ChartFooter>} />
        <ComposedChart data={DAILY} series={[{ key: 'answers', label: 'Answers', kind: 'area', tone: 'blue' }, { key: 'correct', label: 'Correct', kind: 'bar', tone: 'teal' }]} label="Answers and correct answers" title="Area and bar" description="Total answers behind the correct ones" yAxis footer={<ChartFooter note="One value axis for both">Correct answers are about 69% of the area</ChartFooter>} />
      </Group>

      <Group title="Edge data" note="what real data does: one point, a category named like a series, fractions, long names">
        <AreaChart data={[{ label: 'Sun', value: 14 }]} label="One day of data" title="One point" description="An area of one point is shown as a dot" />
        <BarChart data={[{ label: 'value', value: 12 }, { label: 'Limits', value: 7 }, { label: 'Secant', value: 3 }]} label="Answers" title="Category named like a series" description="Hover the first bar: the tooltip says “value”, not the series name" />
        <LineChart data={[0.25, 0.5, 0.75, 1.25, 1.5].map((value, i) => ({ label: `Q${i + 1}`, value }))} yAxis label="Hours per question" title="Fractions" description="Ticks and values keep their decimals" />
        <BarChart data={['Average rate of change over an interval', 'Limits: what a value approaches', 'From secant lines to the tangent line', 'Continuity at a point'].map((label, i) => ({ label, value: [64, 35, 22, 41][i] }))} yAxis valueFormat={pct} label="Mastery" title="Long names" description="Labels are cut, never hidden; the full name is the SVG title" />
        <RadarChart data={[]} label="Mastery" title="Empty" description="No data yet" />
        <SeriesBarChart loading data={[]} series={[{ key: 'a', label: 'A' }]} label="Answers" title="Loading" description="A skeleton of the same height" />
      </Group>

      <Group title="Grid" note="who is where (plain divs on the state tokens)" cols={2}>
        <div className="max-w-3xl rounded-xl border border-border bg-card p-5 md:col-span-2">
          <h4 className="text-base font-semibold text-foreground">Students by concept</h4>
          <p className="mb-4 text-sm text-muted-foreground">Each cell is one student on one concept</p>
          <StateHeatmap columns={HEAT_COLS} rows={HEAT_ROWS} />
        </div>
      </Group>
    </div>
  )
}
