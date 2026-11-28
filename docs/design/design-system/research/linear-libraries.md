# Libraries to rebuild Linear's look in our stack

Checked 2026-11-28 against npm, GitHub and linear.app's own CSS. Everything marked "tested" was run in a scratch Vite 8 + React 19.3.1 + Tailwind 4.3.5 + TypeScript 7.0.2 project (deleted afterwards): `shadcn@4.23.1 add ...` then `vite build`. Nothing was installed in the repo.

## Findings that change the plan

1. **Fontsource Inter cannot reproduce Linear's type.** Linear sets `font-feature-settings: "cv01", "ss03"` (UI) and `"cv01", "ss02"` (mono). The woff2 files of `@fontsource-variable/inter` 5.3.0 have only `calt ccmp dnom frac locl numr pnum tnum` (measured with fontTools, all three variants), so those settings do nothing. The `inter-ui` 4.1.1 package (rsms, OFL) ships the full font, with `cv01`, `ss03`, `zero`, `case` and the `opsz` + `wght` axes. Its `variable-latin` subset is 100 KB and works. Linear itself serves the same full `InterVariable.woff2` (352 KB, v=4.1).
2. **The only Linear preset for shadcn that installs is `DaniAkash/stylecn/linear`, and its generated CSS is broken.** The `@theme inline` block comes out as `--color-background: var(----background)` (four dashes, 30 occurrences), so every `bg-background`/`border-border` utility resolves to nothing. `sed -i 's/----/--/g' src/index.css` fixes it (tested: build passes, `.bg-background{background-color:var(--background)}`). It also names the font `"Inter Variable"` while `inter-ui` registers `InterVariable`. Its tokens are otherwise close to Linear's real ones (see the table below), so use it as a starting point, not as the source of truth.
3. **Linear's real tokens are readable**, fetched from `static.linear.app` CSS (marketing site; the app's own shell may differ slightly). Use these over any third-party description:

| Token | Dark | Light |
|---|---|---|
| bg primary / level-0 | `#08090a` | `#fff` |
| bg panel / level-1 | `#0f1011` | `#f8f8f8` |
| bg level-2 / level-3 | `#141516` / `#191a1b` | `#f4f4f4` / `#f0f0f0` |
| bg secondary / tertiary / quaternary | `#1c1c1f` / `#232326` / `#28282c` | `#f9f8f9` / `#f4f2f4` / `#eeedef` |
| border primary / secondary / tertiary | `#23252a` / `#34343a` / `#3e3e44` (also `#ffffff14`, `#ffffff1f`, `#ffffff26`) | `#e9e8ea` / `#e4e2e4` / `#dcdbdd` |
| text primary / secondary / tertiary / quaternary | `#f7f8f8` / `#d0d6e0` / `#8a8f98` / `#62666d` | `#282a30` / `#3c4149` / `#6f6e77` / `#86848d` |
| accent / hover / tint | `#7170ff` (brand bg `#5e6ad2`) / `#828fff` / `#18182f` | `#7070ff` / `#8989f0` / `#f1f1ff` |
| status: green / red / orange / yellow / blue | `#27a644` / `#eb5757` / `#fc7840` / `#f0bf00` / `#4ea7fc` | same |

   Type scale: micro 12/1.4, mini 13/1.5 (-0.01em), small 14/1.5 (-0.013em), regular 15/1.6 (-0.011em), large 17/1.6. Weights: light 300, normal 400, **medium 510**, bold 680 (Inter Variable allows 510). `font-variation-settings: "opsz" auto`. Display headings use `letter-spacing -0.022em`. Blur for translucent bars: 20 to 32 px. Mono is **Berkeley Mono (commercial, not available)**.
4. **There is no public implementation of Linear's LCH theme generator.** Linear says it generates themes from three inputs (base, accent, contrast) in LCH instead of 98 variables, and nothing was released. The only public trace is a third-party reverse-engineering article (thedjpetersen, "The Three-Variable Theme", base `[12,2,270]`, accent `[55,80,300]`, all maths in LCH, RGB only at output). Drop-in alternative that needs no library: CSS relative colours, e.g. `--surface-1: oklch(from var(--base) calc(l + 0.03) c h)` and `color-mix(in oklch, var(--primary) 30%, transparent)` for the glow. Tested: Tailwind 4.3.5 / Lightning CSS passes both through untouched, so they need Chrome 119+, Safari 16.4+, Firefox 128+ (fine for a desktop demo).
5. **React 19.3.1 exports a stable `ViewTransition`** (checked: `Object.keys(require('react'))` has `ViewTransition` and `Activity`), and react-router 8.5.3 `Link`/`navigate` take `viewTransition?: boolean`. Page transitions need no animation library.
6. **shadcn `new-york` output changed.** `shadcn@4.23.1` components import `cn` from the npm package `cn` (maintained by shadcn, repo `shadcn-ui/cn`, MIT; not the old unrelated package) and `Slot`, `Progress` etc. from the umbrella `radix-ui` 1.8.1, not from `@radix-ui/react-*` and not from `@/lib/utils`. Both coexist with our existing `@radix-ui/react-slot`, `clsx` and `tailwind-merge`, so nothing breaks, but `package.json` will gain `cn` and `radix-ui`. Run `add` without `--overwrite`: it skips files that already exist (`badge.tsx` was skipped).

## (a) Recommended install set

Order matters: fonts and tokens first, then components.

```bash
# 1. Type. Full Inter with Linear's cv01/ss03 (NOT @fontsource-variable/inter), plus the mono the branding already chose.
pnpm add inter-ui @fontsource-variable/jetbrains-mono
#    in src/index.css or main.tsx: import "inter-ui/inter-variable-latin.css"; import "@fontsource-variable/jetbrains-mono";
#    font family is `InterVariable`; body { font-feature-settings: "cv01","ss03"; font-variation-settings: "opsz" auto; letter-spacing: -0.011em; }

# 2. Motion and counters.
pnpm add motion @number-flow/react

# 3. shadcn primitives (pulls cmdk, sonner, react-resizable-panels, next-themes, radix-ui, cn).
pnpm dlx shadcn@latest add command sonner sidebar resizable dialog dropdown-menu context-menu popover tooltip tabs toggle-group scroll-area progress badge button separator kbd skeleton sheet

# 4. Starting tokens (then run the sed fix and overwrite with the Linear values in the table above).
pnpm dlx shadcn@latest add DaniAkash/stylecn/linear
sed -i 's/----/--/g' src/index.css

# 5. Optional frame/glow pieces, each a plain file in src/components/ui (tested to install and typecheck).
pnpm dlx shadcn@latest add https://magicui.design/r/border-beam.json https://magicui.design/r/grid-pattern.json
pnpm dlx shadcn@latest add https://www.kibo-ui.com/r/status.json
```

| Item | Why |
|---|---|
| `inter-ui` | Only npm source of Inter with `cv01`/`ss03`/`zero`; 100 KB latin variable subset; same file version Linear ships. |
| `@fontsource-variable/jetbrains-mono` | Branding choice; 40 KB latin. Berkeley Mono is paid; JetBrains Mono is the nearest free neutral mono (Geist Mono `@fontsource-variable/geist-mono` 5.3.0 is the other option, equally OFL). Neither has Berkeley's `cv01`/`ss02`, so set no mono feature settings. |
| `motion` 14.14 | Layout and shared-element animation (roadmap node expanding, tab indicator). Use `import { m, LazyMotion, domAnimation } from "motion/react"` to keep it near 20 KB. Also required by Magic UI's `border-beam`. |
| `@number-flow/react` 0.6.2 | Animated counters ("3/5 ready", lecture in N h); 25 KB unpacked, React 18/19. |
| shadcn `command` (cmdk 1.1.1) | The Linear command menu (`Cmd+K`). Last cmdk release was 2025-08; peer `^18 \|\| ^19`, works. |
| shadcn `sonner` (2.0.8) | Toasts. Its generated file calls `useTheme` from `next-themes`; keep `next-themes` as the theme provider (`attribute="class"`, `defaultTheme="dark"`) rather than rewriting. |
| shadcn `sidebar`, `resizable`, `sheet` | App shell, lecture view roadmap/session split, side panels. `resizable` is `react-resizable-panels` 4.27 (pushed today). |
| shadcn `dropdown-menu`, `context-menu`, `popover`, `tooltip`, `dialog`, `tabs`, `toggle-group`, `scroll-area`, `progress`, `kbd` | The primitive set from the brief plus `kbd` for shortcut hints. All come from Radix. |
| `DaniAkash/stylecn/linear` | Gives the `:root`/`.dark` variable block, radii 3/4/6/8 px and sidebar tokens in one command; fix the four-dash bug. |
| Magic UI `border-beam` | Animated hairline on the focal card (the "product frame" glow). |
| Magic UI `grid-pattern` | Faint construction-line grid behind the hero; fits the branding's construction lines. |
| Kibo `status` | Small pill with a dot, for the node states. Optional; a 10-line own component does the same. |

Hand-write, do not install: the hero top glow (`radial-gradient(ellipse at 50% 0%, color-mix(in oklch, var(--primary) 30%, transparent), transparent 70%)`), the product frame (1 px `border-border`, 8 px radius, inner top highlight `inset 0 1px 0 #ffffff14`), `backdrop-filter: blur(20px)` bars, and the status icons below.

### Status icons (item 5)
Lucide stays. Linear's own icons are proprietary, and no free set is closer: Phosphor (`@phosphor-icons/react` 2.1.10, MIT, 33 MB unpacked, last release 2025-05) and Tabler (`@tabler/icons-react` 3.53.0) are heavier and no more Linear-like. Central Icons has no public npm package I could resolve (`@central-icons/react` 404; the paid scoped packages are not free). The node-state circles (upcoming dashed ring, introduced half-filled, struggling coral, consolidated check) are four tiny SVGs: a 14 px viewBox, `stroke-width 1.5`, `stroke-dasharray` for the dashed ring, a `path` pie for the half fill. Reference for the pattern: `tuan3w/linearapp_clone` `src/components/StatusIcon.tsx` (img-based, 14 px = `w-3.5 h-3.5`) and Plane's `packages/blocks/src/icons/state/*-group-icon.tsx` (AGPL, same licence as our repo).

## (b) What to avoid

| Item | Why |
|---|---|
| `@fontsource-variable/inter` | Strips `cv01`, `ss03`, `zero`, `case`; Linear's look needs them. Measured. |
| A "Linear" tweakcn preset | None exists: `tweakcn.com/r/registry.json` lists 36 presets (no linear; `themes/linear.json` returns 500). The 21st.dev "Linear shadcn/ui theme" page renders its tokens only client-side; I could not read or install it. Skip. |
| coss ui (`@coss`, formerly originui, 608 items) | Built on Base UI (`@base-ui/react` 1.9, 10 MB), not Radix. Mixing two primitive libraries with shadcn's Radix files means two focus/portal systems and doubled bundle. Its design is not Linear-specific. |
| Aceternity UI `spotlight`, `glowing-effect` and others | Registry items ship no keyframes: `animate-spotlight` is undefined in Tailwind v4 unless you add `@theme { --animate-spotlight: ...; @keyframes ... }` yourself. Licence is not stated in the registry JSON and I found no repo. Hand-written radial gradient is faster and safer. |
| Kibo `kanban`/`list` | Pull `@dnd-kit/core` (last release 2024-12) and `tunnel-rat`; we have no drag-and-drop in scope. |
| `vaul` (drawer) | Last release 2024-12; mobile drawer, we are desktop-first. Use `sheet`. |
| `@radix-ui/colors` 3.0.0 | Fine (MIT) but its greys are not Linear's; we already have Linear's real hexes. Only worth it if you want 12-step scales for status hues. |
| `culori`, any LCH generator | Not needed; CSS `oklch(from ...)` and `color-mix(in oklch)` do the derivation natively. |
| `@phosphor-icons/react` | 33 MB unpacked, no benefit over lucide here. |
| Cloning a whole app (Plane, Huly, tegon) | Large monorepos; read, do not copy. Huly is EPL-2.0, which does not fit our AGPL-3.0 as a copy source. |
| Linear's `Berkeley Mono` and `Tiempos Headline` | Commercial fonts; do not hot-link `static.linear.app/fonts` (also not ours to redistribute). |

## (c) Everything checked

Versions from `npm view` on 2026-11-28. "OK" means installed and built in the scratch project, or verified from peer deps where marked.

| Item | Version | Licence | React 19 / Tailwind v4 | Last activity | Verdict |
|---|---|---|---|---|---|
| shadcn CLI | 4.23.1 | MIT | OK, tested (Vite, TS7, Tailwind 4.3.5) | 2026-11-25 | Use |
| `inter-ui` | 4.1.1 | OFL-1.1 | n/a (font) | rsms/inter | Use (latin variable 100 KB) |
| `@fontsource-variable/inter` | 5.3.0 | OFL-1.1 | n/a | 2026-07 | Avoid (features stripped) |
| `@fontsource-variable/jetbrains-mono` | 5.3.0 | OFL-1.1 | n/a | 2026-07 | Use (latin 40 KB) |
| `@fontsource-variable/geist-mono` | 5.3.0 | OFL-1.1 | n/a | 2026-07 | Alternative |
| Inter Display | no separate package other than `inter-ui` `display/` (static) | OFL-1.1 | n/a | | Not used by Linear (its CSS only declares Inter Variable and Berkeley Mono); the `opsz` axis already gives display shapes via `"opsz" auto` |
| `DaniAkash/stylecn/linear` | 1 commit stream, last 2026-08-14, 6 stars | none declared (repo has no licence) | Installs; CSS bug (`----`) | 2026-09 | Use with sed fix; tokens only, tiny risk |
| tweakcn (`tweakcn.com/r/themes/<name>.json`) | registry, app 10.6k stars | Apache-2.0 | `vercel`, `claude`, `supabase` URLs return 200; no `linear` | 2026-09 | Editor useful for tweaking, no Linear preset |
| 21st.dev Linear theme | n/a | n/a | not readable | | Skip |
| cmdk | 1.1.1 | MIT | peer `^18 \|\| ^19`, OK tested | 2025-08 | Use via shadcn `command` |
| sonner | 2.0.8 | MIT | peer `^18 \|\| ^19`, OK tested | 2026-08 | Use via shadcn |
| vaul | 1.1.2 | MIT | peer includes 19 | 2024-12 | Avoid |
| react-resizable-panels | 4.27.0 | MIT | peer `^18 \|\| ^19`, OK tested | 2026-11-28 | Use via shadcn |
| motion (framer-motion) | 14.14.0 | MIT | peer `^18 \|\| ^19`, OK tested | 2026-11-26 | Use |
| `@number-flow/react` | 0.6.2 | MIT | peer `^18 \|\| ^19`, OK tested | 2026-09 | Use |
| `radix-ui` umbrella | 1.8.1 | MIT | peer includes 19, OK tested | 2026-10-14 | Comes with shadcn |
| `@radix-ui/react-dropdown-menu` 2.2.1, `context-menu` 2.4.1, `popover` 1.3.1, `tooltip` 1.4.1, `dialog` 1.3.1, `tabs` 1.2.1, `toggle-group` 1.2.1, `scroll-area` 1.4.0, `progress` 1.2.1 | as listed | MIT | peers include 19 | 2026-10-14 | Included in `radix-ui` |
| `cn` (shadcn) | 0.5.2 | MIT | n/a | | Comes with shadcn |
| next-themes | 0.4.6 | MIT | peer includes 19 | 2026-02 | Use (comes with `sonner`) |
| `@radix-ui/colors` | 3.0.0 | MIT | n/a (CSS) | 2025-12 | Optional |
| culori | 4.0.2 | MIT | n/a | 2026-04 | Not needed |
| Magic UI (`magicui.design/r/<name>`) | 258 registry items, 23.6k stars | MIT | `border-beam`, `grid-pattern` install and typecheck, need `motion` | 2026-11-27 | Use 2 pieces |
| Kibo UI (`kibo-ui.com/r/<name>.json`) | 41 items, 4k stars | MIT | `status` installs, no extra deps | 2026-05 | Optional |
| Aceternity UI (`ui.aceternity.com/registry/<name>.json`) | 322 items | not stated | registry fetch OK, not installed; no keyframes shipped | | Avoid |
| coss ui (`coss.com/ui/r/<name>.json`) | 608 items, 11.2k stars (`cosscom/ui`) | MIT | Base UI based | 2026-11-26 | Avoid (mixes primitive libs) |
| motion-primitives | 7k stars | MIT | not tested | 2026-09 | Not needed |
| lucide-react | 1.83.0 | ISC | peer includes 19 | 2026-11-28 | Keep |
| `@phosphor-icons/react` | 2.1.10 | MIT | peer `>=16.8` | 2025-05 | Avoid (33 MB) |
| `@tabler/icons-react` | 3.53.0 | MIT | not tested | | No gain |
| `@central-icons/react` | 404 on npm | n/a | n/a | | Not available |
| React `ViewTransition` | react 19.3.1 | MIT | exported (checked) | | Use for route transitions |
| react-router | 8.5.3 | MIT | `Link viewTransition` prop present | | Use |
| tuan3w/linearapp_clone | 313 stars | MIT | React 17, CRA, Tailwind 2: read only | 2024-08 | Read for sizes: row `h-7`, icons `w-3.5` |
| thenameiswiiwin/linear-clone | 61 stars | none | Next 13, 2023 | 2023-02 | Skip |
| sonnysangha/linear-clone-clerk-nextjs-16 | 17 stars | none | Next 16 + Convex + Clerk | 2026-06 | Skip (no licence) |
| makeplane/plane | 63.3k stars | AGPL-3.0 | large monorepo, `packages/blocks/src/icons/state/` | 2026-11-27 | Read; AGPL matches our repo |
| hcengineering/platform (Huly) | 28.2k stars | EPL-2.0 | | 2026-11 | Do not copy |
| RedPlanetHQ/tegon | 1.9k stars | AGPL-3.0 | | 2025-03 | Skip |
| catppuccin/linear | 16 stars | MIT | Linear custom-theme strings, not CSS | 2025-05 | Skip |
| `@linear/sdk` | 104.0.0 | MIT | GraphQL client, unrelated to the look | | Irrelevant |

Not verified: 21st.dev token values; Aceternity licence; Plane's status-icon SVG details (path found, contents not read); `motion-primitives` install.

## (d) Risks

- **Licence.** Everything recommended is MIT/OFL/ISC. `stylecn` declares no licence (colour values and radii only; Linear's palette is visible in any browser). Linear's name, logo and Berkeley Mono are not ours: use "Linear-inspired", never ship their font files or hot-link them. Copying code from Plane or tegon is allowed only because our repo is AGPL-3.0 (`docs/decisions.md`).
- **React 19 peer deps.** No peer conflict found: cmdk, sonner, vaul, react-resizable-panels, motion, number-flow, next-themes and all Radix packages list 19 in `peerDependencies`. `@react-three/fiber` 9.8.2 needs `react >=19 <19.4` (only relevant if the visual owner adds it; React is 19.3.1 today).
- **Tailwind v4.** (1) stylecn's `----` variables (fix above). (2) shadcn writes the token block into `src/index.css` with `@theme inline`; if the design owner already has an `@theme` block, merge by hand, because a second `@import "tailwindcss"` or duplicate `@custom-variant dark` breaks the build. (3) `tw-animate-css` is already installed, which shadcn's animations need. (4) Aceternity-style `tailwind.config` keyframes do not exist in v4.
- **TypeScript 7.** `baseUrl` was removed (error TS5102 in the scratch project). shadcn's docs and `components.json` aliases use `@/*`; configure `"paths": {"@/*": ["./src/*"]}` without `baseUrl`, plus the matching `resolve.alias` in `vite.config.ts` (tested with the alias; the typecheck itself I only ran with `baseUrl`, so the `paths`-only form is unverified).
- **Bundle.** The scratch app with Button, Toaster, CommandDialog, motion (full), NumberFlow and Link: JS 528 KB (172 KB gzip), CSS 67 KB. Fonts: Inter latin 100 KB + JetBrains Mono latin 40 KB (the other subsets load only on demand). `LazyMotion` brings motion down. Not an issue for a demo.
- **Browser support.** Relative colour syntax and `color-mix` are not lowered; fine for the Chrome demo, broken on old Safari/Firefox.
- **`shadcn add` overwrites.** Run without `--overwrite`, review `git diff` after each add (it may add `src/components/kibo-ui/` and a `src/hooks/`), and keep the design owner's files (`ui/button.tsx`, `ui/badge.tsx`) unless the new version is wanted. The component set is shadcn's own, so restyling happens through tokens, not edits.
- **Dependency drift.** `shadcn add` adds `cn`, `radix-ui`, `next-themes`, `cmdk`, `sonner`, `react-resizable-panels` to `package.json` and `pnpm-lock.yaml`, which the repo's CLAUDE.md lists under "ask the collaborator first" (new dependency). The design owner must get that agreed before the PR.
- **Linear's tokens are from the marketing site.** The in-app shell (sidebar width, row height) is not public; the only measured sizes are from `tuan3w/linearapp_clone` (a 2021 clone: row `h-7` = 28 px) and from the 4 px unit in the brief. Compare against `linear.png` instead of trusting numbers.
