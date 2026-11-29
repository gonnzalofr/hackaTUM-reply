/**
 * /debug/gallery: every foundation token and component, in the current theme (toggle top right).
 * Used to check the design system in both themes and to review cards before they reach a screen.
 */
import { useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Eye,
  GraduationCap,
  Home,
  MessageCircleQuestion,
  Moon,
  MoreHorizontal,
  NotebookPen,
  Plus,
  Send,
  Star,
  Sun,
  Target,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, Panel, SectionLabel } from '@/components/ui/card'
import { Chip, Tag } from '@/components/ui/chip'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { RoadmapGraph, type RoadmapEdge, type RoadmapNode } from '@/components/roadmap/RoadmapGraph'
import { Row } from '@/components/ui/row'
import { Segmented } from '@/components/ui/segmented'
import { ProgressPie, StatusIcon, type ConceptState } from '@/components/ui/status-icon'
import { Hint } from '@/components/ui/tooltip'
import { ConfidenceSlider } from '@/components/ui/confidence-slider'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuSeparator, MenuShortcut, MenuTrigger } from '@/components/ui/menu'
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPopup, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { toastManager } from '@/components/ui/toast'
import { AnimatedLogo, Wordmark } from '@/components/brand/Logo'
import { Orb, type OrbMood } from '@/components/brand/Orb'
import { Markdown } from '@/components/Markdown'
import { AreaChart, BarChart, BarList, ChartFooter, LineChart, RadarChart, RadialChart, StatTile, StateDistributionBar, STATE_ORDER, type StateCounts } from '@/components/data'
import { ChartCatalogue } from './ChartCatalogue'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-border py-10 first:border-t-0">
      <div className="mb-5 flex items-baseline gap-3">
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  )
}

function Swatch({ name, cls, hex }: { name: string; cls: string; hex?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={cn('size-8 rounded-md surface-ring', cls)} />
      <span className="flex flex-col">
        <span className="text-sm font-medium text-text-secondary">{name}</span>
        {hex && <span className="font-mono text-[11px] text-muted-foreground">{hex}</span>}
      </span>
    </div>
  )
}

const ROADMAP: { title: string; state: ConceptState; key?: boolean; remedial?: string }[] = [
  { title: 'Functions and graphs', state: 'consolidated' },
  { title: 'Average rate of change', state: 'introduced', key: true },
  { title: 'Slope of a line', state: 'struggling', remedial: 'You mixed up rise and run twice' },
  { title: 'Limits: what a value approaches', state: 'upcoming', key: true },
  { title: 'From secant to tangent', state: 'locked', key: true },
]

const ROADMAP_NODES: RoadmapNode[] = [
  { id: 'fn', title: 'Functions and graphs', state: 'consolidated' },
  { id: 'avg', title: 'Average rate of change', state: 'introduced', key: true },
  { id: 'slope', title: 'Slope of a line', state: 'struggling' },
  { id: 'lim', title: 'Limits: what a value approaches', state: 'upcoming', key: true },
  { id: 'tan', title: 'From secant to tangent', state: 'locked', key: true },
]
const ROADMAP_EDGES: RoadmapEdge[] = [
  { from: 'fn', to: 'avg' },
  { from: 'avg', to: 'lim' },
  { from: 'lim', to: 'tan' },
  { from: 'avg', to: 'slope', kind: 'remedial' },
]

const MATH_PROSE_SAMPLE = String.raw`The derivative at $x_0$ is $f'(x_0) = \lim_{h \to 0} \frac{f(x_0 + h) - f(x_0)}{h}$; for $f(x) = \sqrt{x}$ this gives $\frac{1}{2\sqrt{x_0}}$ when $x_0 > 0$.

TeX spacing: $a\,b \; c\:d \! e \ f \quad g \qquad h$ and units $9.8\ \text{m/s}^2$.

$$
\begin{aligned}
\frac{\Delta y}{\Delta x} &= \frac{\sqrt{x_0 + h} - \sqrt{x_0}}{h} \\
f'(x_0) &= \lim_{h \to 0} \frac{1}{\sqrt{x_0 + h} + \sqrt{x_0}} = \frac{1}{2\sqrt{x_0}}
\end{aligned}
$$`

const MATH_OPTIONS = [
  String.raw`Instantaneous slope: $\lim_{h \to 0} \frac{f(x_0 + h) - f(x_0)}{h}$`,
  String.raw`Average rate over $h \neq 0$: $\frac{\sqrt{x_0 + h} - \sqrt{x_0}}{h}$`,
  String.raw`Piecewise form: $g(x) = \begin{cases} x^2 & x \ge 0 \\ -x & x < 0 \end{cases}$`,
]

const MATH_TABLE_SAMPLE = String.raw`| Quantity | Expression | Limit as $h \to 0$ |
|---|---|---|
| Secant slope | $\frac{f(x_0 + h) - f(x_0)}{h}$ | $f'(x_0)$ |
| Square root | $\frac{\sqrt{x_0 + h} - \sqrt{x_0}}{h}$ | $\frac{1}{2\sqrt{x_0}}$ |
| Units & spacing | $9.8\ \text{m/s}^2 \quad (t > 0)$ | $a\,t$ |`

const DIAGRAM_SAMPLE = [
  '```mermaid',
  'flowchart TD',
  '  A["Functions and graphs"] --> B["Average rate of change"]',
  '  B --> C["Limits"]',
  '  C --> D["Secant to tangent: $$f\'(x_0)$$"]',
  '  B -. remedial .-> E["Slope of a line"]',
  '```',
].join('\n')

/* Teacher dashboard sample: shaped like GET /api/lectures/:id/readiness (nodes[].counts, answered, correct), demo lecture. */
const LECTURE_STUDENTS = 24
const READINESS_NODES: { title: string; isKey: boolean; state: ConceptState; counts: Required<StateCounts>; answered: number; correct: number }[] = [
  { title: 'Functions and graphs', isKey: false, state: 'consolidated', counts: { consolidated: 18, introduced: 4, struggling: 1, upcoming: 1 }, answered: 96, correct: 83 },
  { title: 'Average rate of change', isKey: true, state: 'introduced', counts: { consolidated: 11, introduced: 7, struggling: 4, upcoming: 2 }, answered: 88, correct: 61 },
  { title: 'Limits: what a value approaches', isKey: true, state: 'struggling', counts: { consolidated: 5, introduced: 8, struggling: 6, upcoming: 5 }, answered: 74, correct: 40 },
  { title: 'From secant to tangent', isKey: true, state: 'upcoming', counts: { consolidated: 1, introduced: 4, struggling: 5, upcoming: 14 }, answered: 36, correct: 18 },
]
const ANSWERS_7D = [
  { label: 'Sun', value: 14 },
  { label: 'Mon', value: 22 },
  { label: 'Tue', value: 31 },
  { label: 'Wed', value: 27 },
  { label: 'Thu', value: 45 },
  { label: 'Fri', value: 58 },
  { label: 'Sat', value: 64 },
]
/* One student's mastery per concept (0..100), for the radar: Sam, the demo learner. */
const SAM_MASTERY = [
  { label: 'Functions', value: 88 },
  { label: 'Avg rate', value: 64 },
  { label: 'Limits', value: 35 },
  { label: 'Secant → tangent', value: 22 },
]
const ACTIVE_7D = [
  { label: 'Sun', value: 6 },
  { label: 'Mon', value: 9 },
  { label: 'Tue', value: 13 },
  { label: 'Wed', value: 12 },
  { label: 'Thu', value: 17 },
  { label: 'Fri', value: 21 },
  { label: 'Sat', value: 22 },
]
const totalCounts = (): Required<StateCounts> =>
  STATE_ORDER.reduce((acc, k) => ({ ...acc, [k]: READINESS_NODES.reduce((s, n) => s + n.counts[k], 0) }), {} as Required<StateCounts>)
const pct = (n: number) => `${n}%`
/* Every tile figure is derived from the data above, so the dashboard adds up. */
const ANSWERS_WEEK = ANSWERS_7D.reduce((s, d) => s + d.value, 0)
const ACCURACY = Math.round((READINESS_NODES.reduce((s, n) => s + n.correct, 0) / READINESS_NODES.reduce((s, n) => s + n.answered, 0)) * 100)
const KEY_NODES = READINESS_NODES.filter((n) => n.isKey)
const KEY_CONSOLIDATED = KEY_NODES.reduce((s, n) => s + n.counts.consolidated, 0)
const KEY_STRUGGLING = KEY_NODES.reduce((s, n) => s + n.counts.struggling, 0)

function DashCard({ title, note, className, children }: { title: string; note?: string; className?: string; children: React.ReactNode }) {
  return (
    <Card className={cn('gap-3 p-4', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium text-foreground">{title}</h3>
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </div>
      {children}
    </Card>
  )
}

function TeacherDashboardDemo() {
  const SHORT = ['Functions', 'Avg rate', 'Limits', 'Secant → tangent']
  const accuracy = READINESS_NODES.map((n, i) => ({ label: SHORT[i], value: Math.round((n.correct / n.answered) * 100) }))
  const missed = [...READINESS_NODES]
    .map((n) => ({ label: n.title, value: n.answered - n.correct, state: n.state }))
    .sort((a, b) => b.value - a.value)
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-3 text-xs font-medium text-muted-foreground">Limits &amp; Derivatives Intuition · {LECTURE_STUDENTS} students · lecture in 18 h</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Key concepts consolidated" value={KEY_CONSOLIDATED} unit={`/ ${KEY_NODES.length * LECTURE_STUDENTS}`} delta={{ value: 4, label: 'since yesterday', goodDirection: 'up' }} />
          <StatTile label="Answers this week" value={ANSWERS_WEEK} delta={{ value: 24, unit: '%', label: 'vs last week', goodDirection: 'up' }} trend={ANSWERS_7D.map((d) => d.value)} />
          <StatTile label="Accuracy" value={ACCURACY} unit="%" delta={{ value: -2, unit: ' pts', label: 'vs last week', goodDirection: 'up' }} trend={[72, 71, 72, 70, 70, 69, ACCURACY]} trendTone="blue" />
          <StatTile label="Struggling on key concepts" value={KEY_STRUGGLING} unit={`/ ${KEY_NODES.length * LECTURE_STUDENTS}`} delta={{ value: 2, label: 'since yesterday', goodDirection: 'down' }} />
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <DashCard title="Concept readiness" note="students per state" className="lg:col-span-7">
          <div className="flex flex-col">
            {READINESS_NODES.map((n) => (
              <div key={n.title} className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_3.5rem] items-center gap-4 border-t border-border py-2.5 first:border-t-0">
                <span className="flex min-w-0 items-center gap-2 text-sm text-foreground">
                  <span className="truncate">{n.title}</span>
                  {n.isKey && <Tag>Key</Tag>}
                </span>
                <StateDistributionBar counts={n.counts} label={n.title} />
                <span className="tabular text-right text-xs text-muted-foreground">
                  {n.counts.consolidated} / {LECTURE_STUDENTS}
                </span>
              </div>
            ))}
          </div>
          <div className="border-t border-border pt-3">
            <StateDistributionBar variant="legend" size="sm" counts={totalCounts()} label="All concepts" />
          </div>
        </DashCard>
        <LineChart
          className="lg:col-span-5"
          data={ANSWERS_7D}
          label="Answers per day"
          title="Answers per day"
          description="Last 7 days"
          footer={<ChartFooter trend="up" note="Sunday to Saturday">Answers up 24% on last week</ChartFooter>}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <RadarChart
          className="lg:col-span-4"
          data={SAM_MASTERY}
          label="Sam's mastery"
          title="Sam's mastery"
          description="Per concept, 0 to 100"
          footer={<ChartFooter note="Limits and secant need practice">Strong on functions, weak on limits</ChartFooter>}
        />
        <AreaChart
          className="lg:col-span-5"
          data={ACTIVE_7D}
          label="Students active per day"
          tone="blue"
          title="Students active per day"
          description="Last 7 days"
          footer={<ChartFooter trend="up" note={`Peak 22 of ${LECTURE_STUDENTS} students on Saturday`}>Active students up 3x since Sunday</ChartFooter>}
        />
        <RadialChart
          className="lg:col-span-3"
          value={KEY_CONSOLIDATED}
          total={KEY_NODES.length * LECTURE_STUDENTS}
          caption="consolidated"
          label="Key concepts consolidated"
          title="Key concepts"
          description="Consolidated, whole class"
          footer={<ChartFooter note={`3 key concepts, ${LECTURE_STUDENTS} students`}>Student-concept pairs consolidated</ChartFooter>}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <DashCard title="Most-missed concepts" note="wrong answers" className="lg:col-span-5">
          <BarList items={missed} tone="orange" maxRows={3} label="Most-missed concepts" />
        </DashCard>
        <BarChart
          className="lg:col-span-7"
          data={accuracy}
          label="Accuracy by concept"
          valueFormat={pct}
          title="Accuracy by concept"
          description="Share of answers correct"
          footer={<ChartFooter trend="down" note="Limits and secant fall below 55%">Accuracy dips as the concepts get harder</ChartFooter>}
        />
      </div>

      <div>
        <p className="mb-3 text-xs font-medium text-muted-foreground">Empty and loading states</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Students ready" value={null} />
          <StatTile label="Answers this week" loading />
          <DashCard title="Concept readiness" note="no students yet">
            <StateDistributionBar counts={{}} variant="legend" />
            <StateDistributionBar loading />
          </DashCard>
          <DashCard title="Most-missed concepts">
            <BarList items={[]} />
          </DashCard>
          <LineChart title="Answers per day" data={[]} height={120} />
          <RadarChart title="Sam's mastery" data={[]} height={120} />
          <AreaChart title="Students active per day" loading height={120} />
          <BarChart title="Accuracy by concept" loading height={120} />
          <RadialChart title="Key concepts" height={120} />
        </div>
      </div>
    </div>
  )
}

export function GalleryPage() {
  const { theme, toggle } = useTheme()
  const [mode, setMode] = useState('visual')
  const [confIdx, setConfIdx] = useState(3)
  const [dontKnow, setDontKnow] = useState(false)
  const [picked, setPicked] = useState<number | null>(1)
  const [mathPicked, setMathPicked] = useState<number>(0)
  const [mood, setMood] = useState<OrbMood>('idle')
  const [selected, setSelected] = useState(1)

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-40 flex h-11 items-center justify-between border-b border-border bg-background/80 px-6 backdrop-blur-[20px]">
        <div className="flex items-center gap-3">
          <Wordmark />
          <span className="text-sm text-text-quaternary">/</span>
          <span className="text-sm font-medium text-text-secondary">Design system</span>
        </div>
        <div className="flex items-center gap-1">
          <Hint label={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
            <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
              {theme === 'dark' ? <Sun /> : <Moon />}
            </Button>
          </Hint>
        </div>
      </header>

      <main className="mx-auto max-w-[1100px] px-8 pb-24">
        <Section title="Identity" note="Jaime's files, loaded from branding/">
          <div className="flex flex-wrap items-center gap-12">
            <div className="bloom w-[360px]">
              <AnimatedLogo />
            </div>
            <div className="flex flex-col items-center gap-3">
              <Orb mood={mood} size={140} />
              <Segmented
                layoutId="orb-mood"
                aria-label="Orb mood"
                size="xs"
                value={mood}
                onValueChange={(v) => setMood(v as OrbMood)}
                items={['idle', 'wrong', 'confused', 'corrected'].map((m) => ({ value: m, label: m }))}
              />
            </div>
          </div>
        </Section>

        <Section title="Surfaces and text" note="Linear's app ramp: ground < panel < card < floating; four text levels">
          <div className="grid grid-cols-4 gap-4">
            <Swatch name="ground" cls="bg-background" hex={theme === 'dark' ? '#08090a' : '#efeff0'} />
            <Swatch name="panel" cls="bg-card" hex={theme === 'dark' ? '#0f1011' : '#f9f9fa'} />
            <Swatch name="card" cls="bg-surface-2" hex={theme === 'dark' ? '#141516' : '#ffffff'} />
            <Swatch name="floating" cls="bg-popover" hex={theme === 'dark' ? '#1c1c1f' : '#ffffff'} />
          </div>
          <div className="mt-6 flex gap-8 text-base">
            <span className="text-foreground">Primary text</span>
            <span className="text-text-secondary">Secondary</span>
            <span className="text-muted-foreground">Tertiary</span>
            <span className="text-text-quaternary">Quaternary</span>
          </div>
        </Section>

        <Section title="Accents" note="Indigo is used sparingly; each colour has one job">
          <div className="grid grid-cols-4 gap-4">
            <Swatch name="brand · one primary action, focus" cls="bg-primary" hex="#5e6ad2" />
            <Swatch name="link" cls="bg-link" />
            <Swatch name="red · struggling, error" cls="bg-red" />
            <Swatch name="green · consolidated, success" cls="bg-green" />
            <Swatch name="yellow · introduced, deadline, key concept" cls="bg-yellow" />
            <Swatch name="orange" cls="bg-orange" />
            <Swatch name="blue · info" cls="bg-blue" />
            <Swatch name="teal" cls="bg-teal" />
          </div>
        </Section>

        <Section title="Type" note="Inter Variable, cv01 + ss03; display titles at 510 with -0.022em">
          <div className="space-y-3">
            <p className="text-7xl font-medium text-foreground">Prepare to learn.</p>
            <p className="text-5xl font-medium text-foreground">Arrive at the lecture ready</p>
            <p className="text-3xl font-medium text-foreground">Limits: what a value approaches</p>
            <p className="text-xl font-semibold text-text-secondary">Average rate of change</p>
            <p className="max-w-[624px] text-base text-text-secondary">
              Tutor prose at 15/24. The secant line joins two points on the curve; as the gap h shrinks, its slope settles toward
              one number, the slope of the tangent.
            </p>
            <p className="text-sm text-text-secondary">UI text at 13px · the size of rows, buttons and menus</p>
            <p className="text-xs text-muted-foreground">Micro 12px · group labels, meta</p>
            <p className="font-mono text-xs text-muted-foreground">STEP 1 · f'(x) = lim h→0 (f(x+h) − f(x)) / h</p>
          </div>
        </Section>

        <Section title="Buttons, chips, keys" note="28px default, radius 6, press scales to .97">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary">Publish roadmap</Button>
            <Button>Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="invert" shape="pill" size="md">
              I'm a student
            </Button>
            <Button variant="danger">Remove</Button>
            <Button variant="link">Open the visual library</Button>
            <Button size="xs">Extra small</Button>
            <Button size="md" variant="primary">
              Medium
            </Button>
            <Button size="lg" variant="primary">
              Start concept 1
            </Button>
            <Button size="icon" variant="ghost" aria-label="More">
              <MoreHorizontal />
            </Button>
            <Button size="icon" aria-label="New">
              <Plus />
            </Button>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Chip icon={<ProgressPie value={0.25} className="text-state-introduced" />}>1/4 ready</Chip>
            <Chip icon={<Clock className="text-yellow" />}>Lecture in 24 h</Chip>
            <Chip dot="var(--red)">Struggling</Chip>
            <Chip dot="var(--green)">Consolidated</Chip>
            <Chip icon={<Star className="fill-yellow text-yellow" />}>Key concept</Chip>
            <Tag>Haiku 5.5</Tag>
            <KbdGroup>
              <Kbd>⌘</Kbd>
              <Kbd>B</Kbd>
            </KbdGroup>
            <Kbd>J</Kbd>
            <Kbd>K</Kbd>
          </div>
        </Section>

        <Section title="Concept states" note="Linear's status-icon geometry; click a row to see the wedge animate">
          <div className="grid grid-cols-2 gap-10">
            <div>
              <SectionLabel>
                Roadmap <span className="ml-auto text-text-quaternary">1/5 consolidated</span>
              </SectionLabel>
              <div className="relative mt-1 flex flex-col gap-0.5">
                {ROADMAP.map((c, i) => (
                  <div key={c.title}>
                    <Row selected={selected === i} onClick={() => setSelected(i)} className={cn(c.remedial && 'pl-6')}>
                      <StatusIcon state={c.state} label={c.state} />
                      <span className="truncate">{c.title}</span>
                      {c.key && <Star className="ml-auto !size-3 fill-yellow text-yellow" aria-label="Key concept" />}
                    </Row>
                    {c.remedial && <p className="pb-1 pl-[46px] text-xs text-muted-foreground">{c.remedial}</p>}
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">Upcoming · introduced (seen, not yet shown) · struggling · consolidated · locked (remedial, not reached)</p>
              <div className="flex gap-5">
                {(['upcoming', 'introduced', 'struggling', 'consolidated', 'locked'] as const).map((s) => (
                  <span key={s} className="flex items-center gap-1.5 text-xs text-text-secondary">
                    <StatusIcon state={s} size={16} /> {s}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Section>

        <Section title="Roadmap" note="Layered graph (dagre): current node glows, dashed edge is remedial">
          <Card className="mx-auto max-w-[720px] p-4">
            <RoadmapGraph nodes={ROADMAP_NODES} edges={ROADMAP_EDGES} currentId="avg" />
          </Card>
        </Section>

        <Section title="Teacher dashboard" note="Data display: StatTile, StateDistributionBar, BarList and the shadcn-chart wrappers LineChart, AreaChart, BarChart, RadarChart, Sparkline on readiness data">
          <TeacherDashboardDemo />
        </Section>

        <Section title="Chart catalogue" note="Every chart component of src/components/data/ on Vitruvian data, by family: area, bar, line, pie, radar, radial, composed, grid">
          <ChartCatalogue />
        </Section>

        <Section title="Lecture card" note="Student home">
          <div className="grid grid-cols-3 gap-3">
            {[
              { n: 'Lecture 3', t: 'Derivatives: from secant to tangent', r: 1, h: '24 h' },
              { n: 'Lecture 4', t: 'Rules of differentiation', r: 0, h: '3 days' },
            ].map((l) => (
              <Card key={l.n} interactive className="p-3 pl-3.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{l.n}</span>
                  <span className="flex items-center gap-1">
                    <Clock className="size-3" /> in {l.h}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-medium text-foreground">{l.t}</p>
                <div className="mt-3 flex gap-1">
                  <Chip icon={<ProgressPie value={l.r / 4} className="text-state-introduced" />}>{l.r}/4 ready</Chip>
                </div>
              </Card>
            ))}
          </div>
        </Section>

        <Section title="Conversation" note="Tutor without a bubble; student in a bubble; mode switch slides">
          <div className="mx-auto max-w-[720px] rounded-xl bg-card surface-ring">
            <div className="flex h-11 items-center justify-between border-b border-border px-3">
              <div className="flex items-center gap-2 text-sm">
                <StatusIcon state="introduced" />
                <span className="font-medium text-foreground">Average rate of change</span>
              </div>
              <Segmented
                layoutId="mode"
                aria-label="Mode"
                value={mode}
                onValueChange={setMode}
                items={[
                  { value: 'visual', label: 'Visual', icon: <Eye /> },
                  { value: 'socratic', label: 'Socratic', icon: <MessageCircleQuestion /> },
                  { value: 'practice', label: 'Practice', icon: <Target /> },
                ]}
              />
            </div>
            <div className="space-y-5 p-5">
              <div className="ml-auto w-fit max-w-[80%]">
                <div className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-foreground shadow-[0_0_0_1px_#00000033] surface-ring">
                  Why does the secant become the tangent?
                </div>
                <p className="mt-1 flex items-center justify-end gap-1 text-xs text-text-quaternary">
                  <BookOpen className="size-3" /> Average rate of change · added to context
                </p>
              </div>
              <div className="flex gap-3">
                <Orb size={20} mood="idle" className="mt-0.5" />
                <div className="min-w-0 flex-1 space-y-3 text-base text-text-secondary">
                  <button className="flex items-center gap-1 text-xs text-muted-foreground hover:text-text-secondary">
                    Worked for 6 sec <ChevronDown className="size-3" />
                  </button>
                  <p>
                    Pick two points on the curve and join them: that line is the <span className="text-foreground">secant</span>. Its slope
                    is the average rate of change over the gap <i>h</i>.
                  </p>
                  <Card className="p-4">
                    <p className="text-sm font-medium text-foreground">What happens to the secant's slope as h shrinks toward 0?</p>
                    <div className="mt-3 flex flex-col gap-1">
                      {['It grows without bound', 'It settles toward one number', 'It becomes zero'].map((o, i) => (
                        <Row key={o} size="md" selected={picked === i} onClick={() => setPicked(i)}>
                          <Kbd>{i + 1}</Kbd>
                          <span className="flex-1">{o}</span>
                          {picked === i && <Check className="text-foreground" />}
                        </Row>
                      ))}
                    </div>
                    <ConfidenceSlider className="mt-4" index={confIdx} onIndexChange={setConfIdx} dontKnow={dontKnow} />
                    <div className="mt-4 flex items-center justify-between">
                      <Button variant="ghost" size="xs" aria-pressed={dontKnow} onClick={() => setDontKnow((v) => !v)} className={cn(dontKnow && 'bg-selected text-foreground')}>
                        I don't know
                      </Button>
                      <Hint label="Submit" shortcut={['⌘', '↵']}>
                        <Button variant="primary">Check</Button>
                      </Hint>
                    </div>
                  </Card>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Orb size={20} mood="confused" />
                <span className="text-shimmer text-sm font-medium">Thinking…</span>
              </div>
            </div>
            <div className="p-3 pt-0">
              <div className="rounded-card bg-surface-2 p-1 surface-ring focus-within:shadow-[inset_0_0_0_1px_var(--hairline-strong)]">
                <Textarea unstyled placeholder="Reply…" className="w-full" />
                <div className="flex items-center justify-between px-1.5 pb-1">
                  <span className="text-xs text-text-quaternary">Enter to send · Shift+Enter for a new line</span>
                  <Button size="icon-sm" variant="primary" aria-label="Send">
                    <Send />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </Section>

        <Section title="Math" note="KaTeX spacing reset across prose, display blocks, options and tables in both themes">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-4">
              <Markdown className="text-base text-text-secondary">{MATH_PROSE_SAMPLE}</Markdown>
            </Card>
            <div className="flex flex-col gap-4">
              <Card className="gap-2 p-4">
                <p className="text-xs font-medium text-muted-foreground">Multiple-choice options</p>
                <div className="flex flex-col gap-1" role="radiogroup" aria-label="Math option sample">
                  {MATH_OPTIONS.map((opt, i) => (
                    <Row
                      key={opt}
                      size="md"
                      selected={mathPicked === i}
                      role="radio"
                      aria-checked={mathPicked === i}
                      onClick={() => setMathPicked(i)}
                      className="h-auto min-h-8 items-start py-1.5"
                    >
                      <Kbd className="mt-px">{i + 1}</Kbd>
                      <Markdown className="flex-1 space-y-0 text-sm">{opt}</Markdown>
                      {mathPicked === i && <Check className="mt-0.5 text-foreground" />}
                    </Row>
                  ))}
                </div>
              </Card>
              <Card className="p-4">
                <p className="mb-2 text-xs font-medium text-muted-foreground">Table cells</p>
                <Markdown className="text-sm text-text-secondary">{MATH_TABLE_SAMPLE}</Markdown>
              </Card>
            </div>
          </div>
        </Section>

        <Section title="Diagrams" note="Mermaid syntax drawn by Pele, academic LaTeX/TikZ style with math in labels">
          <Markdown className="max-w-[560px] text-base text-text-secondary">{DIAGRAM_SAMPLE}</Markdown>
        </Section>

        <Section title="Overlays" note="Menus, dialog, toast">
          <div className="flex flex-wrap items-center gap-3">
            <Menu>
              <MenuTrigger render={<Button />}>
                <GraduationCap /> Alex <ChevronDown className="text-muted-foreground" />
              </MenuTrigger>
              <MenuPopup align="start" className="w-56">
                <MenuGroup>
                  <MenuGroupLabel className="text-xs text-muted-foreground">Act as</MenuGroupLabel>
                  <MenuItem>
                    <NotebookPen /> Prof. Müller <MenuShortcut>1</MenuShortcut>
                  </MenuItem>
                  <MenuItem>
                    <GraduationCap /> Alex <MenuShortcut>2</MenuShortcut>
                  </MenuItem>
                  <MenuItem>
                    <GraduationCap /> Sam <MenuShortcut>3</MenuShortcut>
                  </MenuItem>
                </MenuGroup>
                <MenuSeparator />
                <MenuItem onClick={toggle}>
                  {theme === 'dark' ? <Sun /> : <Moon />} Switch theme
                </MenuItem>
              </MenuPopup>
            </Menu>
            <Dialog>
              <DialogTrigger render={<Button variant="primary" />}>Publish…</DialogTrigger>
              <DialogPopup className="max-w-[420px]">
                <DialogHeader>
                  <DialogTitle className="text-lg font-semibold">Publish to 24 students?</DialogTitle>
                  <DialogDescription className="text-sm text-muted-foreground">
                    Every student starts from this roadmap. You can still edit it after publishing.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
                  <DialogClose render={<Button variant="primary" />}>Publish</DialogClose>
                </DialogFooter>
              </DialogPopup>
            </Dialog>
            <Button
              onClick={() =>
                toastManager.add({ title: 'Concept removed', actionProps: { children: 'Undo', onClick: () => {} } })
              }
            >
              Show toast
            </Button>
            <Input placeholder="Rename concept" className="w-56" />
          </div>
          <Panel className="mt-6 w-[320px] p-1">
            <Row>
              <Home /> Home
            </Row>
            <Row selected>
              <BookOpen /> Lecture 3 · Derivatives
              <ProgressPie value={0.25} className="ml-auto text-state-introduced" />
            </Row>
            <Row>
              <NotebookPen /> Notes
            </Row>
          </Panel>
        </Section>
      </main>
    </div>
  )
}
