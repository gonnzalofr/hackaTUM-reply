import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { resolveNodeScenes, visualContext } from '../server/agent/modes/visual'
import { resolveSceneId } from '../shared/modes/visual'
import { Markdown } from '../src/components/Markdown'
import { formulaToMarkdown } from '../src/features/visual/formula'
import { describeAsset, loadSceneCatalog } from '../server/agent/modes/visual/catalog'
import { createSeededMemoryStore, DEMO_NODES, DEMO_NODES_2, SEED_IDS } from '../server/db/seed'
import { buildEffectiveRoadmap } from '../shared/roadmap'
import { InteractiveVisualCard } from '../src/features/visual/VisualCard'
import {
  COMPOUND_RECIPES,
  LECTURE_RECIPES,
  MISCONCEPTION_PRESCRIPTIONS,
  recommendForSession,
} from '../src/visuals/cookbook'
import { LAB_PARAM_DOCS } from '../src/visuals/labParams'
import {
  AGENT_EXAMPLES,
  buildTemplateRenderArgs,
  toInteractiveLabConfig,
  VisualTemplateCallSchema,
} from '../src/visuals/templates'
import { compileSafeExpr, solveLinear3x3 } from '../src/visuals/safeExpr'
import { formatSec, InteractiveLabIdSchema, VisualManifestSchema, type VisualManifest } from '../src/visuals/types'

const PUBLIC_ROOT = resolve(process.cwd(), 'public')
const MANIFEST_PATH = resolve(PUBLIC_ROOT, 'visuals/manifest.json')

function loadManifest(): VisualManifest {
  return VisualManifestSchema.parse(JSON.parse(readFileSync(MANIFEST_PATH, 'utf-8')))
}

describe('pre-lecture visual manifest & assets', () => {
  it('formats timestamps cleanly', () => {
    expect(formatSec(0)).toBe('0:00')
    expect(formatSec(14.9)).toBe('0:14')
    expect(formatSec(75)).toBe('1:15')
  })

  it('manifest covers pre-calculus demo roadmap, calculus (2WBB0), and linear algebra (5EZA0) with valid assets', () => {
    expect(existsSync(MANIFEST_PATH)).toBe(true)
    const manifest = loadManifest()
    expect(manifest.assets.length).toBeGreaterThanOrEqual(10)

    const tracks = new Set(manifest.assets.map((a) => a.trackId))
    expect(tracks).toEqual(new Set(['precalc', 'calculus', 'linalg']))

    const ids = new Set(manifest.assets.map((a) => a.id))
    // The 4 seeded Pre-Calculus Lecture 1 demo roadmap nodes each have a fitting scene
    for (const demoId of [
      'precalc-functions-and-graphs',
      'precalc-average-rate-of-change',
      'precalc-limits-intuition',
      'calc-derivative-tangent',
    ]) {
      expect(ids.has(demoId), `missing demo scene ${demoId}`).toBe(true)
    }

    // Every InteractiveLabId has a synchronized parameter doc entry (prevents prompt/lab drift)
    for (const labId of InteractiveLabIdSchema.options) {
      expect(LAB_PARAM_DOCS[labId]?.length, `missing LAB_PARAM_DOCS for ${labId}`).toBeGreaterThan(10)
    }
    for (const asset of manifest.assets) {
      expect(asset.ready).toBe(true)
      expect(asset.durationSec).toBeGreaterThan(5)
      expect(asset.chapters.length).toBeGreaterThanOrEqual(3)

      // Chapters are strictly non-decreasing and within clip duration
      for (let i = 1; i < asset.chapters.length; i++) {
        expect(asset.chapters[i].startSec).toBeGreaterThanOrEqual(asset.chapters[i - 1].startSec)
        expect(asset.chapters[i].startSec).toBeLessThan(asset.durationSec)
      }

      // Every prerequisite points to a valid asset id
      for (const pre of asset.prerequisites) {
        expect(ids.has(pre)).toBe(true)
      }

      // Rendered MP4 and poster exist on disk under public/
      expect(existsSync(resolve(PUBLIC_ROOT, asset.videoUrl.replace(/^\//, '')))).toBe(true)
      expect(existsSync(resolve(PUBLIC_ROOT, asset.posterUrl.replace(/^\//, '')))).toBe(true)
    }

    // Reject malformed manifests via Zod schema
    expect(() => VisualManifestSchema.parse({ version: 1, assets: 'bad' })).toThrow()
  })

  it('wires all 4 seeded demo roadmap nodes to dedicated scenes and injects deduplicated LAB_PARAM_DOCS into <scene_catalog>', async () => {
    const expected: Record<string, [string, string]> = {
      'functions-and-graphs': ['precalc-functions-and-graphs', 'function-machine'],
      'average-rate-of-change': ['precalc-average-rate-of-change', 'secant-interval'],
      'limits-intuition': ['precalc-limits-intuition', 'limits-approach'],
      'secant-to-tangent': ['calc-derivative-tangent', 'derivative'],
    }
    for (const [nodeId, sceneIds] of Object.entries(expected)) {
      const node = DEMO_NODES.find((n) => n.id === nodeId)
      expect(node?.sceneIds, `seed sceneIds for ${nodeId}`).toEqual(sceneIds)
    }

    const store = await createSeededMemoryStore()
    const user = (await store.getUser(SEED_IDS.alex))!
    const roadmap = (await store.getRoadmap(SEED_IDS.lecture, 'published'))!
    const session = await store.getOrCreateSession({
      userId: user.id,
      lectureId: SEED_IDS.lecture,
      kind: 'student',
      mode: 'visual',
    })

    for (const [nodeId, [assetId, labId]] of Object.entries(expected)) {
      const blocks = await visualContext({
        store,
        user,
        session,
        mode: 'visual',
        roadmap: buildEffectiveRoadmap(roadmap, null, nodeId),
        signal: new AbortController().signal,
        now: () => new Date(),
        scratch: new Map(),
      })
      const text = blocks.find((b) => b.id === 'scene_catalog')!.text
      // Asset + lab pair in sceneIds should be deduplicated to exactly one bullet for that asset
      expect(text.match(new RegExp(`- ${assetId} \\(lab: ${labId}\\)`, 'g'))).toHaveLength(1)
      expect(text).toContain(`Lab params: ${LAB_PARAM_DOCS[labId as keyof typeof LAB_PARAM_DOCS]}.`)
    }

    // The visual mode prompt stays synchronized with every InteractiveLabId
    const doctrine = readFileSync(resolve(process.cwd(), 'server/agent/modes/visual/prompts/10-visual-mode.md'), 'utf-8')
    for (const labId of InteractiveLabIdSchema.options) {
      expect(doctrine, `10-visual-mode.md missing ${labId}`).toContain(`\`${labId}\``)
    }
    // describeAsset includes Lab params for every catalog entry
    for (const asset of loadSceneCatalog().assets) {
      expect(describeAsset(asset)).toContain('Lab params:')
    }
  })
})

describe('visual session cookbook & recommender', () => {
  it('every lecture recipe and misconception prescription points to a real asset and chapter', () => {
    const manifest = loadManifest()
    const byId = new Map(manifest.assets.map((a) => [a.id, a]))

    for (const recipe of LECTURE_RECIPES) {
      const asset = byId.get(recipe.assetId)
      expect(asset, `missing asset ${recipe.assetId}`).toBeDefined()
      const chapterIds = new Set(asset!.chapters.map((c) => c.id))
      expect(recipe.steps.length).toBeGreaterThanOrEqual(3)
      for (const step of recipe.steps) {
        if (step.chapterId) {
          expect(chapterIds.has(step.chapterId), `unknown chapter ${step.chapterId} in ${recipe.id}`).toBe(true)
        }
      }
    }

    for (const rx of MISCONCEPTION_PRESCRIPTIONS) {
      const asset = byId.get(rx.assetId)
      expect(asset, `missing asset ${rx.assetId}`).toBeDefined()
      expect(asset!.chapters.some((c) => c.id === rx.chapterId), `unknown chapter ${rx.chapterId}`).toBe(true)
    }

    const exampleIds = new Set(AGENT_EXAMPLES.map((e) => e.id))
    for (const compound of COMPOUND_RECIPES) {
      expect(compound.steps.length).toBeGreaterThanOrEqual(2)
      for (const step of compound.steps) {
        if (step.kind === 'prerendered') {
          const asset = byId.get(step.refId)
          expect(asset, `missing asset ${step.refId} in ${compound.id}`).toBeDefined()
          if (step.chapterId) {
            expect(asset!.chapters.some((c) => c.id === step.chapterId)).toBe(true)
          }
        } else {
          expect(exampleIds.has(step.refId), `missing template example ${step.refId} in ${compound.id}`).toBe(true)
        }
      }
    }
  })

  it('recommends exact asset, chapter timestamp, and missing prerequisites for a lecture or free-text struggle', () => {
    const { assets } = loadManifest()

    // Upcoming lecture lookup flags missing prerequisite
    const lec = recommendForSession({ lectureId: '5eza0-lec-2', completedIds: [] }, assets)
    expect(lec[0]?.asset.id).toBe('linalg-matrix-transform')
    expect(lec[0]?.missingPrereqs.map((a) => a.id)).toEqual(['precalc-unit-circle-euler'])

    // Free-text confusion routes straight to the exact chapter
    const detFix = recommendForSession({ query: 'why does determinant zero mean no inverse?' }, assets)
    expect(detFix[0]?.asset.id).toBe('linalg-matrix-transform')
    expect(detFix[0]?.chapter.id).toBe('singular-collapse')
    expect(detFix[0]?.startSec).toBeGreaterThan(5)

    // Default next-up skips already-completed prerequisites and advances along the pre-calc chain
    const nextUp = recommendForSession({ completedIds: ['precalc-functions-and-graphs'] }, assets)
    expect(nextUp[0]?.asset.id).toBe('precalc-average-rate-of-change')

    // Demo Lecture 1 misconception routing hits the dedicated hole/limit scene
    const limitFix = recommendForSession({ query: 'why can a limit exist when plugging in has a removable hole?' }, assets)
    expect(limitFix[0]?.asset.id).toBe('precalc-limits-intuition')
    expect(limitFix[0]?.chapter.id).toBe('two-sided-approach')
  })
})

describe('parameterized agent visual templates & ready examples', () => {
  const examplesDir = resolve(process.cwd(), 'visuals/examples')

  it('every JSON file under visuals/examples/ passes strict Zod template validation', () => {
    const files = readdirSync(examplesDir).filter((f) => f.endsWith('.json'))
    expect(files.length).toBeGreaterThanOrEqual(10)

    for (const f of files) {
      const raw = JSON.parse(readFileSync(resolve(examplesDir, f), 'utf-8'))
      const parsed = VisualTemplateCallSchema.parse(raw)
      const args = buildTemplateRenderArgs(parsed, { format: 'png', quality: 'm' })
      expect(args[0]).toBe('visuals/render_template.py')
      expect(args).toContain('--format')
      expect(args).toContain('png')
    }
  })

  it('every AGENT_EXAMPLES preset matches an existing JSON file and validates cleanly', () => {
    expect(AGENT_EXAMPLES.length).toBeGreaterThanOrEqual(10)
    for (const ex of AGENT_EXAMPLES) {
      expect(existsSync(resolve(process.cwd(), ex.file)), `missing ${ex.file}`).toBe(true)
      expect(VisualTemplateCallSchema.parse(ex.payload)).toBeTruthy()
    }
  })

  it('rejects unsafe or mathematically degenerate template parameters', () => {
    // Out-of-bounds matrix entry
    expect(() =>
      VisualTemplateCallSchema.parse({
        templateId: 'matrix_transform_2d',
        params: { matrix: [[999, 0], [0, 1]] },
      }),
    ).toThrow()

    // Zero vector for projection subspace u
    expect(() =>
      VisualTemplateCallSchema.parse({
        templateId: 'orthogonal_projection_2d',
        params: { u: [0, 0], v: [1, 2] },
      }),
    ).toThrow()

    // Inverted integral interval b <= a
    expect(() =>
      VisualTemplateCallSchema.parse({
        templateId: 'riemann_integral',
        params: { fn: { kind: 'poly', coeffs: [1, 0, 1] }, a: 2, b: 1 },
      }),
    ).toThrow()

    // LaTeX command injection in label
    expect(() =>
      VisualTemplateCallSchema.parse({
        templateId: 'unit_circle_phasor',
        params: { title: '\\input{/etc/passwd}', thetaDeg: 45 },
      }),
    ).toThrow()

    // Code injection / nested exponent DoS in dynamic math expression
    expect(() =>
      VisualTemplateCallSchema.parse({
        templateId: 'expr_2d_plot',
        params: { expr: "__import__('os').system('id')" },
      }),
    ).toThrow()
    expect(() =>
      VisualTemplateCallSchema.parse({
        templateId: 'expr_2d_plot',
        params: { expr: '9**9**9' },
      }),
    ).toThrow()

    // Zero normal vector in 3D plane system
    expect(() =>
      VisualTemplateCallSchema.parse({
        templateId: 'linear_system_3d',
        params: { matrix: [[0, 0, 0], [0, 1, 0], [0, 0, 1]], rhs: [1, 1, 1] },
      }),
    ).toThrow()

    // Ordinary words containing eval/exec/import substrings and multi-term exponent expressions must PASS
    expect(
      VisualTemplateCallSchema.parse({
        templateId: 'unit_circle_phasor',
        params: { title: 'Evaluating limits & executive summary', thetaDeg: 45 },
      }),
    ).toBeTruthy()
    for (const validExpr of ['x^2 + y^2', 'x^2 - y^2', 'x**2+y**2', '(x^2)^3']) {
      expect(
        VisualTemplateCallSchema.parse({
          templateId: 'surface_3d_gradient',
          params: { surface: 'expr', expr: validExpr, x0: 0.5, y0: 0.5 },
        }),
      ).toBeTruthy()
    }
  })

  it('bridges agent template calls directly into interactive lab initial params', () => {
    const eigen = AGENT_EXAMPLES.find((e) => e.id === '5eza0_symmetric_eigen')!
    const cfg = toInteractiveLabConfig(eigen.payload)
    expect(cfg).toEqual({
      labId: 'eigen-proj',
      initialParams: { mode: 'eigen', customMatrix: [3, 1, 1, 3], angleDeg: 9 },
    })

    const proj = AGENT_EXAMPLES.find((e) => e.id === '5eza0_least_squares_projection')!
    const projCfg = toInteractiveLabConfig(proj.payload)
    expect(projCfg?.labId).toBe('eigen-proj')
    expect(projCfg?.initialParams).toMatchObject({ mode: 'projection', vx: 1, vy: 3 })

    const poly = AGENT_EXAMPLES.find((e) => e.id === '2wbb0_c3_poly_tangent')!
    const polyCfg = toInteractiveLabConfig(poly.payload)
    expect(polyCfg?.labId).toBe('derivative')
    expect(polyCfg?.initialParams).toMatchObject({ fnId: 'custom', customCoeffs: [1, -1, 0.5], x0: 2 })

    const ripple = AGENT_EXAMPLES.find((e) => e.id === '2wbb0_3d_expr_ripple')!
    const rippleCfg = toInteractiveLabConfig(ripple.payload)
    expect(rippleCfg).toEqual({
      labId: 'surface-3d',
      initialParams: {
        surfaceId: 'expr',
        expr: 'sin(1.4*x)*cos(1.4*y) + 1.2',
        x0: 0.6,
        y0: 0.4,
      },
    })

    const planes = AGENT_EXAMPLES.find((e) => e.id === '5eza0_linear_system_3d_planes')!
    const planesCfg = toInteractiveLabConfig(planes.payload)
    expect(planesCfg?.labId).toBe('planes-3d')
    expect(planesCfg?.initialParams).toMatchObject({
      rhs: [1.2, 0.8, 0.7],
    })
  })
})

describe('browser safe math evaluator & 3x3 planes solver', () => {
  it('evaluates safe 1D and 2D expressions accurately and handles discontinuities safely', () => {
    const f = compileSafeExpr('sin(1.4*x)*cos(1.4*y) + 1.2', ['x', 'y'])
    expect(f.eval2d(0, 0)).toBeCloseTo(1.2, 6)
    const [gx, gy] = f.grad2d(0, 0)
    expect(gx).toBeCloseTo(1.4, 4)
    expect(gy).toBeCloseTo(0, 4)

    const asym = compileSafeExpr('1 / (x - 1)', ['x'])
    expect(Number.isNaN(asym.eval1d(1))).toBe(true)
    expect(asym.eval1d(2)).toBeCloseTo(1, 6)

    const dom = compileSafeExpr('sqrt(x)', ['x'])
    expect(Number.isNaN(dom.eval1d(-2))).toBe(true)
    expect(dom.eval1d(9)).toBeCloseTo(3, 6)

    // Cross-parser parity with Python SafeExpression on nested real-world math expressions
    const nestedCases: { expr: string; vars: readonly string[]; x: number; y: number; expected: number }[] = [
      { expr: 'sin(cos(x))', vars: ['x'], x: 0, y: 0, expected: Math.sin(1) },
      { expr: '((x+1))', vars: ['x'], x: 2, y: 0, expected: 3 },
      { expr: 'exp(-(x^2+y^2))', vars: ['x', 'y'], x: 0, y: 0, expected: 1 },
      { expr: 'sin(sqrt(x^2+y^2))', vars: ['x', 'y'], x: 3, y: 4, expected: Math.sin(5) },
      { expr: 'sin(3*sqrt(x^2+y^2))/(1+x^2+y^2)', vars: ['x', 'y'], x: 0, y: 0, expected: 0 },
      { expr: '1e-3*x^2', vars: ['x'], x: 10, y: 0, expected: 0.1 },
      { expr: '2.5E+1 + 1e-2*x', vars: ['x'], x: 50, y: 0, expected: 25.5 },
      { expr: 'x+x+x+x+x+x+x+x+x+x', vars: ['x'], x: 2, y: 0, expected: 20 },
    ]
    for (const c of nestedCases) {
      const parsed = compileSafeExpr(c.expr, c.vars)
      const val = c.vars.includes('y') ? parsed.eval2d(c.x, c.y) : parsed.eval1d(c.x)
      expect(val).toBeCloseTo(c.expected, 5)
    }
  })

  it('rejects injection attempts, unknown identifiers, and nested exponent DoS', () => {
    expect(() => compileSafeExpr('__proto__', ['x'])).toThrow()
    expect(() => compileSafeExpr('alert(1)', ['x'])).toThrow()
    expect(() => compileSafeExpr('9^9^9', ['x'])).toThrow()
    expect(() => compileSafeExpr('x^-9', ['x'])).toThrow()
    expect(() => compileSafeExpr('x^-2^3', ['x'])).toThrow()
    expect(() => compileSafeExpr('1e5*x', ['x'])).toThrow()
    expect(() => compileSafeExpr('x; process.exit(1)', ['x'])).toThrow()
    expect(() => compileSafeExpr('sin(z)', ['x', 'y'])).toThrow()
  })

  it('classifies unique, infinite-line, and inconsistent 3x3 plane systems', () => {
    const unique = solveLinear3x3(
      [
        [1, 0, 0],
        [0, 2, 0],
        [0, 0, 4],
      ],
      [2, 6, 8],
    )
    expect(unique.status).toBe('unique')
    expect(unique.rankA).toBe(3)
    expect(unique.rankAug).toBe(3)
    expect(unique.solution?.[0]).toBeCloseTo(2, 5)
    expect(unique.solution?.[1]).toBeCloseTo(3, 5)
    expect(unique.solution?.[2]).toBeCloseTo(2, 5)

    const line = solveLinear3x3(
      [
        [1, 0.5, 0.4],
        [-0.4, 1, 0.3],
        [0.6, 1.5, 0.7],
      ],
      [0.6, 0.4, 1.0],
    )
    expect(line.status).toBe('infinite')
    expect(line.rankA).toBe(2)
    expect(line.rankAug).toBe(2)
    expect(line.solution).toBeNull()

    const parallel = solveLinear3x3(
      [
        [1, 0.5, 0.4],
        [-0.4, 1, 0.3],
        [1, 0.5, 0.4],
      ],
      [1.1, 0.5, -1.1],
    )
    expect(parallel.status).toBe('inconsistent')
    expect(parallel.rankA).toBe(2)
    expect(parallel.rankAug).toBe(3)
    expect(parallel.solution).toBeNull()

    // Small-scale invertible system with large RHS must stay consistent between rankA === 3 and exact solution
    const small = solveLinear3x3(
      [
        [0.01, 0, 0],
        [0, 0.01, 0],
        [0, 0, 0.01],
      ],
      [1000, 0.03, 0.04],
    )
    expect(small.status).toBe('unique')
    expect(small.rankA).toBe(3)
    expect(small.rankAug).toBe(3)
    expect(small.solution?.[0]).toBeCloseTo(1e5, 3)
    expect(small.solution?.[1]).toBeCloseTo(3, 5)
    expect(small.solution?.[2]).toBeCloseTo(4, 5)
  })
})

describe('Section E: session VisualCard is strictly interactive-lab-only', () => {
  it('VisualCard source never imports VideoStage and renders zero <video> elements across all catalog assets', () => {
    const visualCardSrc = readFileSync(resolve(process.cwd(), 'src/features/visual/VisualCard.tsx'), 'utf-8')
    expect(visualCardSrc).not.toContain('VideoStage')

    const manifest = loadManifest()
    for (const asset of manifest.assets) {
      const htmlDefault = renderToStaticMarkup(createElement(InteractiveVisualCard, { asset }))
      expect(htmlDefault, `unexpected <video> in ${asset.id}`).not.toMatch(/<video[\s>]/i)
      expect(htmlDefault).toContain(`data-viz-card="${asset.id}"`)
      expect(htmlDefault).toContain('data-viz-mode="interactive"')
      expect(htmlDefault).toContain('Look for:')

      const secondStep = asset.chapters[1]
      const htmlFocused = renderToStaticMarkup(
        createElement(InteractiveVisualCard, {
          asset,
          initialFocusStep: secondStep?.id,
          labParams: asset.interactiveLab === 'derivative' ? { fnId: 'x2', x0: 2, h: 1.5 } : undefined,
        }),
      )
      expect(htmlFocused, `unexpected <video> with focusStep in ${asset.id}`).not.toMatch(/<video[\s>]/i)
      expect(htmlFocused).not.toContain('role="tablist"')
      expect(htmlFocused).not.toContain('role="tab"')
      if (secondStep) {
        expect(htmlFocused).toContain(`aria-pressed="true" data-viz-focus-step="${secondStep.id}"`)
      }
    }

    // All 4 Pre-Calculus demo labs render their built-in Animate sweep button
    for (const [assetId, labId] of [
      ['precalc-functions-and-graphs', 'function-machine'],
      ['precalc-average-rate-of-change', 'secant-interval'],
      ['precalc-limits-intuition', 'limits-approach'],
      ['calc-derivative-tangent', 'derivative'],
    ] as const) {
      const asset = manifest.assets.find((a) => a.id === assetId)!
      const html = renderToStaticMarkup(createElement(InteractiveVisualCard, { asset }))
      expect(html, `missing Animate control for ${labId}`).toContain(`data-viz-animate="${labId}"`)
    }
  })
})

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])

function findInvalidBlockNesting(html: string): string | null {
  const stack: string[] = []
  for (const m of html.matchAll(/<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g)) {
    const closing = m[1] === '/'
    const tag = m[2]!.toLowerCase()
    const attrs = m[3] ?? ''
    if (!closing && (attrs.trimEnd().endsWith('/') || VOID_HTML_TAGS.has(tag))) continue
    if (closing) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i] === tag) {
          stack.splice(i)
          break
        }
      }
      continue
    }
    if (tag === 'div') {
      if (stack.includes('p')) return '<div> nested inside <p>'
      if (stack.includes('span')) return '<div> nested inside <span>'
    }
    stack.push(tag)
  }
  return null
}

function visibleRenderedText(html: string): string {
  return html
    .replace(/<span class="katex-mathml">[\s\S]*?<\/span>(?=<span class="katex-html")/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
}

describe('visual reconciliation: step formulas and per-node scenes', () => {
  const cat = loadSceneCatalog()

  it('handles already-delimited, mixed prose, single-letter subscript, and plain Unicode formulas', () => {
    // Already-wrapped $...$ and $$...$$ and mixed strings stay untouched (never double-/triple-wrapped)
    expect(formulaToMarkdown('$x_{0}$')).toBe('$x_{0}$')
    expect(formulaToMarkdown('$$x_{0}$$')).toBe('$$x_{0}$$')
    expect(formulaToMarkdown('see $x_{0}$')).toBe('see $x_{0}$')
    expect(formulaToMarkdown('see $$x_{0}$$ now')).toBe('see $$x_{0}$$ now')

    // Plain Unicode & snake_case stay plain text
    expect(formulaToMarkdown('Δy / Δx')).toBeNull()
    expect(formulaToMarkdown('step_size')).toBeNull()
    expect(formulaToMarkdown('   ')).toBeNull()

    // Pure TeX + standard limit normalization
    expect(formulaToMarkdown("f'(x₀) = lim_{h→0} Δy / Δx")).toBe("$f'(x₀) = \\lim_{h→0} Δy / Δx$")
    expect(formulaToMarkdown('P(A_1 | B_1) = 1')).toBe('$P(A_1 | B_1) = 1$')

    // precalc-limits-intuition: math typeset, parenthetical prose preserved with spaces
    const limitsMd = formulaToMarkdown('lim_{x→c} g(x) = L   (x→c⁻ and x→c⁺ agree)')
    expect(limitsMd).toBe('$\\lim_{x→c} g(x) = L$ (x→c⁻ and x→c⁺ agree)')
    expect(formulaToMarkdown('lim_{x→c} g(x) = L (x→c⁻ and x→c⁺ agree)')).toBe(limitsMd)
    const limitsHtml = renderToStaticMarkup(createElement(Markdown, null, limitsMd!))
    expect(limitsHtml).toContain('class="katex"')
    expect(limitsHtml).not.toContain('katex-error')
    expect(visibleRenderedText(limitsHtml)).toContain('(x→c⁻ and x→c⁺ agree)')

    // linalg-eigen-and-projection: single-letter subscript _u typeset, separator preserved
    const eigenMd = formulaToMarkdown('Av = λv   |   proj_u(v) = (v·u / u·u) u')
    expect(eigenMd).toBe('Av = λv | $\\operatorname{proj}_u(v) = (v·u / u·u) u$')
    const eigenHtml = renderToStaticMarkup(createElement(Markdown, null, eigenMd!))
    expect(eigenHtml).toContain('class="katex"')
    expect(eigenHtml).not.toContain('katex-error')
    const eigenText = visibleRenderedText(eigenHtml)
    expect(eigenText).toContain('Av = λv | ')
    expect(eigenText).not.toMatch(/[_^\\]/)
  })

  it('typesets all 10 keyFormulas and all 30 chapter formulas in manifest.json with zero KaTeX errors, raw TeX leaks, or collapsed words', () => {
    const manifest = loadManifest()
    expect(manifest.assets).toHaveLength(10)

    const entries: Array<{ label: string; formula: string }> = []
    for (const asset of manifest.assets) {
      entries.push({ label: `${asset.id}:keyFormula`, formula: asset.keyFormula })
      for (const step of asset.chapters) {
        expect(step.formula, `missing formula on ${asset.id}/${step.id}`).toBeTruthy()
        entries.push({ label: `${asset.id}/${step.id}`, formula: step.formula! })
      }
    }
    expect(entries).toHaveLength(40)

    const MATH_OPS = new Set(['sin', 'cos', 'tan', 'exp', 'det', 'lim', 'proj', 'rank', 'area'])
    for (const { label, formula } of entries) {
      const md = formulaToMarkdown(formula)
      let visible: string
      if (md !== null) {
        const html = renderToStaticMarkup(createElement(Markdown, null, md))
        expect(html, `${label} did not render KaTeX`).toContain('class="katex"')
        expect(html, `${label} had KaTeX error`).not.toContain('katex-error')
        visible = visibleRenderedText(html)
      } else {
        visible = formula
      }

      // Zero raw TeX syntax leaks in rendered visible output
      expect(visible, `${label} leaked raw TeX in "${visible}"`).not.toMatch(/[_^\\]/)

      // Every English prose word separated by whitespace in the source must keep its surrounding spaces
      for (const wordMatch of formula.matchAll(/(^|\s)([A-Za-z]{3,})(?=(\s|[.,:;)!?]|$))/g)) {
        const lead = wordMatch[1]!
        const word = wordMatch[2]!
        const trail = wordMatch[3]!
        if (MATH_OPS.has(word.toLowerCase())) continue
        const expectedFragment = `${lead ? ' ' : ''}${word}${/\s/.test(trail) ? ' ' : trail}`
        expect(visible, `${label} collapsed English word "${word}" in "${visible}"`).toContain(expectedFragment)
      }
    }
  })

  it('renders header keyFormula and Look-for activeStep.formula independently with valid HTML nesting across all catalog assets', () => {
    const manifest = loadManifest()

    for (const asset of manifest.assets) {
      const keyIsTex = formulaToMarkdown(asset.keyFormula) !== null

      for (const step of asset.chapters) {
        if (!step.formula) continue
        const stepIsTex = formulaToMarkdown(step.formula) !== null
        const html = renderToStaticMarkup(createElement(InteractiveVisualCard, { asset, initialFocusStep: step.id }))

        expect(html, `video in ${asset.id}`).not.toMatch(/<video[\s>]/i)
        expect(findInvalidBlockNesting(html), `invalid nesting in ${asset.id}/${step.id}`).toBeNull()
        expect(html, `katex-error in ${asset.id}/${step.id}`).not.toContain('katex-error')

        const headerEnd = html.indexOf('</header>')
        expect(headerEnd).toBeGreaterThan(0)
        const headerHtml = html.slice(0, headerEnd + '</header>'.length)
        const bodyHtml = html.slice(headerEnd + '</header>'.length)

        // Header keyFormula checked independently of Look-for step formula
        expect(headerHtml).toContain('data-formula-slot="key"')
        const keySlotTag = headerHtml.match(/<[^>]*data-formula-slot="key"[^>]*>/)?.[0] ?? ''
        if (keyIsTex) {
          expect(headerHtml, `header keyFormula not typeset for ${asset.id}`).toContain('class="katex"')
          expect(keySlotTag).toContain('overflow-x-auto')
          expect(keySlotTag).not.toContain('truncate')
        } else {
          expect(headerHtml, `plain header keyFormula unexpectedly ran KaTeX for ${asset.id}`).not.toContain('class="katex"')
          expect(keySlotTag).toContain('truncate')
          expect(keySlotTag).not.toContain('overflow-x-auto')
        }

        // Look-for cue step formula checked independently of header keyFormula
        expect(bodyHtml).toContain('data-formula-slot="step"')
        if (stepIsTex) {
          expect(bodyHtml, `step formula not typeset for ${asset.id}/${step.id}`).toContain('class="katex"')
        } else {
          expect(bodyHtml, `plain step formula unexpectedly ran KaTeX for ${asset.id}/${step.id}`).not.toContain('class="katex"')
        }
      }
    }

    // Explicit asymmetric coverage: plain keyFormula + TeX step formula, and TeX keyFormula + plain step formula
    const baseAsset = manifest.assets[0]!
    const plainKeyTexStep = {
      ...baseAsset,
      keyFormula: 'Δy / Δx',
      chapters: [{ ...baseAsset.chapters[0]!, formula: "f'(x₀) = lim_{h→0} Δy / Δx" }],
    }
    const html1 = renderToStaticMarkup(createElement(InteractiveVisualCard, { asset: plainKeyTexStep }))
    expect(findInvalidBlockNesting(html1)).toBeNull()
    const [hdr1, body1] = html1.split('</header>')
    expect(hdr1).not.toContain('class="katex"')
    expect(body1).toContain('class="katex"')
    expect(body1).not.toContain('katex-error')

    const texKeyPlainStep = {
      ...baseAsset,
      keyFormula: 'e^{iθ} = cos(θ) + i·sin(θ)',
      chapters: [{ ...baseAsset.chapters[0]!, formula: 'Δy / Δx' }],
    }
    const html2 = renderToStaticMarkup(createElement(InteractiveVisualCard, { asset: texKeyPlainStep }))
    expect(findInvalidBlockNesting(html2)).toBeNull()
    const [hdr2, body2] = html2.split('</header>')
    expect(hdr2).toContain('class="katex"')
    expect(hdr2).not.toContain('katex-error')
    expect(body2).not.toContain('class="katex"')
  })

  it('lists each scene once per node while asset ids and lab ids both resolve', () => {
    for (const node of [...DEMO_NODES, ...DEMO_NODES_2]) {
      const ids = node.sceneIds ?? []
      const scenes = resolveNodeScenes(cat.assets, ids)
      expect(new Set(scenes.map((a) => a.id)).size).toBe(scenes.length)
      expect(scenes.length).toBeGreaterThan(0)
      for (const id of ids) expect(resolveSceneId(cat, { sceneId: id }).ok, id).toBe(true)
    }
    const a = cat.assets[0]!
    expect(resolveNodeScenes(cat.assets, [a.id, a.interactiveLab, a.id])).toEqual([a])
  })
})
