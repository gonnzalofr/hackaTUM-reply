# Design system

Owner: the collaborator. First priority after the skeleton: reusable components before screens, so the lanes build on one base. Screens that use it: [student app](../../agent-harness/student-app/README.md), [teacher platform](../../agent-harness/teacher-platform/README.md).

**Goal (2026-11-28 design session): Linear's design system rebuilt as ours**: tokens, patterns and components measured from linear.app, as faithfully as we can measure them. The brand marks stay Jaime's ([`branding/`](../../../branding/README.md)). Not copied: Linear's logo, wordmark, illustrations, icon SVGs or licensed fonts (Berkeley Mono, Tiempos).

## Settled
- Look: **Linear.app**: minimal, futuristic, spacious. **Dark by default**, light fully supported (toggle; stored per browser). The generic cream colour is rejected (S39).
- **Branding: proposed as the app's identity by the collaborator, Jaime (branding owner) to confirm** (decision 19:20): logo, wordmark, slogan "Prepare to learn.", palette, type, illustration and **the orb mascot**. The app **loads his files from `branding/` directly** (`src/components/brand/`: `Logo.tsx` imports the SVGs, `Orb.tsx` imports `branding/mascot/orb.js`), so his improvements show up without app changes.
- Library: **coss** (Base UI primitives installed with the shadcn CLI, pinned at `shadcn@4.23.0`) restyled to Linear's measurements, in `src/components/ui/`; one primitive library, one toast system (coss `toastManager`). Decided 2026-11-28 19:45 and 20:55. How to use it: the `coss` and `vitruvian-design` skills. Reusable component base first (S38, S39).
- Smooth transitions between contexts are a primary UX goal (S4). Hover on list-like surfaces is instant, as in Linear.
- The visual box is part of the design; its stage palette belongs to [visual](../../agent-harness/visual/README.md).

## Foundation (in `src/index.css`, the only theme file)
Sources: [`research/`](research/) (`linear-tokens.md`: values read from Linear's CSS and app runtime; `linear-components.md`: component sizes; `linear-libraries.md`: libraries). Reviewed by Gemini; accepted fixes are in the light-theme status colours, light tertiary text and link, dark selection text and the floating surface.

| Token family | Dark | Light | Notes |
|---|---|---|---|
| Surfaces: `background` < `card` < `surface-2` < `popover` | `#08090a` `#0f1011` `#141516` `#1c1c1f` | `#efeff0` `#f9f9fa` `#fff` `#fff` | background = frame and sidebar; card = content panel; surface-2 = cards (our `Card`); popover = menus, dialogs, tooltips (with `shadow-floating`) |
| Text `foreground`, `text-secondary`, `muted-foreground`, `text-quaternary` | `#f7f8f8` `#d0d6e0` `#8a8f98` `#62666d` | `#282a30` `#3c4149` `#62666d` `#86848d` | `text-quaternary` is for placeholders and hints only (below 4.5:1) |
| Lines | `border` `#23252a`, `line-strong` `#37393a`; ring `--hairline` `#ffffff0d` | `#e9e8ea`, `#d4d4d6`; `#0000000f` | structure by tone and hairline (`surface-ring`), never heavy borders or shadows |
| `primary` / `link` | `#5e6ad2` / `#828fff` | `#5e6ad2` / `#4e59be` | **used sparingly**: the one primary action per screen, focus ring, selection, links in prose; never a state |
| Accents (each one job) | red `#eb5757`, green `#27a644`, yellow `#f0bf00`, orange `#fc7840`, blue `#4ea7fc`, teal `#00b8cc` | Linear app ramp's darker stops: `#d9343f` `#008a2a` `#967000` `#cf4608` `#007def` `#00889c` | red = struggling, error; green = consolidated, success; yellow = introduced, deadline, key-concept star; blue = info |
| Concept states | upcoming `muted-foreground` ring · introduced yellow half wedge (seen with the tutor, not yet shown understood) · struggling red quarter wedge · consolidated green filled check · locked dashed ring | same | `StatusIcon`, Linear's status-icon geometry, our own SVG; the wedge animates on change |
| Type | Inter Variable (`inter-ui`, the only npm build with `cv01`/`ss03`) with `"cv01","ss03"` and `opsz auto`; JetBrains Mono | | Tailwind's scale redefined: `text-xs` 12, `text-sm` 13 (UI), `text-base` 15 (tutor prose), `text-lg`..`text-7xl` 17–64; titles from 32 px at −0.022em; weights 450 body, 510 medium (display titles), 590, 680 |
| Radii (Tailwind's ladder) | 4 kbd/code (`rounded-sm`) · 6 controls (`rounded-md`) · 8 rows (`rounded-lg`) · 9 cards (`rounded-card`) · 12 floating panels (`rounded-xl`) · pill (`rounded-full`) | | |
| Motion | `duration-100` instant feedback, default 160 ms, `duration-250` panels; ease-out-quad default | | button press `scale(.97)`; reduced motion turns animation off |
| Glow | one soft bloom behind the focal element: `bloom` | | |

## Components (`src/components/ui/`, shown at `/debug/gallery`)
coss primitives, restyled to Linear: Button (primary, secondary, ghost, invert, danger, link; sizes xs 24, sm 28, md 32, lg 40, icon; `shape="pill"`; `loading`) · Badge · Input, Textarea · Tabs · Toggle, ToggleGroup · Tooltip · Dialog · Menu (replaces dropdown menu) · Popover · Drawer (replaces Sheet) · Skeleton · Progress · Separator · ScrollArea · Kbd · Toast (`toastManager`, bottom-left, Undo action) · Spinner. Our own, on Base UI: `Hint` (tooltip with shortcut chips), Segmented (sliding indicator; mode switch), Row (Linear nav item / list row, 28 px), Chip and Tag, Card, Panel, SectionLabel (Card keeps coss's CardHeader, CardTitle, CardPanel, CardFooter), StatusIcon and ProgressPie, ConfidenceSlider (six stops, red to green, ←/→, "I don't know"; `tests/confidence.test.ts`), RoadmapGraph (layered roadmap graph with our concept states; `tests/roadmap-layout.test.ts`). Data display (`src/components/data/`, the "Teacher dashboard" and "Chart catalogue" sections of the gallery; `tests/data-display.test.tsx`; rules and the component table in the `vitruvian-design` skill, "Data display"): plain HTML `StatTile`, `StateDistributionBar`, `BarList`, `StateHeatmap`; shadcn charts (Recharts, through `src/components/ui/chart.tsx`, themed by `--chart-1` to `--chart-5`) `Sparkline`, `LineChart`, `AreaChart`, `BarChart`, `RadarChart`, `RadialChart` (one series) and the multi-series `SeriesAreaChart` (stacked, 100%, step, gradient), `SeriesBarChart` (horizontal, grouped, stacked, value labels, negatives), `InteractiveBarChart`, `SeriesLineChart`, `ComposedChart`, `PieChart` (donut, labels, interactive), `SeriesRadarChart`, `RadialProgress`, `StackedRadialChart`, `RadialBarList`. Brand: `Wordmark`, `Symbol`, `AnimatedLogo`, `Orb`. Content: `Markdown` (KaTeX + diagrams), `Diagram`.

Mode cards (visual, Socratic, practice) use these components and do not restyle them. `cn()` knows the two custom theme names, `rounded-card` and `shadow-floating` (`src/lib/utils.ts`); the type scale is Tailwind's own names, so nothing else needs registering.

## Where two sources meet
- **Brand files vs app tokens:** the logo, illustration and orb files keep Jaime's palette (`branding/README.md`, e.g. light background `#FBFBFC`); the app's UI uses the Linear tokens in `src/index.css` (light background `#efeff0`). The brand files sit on the app's surfaces as transparent marks, so the two never fight.
- **Orb colours:** the orb keeps its own iridescent edge and mood colours inside its canvas (adopted with the orb, 19:20); they never reach UI tokens.
- **Card radius:** small cards 9 px (`rounded-card`, Linear's measured card); large transcript cards and floating panels 12 px (`rounded-xl`), matching the session layout brief's "12–16 px".
- **"No top bar" vs the session's thin top bar:** there is no global top bar; a page may have its own thin header strip (Linear's content header), which is what the session layout brief describes.

## Content rendering
- **LaTeX everywhere:** every question, option, answer and explanation renders math with KaTeX (`src/components/Markdown.tsx`), in the text colour.
- **Diagrams: [Pele](https://pele.run/)** (MIT), a light renderer that draws Mermaid syntax as SVG, synchronously (`src/components/diagram/`). A ```` ```mermaid ```` fence in any Markdown becomes a `Diagram`. **Style: academic LaTeX/TikZ, not Linear** (20:40): Computer Modern (`KaTeX_Main`, loaded with KaTeX), ink lines in the text colour, square unfilled nodes, 0.8 px strokes, no card around it; the `--pele-*` tokens in `src/index.css` hold it, so both themes work without re-rendering. TeX in `$$...$$` labels renders through Temml. Images, links and untrusted TeX are off. Test: `tests/diagram.test.ts` (seen failing with the TeX path broken).
- **Keyboard:** a shortcut map with a `?` cheat sheet and direct shortcuts; every shortcut shows in its tooltip (`Hint`). No command menu.

## Pages (each is prototyped and approved first; built: the sidebar shell and the lecture screen, main #68; the rest decided, not built)
Linear-style sidebar (built: `StudentShell` + `Sidebar` on `/student` and `/student/lecture/:id`; `TopBar.tsx` stays on `/`, `/teacher` and the debug routes) · student dashboard (bento of panels: enrolled courses, to-dos, nearest deadlines, readiness) · course page · lecture (roadmap column + tutor; built) · knowledge-graph page · teacher courses → lecture tabs (material, roadmap, readiness) · entry. Decisions (the lecture screen, transitions and the visual stage are settled; remaining: teacher screens, other): [`discuss/2026-11-28-design.md`](../../discuss/2026-11-28-design.md).

## Open questions
- Groups F–G of the design session (teacher screens, other).
