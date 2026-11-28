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
| `scripts/contrast.mjs` | WCAG check of every text pairing in both themes. |

## The rules

**Colour.** Use coss's semantic classes only; the theme fills them.
- Surfaces climb one step at a time: `bg-background` (#08090a, never #000; the frame and page) → `bg-card`
  (#0f1011; the content panel) → `bg-surface-2` (#141516; cards, our `Card`) → `bg-popover` (#1c1c1f; menus,
  dialogs, tooltips, with `shadow-floating`); `bg-surface-3` (#191a1b) is one step more. Hover is `bg-accent` (white at
  4%), a selected row `bg-selected`.
- Text: `text-foreground` (#f7f8f8), `text-text-secondary` (#d0d6e0) for body prose,
  `text-muted-foreground` (#8a8f98) for labels and meta, `text-text-quaternary` (#62666d) only for
  placeholders and disabled text (it is below 4.5:1).
- **Indigo is for the one primary action, focus and selection.** `bg-primary` (#5e6ad2) is the primary action;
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
Mono (`font-mono`, standing in for Linear's commercial Berkeley Mono): code, keys, step numbers,
small uppercase labels.

**Space and shape.** 4 px unit (Tailwind's spacing scale already is). Controls are 24, 28, 32 or 40 px tall (our `Button` sizes xs, sm, md, lg), rows 28 to 36 px. Radii follow Linear's ladder, which is Tailwind's:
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

- `node .claude/skills/vitruvian-design/scripts/contrast.mjs [file]` checks 84 pairings (text and status text on cards and tints 4.5:1,
  focus ring 3:1) in both themes and exits 1 on any failure. Seen failing: with Linear's own light
  primary #7070ff it prints `FAIL light: --primary-foreground #ffffff on --primary #7070ff is 3.85:1`,
  and it caught the light link at 4.43:1 before the fix above.
- Look at the screen in both themes next to linear.app (open it at 1440×900) and the gallery shots.
  No check enforces the colour, nav, glow or motion rules: the review does.
