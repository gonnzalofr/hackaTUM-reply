import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SocraticReport as SocraticReportData } from '@shared/modes/socratic'
import type { LessonPlanResponse } from '@shared/modes/socratic-authoring'
import type { LectureReadiness } from '@shared/readiness'
import { LessonPlanView } from '@/features/teacher/LessonPlanPanel'
import { ReadinessView } from '@/features/teacher/ReadinessPanel'
import { getLectureReadiness } from '@/lib/api'
import { SocraticReportView, SuggestionCard } from '@/features/teacher/SocraticReport'
import { UserContext, type UserState } from '@/lib/user-state'
import { TeacherPage } from '@/pages/TeacherPage'

const render = (el: React.ReactElement) => renderToStaticMarkup(el)
afterEach(() => vi.unstubAllGlobals())

const mockTeacherUser: UserState = {
  user: { id: 'prof-mueller', role: 'teacher', name: 'Prof. Müller', profile: { label: 'Teacher' } },
  users: [{ id: 'prof-mueller', role: 'teacher', name: 'Prof. Müller', profile: { label: 'Teacher' } }],
  status: 'ready',
  demo: { tier: 'demo' },
  gate: null,
  setUserId: () => {},
  enter: async () => {},
  reset: async () => {},
  reload: () => {},
}

const TEACHER_SOURCE_FILES = [
  '../src/features/teacher/SocraticReport.tsx',
  '../src/features/teacher/ReadinessPanel.tsx',
  '../src/features/teacher/LessonPlanPanel.tsx',
  '../src/pages/TeacherPage.tsx',
] as const

const HARDCODED_PALETTE_RE = /\b(?:bg-white|text-white|(?:bg|text|border|ring)-(?:slate|rose|emerald|amber|gray|zinc|neutral|stone|indigo)-\d+)\b/

const suppressedReadiness: LectureReadiness = {
  lectureId: 'lecture-precalc-1',
  roadmapVersion: 1,
  scheduledAt: '2026-12-01T10:00:00.000Z',
  hidden: true,
  summary: { students: null, ready: null },
  nodes: [
    { nodeId: 'functions-and-graphs', title: 'Functions & Graphs', isKey: true, hidden: true, counts: null, answered: null, correct: null },
    { nodeId: 'limits-intuition', title: 'Limits Intuition', isKey: true, hidden: true, counts: null, answered: null, correct: null },
  ],
  cohort: 'students',
  simulatedAvailable: false,
  simulatedStudents: 0,
}

const partialReadiness: LectureReadiness = {
  lectureId: 'lecture-precalc-1',
  roadmapVersion: 2,
  scheduledAt: '2026-12-01T10:00:00.000Z',
  hidden: false,
  summary: { students: 5, ready: null },
  nodes: [
    { nodeId: 'functions-and-graphs', title: 'Functions & Graphs', isKey: true, hidden: true, counts: null, answered: null, correct: null },
    {
      nodeId: 'limits-intuition',
      title: 'Limits Intuition',
      isKey: true,
      hidden: false,
      counts: { consolidated: 3, introduced: 0, struggling: 0, upcoming: 2 },
      answered: 8,
      correct: null,
    },
  ],
  cohort: 'students',
  simulatedAvailable: false,
  simulatedStudents: 0,
}

const fullReadiness: LectureReadiness = {
  lectureId: 'lecture-precalc-1',
  roadmapVersion: 3,
  scheduledAt: '2026-12-01T10:00:00.000Z',
  hidden: false,
  summary: { students: 12, ready: 6 },
  nodes: [
    {
      nodeId: 'functions-and-graphs',
      title: 'Functions & Graphs',
      isKey: true,
      hidden: false,
      counts: { consolidated: 9, introduced: 3, struggling: 0, upcoming: 0 },
      answered: 24,
      correct: 20,
    },
    {
      nodeId: 'limits-intuition',
      title: 'Limits Intuition',
      isKey: true,
      hidden: false,
      counts: { consolidated: 6, introduced: 3, struggling: 3, upcoming: 0 },
      answered: 20,
      correct: 12,
    },
  ],
  cohort: 'students',
  simulatedAvailable: false,
  simulatedStudents: 0,
}

const sampleReport: SocraticReportData = {
  lectureId: 'lecture-precalc-1',
  cohort: 'students',
  demoClassAvailable: true,
  roster: 12,
  simulatedStudents: 0,
  participation: { completed: 8, started: 4, notStarted: 0, foundationalQuestions: 2 },
  firstTry: {
    classAverage: 0.67,
    students: 12,
    distribution: [
      { band: 'below 50%', students: 3 },
      { band: '50–79%', students: 5 },
      { band: '80% and above', students: 4 },
    ],
  },
  topics: [
    {
      nodeId: 'limits-intuition',
      title: 'Limits Intuition',
      questions: 2,
      students: 12,
      hidden: false,
      firstTryCorrectRate: 0.67,
      struggled: 0.25,
      foundEasy: 0.33,
      dontKnowRate: 0.08,
      medianMinutes: 4.5,
    },
  ],
  hardest: ['q-lim-1'],
  questions: [
    {
      questionId: 'q-lim-1',
      nodeId: 'limits-intuition',
      stem: 'What does $\\lim_{x \\to 2} f(x) = 5$ require about $f(2)$?',
      answered: 12,
      hidden: false,
      fewAnswers: false,
      correctRate: 0.5,
      options: [
        { optionId: 'A', label: '$f(2)$ need not equal $5$', correct: true, misconceptionId: null, belief: null, share: 0.5 },
        {
          optionId: 'B',
          label: '$f(2)$ must equal $5$',
          correct: false,
          misconceptionId: 'limit-equals-value',
          belief: 'Confusing the limit as x approaches a with the value at a',
          share: 0.42,
        },
      ],
      dontKnowShare: 0.08,
      topMisconception: {
        id: 'limit-equals-value',
        belief: 'Confusing the limit as x approaches a with the value at a',
        correction: 'The limit depends only on values near a, not at a itself.',
        share: 0.42,
      },
      afterWrong: { wrong: 6, resolved: 0.67, revealed: 0.33, inProgress: 0 },
    },
  ],
  lecturerSignals: [
    {
      nodeId: 'limits-intuition',
      title: 'Limits Intuition',
      flaggedStudents: 4,
      misconceptions: [
        { id: 'limit-equals-value', text: 'Assumes f(a) must exist for the limit at a to exist', students: 5 },
      ],
    },
  ],
}

const demoLockedPlan: LessonPlanResponse = {
  plan: {
    lectureId: 'lecture-precalc-1',
    suggestions: [
      {
        id: 'continuity',
        name: 'Continuity',
        keyIdea: 'A function is continuous at a when the limit equals the function value.',
        misconceptions: [{ id: 'hole-continuous', text: 'Removable holes are continuous', correction: 'f(a) must match the limit.' }],
        source: 'ai',
      },
    ],
    concepts: [
      {
        id: 'functions-and-graphs',
        name: 'Functions & Graphs',
        keyIdea: 'Each input maps to one output.',
        misconceptions: [{ id: 'swap-axes', text: 'Swaps x and y intercepts', correction: 'x is horizontal, y is vertical.' }],
        source: 'ai',
      },
      {
        id: 'average-rate-of-change',
        name: 'Average Rate of Change',
        keyIdea: 'Slope of the secant line over an interval.',
        misconceptions: [{ id: 'ignore-dx', text: 'Uses y2 - y1 without dividing by x2 - x1', correction: 'Always divide by the change in x.' }],
        source: 'ai',
      },
      {
        id: 'limits-intuition',
        name: 'Limits Intuition',
        keyIdea: 'Behaviour near a point, independent of the value at the point.',
        misconceptions: [{ id: 'limit-equals-value', text: 'Limit must equal f(a)', correction: 'Values near a determine the limit.' }],
        source: 'teacher',
      },
    ],
    questions: [
      {
        id: 'q-1',
        conceptId: 'functions-and-graphs',
        stem: 'Which graph represents a function of $x$?',
        options: [
          { id: 'A', text: 'A parabola opening upward', correct: true, misconceptionId: null },
          { id: 'B', text: 'A circle centered at the origin', correct: false, misconceptionId: 'swap-axes' },
          { id: 'C', text: 'A vertical line', correct: false, misconceptionId: 'swap-axes' },
        ],
        explanation: 'Every vertical line crosses the parabola at most once.',
        difficulty: 3,
        source: 'ai',
        check: { status: 'passed', note: null },
      },
      {
        id: 'q-2',
        conceptId: 'limits-intuition',
        stem: 'If $f(2)$ is undefined, what can be said about $\\lim_{x \\to 2} f(x)$?',
        options: [
          { id: 'A', text: 'It may still exist', correct: true, misconceptionId: null },
          { id: 'B', text: 'It cannot exist', correct: false, misconceptionId: 'limit-equals-value' },
          { id: 'C', text: 'It must be 0', correct: false, misconceptionId: 'limit-equals-value' },
        ],
        explanation: 'Limits depend only on nearby values.',
        difficulty: 5,
        source: 'ai',
        check: { status: 'flagged', note: 'The second AI answered B, your key says A.' },
      },
    ],
    approvedAt: null,
    dirty: true,
  },
  blockers: [
    'This is the demo lecture: it is locked, so a new plan can be drafted and reviewed but not approved.',
    'Review the flagged question "If $f(2)$ is undefined, what can be said about $\\lim_{x \\to 2} f(x)$?" in "Limits Intuition".',
  ],
}

describe('teacher UI theme & design-system compliance (#65)', () => {
  it('contains zero hard-coded bg-white, text-white, slate-*, rose-*, emerald-*, or amber-* classes in teacher sources', () => {
    for (const rel of TEACHER_SOURCE_FILES) {
      const source = readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
      expect(source, `${rel} should use semantic tokens only`).not.toMatch(HARDCODED_PALETTE_RE)
    }
  })

  it('TeacherPage contains no "Not wired yet" placeholders or raw <button> elements', () => {
    const source = readFileSync(fileURLToPath(new URL('../src/pages/TeacherPage.tsx', import.meta.url)), 'utf8')
    expect(source).not.toContain('Not wired yet')
    expect(source).not.toMatch(/<button\b/)
    const html = render(
      <UserContext.Provider value={mockTeacherUser}>
        <TeacherPage />
      </UserContext.Provider>,
    )
    expect(html).toContain('Teacher')
    expect(html).toContain('Teacher editing is read-only in the public demo')
    expect(html).not.toMatch(HARDCODED_PALETTE_RE)
    expect(html).not.toContain('Not wired yet')
  })
})

describe('ReadinessPanel (#55 class-level readiness)', () => {
  it('renders suppressed < 3 states gracefully without crashing or NaN', () => {
    const html = render(<ReadinessView readiness={suppressedReadiness} />)
    expect(html).toContain('Hidden while fewer than 3 students')
    expect(html).toContain('Functions &amp; Graphs')
    expect(html).toContain('Limits Intuition')
    expect(html).not.toContain('NaN')
    expect(html).not.toMatch(HARDCODED_PALETTE_RE)
  })

  it('handles partial complement suppression cleanly', () => {
    const html = render(<ReadinessView readiness={partialReadiness} />)
    expect(html).toContain('5')
    expect(html).toContain('accuracy hidden (&lt; 3 in group)')
    expect(html).toContain('Hidden while fewer than 3 students per state')
    expect(html).not.toContain('NaN')
  })

  it('renders >= 3 class aggregates cleanly with #60 data components', () => {
    const html = render(<ReadinessView readiness={fullReadiness} />)
    expect(html).toContain('data-slot="stat-tile"')
    expect(html).toContain('data-slot="state-bar"')
    expect(html).toContain('data-slot="radial-chart"')
    expect(html).toContain('data-slot="bar-list"')
    expect(html).toContain('Functions &amp; Graphs')
    expect(html).toContain('Limits Intuition')
    expect(html).toContain('50% of active students ready')
    expect(html).not.toContain('NaN')
    expect(html).not.toMatch(HARDCODED_PALETTE_RE)
  })
})

describe('ReadinessPanel simulated cohort', () => {
  it('labels the simulated demo class and shows no label for real students', () => {
    const simulated = render(<ReadinessView readiness={{ ...fullReadiness, cohort: 'simulated', simulatedAvailable: true, simulatedStudents: 30 }} />)
    expect(simulated).toContain('Simulated')
    expect(simulated).toContain('12 of 30 simulated students have started, not real data')
    expect(render(<ReadinessView readiness={fullReadiness} />)).not.toContain('Simulated')
  })

  it('offers the cohort switch only where a simulated class exists, and sends ?cohort= for the real students', async () => {
    const withClass = { ...fullReadiness, simulatedAvailable: true }
    expect(render(<ReadinessView readiness={withClass} onCohortChange={() => {}} />)).toContain('Your students')
    expect(render(<ReadinessView readiness={fullReadiness} onCohortChange={() => {}} />)).not.toContain('Your students')
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify(fullReadiness), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await getLectureReadiness('lecture-precalc-1', 'students')
    await getLectureReadiness('lecture-precalc-1', null)
    expect(String(fetchMock.mock.calls[0]![0])).toMatch(/\/lectures\/lecture-precalc-1\/readiness\?cohort=students$/)
    expect(String(fetchMock.mock.calls[1]![0])).toMatch(/\/readiness$/)
  })
})

describe('SocraticReport (#65 + PR #74 lecturerSignals)', () => {
  it('renders overview metrics, distribution chart, topics, drilldown, and class-level lecturerSignals with semantic tokens', () => {
    const html = render(
      <SocraticReportView
        lectureId="lecture-precalc-1"
        report={sampleReport}
        onCohortChange={() => {}}
        initialSelectedQuestionId="q-lim-1"
      />,
    )
    expect(html).toContain('Socratic insights')
    expect(html).toContain('data-slot="stat-tile"')
    expect(html).toContain('First-try score distribution')
    expect(html).toContain('Class tutor signals')
    expect(html).toContain('4 flagged stuck')
    expect(html).toContain('Assumes f(a) must exist for the limit at a to exist')
    expect(html).toContain('5 students')
    expect(html).toContain('Most common misconception')
    expect(html).toContain('Suggest how to adapt the lecture')
    expect(html).not.toContain('NaN')
    expect(html).not.toMatch(HARDCODED_PALETTE_RE)
  })
})

describe('SocraticReport without foundational questions', () => {
  it('says so, keeps the lecturer signals, and renders no empty Socratic sections', () => {
    const empty: SocraticReportData = {
      ...sampleReport,
      participation: { completed: null, started: null, notStarted: null, foundationalQuestions: 0 },
      demoClassAvailable: false,
      topics: [],
      hardest: [],
      questions: [],
      lecturerSignals: [{ nodeId: 'power-rule', title: 'The power rule', flaggedStudents: 4, misconceptions: null }],
    }
    const html = render(<SocraticReportView lectureId="lecture-precalc-2" report={empty} />)
    expect(html).toContain('No foundational questions for this lecture')
    expect(html).toContain('Class tutor signals')
    expect(html).toContain('4 flagged stuck')
    expect(html).not.toContain('All foundational questions')
    expect(html).not.toContain('NaN')
  })
})

describe('math in teacher views', () => {
  it('typesets $..$ in a question option and its explanation instead of showing raw dollars', () => {
    const q0 = demoLockedPlan.plan!.questions[0]!
    const plan: LessonPlanResponse = {
      ...demoLockedPlan,
      plan: {
        ...demoLockedPlan.plan!,
        questions: [{ ...q0, options: [{ id: 'A', text: 'The graph of $y = x^2$', correct: true, misconceptionId: null }, ...q0.options.slice(1)], explanation: 'Because $x^2 \\ge 0$.' }],
      },
    }
    const html = render(<LessonPlanView lectureId="lecture-precalc-2" data={plan} />)
    expect(html).not.toContain('$y = x^2$')
    expect(html).not.toContain('$x^2 \\ge 0$')
    expect(html).toMatch(/The graph of <span class="katex">/)
    expect(html).toMatch(/Explanation:<\/span><div[^>]*>.*?<span class="katex">/)
  })

  it('typesets $..$ in a suggestion slide hint', () => {
    const html = render(<SuggestionCard suggestion={{ reviseConcepts: ['Expanding $(a+h)^2$'], adaptLesson: 'Open with a counterexample.', slideHint: 'slides.pdf, page 4: $f(x) = x^2$', source: 'ai' }} />)
    expect(html).not.toContain('$f(x) = x^2$')
    expect(html).toMatch(/Slide:<\/span><div[^>]*>.*?<span class="katex">/)
  })
})

describe('LessonPlanPanel (#59)', () => {
  it('renders empty state cleanly when no draft exists yet', () => {
    const html = render(<LessonPlanView lectureId="lecture-precalc-2" data={null} />)
    expect(html).toContain('No lesson plan draft yet')
    expect(html).toContain('Suggest concepts from slides')
    expect(html).not.toContain('Demo lecture locked')
    expect(html).not.toMatch(HARDCODED_PALETTE_RE)
  })

  it('renders fetched lesson plan items, flagged question, blockers, and demo-locked indicator cleanly', () => {
    const html = render(<LessonPlanView lectureId="lecture-precalc-1" data={demoLockedPlan} />)
    expect(html).toContain('Demo lecture locked')
    expect(html).toContain('Functions &amp; Graphs')
    expect(html).toContain('Average Rate of Change')
    expect(html).toContain('Limits Intuition')
    expect(html).toContain('Continuity')
    expect(html).toContain('Solver verified')
    expect(html).toContain('Flagged for review')
    expect(html).toContain('The second AI answered B, your key says A.')
    expect(html).toContain('Before approving (2)')
    expect(html).toContain('Approve &amp; publish')
    expect(html).not.toMatch(HARDCODED_PALETTE_RE)
  })
})
