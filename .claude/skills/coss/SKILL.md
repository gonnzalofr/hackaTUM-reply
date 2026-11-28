---
name: coss
description: Build or change any UI in Vitruvian with coss components (Base UI primitives with a shadcn-style CLI). Carries Vitruvian's constraints (the Linear theme in src/index.css, one primitive at a time, the pinned CLI, Vite setup) above the upstream coss skill. Use for every page, card, dialog, form, menu, toast or control, for picking a primitive or a particle, and before installing anything from a registry.
compatibility: Requires Tailwind CSS v4 and @base-ui/react. Designed for React projects using the coss component registry.
license: MIT
metadata:
  author: cosscom, with Vitruvian's constraints block on top
  upstream: https://github.com/cosscom/ui/tree/106c20b698cad8f7a3f549fd55747a641c8cfd40/apps/ui/skills/coss
---

# coss ui

## Vitruvian constraints: read before touching a component

Everything under "The upstream skill" is coss's own skill, copied from cosscom/ui at commit
106c20b6 (2026-11-26), with each `shadcn@latest` pinned to `shadcn@4.23.0`. `NOTICE.md` lists
every edit and carries the licence. Where the upstream text and a constraint disagree, the
constraint wins. The look itself (Linear's identity, tokens, type, motion) is the
`vitruvian-design` skill: read it before styling anything.

1. **The theme is one file.** Every colour, font, type size, weight and easing comes from
   `src/index.css`, which is the theme (there is no second copy). Components
   read coss's variable names (`bg-background`, `text-muted-foreground`, `bg-primary`,
   `border-border`, `text-success-foreground`); the theme fills them with Linear's values. Never
   recolour a component with `className` (`bg-blue-500`, `text-white`, `bg-[#5e6ad2]`): position
   it with `className`, pick its look with `variant` and `size`. A missing colour is a token change
   in the theme, made once. No machine check holds this yet.
2. **Never run `init @coss/style`, `add @coss/style`, `add @coss/ui` or `add @coss/colors-*`.** They
   install coss's fonts (Geist Mono, a Next.js `layout.tsx` setup that does not exist here) and
   rewrite the theme, undoing the Linear tokens; `@coss/ui` adds all 55 primitives at once. Add one
   primitive at a time: `pnpm dlx shadcn@4.23.0 add @coss/<name>`, then `git diff src/index.css`
   must be empty or only add variables. If the CLI touched existing values, restore them.
3. **The CLI runs at one version, `shadcn@4.23.0`.** `npx`/`pnpm dlx` run whatever npm serves under
   a tag, with this repository's permissions. 4.23.0 was published on 2026-10-27; 4.23.1 (2026-11-25)
   was too new to call reviewed. Raising it is its own change to every command in this directory.
4. **This is a Vite app, not Next.js.** The `@/` alias (`@/components/ui`, `@/lib/utils`) must exist
   in `tsconfig.json`, `tsconfig.app.json` and `vite.config.ts`, and `components.json` must exist
   (see `vitruvian-design`, "Setting it up"). Without `init`, the CLI does not create
   `src/lib/utils.ts`: run `pnpm dlx shadcn@4.23.0 add @coss/utils` once. Fonts load in
   `src/main.tsx` from `inter-ui` (InterVariable with the cv01/ss03 features) and `@fontsource-variable/jetbrains-mono`,
   never through `next/font`. Mapping `--font-sans`, `--font-heading` and `--font-mono` is done in
   the theme already.
5. **Primitives go in `src/components/ui/`, owned by the design-system item.** Mode cards and
   screens import them and never edit them. A primitive that needs a change is a request to the
   design-system owner (`docs/roles.md`), not a local fork.
6. **Particles are starting points.** `references/particles.md` indexes coss's 508 particles
   (finished compositions) with their JSON URLs. Read one, then build the screen from the installed
   primitives with Vitruvian's tokens and copy; do not install a particle whole into a screen. A
   particle's `registryDependencies` tell you which primitives to add first.
7. **One of each.** One primitive library (coss on Base UI: no Radix, no MUI, no second set), one
   icon set (`lucide-react`), one toast system (coss `toastManager`). `@radix-ui/react-slot` is a
   leftover of the shadcn plan: use Base UI's `render` prop instead of `asChild`.
8. **Check both themes.** Dark is the default (`<html class="dark">`). Every new surface is looked at
   in dark and light before the PR.

## The upstream skill

coss ui is a component library built on Base UI with a shadcn-like developer experience plus a large particle catalog.

### What this skill is for

Use this skill to:

- pick the right coss primitive(s) for a UI task
- write correct coss usage code (imports, composition, props)
- avoid common migration mistakes from shadcn/Radix assumptions
- reference particle examples to produce practical, production-like patterns

### Source of truth

- coss components docs: `apps/ui/content/docs/components/*.mdx`
  - `https://github.com/cosscom/ui/tree/main/apps/ui/content/docs/components`
- coss particle examples: `apps/ui/registry/default/particles/p-*.tsx`
  - `https://github.com/cosscom/ui/tree/main/apps/ui/registry/default/particles`
- coss particles catalog: `https://coss.com/ui/particles`
- docs map for agents: `https://coss.com/ui/llms.txt`

### Out of scope

- Maintaining coss monorepo internals/build pipelines.
- Editing registry internals unless explicitly requested.

### Principles for agent output

1. Use existing primitives and particles first before inventing custom markup.
2. Prefer composition over custom behavior reimplementation.
3. Follow coss naming and APIs from docs exactly.
4. Keep examples accessible and production-realistic.
5. Prefer concise code that mirrors coss docs/particles conventions.
6. Assume Tailwind CSS v4 conventions in coss examples and setup guidance.

### Critical usage rules

Always apply before returning coss code:

- Do not invent coss APIs. Verify against component docs first.
- For trigger-based primitives (Dialog, Menu, Select, Popover, Tooltip), follow each primitive's documented trigger/content hierarchy and composition API; do not mix patterns across components.
- Use Drawer for edge panels on desktop and mobile. Sheet has been replaced by Drawer; do not introduce Sheet usage.
- Preserve accessibility labels and error semantics.
- Consult primitive-specific guides for component invariants and edge cases.
- For manual install guidance, include all required dependencies and local component files referenced by imports.
- Prefer styled coss exports first; use `*Primitive` exports only when custom composition/styling requires it.

Rule references (read on demand when the task touches these areas):

- `./references/rules/styling.md` — Tailwind tokens, icon conventions, data-slot selectors
- `./references/rules/forms.md` — Field composition, validation, input patterns
- `./references/rules/composition.md` — Trigger/popup hierarchies, grouped controls
- `./references/rules/migration.md` — shadcn/Radix to coss/Base UI migration patterns
- `./references/portal-props.md` — optional `portalProps` on composed popups and toast providers (`keepMounted`, `container`, which surfaces support it)

### Component discovery

All 55 primitives have dedicated reference guides at `./references/primitives/<name>.md`. To find the right one for a task, consult the component registry index:

- `./references/component-registry.md`

### Usage workflow

1. Identify user intent (single primitive, composed flow, form flow, overlay flow, feedback flow).
2. Consult `references/component-registry.md` to identify candidate primitives.
3. Select primitives from coss docs first; avoid custom fallback unless needed.
4. Check at least one particle example for practical composition patterns. Particle files live at `apps/ui/registry/default/particles/p-<name>-<N>.tsx` (e.g. `p-dialog-1.tsx`).
5. Write minimal code using documented imports/props.
6. Self-check accessibility and composition invariants.

### Installation reference

See `./references/cli.md` for full install/discovery workflow.

Quick CLI pattern:

```bash
npx shadcn@4.23.0 add @coss/<component>
```

Quick manual pattern:

- install dependencies listed in the component docs page
- copy required component file(s)
- update imports to match the target app alias setup

### Primitive Guidance

Every primitive has a reference guide at `./references/primitives/<name>.md` with imports, minimal patterns, inline code examples, pitfalls, and particle references. Use the component registry to find the right file.

High-risk primitives (read these guides first -- they have the most composition gotchas):

- `./references/primitives/dialog.md` — modal overlays, form-in-dialog, responsive dialog/drawer
- `./references/primitives/menu.md` — dropdown actions, checkbox/radio items, submenus
- `./references/primitives/context-menu.md` — right-click/long-press menus at the pointer
- `./references/primitives/select.md` — items-first pattern, multiple, object values, groups
- `./references/primitives/form.md` — Field composition, validation, submission
- `./references/primitives/input-group.md` — input-first DOM convention, addon focus lookup, textarea layouts
- `./references/primitives/toast.md` — toastManager (not Sonner), anchored toasts, providers

### Output Checklist

Before returning code:

- imports and props match coss docs
- composition structure is valid for selected primitive(s)
- accessibility and explicit control types (`button`, `input`, etc.) are present
- migration-sensitive flows are verified (type/lint, keyboard/a11y behavior, and SSR-sensitive primitives like Select/Command)
