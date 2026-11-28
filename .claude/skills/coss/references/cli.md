# coss CLI Reference (Focused)

Use this guide when installing, previewing, or discovering coss components via the shadcn CLI.

## CLI Safety Rules

- Always use the project's package runner:
  - `npx shadcn@4.23.0 ...`
  - `pnpm dlx shadcn@4.23.0 ...`
  - `bunx --bun shadcn@4.23.0 ...`
- Do not invent flags. Use only documented CLI flags.

## Core Commands for coss Usage

### Bootstrap paths (upstream; not for this repository)

> **Vitruvian: do not run these.** `@coss/style` and `@coss/ui` rewrite the theme and add all primitives at once,
> undoing the Linear tokens (`SKILL.md`, rule 2). Here, add one primitive at a time:
> `pnpm dlx shadcn@4.23.0 add @coss/<name>`, then check that `git diff src/index.css` only adds variables.
> The commands below are kept as the upstream reference.

```bash
# New projects (recommended — includes Inter + Geist Mono fonts + full theme)
npx shadcn@4.23.0 init @coss/style

# Existing projects - all primitives
npx shadcn@4.23.0 add @coss/ui

# Existing projects - full theme setup
npx shadcn@4.23.0 add @coss/style

# Existing projects - primitives + color tokens
npx shadcn@4.23.0 add @coss/ui @coss/colors-neutral
```

`@coss/style` automatically installs `@coss/fonts` (Inter for `--font-sans` and `--font-heading`, Geist Mono for `--font-mono`), which configures all three font variables in `layout.tsx`. No manual font wiring needed.

### `add` (primary)

```bash
pnpm dlx shadcn@4.23.0 add @coss/<component>
```

Examples:

```bash
npx shadcn@4.23.0 add @coss/dialog
npx shadcn@4.23.0 add @coss/select
npx shadcn@4.23.0 add @coss/toast
```

### `add` preview mode (recommended)

```bash
npx shadcn@4.23.0 add @coss/dialog --dry-run
npx shadcn@4.23.0 add @coss/dialog --diff
npx shadcn@4.23.0 add @coss/dialog --view
```

Use preview mode when:

- user asks what will change
- component might already exist locally
- you need to inspect output before writing files

### Optional discovery helpers (use when available)

```bash
npx shadcn@4.23.0 search @coss -q "dialog"
npx shadcn@4.23.0 view @coss/dialog
npx shadcn@4.23.0 docs dialog
npx shadcn@4.23.0 info --json
```

If these are unsupported in the environment, use fallback sources below.

## Discovery Fallback Matrix

### Inside the coss repo (preferred)

- `apps/ui/registry/registry-particles.ts`
  - `https://github.com/cosscom/ui/blob/main/apps/ui/registry/registry-particles.ts`
- `apps/ui/registry.json`
  - `https://github.com/cosscom/ui/blob/main/apps/ui/registry.json`
- `apps/ui/content/docs/components/*.mdx`
  - `https://github.com/cosscom/ui/tree/main/apps/ui/content/docs/components`

### Outside the coss repo

- coss particles catalog: `https://coss.com/ui/particles`
- coss docs catalog: `https://coss.com/ui/`

## Manual Install Path

When users explicitly request manual setup:

1. Read the target component docs.
2. Install exactly the listed dependencies.
3. Copy all required files (including transitive local imports).
4. Adjust imports for target app aliases.
5. Validate the snippet against docs/particles patterns.

Important:

- CLI setup usually wires required theme tokens automatically.
- Manual setup must include required additional tokens (`destructive-foreground`, `info`, `success`, `warning` families) from coss styling docs when relevant.

## Quick Output Checklist

Before returning CLI guidance:

1. runner and command are valid for the user's package manager
2. flags are documented and intentional
3. fallback source is provided if CLI discovery commands are unavailable
4. resulting usage guidance matches coss docs and particles patterns
