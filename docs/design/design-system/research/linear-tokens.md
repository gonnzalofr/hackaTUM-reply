# Linear design tokens, measured (2026-11-28)

How this was measured: curl with a desktop User-Agent on `linear.app/`, `/features`, `/method`, `/changelog`, `/docs`, `/brand`, `/pricing`, `/customers`, `/login` and the blog post `/now/how-we-redesigned-the-linear-ui`; all 84 linked CSS bundles from `https://static.linear.app/web/_next/static/css/*.css` plus the web-app bundle `https://static.linear.app/client/assets/style-m0MVvCX9.css`; Playwright (1440x900) for computed styles and for the app's runtime variables on `/login`. Token names are Linear's own. Values are exact copies of the declarations unless the "Basis" says otherwise.

Source key used in the tables:
- **MKT** = marketing CSS, `GSpt6GhE.css` (`:root`, `[data-theme=dark|light|glass]`). Every marketing page loads it.
- **APP** = web app on `/login`, read at runtime (computed `--*` on `<html>`) or in `style-m0MVvCX9.css`.
- **COMP** = computed style read with Playwright on `https://linear.app/`.

Findings that change what you might assume:
1. Linear's marketing site and its app use two different dark palettes. MKT dark page background is `#08090a`; APP dark base is `#121213` with a darker sidebar `#09090a`. APP light is `#f9f9fa` base and `#efeff0` sidebar; MKT light page is `#fff`.
2. Acid yellow `#e4f222` is not a Linear token. It appears only as inline `style="background:#e4f222"` on the Ramp customer card (the customer's brand colour). Lavender is not a token either; the nearest values are the indigo ramp in the app (`#adbaff`, `#fcfaff`) and a few illustration colours (`#8fa4ff`, `#f79ce0`, `#ffc47c`, `#89d196`, `#55cdff`), which are artwork, not tokens.
3. Display titles are weight **510**, not the 590 their `--title-N` shorthand declares (computed on `h1`, `h2`). 510 is `--font-weight-medium`. Inter Variable supports any weight, so 510 renders as such.
4. There is no spacing scale variable anywhere (`--spacing*` does not exist). Spacing is hard-coded px; the observed values are in section 5.
5. APP weights differ from MKT: 450 / 500 / 600 / 700 instead of 400 / 510 / 590 / 680.
6. The APP generates its themes at runtime from three inputs (below); the CSS only holds hashed `--sx-*` variables. APP colour ramps in section 1c are therefore read from the runtime, not from named tokens.

## Theme method (Linear blog, "How we redesigned the Linear UI (part II)")

Source: `https://linear.app/now/how-we-redesigned-the-linear-ui`. Quoted facts: the theme system was rebuilt in the **LCH** colour space instead of HSL (perceptually uniform: equal L reads as equal lightness across hues). Instead of 98 specific variables per theme, a theme is defined by **three variables: base colour, accent colour and contrast**; the surface, text, icon and control aliases are computed from them. The contrast variable also yields high-contrast accessibility themes. Text and neutral icons were made darker in light mode and lighter in dark mode. The post says they started using "Inter Display" for headings with Inter for the rest; the current CSS declares only `"Inter Variable"` with `"opsz" auto` (`--font-variations`), so the optical size does the display cut. Their exact LCH formulas are not published; the table values below are the outputs.

Hint for us: define base `#08090a` (dark) / `#fff` (light), accent `#5e6ad2`, and derive levels with `color-mix(in lch, ...)` if we want a contrast knob. Not needed for the hackathon; the measured outputs are enough.

## 1. Colours

### 1a. MKT: surfaces, borders, text, brand (the named token set)

| Token | Dark | Light | Used for | Source |
|---|---|---|---|---|
| `--color-bg-primary` | `#08090a` | `#fff` | page background, tooltip/popover bg | MKT `[data-theme]` |
| `--color-bg-secondary` | `#1c1c1f` | `#f9f8f9` | raised surface | MKT |
| `--color-bg-tertiary` | `#232326` | `#f4f2f4` | hover surface, border-button hover | MKT |
| `--color-bg-quaternary` | `#28282c` | `#eeedef` | pressed surface (tertiary button active) | MKT |
| `--color-bg-quinary` | `#282828` | `#e9e8ea` | ghost button active | MKT |
| `--color-bg-translucent` | `#ffffff0d` | `#00000005` | glass fill, secondary button, feature grid | MKT |
| `--color-bg-panel` | `#0f1011` | not set | in-product panel, avatar | MKT (dark only; glass theme: `#161718`) |
| `--color-bg-marketing` | `#010102` | not set | deepest marketing bg | MKT |
| `--color-bg-level-0` | `#08090a` | `#fff` | level aliases | MKT |
| `--color-bg-level-1` | `#0f1011` | `#f8f8f8` | cards, panels (`.MwJdiW_panel`) | MKT |
| `--color-bg-level-2` | `#141516` | `#f4f4f4` |  | MKT |
| `--color-bg-level-3` | `#191a1b` | `#f0f0f0` | secondary button active (light) | MKT |
| `--color-bg-tint` | `#141516` | `#f4f4f5` |  | MKT |
| `--color-border-primary` | `#23252a` | `#e9e8ea` | default hairline, panel inset ring | MKT |
| `--color-border-secondary` | `#34343a` | `#e4e2e4` | stronger border | MKT |
| `--color-border-tertiary` | `#3e3e44` | `#dcdbdd` | strongest border | MKT |
| `--color-border-translucent` | `#ffffff0d` | `#0000000d` | hairline over imagery | MKT |
| `--color-border-translucent-strong` | `#ffffff14` | `#00000014` | avatar ring, shine border | MKT |
| `--color-line-primary` | `#37393a` | `#d4d4d6` | line aliases | MKT |
| `--color-line-secondary` | `#202122` | `#eaeaeb` |  | MKT |
| `--color-line-tertiary` | `#18191a` | `#f0f0f0` |  | MKT |
| `--color-line-quaternary` | `#141515` | `#f4f4f4` |  | MKT |
| `--color-line-tint` | `#141516` | `#f4f4f5` |  | MKT |
| `--color-text-primary` (= `--color-fg-primary`) | `#f7f8f8` | `#282a30` (fg: `#282a2f`) | headings, body | MKT |
| `--color-text-secondary` | `#d0d6e0` | `#3c4149` | nav items in app mock, h3 | MKT |
| `--color-text-tertiary` | `#8a8f98` | `#6f6e77` | body copy on marketing, nav links | MKT; COMP `p` = `rgb(138,143,152)` |
| `--color-text-quaternary` | `#62666d` | `#86848d` | placeholders, "Thinking…", collapsed group labels | MKT; COMP |
| `--color-brand-bg` | `#5e6ad2` | `#7070ff` | primary button, brand fill | MKT |
| `--color-brand-text` | `#fff` | `#fff` | text on brand | MKT |
| `--color-accent` | `#7170ff` | `#7170ff` | accent | MKT |
| `--color-accent-hover` | `#828fff` | `#8989f0` |  | MKT |
| `--color-accent-tint` | `#18182f` | `#f1f1ff` | accent-tinted surface | MKT |
| `--color-link-primary` | `#828fff` | `#7070ff` | links | MKT |
| `--color-link-hover` | `#fff` | `var(--color-text-primary)` | link hover | MKT |
| `--color-button-invert-bg` | `#e5e5e6` | `#282a30` | the white "Sign up" pill (COMP `rgb(229,229,230)`, text `#08090a`) | MKT |
| `--color-button-invert-bg-hover` | `#fff` | `#1f2024` |  | MKT |
| `--color-selection-bg` | `color-mix(in lch, var(--color-brand-bg), black 10%)` | `color-mix(in lch, var(--color-brand-bg), transparent 64%)` | `::selection` bg | MKT |
| `--color-selection-text` | `var(--color-white)` | `currentColor` | `::selection` text | MKT |
| `--color-selection-dim` | `color-mix(in lch, var(--color-brand-bg), transparent 80%)` | same | inactive selection | MKT |
| `--color-overlay-primary` | `#000000d9` | `#ffffffa6` | modal scrim | MKT |
| `--color-overlay-dim-rgb` | `255, 255, 255` | `0, 0, 0` | dim overlays | MKT |
| `--header-bg` | `#0b0b0bcc` (scrolled: `var(--color-bg-primary)`) | `var(--color-bg-primary)` (scrolled `#fffc`) | sticky header | MKT |
| `--header-border` | `#ffffff14` | `#00000014` |  | MKT |
| `--icon-grayscale-image-filter` | `grayscale(100%) brightness(400%)` | `grayscale(100%) brightness(0%)` | logos on dark/light | MKT |

Third marketing theme `[data-theme=glass]` (dark, translucent): `bg-primary #000212`, `bg-secondary #ffffff08`, `bg-tertiary #ffffff12`, `bg-quaternary #ffffff26`, `bg-quinary #fff3`, `border-primary #ffffff14`, `border-secondary #ffffff1f`, `border-tertiary #ffffff26`, `text-secondary #b4bcd0`, `text-tertiary #b4bcd099`, `text-quaternary #b4bcd066`, `selection-bg color-mix(in lch, brand-bg, transparent 30%)`. Optional; we do not need it.

### 1b. MKT: status and semantic colours (`:root`, theme independent)

| Token | Value | Notes |
|---|---|---|
| `--color-blue` | `#4ea7fc` | `#5eb0ff` under one media query; `color(display-p3 .431 .6816 .9988)` on P3 screens |
| `--color-red` | `#eb5757` | |
| `--color-green` | `#27a644` | |
| `--color-orange` | `#fc7840` | |
| `--color-yellow` | `#f0bf00` | |
| `--color-indigo` | `#5e6ad2` | brand; focus ring colour on marketing |
| `--color-teal` | `#00b8cc` | |
| `--color-white` / `--color-black` | `#fff` / `#000` | |
| `--color-linear-plan` | `#68cc58` | product-area colours (marketing diagrams) |
| `--color-linear-build` | `#d4b144` | |
| `--color-linear-security` | `#7a7fad` | |

Hero product mock (`.WS84WW_wrapper`, local): `--blue #56cdff`, `--orange #ff7236`, `--red #f34f52`, `--label-base #e2e4e7`, `--label-muted var(--color-text-quaternary)`, `--label-faint #585a5c`, `--bg-base #0f1011`, `--bg-shade #191d20`, `--hero-line #2e2e32`, `--border-solid #2a2e33`, `--border-thin #24282c`, `--border-faint-thin #191d21`, `--border-frame #151616`. In-product status icon yellow `#f2c94c` (inline SVG fill).

### 1c. APP: shell colours and runtime ramps (the real app)

| Token | Dark | Light | Used for | Source |
|---|---|---|---|---|
| `--bg-sidebar-color` (`--bg-sidebar-dark/-light`) | `#09090a` | `#efeff0` | sidebar | APP `/login` runtime |
| `--bg-base-color` (`--bg-base-color-dark/-light`) | `#121213` | `#f9f9fa` | main content base | APP |
| `--bg-border-color` (`--bg-border-color-dark/-light`) | `#212224` | `#e2e2e2` | shell borders | APP |
| `--focus-ring-color` | `#5e69d1` | `#5e69d1` (earlier read `#6d78d5`) | focus, 1px solid | APP |
| login primary button bg / text | `rgb(94,105,209)` = `#5e69d1` / `rgb(254,254,255)` | not read | primary CTA | COMP on `/login` |
| login secondary button bg / text | `rgb(27,27,28)` = `#1b1b1c` / `rgb(226,227,229)` = `#e2e3e5` | not read | secondary CTA | COMP |
| login h1 colour | `#e2e3e5` | not read | | COMP |

Dark ramps read from the app runtime (hashed `--sx-*` variables, grouped by hue and sorted by lightness by me; the group assignment is inference, the hex values are exact). Light-scheme runtime could not be read: `/login` redirected to the marketing site when I switched scheme.

| Group | Values (dark app) |
|---|---|
| Neutral surfaces, dark to light | `#09090a`, `#111212`, `#151617`, `#171719`, `#191a1b`, `#1a1b1d`, `#1d1e20`, `#222223`, `#232325`, `#27282a`, `#303133` |
| Text and icons, bright to dim | `#ffffff`, `#e2e3e5`, `#d6d6d6`, `#bfc0c2`, `#ababad`, `#949597`, `#88898c`, `#727376`, `#565658` |
| White alpha overlays | `#ffffff0b`, `#ffffff10`, `#ffffff17`, `#ffffff1d`, `#ffffff28`, `#ffffff74`, `#ffffff8b`, `#ffffffbf`, `#ffffff8c`, `#ffffff40` |
| Indigo | `#5e6ad2`, `#5e69d1`, `#636fd7`, `#6974e1`, `#6b75df`, `#727ce6`, `#6f7ffe`, `#adbaff`, `#fcfaff`; tints `#18192c`, `#1b1e37`, `#1f223e`, `#2b2d4b`, `#303250` |
| Red | `#d9343f`, `#f34e52`, `#ff5b5d`, `#ff6363`, `#ff8583`, `#ffe7de`; tint `#321617` |
| Orange | `#cf4608`, `#ff7235`, `#ff7e40`, `#ff8647`, `#ff9958`, `#ffeac6`; tint `#351b14` |
| Yellow | `#967000`, `#f0bf00`, `#fecb00`, `#ffd200`, `#edbf0a`, `#fffaa6`; tint `#322810` |
| Green | `#008a2a`, `#26a544`, `#37b24f`, `#40b956`, `#3de261`, `#d5ffd6`; tint `#122315` |
| Cyan | `#00889c`, `#00b8cb`, `#00c4d8`, `#00ccdf`, `#00e8ff`, `#c9ffff`; tint `#0e272b` |
| Blue | `#007def`, `#55ccff`, `#67d9ff`, `#71e1ff`, `#00ceff`, `#dbffff`; tint `#162b45` |

## 2. Typography

| Token | Value | Source |
|---|---|---|
| `--font-regular` | `"Inter Variable", "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", "Oxygen", "Ubuntu", "Cantarell", "Open Sans", "Helvetica Neue", sans-serif` | MKT, APP |
| `--font-monospace` | `"Berkeley Mono", ui-monospace, "SF Mono", "Menlo", monospace` (Berkeley Mono is commercial: do not ship; substitute below) | MKT |
| `--font-monospace-settings` | `"cv01", "ss02"` | MKT |
| `--font-serif-display` | `"Tiempos Headline", ui-serif, Georgia, ...` (licensed: do not ship; used for editorial pull-quotes only) | MKT |
| `--font-settings` (on `html, body`) | `"cv01", "ss03"`; numeric contexts add `"zero"` (19 rules) or `"ss03", "lnum", "tnum"` | MKT; COMP `font-feature-settings` |
| `--font-variations` | `"opsz" auto` | MKT |
| Rendering | `-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; text-rendering: optimizelegibility` on `body`, body `line-height:1.5` | MKT |
| Font files | `https://static.linear.app/fonts/InterVariable.woff2?v=4.1` (weight 100 to 900); Inter is OFL, we load it from `@fontsource-variable/inter` instead of copying Linear's files | MKT `@font-face` |
| `--font-weight-light / normal / medium / semibold / bold` | MKT `300 / 400 / 510 / 590 / 680`; APP `300 / 450 / 500 / 600 / 700` | MKT, APP |

### 2a. Marketing text scale (`--text-*`, all `font-family: var(--font-regular)`)

| Step | Size | Line-height | Letter-spacing | Observed |
|---|---|---|---|---|
| `--text-tiny` | `.625rem` (10px) | 1.5 | `-.015em` | |
| `--text-micro` | `.75rem` (12px) | 1.4 | `0` | tooltip 12/17, group headings |
| `--text-mini` | `.8125rem` (13px) | 1.5 | `-.01em` | nav links COMP 13/19.5 w400; buttons 13px w510 |
| `--text-small` | `.875rem` (14px) | `calc(21 / 14)` = 1.5 | `-.013em` | feature copy COMP 14/21, ls -0.182px |
| `--text-regular` | `.9375rem` (15px) | 1.6 | `-.011em` | hero subcopy COMP 15/24, ls -0.165px |
| `--text-large` | `1.0625rem` (17px) | 1.6 | `0` | |

### 2b. Marketing title scale (`--title-N`, shorthand `semibold size/lh family`)

| Step | Size | Line-height | Letter-spacing | Observed (COMP) |
|---|---|---|---|---|
| `--title-1` | `1.0625rem` (17px) | 1.4 | `-.012em` | |
| `--title-2` | `1.25rem` (20px) | 1.33 | `-.012em` | card h3: 20/26.6, w590, ls -0.24px, colour `#d0d6e0` |
| `--title-3` | `1.5rem` (24px) | 1.33 | `-.012em` | |
| `--title-4` | `2rem` (32px) | 1.125 | `-.022em` | |
| `--title-5` | `2.5rem` (40px) | 1.1 | `-.022em` | |
| `--title-6` | `3rem` (48px) | 1 | `-.022em` | section h2: 48/48, w510, ls -1.056px |
| `--title-7` | `3.5rem` (56px) | 1.1 | `-.022em` | |
| `--title-8` | `4rem` (64px) | 1.06 | `-.022em` | hero h1: 64px, lh 64px, w510, ls -1.408px, `#f7f8f8` |
| `--title-9` | `4.5rem` (72px) | 1 | `-.022em` | |

Tracking on display text is `-.022em` from 32px up, `-.012em` for 17 to 24px. Mobile (`max-width:640px`): prose h1 uses `--title-4-size` with `letter-spacing:-.69px; line-height:36px`.

### 2c. Size aliases (`--font-size-*`), two contexts

| Alias | MKT `:root` | MKT hero frame / APP |
|---|---|---|
| `--font-size-micro` / `microPlus` | `.6875rem` (11px) | MKT frame `.75rem` (12px); APP `round(up, .6875rem, 2px)` = 12px |
| `--font-size-mini` / `miniPlus` | `.75rem` (12px) | MKT frame `.8125rem`; APP `.75rem` |
| `--font-size-small` / `smallPlus` | `.8125rem` (13px) | MKT frame `.875rem`; APP `.8125rem` |
| `--font-size-regular` / `regularPlus` | `.9375rem` (15px) | MKT frame `1rem`; APP `.9375rem` |
| `--font-size-large` / `largePlus` | `1.125rem` (18px) | same |
| `--font-size-title1 / 2 / 3` | `2.25rem` / `1.5rem` / `1.25rem` | same |

The in-app UI therefore runs on 12 / 13 / 15 / 18. Measured in-app text: nav item 13px w510 `#d0d6e0`; group label 12/14 w510 `#62666d`; login h1 18px w500; login buttons 13px w500.

## 3. Radii, borders, shadows, glow, blur

### 3a. Radii and borders (MKT `:root`)

| Token | Value | Used for |
|---|---|---|
| `--radius-4` | `4px` | `shape-square` buttons, timeline blocks, kbd 5px |
| `--radius-6` | `6px` | nav logo link, cards (`.RTm11a_card`), hero wrapper |
| `--radius-8` | `8px` | tooltips, popovers, cards (`.liZgrW_card`, padding 16), product `view` frame, in-app nav items |
| `--radius-12` | `12px` | `--app-radius` of the product frame, panels (`12px 12px 0 0`), editor block |
| `--radius-16` | `16px` | large cards (`.uDqFfq_card`) |
| `--radius-24` / `--radius-32` | `24px` / `32px` | |
| `--radius-rounded` | `9999px` | all marketing buttons and nav items, in-app search/new-issue buttons, login buttons |
| `--radius-circle` | `50%` | |
| `--border-hairline` | `1px` (`.5px` on high-DPI query) | inset ring widths |
| `--focus-ring-width / offset` | `2px / 2px` MKT; `1px` APP | |

### 3b. Shadows

| Token | Dark | Light | Source |
|---|---|---|---|
| `--shadow-tiny` | not set (`none`) | `0px 1px 1px 0px #00000017` | MKT |
| `--shadow-low` | `0px 2px 4px #0000001a` | `0px 1px 4px -1px #00000017` | MKT |
| `--shadow-medium` | `0px 4px 24px #0003` | `0px 3px 12px #00000017` | MKT |
| `--shadow-high` | `0px 7px 32px #00000059` | `0px 7px 24px #0000000f` | MKT; tooltip uses it |
| `--shadow-stack-low` | `0px 8px 2px 0px #0000, 0px 5px 2px 0px #00000003, 0px 3px 2px 0px #0000000a, 0px 1px 1px 0px #00000012, 0px 0px 1px 0px #00000014` | same plus leading `0px -1px 1px 0px #0000001c inset` | MKT; the "Sign up" pill |
| `--menu-bg` / `--menu-border` / `--menu-shadow` | `#08090ae6` / `#ffffff14` / `0 8px 32px #08090a` | `#ffffffe6` / `#00000014` / `0 8px 32px #08090a0d` | MKT dropdown, applied as `box-shadow: inset 0 0 0 1px var(--menu-border), var(--menu-shadow)` |
| APP card shadow | `0 3px 8px #0000001f, 0 2px 5px #0000001f, 0 1px 1px #0000001f` | not read | APP runtime |
| APP large overlay shadow | `0 4px 40px #00000019, 0 3px 20px #0000001f, 0 3px 12px #0000001f, 0 2px 8px #0000001f, 0 1px 1px #0000001f` | not read | APP runtime |
| APP primary-button shadow | `0px 0.5px 1px 1px #0000004c` (COMP: `rgba(0,0,0,.298) 0 .5px 1px 1px`) | not read | APP |
| APP inset hairline | `0 0 0 .5px #232325`, input shadow `0 1px 1px inset #00000011, 0 1px 3px inset #00000011, 0 2px 5px inset #00000019` | not read | APP runtime |

Hairline and highlight patterns on surfaces (MKT):
- Panel: `background: var(--color-bg-level-1); box-shadow: inset 0 0 0 1px var(--color-border-primary); border-radius: 12px 12px 0 0`.
- Pill / filter tab: `background:#ffffff05` (or `#ffffff08`); `box-shadow: inset 0 0 0 1px #ffffff0d` (filter tab: `inset 0 0 0 var(--border-hairline) var(--color-border-translucent)`); height 28px; 12px/14px w510.
- Secondary button: `background: var(--color-bg-translucent); backdrop-filter: blur(4px); box-shadow: inset 0 0 0 1px #ffffff08, inset 0 1px #ffffff0a, 0 0 0 1px #0009, 0 4px 4px #0000001a` (light: `background: var(--color-bg-primary); box-shadow: 0 0 0 1px #00000014, var(--shadow-low)`).
- Edge highlight (`.Fzcv4W_edgeHighlight`): border colour `#ffffff0f` masked by `radial-gradient(ellipse 17.18% 28.57% at 0 0, #000 0%, transparent 90%)`.
- Shine border: `1px solid var(--color-border-translucent-strong)` masked by `radial-gradient(ellipse 200px 200px at var(--mask-x) var(--mask-y), #000 0%, #0009 30%, #0003 50%, #0000 70%)`.
- Product frame `view`: `background #ffffff03` (COMP `rgba(255,255,255,.01)`); `border: 1px solid #ffffff0d`; `border-radius: 8px`; `box-shadow: 0 0 0 2px #0003`; frame wrapper `padding: 8px` inside `--app-radius: 12px`.
- Card hover glow, pointer-following: `radial-gradient(circle, rgba(255,255,255,var(--glow-opacity)) 0%, transparent 50%)` with `--glow-opacity:.04` (variants `#ffffff14 0% -> #0000 50%`, and `radial-gradient(50% 50%, #ffffff0a 0%, #fff0 90%)`), 400x400px, `mix-blend-mode: lighten`.

### 3c. Backdrop of the hero product frame and blur

- Hero backdrop (`.WS84WW_background`, COMP identical): `background: radial-gradient(52.53% 57.5% at 50% 100%, #08090a00 0%, #08090a80 100%), linear-gradient(180deg, #08090a 10%, var(--color-text-secondary) 100%)` (computed end colour `rgb(208,214,224)`), with a `:before` overlay `background:#0006` masked by `linear-gradient(to top, black 0%, black 60%, transparent 100%)`. Inset 12px each side, max-width `min(100vw, 1920px) - 24px`.
- Right-edge fade of the frame: `linear-gradient(90deg, #08090a00 0%, #08090acc 100%)`, 360px wide (`#08090a00 70% -> #08090acc 100%` variant).
- Diff panel glow: `box-shadow: inset 0 0 0 1px var(--color-border-primary), 0 0 32px 0 #08090acc`.
- I did not find a separate top bloom gradient in the CSS; if the hero has one it is in an image or canvas, not in these stylesheets.
- Backdrop blur: header `--header-blur: 20px` (COMP `blur(20px)`); secondary button `blur(4px)`; border button `blur(8px)`.

## 4. Motion

| Token / pattern | Value | Source |
|---|---|---|
| `--speed-highlightFadeIn` | `0s` | MKT, APP |
| `--speed-highlightFadeOut` | `.15s` | MKT, APP |
| `--speed-quickTransition` | `.1s` | MKT, APP |
| `--speed-regularTransition` | `.25s` | MKT, APP |
| `--speed-slowTransition` | `.35s` | APP only |
| Default easing | `--ease-out-quad: cubic-bezier(.25, .46, .45, .94)` | used in COMP transitions on header, nav, buttons |
| `--ease-in-quad` / `cubic` / `quart` / `quint` / `expo` / `circ` | `(.55,.085,.68,.53)` / `(.55,.055,.675,.19)` / `(.895,.03,.685,.22)` / `(.755,.05,.855,.06)` / `(.95,.05,.795,.035)` / `(.6,.04,.98,.335)` | MKT, APP |
| `--ease-out-cubic` / `quart` / `quint` / `expo` / `circ` | `(.215,.61,.355,1)` / `(.165,.84,.44,1)` / `(.23,1,.32,1)` / `(.19,1,.22,1)` / `(.075,.82,.165,1)` | MKT, APP |
| `--ease-in-out-quad` / `cubic` / `quart` / `quint` / `expo` / `circ` | `(.455,.03,.515,.955)` / `(.645,.045,.355,1)` / `(.77,0,.175,1)` / `(.86,0,.07,1)` / `(1,0,0,1)` / `(.785,.135,.15,.86)` | MKT, APP |
| Button transition | `.16s var(--ease-out-quad)` on `border, background-color, color, box-shadow, opacity, filter, transform` (APP login: `.15s`, no easing named) | MKT `.S36ykG_variant` |
| Button press | `filter: brightness(98%); transform: scale(.97)` on `:active` | MKT |
| Header | `border-color .1s, background .1s` with ease-out-quad | COMP |
| Nav link / pill | `color .1s, background .1s` ease-out-quad (hover colour change from `#8a8f98` to primary) | COMP |
| Card | `transition: var(--speed-regularTransition)` on `background, transform`; large card `filter .2s ease-out, transform .16s var(--ease-out-quad)` | MKT |
| Link hover on feature link | `filter .16s var(--ease-out-quad)` | COMP |
| Tooltip/dialog open | not measured (JS-driven) | |
| Reduced motion | smooth scroll only under `prefers-reduced-motion: no-preference` | MKT |

## 5. Layout, spacing, z-index

| Token | Value | Source |
|---|---|---|
| `--header-height` | `72px` (64px at the narrow breakpoint, 57 / 65 in sub-bundles); COMP header box 72.9px incl. border | MKT |
| `--header-blur` | `20px` | MKT |
| `--page-padding-inline` | `24px` | MKT |
| `--page-padding-block` | `64px` (`--page-padding-y: 48px` at tablet) | MKT |
| `--page-max-width` | `1024px` | MKT |
| `--prose-max-width` | `624px` | MKT |
| `--homepage-max-width` | `calc(1344px + var(--homepage-outer-padding) * 2)`; `--homepage-outer-padding: 46px` (28px, 16px, 10px at narrower widths); `--homepage-padding-inset: 32px` (8px at mobile) | MKT |
| `--grid-columns` / `--grid-gap` / `--page-inset` | `12` (8 tablet, 4 mobile) / `32px` / `32px` | MKT |
| `--sidebar-width` | `244px` APP; `232px` in the marketing product mock | APP, MKT |
| `--min-tap-size` | `44px` | MKT |
| Breakpoints (most used `@media`) | `max-width` 640, 768, 928, 1024, 1280, 1440; `min-width` 1281, 1536 | MKT counts |
| Scrollbar | size `6px`, active `10px`, gap `4px`; colours dark `#ffffff1a / #fff3 / #fff6`, light `#0000001a / #0003 / #0000004d` | MKT |
| `--layer-*` | `1, 2, 3`, `footer 50`, `scrollbar 75`, `header 100`, `overlay 500`, `popover 600`, `command-menu 650`, `dialog-overlay 699`, `dialog 700`, `toasts 800`, `tooltip 1100`, `context-menu 1200`, `skip-nav 5000`, `max 10000`, `debug 11000` | MKT |
| Spacing | no scale variable. Observed paddings and gaps (px): 2, 4, 6, 7, 8, 10, 12, 14, 16, 20, 24, 32, 46, 64. Controls: button heights mini 24 / small 32 / medium 40 / default 40 / large 44; paddings `0 10px` / `0 12px` / `0 14px` / `0 16px` / `0 20px`; icon 12 / 16 / 16 / 18 / 18; in-app nav item 28px high, `0 7px` padding, 8px radius, 13px w510; search and new-issue buttons 28x28 pill; kbd 16 / 18 / 20px | MKT `.S36ykG_size-*`, COMP |

Button fonts: mini `--text-micro-size`, small and medium `--text-mini-size` (13px), default `--text-regular-size` (15px), large 16px; weight `--font-weight-medium`; line-height equals the button height.

## Proposed Vitruvian token set

Stack: Tailwind v4 + shadcn. Convention used: `:root` holds the **light** values and `.dark` the dark ones (shadcn's convention); the app sets `class="dark"` on `<html>` by default so dark is the default theme. Surfaces follow the marketing set (the only named, public one). Where Linear's app differs, the app value is in a comment. Mono font: Berkeley Mono is licensed, so we use `"Geist Mono", "JetBrains Mono"` (both OFL; not Linear's, a substitute). Inter: `@fontsource-variable/inter` (OFL), same family Linear uses, with the same feature settings.

Inferred rather than measured (everything else is a Linear value copied through):
- shadcn mapping choices: `card`, `popover`, `secondary`, `muted`, `accent` are assigned to Linear's level ramp by role; Linear has no tokens with those names.
- `--input`, `--sidebar-border`, `--sidebar-accent`, `--sidebar-ring` values.
- `--chart-1..5` selection from the status colours.
- Light-theme `--primary` uses `#7070ff` (Linear's light `brand-bg`); the app's own light brand fill was not read.
- `--radius-lg` etc. scale chosen from the measured radius set; Linear has no single `--radius`.
- `--font-mono` substitute.
- Light `--destructive`/status colours reuse the dark-independent `:root` values; Linear does not vary them per theme in CSS.

```css
/* Vitruvian foundation, derived from linear.app (measured 2026-11-28). Sources: research/linear-tokens.md */

@theme inline {
  /* shadcn colour names */
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --color-chart-4: var(--chart-4);
  --color-chart-5: var(--chart-5);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);

  /* extra colour tokens (Linear names kept after the prefix) */
  --color-surface-0: var(--surface-0);
  --color-surface-1: var(--surface-1);
  --color-surface-2: var(--surface-2);
  --color-surface-3: var(--surface-3);
  --color-text-primary: var(--text-primary);
  --color-text-secondary: var(--text-secondary);
  --color-text-tertiary: var(--text-tertiary);
  --color-text-quaternary: var(--text-quaternary);
  --color-border-secondary: var(--border-secondary);
  --color-border-tertiary: var(--border-tertiary);
  --color-translucent: var(--translucent);
  --color-brand: var(--brand);
  --color-brand-tint: var(--brand-tint);
  --color-link: var(--link);
  --color-success: var(--success);
  --color-warning: var(--warning);
  --color-danger: var(--destructive);
  --color-orange: var(--orange);
  --color-info: var(--info);
  --color-purple: var(--purple);
  --color-teal: var(--teal);

  /* radii: Linear --radius-4/6/8/12/16/24/32/rounded */
  --radius-xs: 4px;
  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --radius-xl: 16px;
  --radius-2xl: 24px;
  --radius-3xl: 32px;
  --radius-pill: 9999px;

  /* fonts */
  --font-sans: "Inter Variable", "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Open Sans", "Helvetica Neue", sans-serif;
  --font-mono: "Geist Mono", "JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace;

  /* type scale: Linear --text-* (size / line-height, tracking set below) */
  --text-tiny: 0.625rem;   --text-tiny--line-height: 1.5;   --text-tiny--letter-spacing: -0.015em;
  --text-micro: 0.75rem;   --text-micro--line-height: 1.4;  --text-micro--letter-spacing: 0em;
  --text-mini: 0.8125rem;  --text-mini--line-height: 1.5;   --text-mini--letter-spacing: -0.01em;
  --text-small: 0.875rem;  --text-small--line-height: 1.5;  --text-small--letter-spacing: -0.013em;
  --text-regular: 0.9375rem; --text-regular--line-height: 1.6; --text-regular--letter-spacing: -0.011em;
  --text-large: 1.0625rem; --text-large--line-height: 1.6;  --text-large--letter-spacing: 0em;
  /* titles: Linear --title-1..9 */
  --text-title-1: 1.0625rem; --text-title-1--line-height: 1.4;   --text-title-1--letter-spacing: -0.012em;
  --text-title-2: 1.25rem;   --text-title-2--line-height: 1.33;  --text-title-2--letter-spacing: -0.012em;
  --text-title-3: 1.5rem;    --text-title-3--line-height: 1.33;  --text-title-3--letter-spacing: -0.012em;
  --text-title-4: 2rem;      --text-title-4--line-height: 1.125; --text-title-4--letter-spacing: -0.022em;
  --text-title-5: 2.5rem;    --text-title-5--line-height: 1.1;   --text-title-5--letter-spacing: -0.022em;
  --text-title-6: 3rem;      --text-title-6--line-height: 1;     --text-title-6--letter-spacing: -0.022em;
  --text-title-7: 3.5rem;    --text-title-7--line-height: 1.1;   --text-title-7--letter-spacing: -0.022em;
  --text-title-8: 4rem;      --text-title-8--line-height: 1.06;  --text-title-8--letter-spacing: -0.022em;
  --text-title-9: 4.5rem;    --text-title-9--line-height: 1;     --text-title-9--letter-spacing: -0.022em;

  /* weights (marketing set; Inter Variable renders 510/590/680 exactly) */
  --font-weight-light: 300;
  --font-weight-normal: 400;
  --font-weight-medium: 510;
  --font-weight-semibold: 590;
  --font-weight-bold: 680;

  /* shadows reference the per-theme vars below */
  --shadow-tiny: var(--shadow-tiny-v);
  --shadow-low: var(--shadow-low-v);
  --shadow-medium: var(--shadow-medium-v);
  --shadow-high: var(--shadow-high-v);

  /* motion */
  --ease-out-quad: cubic-bezier(.25, .46, .45, .94);
  --ease-out-cubic: cubic-bezier(.215, .61, .355, 1);
  --ease-out-quart: cubic-bezier(.165, .84, .44, 1);
  --ease-out-quint: cubic-bezier(.23, 1, .32, 1);
  --ease-out-expo: cubic-bezier(.19, 1, .22, 1);
  --ease-in-out-cubic: cubic-bezier(.645, .045, .355, 1);
  --ease-in-out-quart: cubic-bezier(.77, 0, .175, 1);
  --ease-in-out-expo: cubic-bezier(1, 0, 0, 1);

  /* layout */
  --breakpoint-sm: 40rem;   /* 640 */
  --breakpoint-md: 48rem;   /* 768 */
  --breakpoint-lg: 64rem;   /* 1024 */
  --breakpoint-xl: 80rem;   /* 1280 */
}

:root {
  /* LIGHT. Source: MKT [data-theme=light]; sidebar/base alternates from APP */
  --background: #ffffff;               /* bg-primary / bg-level-0 (APP base: #f9f9fa) */
  --foreground: #282a30;               /* text-primary */
  --card: #f8f8f8;                     /* bg-level-1 */
  --card-foreground: #282a30;
  --popover: #ffffff;                  /* tooltip/menu bg = bg-primary */
  --popover-foreground: #282a30;
  --primary: #7070ff;                  /* brand-bg (light) */
  --primary-foreground: #ffffff;       /* brand-text */
  --secondary: #f4f4f4;                /* bg-level-2 */
  --secondary-foreground: #3c4149;     /* text-secondary */
  --muted: #f0f0f0;                    /* bg-level-3 */
  --muted-foreground: #6f6e77;         /* text-tertiary */
  --accent: #f4f2f4;                   /* bg-tertiary: hover surface */
  --accent-foreground: #282a30;
  --destructive: #eb5757;              /* --color-red */
  --border: #e9e8ea;                   /* border-primary */
  --input: #e4e2e4;                    /* border-secondary (inferred) */
  --ring: #7070ff;                     /* focus ring = indigo family */
  --chart-1: #5e6ad2;                  /* indigo */
  --chart-2: #4ea7fc;                  /* blue */
  --chart-3: #27a644;                  /* green */
  --chart-4: #f0bf00;                  /* yellow */
  --chart-5: #fc7840;                  /* orange */
  --sidebar: #efeff0;                  /* APP --bg-sidebar-light */
  --sidebar-foreground: #3c4149;
  --sidebar-primary: #7070ff;
  --sidebar-primary-foreground: #ffffff;
  --sidebar-accent: #e4e2e4;           /* inferred: border-secondary as hover */
  --sidebar-accent-foreground: #282a30;
  --sidebar-border: #e2e2e2;           /* APP --bg-border-color-light */
  --sidebar-ring: #7070ff;

  /* extra: surfaces and text levels */
  --surface-0: #ffffff;   --surface-1: #f8f8f8;   --surface-2: #f4f4f4;   --surface-3: #f0f0f0;
  --text-primary: #282a30;  --text-secondary: #3c4149;  --text-tertiary: #6f6e77;  --text-quaternary: #86848d;
  --border-secondary: #e4e2e4;  --border-tertiary: #dcdbdd;
  --translucent: #00000005;
  --brand: #7070ff;  --brand-tint: #f1f1ff;  --link: #7070ff;
  --selection: color-mix(in lch, #7070ff, transparent 64%);

  /* extra: status (Linear :root, theme independent) */
  --success: #27a644;  --warning: #f0bf00;  --orange: #fc7840;  --info: #4ea7fc;  --purple: #5e6ad2;  --teal: #00b8cc;

  /* shadows (light) */
  --shadow-tiny-v: 0 1px 1px 0 #00000017;
  --shadow-low-v: 0 1px 4px -1px #00000017;
  --shadow-medium-v: 0 3px 12px #00000017;
  --shadow-high-v: 0 7px 24px #0000000f;
  --menu-bg: #ffffffe6;  --menu-border: #00000014;  --menu-shadow: 0 8px 32px #08090a0d;

  /* shape and motion */
  --radius: 0.5rem; /* 8px: Linear's most used control/card radius; shadcn base */
  --border-hairline: 1px;
  --focus-ring: 2px solid var(--ring);
  --focus-ring-offset: 2px;
  --speed-quick: 0.1s;
  --speed-fade-out: 0.15s;
  --speed-regular: 0.25s;
  --speed-slow: 0.35s;
  --speed-button: 0.16s;
  --header-height: 72px;
  --header-blur: 20px;
  --page-padding-inline: 24px;
  --page-max-width: 1024px;
  --prose-max-width: 624px;
  --app-sidebar-width: 244px;
  --scrollbar: #0000001a;  --scrollbar-hover: #0003;  --scrollbar-active: #0000004d;
  --overlay: #ffffffa6;
}

.dark {
  /* DARK (default). Source: MKT [data-theme=dark]; app shell alternates in comments */
  --background: #08090a;               /* bg-primary / bg-level-0 (APP base: #121213, sidebar #09090a) */
  --foreground: #f7f8f8;               /* text-primary */
  --card: #0f1011;                     /* bg-level-1 = bg-panel */
  --card-foreground: #f7f8f8;
  --popover: #141516;                  /* bg-level-2; Linear's tooltip uses bg-primary with a border (inferred: one step lighter so it separates) */
  --popover-foreground: #f7f8f8;
  --primary: #5e6ad2;                  /* brand-bg */
  --primary-foreground: #ffffff;
  --secondary: #141516;                /* bg-level-2 */
  --secondary-foreground: #d0d6e0;     /* text-secondary */
  --muted: #191a1b;                    /* bg-level-3 */
  --muted-foreground: #8a8f98;         /* text-tertiary */
  --accent: #232326;                   /* bg-tertiary: hover surface */
  --accent-foreground: #f7f8f8;
  --destructive: #eb5757;
  --border: #23252a;                   /* border-primary */
  --input: #34343a;                    /* border-secondary (inferred) */
  --ring: #5e6ad2;                     /* indigo; APP uses #5e69d1, 1px */
  --chart-1: #5e6ad2;
  --chart-2: #4ea7fc;
  --chart-3: #27a644;
  --chart-4: #f0bf00;
  --chart-5: #fc7840;
  --sidebar: #09090a;                  /* APP --bg-sidebar-dark */
  --sidebar-foreground: #d0d6e0;
  --sidebar-primary: #5e6ad2;
  --sidebar-primary-foreground: #ffffff;
  --sidebar-accent: #ffffff0d;         /* inferred: bg-translucent as hover */
  --sidebar-accent-foreground: #f7f8f8;
  --sidebar-border: #212224;           /* APP --bg-border-color-dark */
  --sidebar-ring: #5e6ad2;

  --surface-0: #08090a;   --surface-1: #0f1011;   --surface-2: #141516;   --surface-3: #191a1b;
  --text-primary: #f7f8f8;  --text-secondary: #d0d6e0;  --text-tertiary: #8a8f98;  --text-quaternary: #62666d;
  --border-secondary: #34343a;  --border-tertiary: #3e3e44;
  --translucent: #ffffff0d;
  --brand: #5e6ad2;  --brand-tint: #18182f;  --link: #828fff;
  --selection: color-mix(in lch, #5e6ad2, black 10%);

  --shadow-tiny-v: none;
  --shadow-low-v: 0 2px 4px #0000001a;
  --shadow-medium-v: 0 4px 24px #0003;
  --shadow-high-v: 0 7px 32px #00000059;
  --menu-bg: #08090ae6;  --menu-border: #ffffff14;  --menu-shadow: 0 8px 32px #08090a;

  --scrollbar: #ffffff1a;  --scrollbar-hover: #fff3;  --scrollbar-active: #fff6;
  --overlay: #000000d9;
}

@layer base {
  * { @apply border-border outline-ring/50; }
  html, body {
    background: var(--background);
    color: var(--foreground);
    font-family: var(--font-sans);
    font-feature-settings: "cv01", "ss03";   /* Linear: --font-settings */
    font-variation-settings: "opsz" auto;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizelegibility;
    line-height: 1.5;
  }
  ::selection { background: var(--selection); color: #fff; }  /* light: color: currentColor */
  :focus-visible { outline: var(--focus-ring); outline-offset: var(--focus-ring-offset); }
}

/* Patterns (Linear, measured). Use as utilities or component classes. */
.surface-ring    { box-shadow: inset 0 0 0 1px var(--border); }                      /* panels */
.pill            { border-radius: 9999px; box-shadow: inset 0 0 0 1px #ffffff0d; background: #ffffff05; height: 28px; }
.btn-secondary-dark {
  background: var(--translucent); backdrop-filter: blur(4px);
  box-shadow: inset 0 0 0 1px #ffffff08, inset 0 1px #ffffff0a, 0 0 0 1px #0009, 0 4px 4px #0000001a;
}
.btn-invert { background: #e5e5e6; color: #08090a; border: 1px solid #e5e5e6; border-radius: 9999px; height: 32px; padding: 0 12px; font: 510 13px/32px var(--font-sans);
  box-shadow: 0 8px 2px 0 #0000, 0 5px 2px 0 #00000003, 0 3px 2px 0 #0000000a, 0 1px 1px 0 #00000012, 0 0 1px 0 #00000014; transition: .16s var(--ease-out-quad); }
.btn-invert:active { transform: scale(.97); filter: brightness(98%); }
.hero-backdrop {
  background:
    radial-gradient(52.53% 57.5% at 50% 100%, #08090a00 0%, #08090a80 100%),
    linear-gradient(180deg, #08090a 10%, #d0d6e0 100%);
}
.card-glow {   /* pointer-following; position via JS */
  width: 400px; height: 400px; mix-blend-mode: lighten; pointer-events: none;
  background: radial-gradient(circle, rgba(255,255,255,.04) 0%, transparent 50%);
}
.glass-header { backdrop-filter: blur(20px); background: #0b0b0bcc; border-bottom: 1px solid #ffffff14; }
```

Usage notes:
- Body copy on Linear's marketing pages is `text-tertiary` (`#8a8f98`) with `text-primary` reserved for headings and emphasis; in-app nav labels are `text-secondary` (`#d0d6e0`) at 13px/510.
- Controls at 28 / 32 / 40 / 44px heights, pill radius on marketing, 6 to 8px radius in app panels.
- Weights: if the app wants Linear's in-app look rather than marketing, set `--font-weight-normal: 450; medium: 500; semibold: 600; bold: 700`.
- Tracking: `-.011em` to `-.013em` on 14 to 15px text, `-.022em` on display titles.
