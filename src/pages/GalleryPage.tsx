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

const MATH_SAMPLE = String.raw`The secant slope over a gap $h$ is the average rate of change:

$$
\frac{\Delta y}{\Delta x} = \frac{f(x_0 + h) - f(x_0)}{h}
$$

As $h \to 0$ it settles toward $f'(x_0)$, the slope of the tangent.`

const DIAGRAM_SAMPLE = [
  '```mermaid',
  'flowchart TD',
  '  A["Functions and graphs"] --> B["Average rate of change"]',
  '  B --> C["Limits"]',
  '  C --> D["Secant to tangent: $$f\'(x_0)$$"]',
  '  B -. remedial .-> E["Slope of a line"]',
  '```',
].join('\n')

export function GalleryPage() {
  const { theme, toggle } = useTheme()
  const [mode, setMode] = useState('visual')
  const [confIdx, setConfIdx] = useState(3)
  const [dontKnow, setDontKnow] = useState(false)
  const [picked, setPicked] = useState<number | null>(1)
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

        <Section title="Math and diagrams" note="KaTeX in every text; Mermaid syntax drawn by Pele, LaTeX in labels">
          <div className="grid grid-cols-2 gap-8">
            <Markdown className="text-base text-text-secondary">{MATH_SAMPLE}</Markdown>
            <Markdown className="text-base text-text-secondary">{DIAGRAM_SAMPLE}</Markdown>
          </div>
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
