---
name: vitruvian-design
description: Vitruvian's design system. Linear's visual identity (tokens read off linear.app's own CSS), the one theme file, and the rules for colour, type, space, depth and motion, plus how to set it up in this Vite app. Use before building, restyling or reviewing any screen, card or component, choosing a colour, size, radius or animation, or when something "doesn't look like Linear". Components come from the coss skill.
---

# Vitruvian design system

The look is **Linear's identity**: near-black ground, surfaces one or two steps up, Inter set tight,
one indigo accent, hairlines instead of shadows, quick ease-out motion, and a lot of space. Decided
in `docs/decisions.md` ("Linear.app reference"); the logo, wordmark and slogan are our own
(`branding/README.md`). Linear's name, logo and illustrations are never used.

Components are coss primitives (the `coss` skill); this skill decides how they look.

## What is where

| File | What it is |
|---|---|
| `assets/theme.css` | **The theme.** Source of `src/index.css`: Linear's values on coss's variable names, dark and light, fonts, type ramp, weights, easings, the `bloom` utility. |
| `assets/components.json` | The shadcn CLI config for this app (aliases, the `@coss` registry). |
| `references/linear-tokens.md` | Every token linear.app serves (dark, light, glass, type, radii, easings, layers), verbatim, read 2026-11-28. Look here before inventing a value. |
| `references/linear-identity.md` | What Linear wrote about its design, the taste entry the direction came from (vocabulary and brief), and secondary analyses. |
| `references/linear-home.png` | linear.app at 1440×900: the reference. |
| `references/gallery-dark.png`, `gallery-light.png` | The theme on real coss components (button, card, badge, input, toggle group, tabs, progress, kbd): what correct looks like. |
| `scripts/contrast.mjs` | WCAG check of every text pairing in both themes. |

## The rules

**Colour.** Use coss's semantic classes only; the theme fills them.
- Surfaces climb one step at a time: `bg-background` (#08090a, never #000) → `bg-card` (#0f1011) →
  `bg-popover` (#141516) → `bg-surface-3` (#191a1b). Hover is `bg-accent` (white at 5%).
- Text: `text-foreground` (#f7f8f8), `text-text-secondary` (#d0d6e0) for body prose,
  `text-muted-foreground` (#8a8f98) for labels and meta, `text-text-quaternary` (#62666d) only for
  placeholders and disabled text (it is 3.45:1).
- **One accent, indigo.** `bg-primary` (#5e6ad2) is the primary action; `text-link` (#828fff dark)
  links; the focus ring is indigo. No second accent, no gradients on surfaces.
- Status uses Linear's named colours: `success` green #27a644, `destructive` red, `warning` yellow
  #f0bf00, `info` blue #4ea7fc, as `text-*-foreground` or a coss `Badge` variant. The roadmap node
  states proposed in the design discuss (A4): upcoming `muted-foreground`, introduced `primary`,
  struggling `destructive`, consolidated `success`.
- Lines: `border-border` (#23252a) hairlines, 1 px. `border-line-strong` (#37393a) only where a
  line must be seen.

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

**Space and shape.** 4 px unit (Tailwind's spacing scale already is). Controls are 28 or 32 px tall
(coss `sm` and default), rows 32 to 36 px. Radii follow Linear's ladder, which is Tailwind's:
`rounded-sm` 4 chips, `rounded-md` 6 controls, `rounded-lg` 8 inputs and frames, `rounded-xl` 12,
`rounded-2xl` 16 panels, `rounded-full` pills and icon buttons. Group with space, not boxes.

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
| light `--link` | #7070ff | #5763cc | #5e6ad2 is 4.43:1 on the light card |
| `--destructive` | #eb5757 | #d93b3b | white text on #eb5757 is 3.48:1; #eb5757 stays as red text on dark |
| mono font | Berkeley Mono | JetBrains Mono | Berkeley Mono is commercial; JetBrains Mono is the branding's choice |
| light `--background`, text | #fff, #282a30 | same as Linear | `branding/README.md` proposed #FBFBFC and #0F1011; Linear's values win |

## Setting it up (the design-foundation PR)

Replayed as written on 2026-11-28 on a fresh copy of `feat/phase0-integration`: contrast
`0 failing`, `pnpm check` exit 0 (it exits 1 without step 7). The gallery screenshots are that theme. Touches files whose owner is the collaborator (`docs/roles.md`).

1. Alias `@/` to `src/`: add `"@/*": ["./src/*"]` to `paths` in `tsconfig.app.json`, add
   `"compilerOptions": {"baseUrl": ".", "paths": {"@/*": ["./src/*"]}}` to `tsconfig.json` (the
   shadcn CLI reads the root file), and `'@': fileURLToPath(new URL('./src', import.meta.url))` to
   `resolve.alias` in `vite.config.ts`.
2. `cp .claude/skills/vitruvian-design/assets/components.json components.json`
3. `pnpm add @fontsource-variable/inter@5.3.0 @fontsource-variable/jetbrains-mono@5.3.0`
4. `pnpm dlx shadcn@4.23.0 add @coss/utils @coss/button @coss/card @coss/badge @coss/input @coss/tabs @coss/toggle-group @coss/tooltip @coss/dialog @coss/progress @coss/separator @coss/scroll-area @coss/kbd --yes`
   (adds `@base-ui/react`; then `@radix-ui/react-slot` can go).
5. `cp .claude/skills/vitruvian-design/assets/theme.css src/index.css` (after the CLI, which
   appends coss's neutral colours to the CSS file; the theme replaces them).
6. `<html lang="en" class="dark">` in `index.html`; the theme toggle adds or removes `dark`.
7. In `.oxlintrc.json`, add `"overrides": [{"files": ["src/components/ui/**"], "rules": {"react/only-export-components": "off"}}]`.
   coss files export their variants next to the component (`buttonVariants`), and
   `oxlint --deny-warnings` otherwise fails `pnpm check` on five of them.
8. `node .claude/skills/vitruvian-design/scripts/contrast.mjs` must print `0 failing`, then `pnpm check`.

From then on `src/index.css` is the theme; edit it there and keep `assets/theme.css` in step, or
delete the asset and point this file at `src/index.css`.

## Checks

- `node .claude/skills/vitruvian-design/scripts/contrast.mjs [file]` checks 40 pairings (text 4.5:1,
  focus ring 3:1) in both themes and exits 1 on any failure. Seen failing: with Linear's own light
  primary #7070ff it prints `FAIL light: --primary-foreground #ffffff on --primary #7070ff is 3.85:1`,
  and it caught the light link at 4.43:1 before the fix above.
- Look at the screen in both themes next to `references/linear-home.png` and the gallery shots.
  No check enforces the colour, nav, glow or motion rules: the review does.
