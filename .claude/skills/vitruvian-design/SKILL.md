---
name: vitruvian-design
description: Vitruvian's design system. Linear's visual identity (tokens read off linear.app's own CSS), the one theme file, and the rules for colour, type, space, depth and motion, plus how to set it up in this Vite app. Use before building, restyling or reviewing any screen, card or component, choosing a colour, size, radius or animation, or when something "doesn't look like Linear". Components come from the coss skill.
---

# Vitruvian design system

The look is **Linear's identity**: near-black ground, surfaces one or two steps up, Inter set tight,
indigo for the one primary action and a small set of accents that each do one job, hairlines instead of shadows, quick
ease-out motion, and a lot of space. Decided
in `docs/decisions.md` ("Linear.app reference"); the logo, wordmark and slogan are our own
(`branding/README.md`). Linear's name, logo and illustrations are never used.

Components are coss primitives (the `coss` skill); this skill decides how they look.

## What is where

| File | What it is |
|---|---|
| `src/index.css` (in the app, not in this skill) | **The theme.** Linear's values on coss's variable names, dark and light, the accents and concept states, fonts, type ramp, weights, easings, the `bloom`, `surface-ring` and `text-shimmer` utilities, the diagram tokens. Edit it there. |
| `assets/components.json` | The shadcn CLI config for this app (aliases, the `@coss` registry). |
| `references/linear-tokens.md` | Every token linear.app serves (dark, light, glass, type, radii, easings, layers), verbatim, read 2026-11-28. Look here before inventing a value. |
| `references/linear-identity.md` | What Linear wrote about its design, the taste entry the direction came from (vocabulary and brief), and secondary analyses. |
| `references/gallery-dark.png`, `gallery-light.png` | An early shot of the theme on coss components (before our own components and accents); the live `/debug/gallery` is the reference now. |
| `scripts/contrast.mjs` | WCAG check of every text pairing and the chart series in both themes. |

## The rules

**Colour.** Use coss's semantic classes only; the theme fills them.
- Surfaces climb one step at a time: `bg-background` (#08090a, never #000; the frame and page) → `bg-card`
  (#0f1011; the content panel) → `bg-surface-2` (#141516; cards, our `Card`) → `bg-popover` (#1c1c1f; menus,
  dialogs, tooltips, with `shadow-floating`); `bg-surface-3` (#191a1b) is one step more. Hover is `bg-accent` (white at
  4%), a selected row `bg-selected`.
- Text: `text-foreground` (#f7f8f8), `text-text-secondary` (#d0d6e0) for body prose,
  `text-muted-foreground` (#8a8f98) for labels and meta, `text-text-quaternary` (#62666d) only for
  placeholders and disabled text (it is below 4.5:1).
- **Indigo is for the one primary action, focus and selection.** At most one indigo button per screen, never on an action that repeats every turn (submit, check, send, next): those are `secondary`. `bg-primary` (#5e6ad2) is the primary action;
  `text-link` (#828fff dark) links; the focus ring is indigo. It never marks a state. No gradients on surfaces.
- **Several accents, each with one job** (decided 2026-11-28 19:20): `text-red` struggling and errors, `text-orange`,
  `text-yellow` introduced, deadlines and the key-concept star, `text-green` consolidated and success, `text-blue`
  info, `text-teal`. Light theme uses Linear's darker stops (`#d9343f #cf4608 #967000 #008a2a #007def #00889c`) so
  icons hold 3:1. For status as a badge or text use coss's `success`, `warning`, `info`, `destructive`
  (`text-*-foreground`, `Badge` variants).
- **Concept states** (the roadmap): upcoming `state-upcoming` (tertiary text), introduced `state-introduced`
  (yellow: seen with the tutor, not yet shown understood), struggling `state-struggling` (red), consolidated
  `state-consolidated` (green). Drawn by `StatusIcon`.
- Lines: `border-border` (#23252a) hairlines, 1 px. `border-line-strong` (#37393a) only where a line must be seen.
  Cards and chips take their hairline as an inset ring, `surface-ring`, so it works on any surface.

**Type.** Inter Variable with the optical-size axis (headings get Inter Display automatically),
features `cv01` and `ss03`, all set in the theme. Weights are Linear's: `font-medium` is 510,
`font-semibold` 590; headings are semibold, nothing is bold.

| Class | Size | Use |
|---|---|---|
| `text-xs` | 12 | captions, badges, timestamps |
| `text-sm` | 13 | **all UI text**: buttons, inputs, menus, labels (Linear's app size) |
| `text-base` | 15 | prose: tutor messages, explanations |
| `text-lg` | 17 | lead paragraph |
| `text-xl` / `text-2xl` | 20 / 24 | card and section titles |
| `text-3xl` … `text-8xl` | 32 … 72 | page titles and the hero; tracking −0.022em is built in |

A hero jumps straight from 15 px body to 56 to 72 px display with nothing between. Mono is JetBrains
Mono (`font-mono`, standing in for Linear's commercial Berkeley Mono): code, keys and step numbers.
Labels (card, dock and section headers) are sentence case in the UI font, `text-xs font-medium text-muted-foreground`: never uppercase, never mono.

**Space and shape.** 4 px unit (Tailwind's spacing scale already is). Controls are 24, 28 or 32 px tall (our `Button` sizes xs, sm, md; there is no larger button), rows 28 to 36 px. Radii follow Linear's ladder, which is Tailwind's:
`rounded-sm` 4 kbd and tags, `rounded-md` 6 controls, `rounded-lg` 8 rows and inputs, `rounded-card` 9 (ours) cards,
`rounded-xl` 12 floating panels, `rounded-2xl` 16, `rounded-full` pills and icon buttons. Group with space, not boxes.

**Depth.** Elevation is the surface ladder plus a hairline, never a shadow you add. **One glow per
page:** the `bloom` utility, on the element behind the focal thing (the hero, the session panel,
the visual stage frame), nowhere else.

**The nav.** Exactly one filled element, the inverted pill:
`rounded-full bg-invert text-invert-foreground hover:bg-invert-hover`. Everything else in the bar
is plain `text-sm text-muted-foreground` that turns `text-foreground` on hover.

**Motion.** A bare `transition-colors` (or any `transition-*`) is 160 ms with Linear's ease-out-quad,
the theme's default. Use `duration-100` for instant feedback, `duration-250` for panels and route
content; `ease-out` entering, `ease-in` leaving, `ease-out-expo` for a large movement. No bounce,
nothing perpetual, never animate from `scale(0)`. Keyboard-triggered and very frequent actions get
no animation. `prefers-reduced-motion` is handled globally in the theme.

**Themes.** Dark is the default (`<html class="dark">`); light is the same page without the class,
on Linear's light values. Every surface is checked in both before a PR.

## Data display

Charts are **shadcn's chart components** (Recharts), decided 2026-11-28 (`docs/decisions.md`): `src/components/ui/chart.tsx` (`ChartContainer`, `ChartTooltip`, `ChartTooltipContent`, `ChartLegend`, `ChartLegendContent`, `ChartConfig`) plus the wrappers in `src/components/data/`, imported from `@/components/data`. **No other chart library, no hand-drawn SVG charts.** Every wrapper copies the structure of shadcn's examples (https://ui.shadcn.com/charts): a Card with a title and description, the chart, and a footer line (`ChartFooter`, with a trend arrow). All of them are shown in `/debug/gallery`: "Teacher dashboard" (readiness-shaped input) and "Chart catalogue" (every variant on Vitruvian data, by family). Before any new chart, read the `dataviz` skill.

### Pick the component by the question

| The question | Component | Variants (props) |
|---|---|---|
| A number, with a change and a trend | `StatTile` | `delta`, `trend` (a `Sparkline` inside) |
| How a group splits across the four concept states | `StateDistributionBar` | `variant="legend"` prints the figures |
| Which students are where on which concepts | `StateHeatmap` | `columns`, `rows`, `maxRows` |
| A ranking (most-missed concepts) | `BarList` | `maxRows`, `tone` |
| A trend over time, one series | `LineChart`, `AreaChart`, `Sparkline` (no axes) | |
| A trend, several series | `SeriesLineChart`, `SeriesAreaChart` | `curve="step"`, `dots`, `valueLabels`; area `variant="stacked"` or `"expand"` (100%), `gradient` |
| Compare categories, one series | `BarChart` | |
| Compare categories, several series or a ranking with long names | `SeriesBarChart` | `horizontal`, `stacked`, `valueLabels`, negative values |
| Compare categories and let the reader pick the series | `InteractiveBarChart` | `defaultKey` |
| Bars plus a line or area over the same days | `ComposedChart` | per series `kind` |
| How a whole splits into 2 to 5 parts | `PieChart` | `donut`, `totalLabel`, `labels`, `legend`, `interactive` |
| One profile across 3 or more concepts | `RadarChart` | `max` |
| Several profiles (student against class) | `SeriesRadarChart` | `grid` (`polygon`, `circle`, `lines`), `filled`, `dots`, `max` |
| One share of a whole as "17 of 72" | `RadialChart` | |
| A progress ring with its own centre label | `RadialProgress` | `max`, `centerLabel`, `caption`, `tone` |
| The parts of one whole on a half ring | `StackedRadialChart` | `max`, `totalLabel` |
| Several shares of one kind side by side | `RadialBarList` | `max` |

`StatTile`, `StateDistributionBar`, `BarList` and `StateHeatmap` are plain HTML (shadcn has no equivalent); the rest are shadcn charts.

### Props and data shapes

Shared by every chart: card chrome `title`, `description`, `footer` (any of them makes it a Card; none gives the bare chart for your own card; `toolbar` is for the interactive bar), `height`, `label` (names it for screen readers; use the title text), `emptyLabel` (default "No data yet"), `loading`, `className`, `valueFormat` (`(n) => string`).

| Component | Import | Data | Default height |
|---|---|---|---|
| `LineChart`, `AreaChart`, `BarChart` | `@/components/data` | `data: Point[]`, `Point = { label, value }`; `tone` (`teal` `blue` `orange` `bad`); `yAxis` | 200 |
| `RadarChart` | same | `data: Point[]` (needs 3 or more), `tone`, `max` (default 100) | 250 |
| `RadialChart` | same | `value`, `total`, `caption`, `tone` | 250 |
| `Sparkline` | same | `data: number[]`, `tone`, `width` 88, `height` 28, `endDot`, `ariaLabel` | 28 |
| `StatTile` | same | `label`, `value`, `unit`, `delta: { value, unit?, label?, goodDirection: 'up' \| 'down' }`, `trend: number[]`, `trendTone` | tile |
| `StateDistributionBar` | same | `counts: { consolidated, introduced, struggling, upcoming }` (the readiness `nodes[].counts`) | 8 px bar |
| `BarList` | same | `items: { label, value, state? }[]` | rows |
| `SeriesAreaChart`, `SeriesBarChart`, `SeriesLineChart`, `ComposedChart`, `InteractiveBarChart` | same | `series: { key, label, tone?, kind? }[]` and `data: Record<string, string \| number>[]`, the x category under `xKey` (default `label`); `legend` (default on for 2+ series), `yAxis` | 200 (horizontal bars: 34 px per row, 160 minimum) |
| `SeriesRadarChart` | same | same `series` and `data`, `max` | 250 |
| `PieChart` | same | `data: { label, value, tone? }[]` | 250 |
| `RadialProgress` | same | `value`, `max`, `centerLabel`, `caption`, `tone` | 250 |
| `StackedRadialChart`, `RadialBarList` | same | `items: { key, label, value, tone? }[]`, `max` | 160 (half ring), 250 |
| `StateHeatmap` | none: it takes no `title`, `description`, `footer`, `height` or `valueFormat`; wrap it in a `Card` | `columns: { key, label }[]`, `rows: { label, states: Record<columnKey, StateKey> }[]` (an unknown state reads as `upcoming`) | 24 px per row; column headers wrap to 2 lines (min 4.5rem) and show the full name on hover and focus |

- A **series `key` may be any string** (dots, spaces, slashes, even a duplicate): each series is mapped to an internal safe id (`s0`, `s1`, ...) for the CSS variable, the Recharts data key and the gradient id, and the row value is read under the original `key`. The same holds for `RadialItem.key`. A non-finite value is a gap, a row with no finite value is dropped, never NaN in the SVG.
- **The value axis starts at zero and extends below it for negative values** (a zero line is drawn). Ticks take their decimals from the tick step (0.5, 1.0, never 1). `valueFormat` formats ticks, tooltip, value labels and table; leave it out unless the value has a unit, and do not round inside it (a rounding format rounds the fractional ticks too).
- **One axis.** A `ComposedChart` line shares the bars' unit (a 7-day average, a target); two measures of different scale are two charts. Never a dual axis.
- **Categories are never hidden.** Bar category labels are truncated with an ellipsis and carry the full text in an SVG `<title>`; lines and areas show every label up to 12 rows. A category may be named like a series key; the tooltip still shows the category. **Duplicate category labels are not supported** on band axes (Recharts merges them into one band): make the labels unique (add the date or an index).
- Fewer than 2 finite values on a line, one row on an area (drawn as a dot), under 3 axes on a radar (empty state with the reason "Needs 3 or more concepts") are handled; do not special-case them.

### Compose a custom chart

When no wrapper fits, build it from `@/components/ui/chart` and `recharts`, in the same shape the wrappers use:

```tsx
import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'

const config = { hours: { label: 'Hours', color: 'var(--chart-2)' } } satisfies ChartConfig

<div aria-hidden="true">
  <ChartContainer config={config} className="aspect-auto h-[200px] w-full">
    <BarChart data={rows} accessibilityLayer={false}>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="label" tickLine={false} axisLine={false} />
      <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(_, p) => String(p?.[0]?.payload?.label ?? '')} />} />
      <Bar dataKey="hours" fill="var(--color-hours)" radius={8} />
    </BarChart>
  </ChartContainer>
</div>
<table className="sr-only">{/* every value */}</table>
```

Colours go through the config (`var(--chart-n)`), the marks read `var(--color-<key>)`; never a hex. Always pass `labelFormatter` like above (without it a category called like a config key shows the series name). Add the empty and loading states and the sr-only table yourself, as the wrappers do (`ChartEmpty`, `ChartLoading`, `ChartTable` live in `src/components/data/chart-parts.tsx`).

### Colour

- Series colours are `--chart-1` to `--chart-5` (`src/index.css`, both themes, contrast-checked against `--card` at 3:1 by `contrast.mjs`): teal, blue, orange, violet, pink, **in series order** (`SeriesDef.tone` is optional; the n-th series takes `--chart-n`). **Cap: `MAX_SERIES = 5` (`@/components/data/chart-utils`) for every multi-series chart (SeriesArea/Bar/Line, InteractiveBarChart, ComposedChart, SeriesRadarChart, StackedRadialChart, RadialBarList).** Colours never cycle and never repeat: an explicit tone keeps its colour the first time; a repeated tone (e.g. `bad` and `struggling`, both red) takes the next free `--chart-n`. With more than 5 series the chart draws nothing and shows "Too many series (N)… Group the rest or split the chart" (and warns in dev): group the extra series into an "Other" series yourself, or split the chart. A pie folds beyond 5 slices into "Other" itself. A `ChartConfig` colour is always `var(--chart-n)`.
- **Never indigo, `primary` or the brand colour for data** (indigo is the action colour).
- **Concept states keep the state tokens**: `tone: 'consolidated' | 'introduced' | 'struggling' | 'upcoming'` on a series, pie slice or radial item paints the state colour; `StateDistributionBar` and `StateHeatmap` do it for you. Green, yellow and red are not series colours: they read as concept states.
- **Red means bad** (`tone: 'bad'`, a wrong answer, a delta in the wrong direction, a struggling state); the caller says which direction is good (`goodDirection`).
- **Chart surfaces.** Tooltips and legends are on the popover surface (`bg-popover`, `shadow-floating`, `rounded-lg`), `text-sm`, the series name muted and the value tabular; axis ticks `text-xs` muted; the grid a horizontal hairline; stacked bars and pie slices are separated by a 2 px card-coloured stroke; no chart borders. `chart.tsx` sets all of that: do not restyle a chart with `className` colours.

### Accessibility

- Every chart is hidden from screen readers (`aria-hidden`, the Recharts keyboard layer is off) and, except `Sparkline` and `RadialChart`, **one `sr-only` table repeats every value** (one column per series): `LineChart`, `AreaChart`, `BarChart`, `RadarChart`, all `Series*` charts, `ComposedChart`, `InteractiveBarChart`, `PieChart` (value and share), `StackedRadialChart`, `RadialBarList`, `StateHeatmap`. Tooltips enhance, they never gate.
- `role="img"` with a text label carries the value where there is no table: `RadialChart` and `RadialProgress` ("Students ready: 17 of 24 students"), `Sparkline` (when `ariaLabel` is given), `StateHeatmap` (a summary), every empty state, each `StateDistributionBar` segment.
- Never colour alone: legend text, `StateHeatmap` marks (check, dot, cross), tooltip text. The interactive pie and bar have real buttons with `aria-pressed`.
- **Empty and loading states are mandatory.** Use `emptyLabel` and `loading` instead of a blank card or a spinner; the text says what is missing ("No students yet"), never "0%".

### Layout

A dashboard is a bento of `Card`s on a 12-column grid: a row of `StatTile`s first, then charts, one idea per card, one title per card; two or three charts per row at 1440 wide. Pass `title`, `description` and `footer` to a chart to get shadcn's card layout.

## Where Vitruvian departs from Linear's values, and why

| Token | Linear | Ours | Why |
|---|---|---|---|
| light `--primary` | #7070ff | #5e6ad2 | white text on #7070ff is 3.85:1; #5e6ad2 is 4.70:1 |
| light `--link` | #7070ff | #4e59be | #5e6ad2 is 4.43:1 on the light card |
| `--destructive` | #eb5757 | #d93b3b | white text on #eb5757 is 3.48:1; #eb5757 stays as red text on dark |
| light `--muted-foreground` | #6f6e77 | #62666d | #6f6e77 is 4.38:1 on the light frame |
| light accents | the app ramp | its darker stops (see Colour) | icons hold 3:1 on light surfaces |
| dark `--popover` | bg-level-2 #141516 | #1c1c1f | floating surfaces must sit above cards (`surface-2`, #141516) |
| body weight | 400 | 450 | measured in Linear's app |
| mono font | Berkeley Mono | JetBrains Mono | Berkeley Mono is commercial; JetBrains Mono is the branding's choice |
| sans font | Inter Variable | `inter-ui` (Inter with `cv01`, `ss03`) | `@fontsource-variable/inter` lacks those glyph features |
| light `--background` | #fff | #efeff0 | the app frame; content sits on `card` #f9f9fa, cards on white |

## Setting it up (done)

The design-foundation PR did this: the `@/` alias (`tsconfig.json` for the shadcn CLI, `tsconfig.app.json`,
`vite.config.ts`), `components.json` (copy of `assets/components.json`), the coss primitives in
`src/components/ui/` (installed one at a time with `pnpm dlx shadcn@4.23.0 add @coss/<name>`), the theme in
`src/index.css`, `<html class="dark">` in `index.html`, and the oxlint override for `src/components/ui/**`.

Adding a primitive: `pnpm dlx shadcn@4.23.0 add @coss/<name> --yes`, then `git diff src/index.css`: the CLI
appends coss's neutral colours and animation variables to the theme; keep the animation variables and delete the
colour lines (our values are already there). Restyle the new file to the Linear specs the existing ones carry
(13px/510 controls, 6px radius, `shadow-floating` on floating surfaces, no border plus shadow stack).

Our own components in `src/components/ui/` (`Row`, `Segmented`, `Chip`, `Tag`, `Card`/`Panel`/`SectionLabel`,
`StatusIcon`, `ConfidenceSlider`, and our variants on `Button`) are built on Base UI (`render` prop, `useRender`),
never `asChild`.

## Checks

- `node .claude/skills/vitruvian-design/scripts/contrast.mjs [file]` checks 94 pairings (text and status text on cards and tints 4.5:1, the five chart series on the card 3:1,
  focus ring 3:1) in both themes and exits 1 on any failure. Seen failing: with Linear's own light
  primary #7070ff it prints `FAIL light: --primary-foreground #ffffff on --primary #7070ff is 3.85:1`,
  and it caught the light link at 4.43:1 before the fix above.
- Look at the screen in both themes next to linear.app (open it at 1440×900) and the gallery shots.
  No check enforces the colour, nav, glow or motion rules: the review does.
