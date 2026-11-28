# Linear components and interaction patterns: inventory for Vitruvian

Written 2026-11-28. Scope: components, anatomy, behaviour. Colour and type tokens are another agent's job; colours appear here only where a component needs one.

## Evidence key

- **[M]** Measured: computed styles read from the live DOM of linear.app on 2026-11-28 (Playwright, 1440x900, dark theme). The homepage hero and the board frame are real HTML, not screenshots, so these are the product's own CSS values as marketed. The marketing frame is a close replica of the app, not the app itself; expect 1 to 2 px drift against the real client.
- **[S]** Stated in a Linear page (blog, changelog, docs). Quotes are paraphrased.
- **[OS]** Read from an open-source reimplementation (generalaction/emdash `issue-status-indicator.tsx`).
- **[R]** Recalled or inferred from knowledge of the product. Not verified here. Tune by eye against a screenshot before relying on the number.

What was not reachable: the real app (login wall), so list-row height, dropdown, command menu, tooltip, toast and dialog dimensions are [R]. The blog posts ("How we redesigned the Linear UI", "Behind the latest design refresh", the 2026-03-12 UI refresh changelog) give principles and no pixel values. Raw screenshots are in `.playwright-mcp/` (`linear-home-frame.png` is the one worth opening).

Rebuild rule: patterns and measurements only. Do not copy the logo, wordmark, icon SVG paths or Berkeley Mono. Inter Variable (open licence) is what Linear uses for text [M]; for mono use Geist Mono or JetBrains Mono.

## Global facts that shape every component

- **Font stack** `"Inter Variable","SF Pro Display",-apple-system,...` [M]. Weights used are 400, **510**, 590 (Inter Variable allows 510 and 590; plain 500/600 look slightly different). Body UI text is **13px**, secondary 12px, micro 11px and 10px (mono branch names) [M].
- **Density** is the signature: 28px interactive rows in the sidebar and header, 24px chips and property rows, 13px text, 14px icons [M].
- **Radii** by role [M]: 4 (inline code, model tag), 5-6 (small buttons, composer actions, cards in a card), 8 (nav items, bubbles, the main view panel), 9 (cards, comment cards), 12 (app frame, floating panels), 9999 (pills, header icon buttons, label chips).
- **Borders** are 0.88px (hairline at DPR 1) in `rgba(255,255,255,0.05 .. 0.12)`: 0.05 for the main panel, 0.06 for nested cards, 0.08 for cards and chips, 0.12 for floating panels [M]. Structure is implied by tone steps and hairlines, not heavy lines. The Mar 2026 refresh removed many separators and softened edge contrast [S].
- **Surface steps** (dark) [M]: app bg `rgb(9,10,11)`, frame fill `rgb(16,17,18)`, card `rgb(15,16,17)`, floating panel and bubble `rgb(22,23,24)`, small floating pill `rgb(28,28,29)`. The main view is a rounded panel inset in the frame, bg `rgba(255,255,255,0.01)`, border 0.05, plus `0 0 0 2px rgba(0,0,0,.2)` ring [M]. The sidebar sits on the frame itself (no panel), "a few notches dimmer" than content since Mar 2026 [S].
- **Text steps** [M]: primary `rgb(247,248,248)`, strong secondary `rgb(208,214,224)`, secondary `rgb(138,143,152)`, tertiary `rgb(98,102,109)`. Titles use the 208/214/224 step, not pure white.
- **Shadows** only on floating things [M]: panel `0 2px 32px rgba(0,0,0,.25)`; small pills `0 4px 4px -1px rgba(0,0,0,.06), 0 1px 1px rgba(0,0,0,.12)`.
- **Layout** is an inverted L: sidebar plus a header strip, content panel inside it [S]. The frame has 8px padding around the sidebar and panel [M].
- **Hover is instant.** Changelog 2026-06-04: sidebar nav hover changes are now instant [S]. Rule: no transition on hover-in for list-like surfaces; fade out at most ~100ms [R].
- **Accent** `rgb(94,106,210)` (the indigo) appears as the send button fill [M]. Everything else is neutral; colour is reserved for status, labels and the one primary action.

---

## 1. App shell

Anatomy [M]: frame (radius 12, padding 8) containing `nav` sidebar (232 wide including 8px left and 16px right padding, so 208px of content) and the content panel (radius 8). Panel = header strip (44px) then view bar (44px) then body.

- **Sidebar top row** 28px: workspace switcher button (radius 8, padding 0 4px, logo 13px + name 13px/510 + chevron 16px), then two 28x28 round buttons right-aligned: search (borderless, tertiary colour) and new issue (bg `rgba(255,255,255,.02)`, 0.88px border `rgb(36,40,44)`, icon 15px) [M].
- **Nav item** 28px tall, 208 wide, padding 0 7px, radius 8, gap 8, font 13px/510, colour `rgb(208,214,224)`, icon 14px (viewBox 16) in `#9c9da1`-ish grey [M]. Rows are 2px apart (`gap: 2px` in the group) [M].
- **Selected item** bg `rgba(255,255,255,0.04)`; no accent bar, no bold change [M]. Hover is the same tint, instant [S][R].
- **Section header** ("Workspace", "Favorites"): 24px tall, padding 4px 0 4px 6px, 12px/510, tertiary colour `rgb(98,102,109)`, a small caret after the label that rotates when collapsed [M]. Clicking toggles the group. Sections: 8-12px of space above (24px of vertical gap measured between last item and next header) [M].
- **Content header (location bar)** 44px, padding 8 12 [M]: breadcrumb with a 14px team icon, then issue ID + title (13px), a favourite star (yellow 14px) and a "..." button, each 28x28 round (radius 9999, borderless, tertiary) [M]. Right side: position counter "1 / 84" (12px tertiary) and two 30x28 up/down arrows for previous/next [M].
- **View bar** 44px, padding 8 12: view tabs and filter on the left, display options on the right as **pill buttons 28px tall**, radius 9999, bg `rgba(255,255,255,.02)` with inset ring `0 0 0 1px rgba(255,255,255,.05)`, icon 14px in secondary colour, horizontal padding 7px [M]. A split button (action + chevron) is one 61px pill with a divider [M].
- **Collapse**: sidebar collapses to nothing and reopens on hover over the left edge (fix noted in changelog) [S]. Cmd/Ctrl+B toggles list/board in issue views [S]; sidebar toggle shortcut is [R] `[`.
- **Desktop tabs**: compact, rounded, no longer full width, icon-only tabs allowed [S].
- **Motion** [R]: no layout animation on route change; the panel content swaps instantly.
- **Keyboard** [S]: `/` workspace search, `Cmd/Ctrl+K` command menu, `G` then letter navigation (`G I` inbox, `G M` my issues) [R].

## 2. List rows (issue row)

Not measured (real list is behind login). [R] values, to tune by eye:

- Height **40px** default (the redesign made it denser than the older 44px); compact ~32px. Horizontal padding 16px at the list edge, 12px from the group header.
- Left to right: priority icon (14px, optional, hidden until hover if unset), issue ID in secondary colour 13px (fixed width ~64-72px so titles align, tabular numbers), **status icon 14px**, title 13px/510 in primary colour, truncating with ellipsis; then right aligned: label chips (24px, see 5), project chip, date (12px, tertiary, `Nov 28` form), assignee avatar 16-20px.
- Grouped under **group headers** 36-40px tall with the status icon, group name 13px/510, count in tertiary colour, a "+" and "..." button on the right; header background a hair lighter than the list (`rgba(255,255,255,.02)`); collapsible via caret [R][S: "Group headers show either issue count or total estimate"].
- States [R]: hover bg `rgba(255,255,255,.03)`, selected/focused row bg `.05` with a 2px accent-less left inset marker only in keyboard focus; `Space` toggles a checkbox that replaces the priority icon at left on hover.
- Properties shown are user choice (display options: ID, status, assignee, priority, labels, dates...) [S].
- Keyboard [S][R]: `J`/`K` or arrows move, `Enter` opens, `X` selects, `Shift+arrows` extends selection, `S` status, `P` priority, `A` assignee, `L` labels; `Esc` returns.

## 3. Board card [M]

The only fully measured list-like item (homepage board frame).

- Card **300 wide, ~96 tall**, bg `rgb(15,16,17)`, radius **9**, border 0.88px `rgba(255,255,255,.08)`, padding **8px 10px 12px 12px** [M].
- Header line (22px): issue ID in tertiary colour at the left, assignee avatar at the right; title below (13px/510, 18px line); tag row at the bottom, 24px tall, gap 4px [M].
- Tag row begins with a priority icon button (24px) then label chips [M].
- Column header: status icon + name 12px/510 + count in tertiary colour; "+" and "..." at the right [M]. Columns are ~312px apart (300 card + 12 gap) [M].
- Cards on hover [R]: bg lifts one step, border to `.12`; while dragging, the card gets a stronger shadow and 1-2deg lift, the column highlights.

## 4. Status icon family

14x14 [M: nav and header icons render at 14px, activity icons at 16px; board column headers ~14px]. Geometry from [OS] and [R] (Linear exports a 14x14 viewBox with `circle r=6`, stroke 1.5):

| Status | Geometry | Colour |
|---|---|---|
| Backlog | circle r=6, stroke 1.5, **dashed** (`dasharray 1.4 1.74`) | grey `lch(68.75% 3.6 260)` [OS] |
| Todo | circle r=6, stroke 1.5, solid, empty | light grey [R] |
| In progress | same ring plus a **pie wedge** filling half (r=2 circle, stroke-width 4, dash = fraction of circumference 12.57) [OS][R] | yellow `--color-yellow` [M] |
| In review | ring plus wedge filling **three quarters** [OS] | green [R] |
| Done | filled circle, check cut out in the bg colour [OS] | indigo-violet [R] (Linear's done is purple, review is green) |
| Cancelled | filled circle, x cut out [OS] | grey [R] |
| Duplicate / triage | ring with diagonal slashes / inbox glyph [OS] | grey / orange [R] |

How progress fills: the wedge is not an arc stroke, it is a thick stroke on a small-radius circle (r=2, stroke-width 4 covers 0..4 from centre, so it looks like a pie) with `stroke-dasharray = "<fraction x 12.566> 12.566"`, rotated -90deg so it starts at 12 o'clock and runs clockwise. The same trick scales to any percentage, which is what project progress uses (see 15). Built this way the icon needs no animation library; for a transition animate `stroke-dasharray` over 200-300ms ease-out [R].

States: icon is the click target for the status picker; hover raises opacity/brightness one step; focus ring as in 19.

## 5. Priority icons [M for bars, R for the rest]

- Three-bar glyph: viewBox 16, rects `x=1.5,y=8,w=3,h=6,rx=1`, `x=6.5,y=5,w=3,h=9,rx=1`, `x=11.5,y=2,w=3,h=12,rx=1`, rendered at **12px** in the card [M]. Low = 1 bar full, 2 dim; medium = 2 full; high = 3 full; unfilled bars are the same colour at ~30% opacity [R].
- Urgent = small filled orange rounded square with white "!" [R]. No priority = three short dashes (or ellipsis) in tertiary [R].
- On the board it sits in a 24px bordered button, same as a chip [M].

## 6. Labels, badges, chips

- **Label chip** [M]: 24px tall, padding 0 8px 0 6px, **radius 9999**, border 0.88px `rgba(255,255,255,.08)`, transparent bg, gap 4px, text 12px, a coloured **dot 8px** at the left, text in primary colour. 55-73px wide for short words.
- **Property chip / PR pill** [M]: 24px, same shape, optional icon. Label button in the side panel: 24px, padding 0 11px 0 7px, radius 16, border `rgb(46,46,50)` [M].
- **Model tag** ("Opus 5.5") [M]: 11px, padding 1px 4px, radius 4, 0.88px border `rgba(255,255,255,.08)`, tertiary colour, sits next to the agent name.
- **Inline code** [M]: mono 12px, padding ~1px 6px, radius 4, bg `rgba(255,255,255,.05)`, border 0.88px `.08`, colour `rgb(208,214,224)`.
- **Count/diff text** [M]: `+22` green, `-10` red, 12px/500, inline after "Changed 2 files".
- **Unread**: count or dot, user choice in sidebar [S].

## 7. Buttons

Sizes measured on the marketing site and the app frame [M]:

- **Primary pill (marketing "Sign up")**: 32px tall, padding 0 12, radius 9999, bg `rgb(229,229,230)`, text `rgb(8,9,10)` 13px/510, 0.88px border same as bg. Inverse of the theme: light pill on dark.
- **Ghost nav pill**: 32px, padding 0 12, radius 9999, 13px/400 in `rgb(138,143,152)`, no bg; hover brightens text to primary [R].
- **Icon button (header)**: **28x28**, radius 9999, no bg, tertiary icon 14px; hover bg `rgba(255,255,255,.04)` [R].
- **Outlined icon button** ("new issue"): 28x28, bg `.02`, border `rgb(36,40,44)`, icon 15px [M].
- **Pill button in view bar**: 28px, radius 9999, bg `.02`, inset ring `.05`, icon 14px, padding 0 7px, label 12-13px [M].
- **Send button (composer)**: 26x26, radius 24, bg `.03`, border `.05`, small shadow; the **in-app primary action** in a comment box is the indigo `rgb(94,106,210)` group, 28.3 tall, radius 6, border `rgba(0,0,0,.2)`, a split with chevron [M].
- **Small composer action** 24x24, padding 5, radius 5, icon 14px, tertiary [M]; **text action** ("Skills v") 24 tall, padding 0 6 0 4, radius 5, 12px tertiary [M].
- In-app primary (e.g. "Create issue", "Publish") is the indigo button, height 28-32, radius 6, 13px/510, white text [R]. Secondary = bordered `rgba(255,255,255,.08)` on `.02` bg, radius 6 [R].
- States [R]: hover +4% white bg; pressed +8%; disabled 40% opacity, no pointer; focus-visible ring as 19.

## 8. Inputs, textarea, composer

- **Agent composer** [M]: container 386x100, padding 3, inside a bordered card; placeholder "Reply..." 13px in tertiary; bottom action row 26px: left text action (Skills), right: expand, attach, send, gap ~12px. No visible border on the textarea itself; the card carries it (bg a step above the panel, border `.08`-.12).
- **Comment box** [R]: card radius 9, bg `rgb(15,16,17)`, padding 12 16, min-height ~80; bottom row with icon actions and a send button; `Enter` sends or newline per preference (Mar 2026 preference: Enter alone, or Cmd/Ctrl+Enter) [S].
- **Text field in dialogs** [R]: 28-32px high, radius 6, bg `.02`, border `.08`, 13px; focus: border to accent-ish `rgba(94,106,210,.6)` plus ring.
- **Property rows in the side panel** [M]: 24px tall, padding 0 8px 0 7px, icon 16px + value 12-13px; a category title (12px, secondary, padding 0 6 0 8) above each group.
- Mentions render as inline tinted chips (`@Linear` indigo text on indigo 12% bg) [M, from the intake frame screenshot].

## 9. Segmented control, tabs, view tabs

Linear uses **pill tabs, not underlines**. [R] unless noted.

- Tab = 24-28px high, padding 0 10-12px, radius 6-9999, 13px/510. Inactive: tertiary/secondary text, no bg. Active: primary text on bg `rgba(255,255,255,.06)`; hover `.04`. No underline, no indicator animation (the active bg jumps, ~100ms fade at most).
- Marketing nav tabs are the same shape: 32px, radius 9999, 13px, `rgb(138,143,152)` [M].
- Segmented toggles (list/board, theme) are 2-3 icon-only 24-28px buttons in a 1px-bordered rounded container, active one filled [R].

## 10. Dropdown menu and context menu [R]

Linear's property pickers (status, priority, assignee, label, project) are **combobox popovers**, not plain menus: a search input at the top, a list below, a hint footer.

- Width 200-240px, radius 8, bg `rgb(22,23,24)`, border `rgba(255,255,255,.12)`, shadow like the panel (`0 2px 32px rgba(0,0,0,.25)` [M] on the agent panel). Padding 4.
- Search field: 28-32px, 13px, no border, a hairline below. Items 28px, radius 6, padding 0 8, icon 14 + label 13px/510, trailing shortcut hint (kbd) or checkmark. Hover/active bg `rgba(255,255,255,.06)`. Group headings 11-12px tertiary, 24px tall.
- The **number keys 1-9** pick the n-th row; the hint shows at the right [R]. Type to filter, arrows move, `Enter` picks, `Esc` closes. Opening is instant or <=100ms scale/fade from 0.98.
- Context menu = same component opened on right-click at the pointer.

## 11. Command menu (Cmd/Ctrl+K)

- [S] Commands in the menu: "find in view", "open issue"; typing an issue ID then Enter opens it; prefix filters: `i ` issues, `p ` projects, `u ` users, `t ` teams, `l ` labels, `f ` favourites, `d ` documents. `/` opens workspace search, `Cmd+F` finds in the current view, `O` then `I` opens recent issues.
- [R] Anatomy: centred modal about 640px wide, radius 12, same surface and shadow as panels, a 44px input row with a context chip on the left ("Search issues..." placeholder, 15px), results below in sections ("Recent", "Navigation", "Actions") with 32px rows, 14px icons, a right-aligned shortcut hint; a footer is absent. Backdrop dims `rgba(0,0,0,.4)`, no blur on the app but a soft fade-in (~120ms). Context-aware: the actions list depends on the selected issue.
- Keyboard: `Cmd/Ctrl+K` toggles, arrows move, `Enter` runs, `Esc` closes, typing filters fuzzily.

## 12. Popovers and tooltips

- [R] Tooltip: dark `rgb(28,28,29)` pill, radius 6, padding 4px 8px, 12px/510 text, optional **kbd chip** on the right after the label; appears after ~300-400ms hover delay, instant on subsequent tooltips, no arrow. Changelog notes tooltips "expand properly in more cases" [S], i.e. long text wraps rather than truncates.
- **Kbd chip** [R]: 16-18px tall, min-width 16, padding 0 4, radius 4, border `rgba(255,255,255,.1)`, bg `.04`, 11px mono-ish, tertiary colour; multi-key hints are separate chips (`G` `then` `I`).
- Popovers: as menus (10), anchored with 4-8px offset, flip when out of room.

## 13. Dialogs and modals [R]

- Create-issue modal: ~680px wide, radius 12, bg `rgb(22,23,24)`, border `.12`, shadow `0 2px 32px rgba(0,0,0,.25)`; title input (16-18px, no border), description (13-14px), property pills row (28px pill buttons, see 7), footer with Cancel (ghost) and Create (indigo). `Cmd+Enter` submits, `Esc` closes (asks to discard if dirty).
- Confirm dialogs: 400px, destructive button red-tinted, default focus on the safe action.
- Motion: backdrop fade + panel scale from 0.98 and 4px upward, ~150ms ease-out.

## 14. Toasts [R]

Bottom-left or bottom-centre, ~320px, radius 8, panel surface and border, 13px, icon 14px left, an inline action ("Undo", "View") in accent text, auto-dismiss ~4-6s, pause on hover. Stack vertically, slide-up and fade 150ms. Undo is the main use: destructive actions are done at once and offer Undo rather than asking first.

## 15. Avatars and progress

- **Avatar** [M]: 16px (comment avatar, agent avatar), 14px (property avatar), radius 9999, inner ring `0 0 0 .5px rgba(255,255,255,.08)`. Board card avatar ~14-16px. Initials fallback: coloured circle with 1-2 letters [R]. Never bigger than 20px in lists; 24-28 in profile.
- **Project progress** [R]: the same pie icon as in-progress, driven by the fraction done, next to a percentage in tertiary text; also a thin bar (4px, radius 9999, track `.08`, fill status colour) in project cards and timeline rows (a 24px-tall bar with milestone diamonds is visible on the planning frame [M, screenshot]).
- Health chips (on track / at risk / off track) are coloured dots plus a label [R].

## 16. Empty states, skeleton

- Empty state [R]: centred in the panel, a 40-48px muted line-art glyph, a 14px/510 title, 13px secondary sentence, one ghost or primary button, and the shortcut hint ("Press C to create"). No illustration. No confetti.
- Skeleton [R]: Linear mostly avoids skeletons: it renders from the local store instantly, and shows an empty panel or a thin top progress line. If we need one, use rows at the real row height with `rgba(255,255,255,.04)` rounded bars, shimmer off or very slow.

## 17. Side "peek" panel

- [M] The right-hand **issue properties column** (status, assignee, labels, project) sits in the view body, ~140px column of 24px property rows; category titles 12px secondary.
- [R] Peek: pressing `Space` on a row (or Cmd+Enter) opens the issue as a right-hand **floating panel** over the list, ~560-640px, radius 12, panel surface, shadow; `Esc` or `Space` closes; arrow keys move the list underneath and the peek updates. In the same family: the **agent panel** (400x520, radius 12, border `.12`, shadow `0 2px 32px`) floats at bottom right over the issue page and can be minimised, expanded or closed (three 14px icons top right) [M].

## 18. AI agent panel and chat (hero frame) [M]

- Panel: 400 wide, 520 tall, radius 12, bg `rgb(22,23,24)`, border 0.88px `rgba(255,255,255,.12)`, shadow `rgba(0,0,0,.25) 0 2px 32px`. Header 48px, padding 14 14 14 20: 16px round avatar + agent name 13px + **model tag** (see 6) on the left; minimise, expand, close 14px icons on the right. Chat frame padding 6.
- **User message bubble**: right aligned block (padding 4 4 8 40 on its row, so max width = column minus 40px at left), bg `rgb(22,23,24)` on a `rgb(16,17,18)`-ish area, radius 8, padding 10, 13px/20px text, ring `0 0 0 1px rgba(0,0,0,.2)` [M]. Only the user has a bubble.
- **Context chip row** right under the bubble: a 14px icon + "DRV-364" + "added to context" in tertiary 12px, right aligned, 16px high, right padding 10 [M].
- **Agent reply**: no bubble, plain 13px text, left aligned, column padding 14 [M].
- **"Worked for 10 sec" row**: 32px tall, padding 0 14, 12px tertiary, a small bullet/chevron after the text = collapsible reasoning/steps section [M]. Collapsed by default; expanding shows tool steps as 12px lines [R].
- **Result card** ("Changed 2 files +22 -10", "Draft Reset dimmed ride rows", branch line): card 380 wide, bg `rgb(22,23,24)`, radius 6, border `rgba(255,255,255,.06)`, padding 11; first line 12px/500 + diff counts, a **Preview** pill at the right (24px, radius 9999, bg `rgb(28,28,29)`, border `rgb(42,42,45)`, small shadow, 12px/500, 14px icon); second line a PR glyph + status word + title 12px; third line mono 10px branch names [M].
- **Composer**: see 8.
- Thinking state: [R] Linear shows a shimmering "Thinking..." text or an animated three-dot ellipsis in the reply position, not a spinner; "Worked for N sec" replaces it when done.
- Scrolling: bottom-anchored list; new message eases in (fade + 4px rise, ~150ms) [R].

## 19. Activity feed [M]

- Section title "Activity": 16px/590, 28px line. Events are **12px tertiary single lines**, 14px line-height, with a 16px icon slot at the left (`activityIconSlot`), ~32px apart; actor name 12px/510, the verb and objects in 12px/400, with the changed value in secondary (for example label names) [M].
- **Comment card**: bg `rgb(15,16,17)`, radius 9, border `.08`, padding 12 16 16; header = 16px avatar + name 13px/510 + `·` + relative time ("4 min ago") in tertiary; body 13px secondary; replies are indented 24px, no extra border, in the same card [M].
- **Connected-card** variant (system event with a link): same card, padding 12 0, rows separated by hairlines [M].
- Timestamps are relative and live-updating (changelog 2026-03-12 fixed "Today/Yesterday" labels updating while open) [S].

## 20. Keyboard-first patterns

[S] Cmd/Ctrl+K (menu), `/` (search), `Cmd+F` (find in view), `Cmd/Ctrl+B` (list/board), `Cmd+Option+.` (launch coding tool), Cmd/Ctrl+number (tabs), Cmd+Option+0-4 (document headings).
[R] Single-letter actions apply to the focused or selected row: `C` create, `S` status, `P` priority, `A` assign, `L` label, `Space` peek, `Esc` back or deselect, `Cmd+Enter` submit in any editor, `Cmd+Shift+P` palette-like quick actions, `?` shows a shortcut sheet. Every hover tooltip shows its shortcut. Two-key chords with `G` for navigation. Mouse is never required.
Principle for our build: every button gets a shortcut where it exists in a flow, and the shortcut shows in the tooltip and in the menu row.

## 21. Focus rings

[R] Linear uses a **1-2px ring in the accent indigo** (`rgba(94,106,210,.6..1)`) with a 1px offset only on keyboard focus (`:focus-visible`); mouse focus shows nothing. Rows show focus as a stronger bg tint, not a ring. The composer shows the focus on the card border, not the textarea. In our build: `focus-visible:ring-2 ring-[accent]/60 ring-offset-0`.

## 22. Scrollbars

[R] Thin overlay scrollbars: 8px wide, thumb `rgba(255,255,255,.12)` hover `.2`, radius 9999, no track, hidden until the pointer is over the scrollable area. Main panels scroll internally; the page body never scrolls in the app. (The marketing page uses the native bar [M, visible in screenshots].) Tailwind: `scrollbar-width: thin` plus `::-webkit-scrollbar { width: 8px }`.

## 23. Marketing-site patterns [M]

- **Page** bg `rgb(8,9,10)`. Header 72px tall, fixed, hairline below `rgba(255,255,255,.08)`; logo at the left, nav pills at the right: 13px/400 `rgb(138,143,152)`, 32px high, padding 0 12, radius 9999; a 1px divider, then "Log in" (ghost) and **"Sign up" light pill** [M].
- **Hero H1**: Inter Variable 64px/64px, weight **510**, letter-spacing **-1.408px (-0.022em)**, colour `rgb(247,248,248)`, two balanced lines [M]. Section H2: 48/48, 510, -1.056px (-0.022em); closing CTA 72/72, 510, -1.584px; the first section H2 is in secondary grey `rgb(138,143,152)` for a two-tone statement [M]. Sub-copy ~15-16px, secondary grey [M].
- **Eyebrow/feature labels** 13px mono uppercase (ACHIEVED etc.) tertiary [M]. Feature links are 15px `rgb(138,143,152)` with a "+" [M].
- **Product frame** [M]: 1320x720 in a 1440 viewport, radius **12**, padding 8, fill `rgb(16,17,18)` with 0.88px border `rgba(255,255,255,.08)`, a darker `rgb(9,10,11)` shell; inside, the panel radius 8. The **soft top glow** is a large radial gradient behind and above the frame (grey on near black), plus a blurred reflected glow underneath (visible as the grey haze below the frame in the screenshot) [M, screenshot]; exact gradient stops are [R]: `radial-gradient(ellipse at top, rgba(255,255,255,.12), transparent 60%)`.
- **Gradient border** on hero cards (`gradientBorder` class): a 1px border whose opacity fades along an angle, strongest at top-left [M class name; R look].
- Section rhythm: ~1200px between section headings; keylines 1px `rgba(255,255,255,.08)` full width between sections [M].
- Inset container uses 32px side padding at a 1344 width [M].

---

# Mapping to Vitruvian

Theme target: Linear dark first; light is a second token set. Use the measured shell (28px rows, 13px text, 14px icons, 8/9/12 radii, hairline borders).

## (a) Roadmap rail of concept nodes and the 4 states

Pattern: the **sidebar nav item** (28px, radius 8, 14px icon, 13px/510) used as a vertical list, with the **status icon family** as the leading icon. A rail is a list of rows, not a diagram: it scans faster and matches Linear. A 1px connector line behind the icons (left-aligned to the icon centre, `rgba(255,255,255,.08)`) is the only addition and is Vitruvian's own.

| Concept state | Linear icon to use | Colour | Notes |
|---|---|---|---|
| upcoming | **Todo**: empty ring (r=6, stroke 1.5) | grey | not started; row text in secondary colour |
| introduced | **In progress**: ring + half wedge | yellow | seen once with the tutor |
| struggling | In progress geometry with a **filled quarter** only, or **urgent-style filled orange rounded square with "!"** | orange | needs help; the orange rounded square is the clearest and borrows the priority-urgent glyph. We draw our own |
| consolidated | **Done**: filled circle with check | indigo (accent) or green | final state; text goes secondary |

Selected node = `rgba(255,255,255,.04)` row. Add the **kbd chip** "J / K" hints on the rail header. Locked or "next up" can be shown with the dashed **Backlog** ring.

## (b) Mode switch (Visual, Socratic, Practice)

Pattern: **segmented control of pill tabs** (section 9): three 28px pills in a bordered rounded container, icon 14px + label 13px/510, active tab bg `rgba(255,255,255,.06)`, no underline, keyboard `1 2 3` (the same number-key idea as combobox rows) with the shortcut in the tooltip. Placed in the content header (44px), left of the title or centred. Two-way switching, so no stepper.

## (c) Tutor conversation, student messages, thinking

Pattern: the **agent panel chat** (section 18), but as the main column rather than a floating panel (use 640px max width, centred). Student message = **bubble** (radius 8, bg `rgb(22,23,24)`, padding 10, 13px/20px, ring `0 0 0 1px rgba(0,0,0,.2)`) with 40px of left margin; tutor reply = plain text, no bubble. Context chips ("Concept: Slope, added to context") under the student bubble. **Thinking** = "Worked for 8 sec" collapsible row (32px, 12px tertiary) once done; while running, a shimmering "Thinking..." line in the same slot, never a spinner or three bouncing dots (this is the AI-agent family look; matches the doc's "three dots" decision only if we use a slow 3-dot fade in tertiary colour as fallback). Composer = section 8 (card, "Reply...", send 26px, `Enter` to send).

## (d) Question cards with options and a confidence picker

Pattern: **comment/board card** (bg `rgb(15,16,17)`, radius 9, border `.08`, padding 12 16 16) inside the thread. Options = **list rows** (32-36px, radius 8, number-key hint `1-4` at the left as a kbd chip, hover `.04`, selected `.06` plus a 14px check; same as combobox menu rows). Free answer = the composer pattern inline. **Confidence picker** = a segmented row of three 28px pills ("Guessing", "Fairly sure", "Certain") or, closer to Linear, **priority-style bars**: reuse the three-bar glyph (low/medium/high) as the confidence control with the label beside it. Submit = indigo 28px button, `Cmd+Enter`. After answering, the card's status icon flips to done/struggling.

## (e) Student home with lecture cards and "Lecture in 24 h · 0/4 ready"

Pattern: **board cards** (300 wide, radius 9, padding 8 10 12 12) in a responsive grid, or **list rows** under group headers ("This week", "Later") if density is wanted. Card: top line ID-like eyebrow "Lecture 3" (12px tertiary) + avatar-size teacher glyph, title 13px/510, bottom row of 24px chips. The badge = **property chip** (24px, radius 9999, 12px) with a 14px pie/progress icon showing 0/4 (the same wedge trick, quarter steps) and a clock icon for the countdown. Amber dot when under 24h. Group counts in tertiary.

## (f) Teacher roadmap editor and readiness view

Editor = **issue list with inline editing**: rows (40px) with status icon, drag handle on hover (6-dot grip, appears at the left), title (inline editable: double-click or `Enter` to rename, 13px/510), a **star** toggle for "key concept" (reuse Linear's favourite star pattern, yellow 14px), `...` button opening a **context menu** (Rename, Mark key, Move up/down, Remove with red text). Reorder by drag (card lifts with shadow) and `Alt+Up/Down`. Remove = immediate with **toast + Undo** (section 14). Publish = the indigo **split button** (primary + chevron) in the header, top right; a dialog (section 13) confirms "Publish to N students". Readiness = **board-like columns or grouped list**: group headers by status icon (struggling first) with counts, rows = student avatar (16px) + name + 4-segment progress (the wedge), plus a project-progress bar (4px) per concept at the top. Class readiness number in the view bar as a pill.

## (g) Entry page with Teacher / Student choice

Pattern: the **marketing hero**: centred H1 (64/64, 510, -0.022em; scale to 48 on mobile), a secondary sub-line in grey, then two **pill buttons** side by side: the primary light pill (32-40px, radius 9999) for Student and the ghost/outlined pill for Teacher, or two large **cards** (300-340px, radius 9, gradient border, 14px icon, title, one sentence) under the headline. Below it, a **product frame** (radius 12, padding 8, soft top glow) showing a real roadmap screenshot. No login fields.

## (h) Top bar with persona switch and theme toggle

Pattern: the **content header** (44px, padding 8 12): breadcrumb left, right-aligned **28x28 round icon buttons**. Persona switch = the **workspace switcher button** (28px, radius 8, avatar 16px + name + chevron) opening a **dropdown menu** (section 10) with Student and Teacher rows and `1`/`2` hints. Theme toggle = a 28x28 icon button (sun/moon, 14px), or a 3-icon segmented control (light, dark, system). Optionally a `Cmd+K` button (search glyph) at the right.

---

# Prioritised build list (the ~15 components that unlock the demo screens)

Order is build order; each line says the screens it unlocks.

1. **Tokens + shell frame**: surface steps, 0.88px hairlines, radii 8/9/12, 13px Inter 400/510/590, Geist Mono. Sidebar, 44px header, content panel. (all screens)
2. **Nav item / list row base** (28px, hover `.04`, selected `.04`, 14px icon): rail, sidebar, menus, option rows. (a, d, f)
3. **Status icon** (5 states plus a progress-wedge variant, own SVGs, 14px): roadmap rail, rows, badges. (a, e, f)
4. **Icon button** (28 round) and **Button** (primary indigo, secondary, ghost, pill): headers, composer, publish. (all)
5. **Chip/label/badge** (24px pill, dot or icon, kbd chip): lecture badge, concept tags, confidence labels. (e, d, f)
6. **Composer** (card, textarea, action row, 26px send): tutor chat, free answers. (c, d)
7. **Chat message set**: user bubble, agent plain text, context chip, "Worked for N sec" collapsible, thinking shimmer. (c)
8. **Segmented control / pill tabs**: mode switch, theme toggle, confidence picker. (b, d, h)
9. **Card** (radius 9, border `.08`, padding 12 16 16) with variants: question card, lecture card, comment card. (d, e)
10. **Dropdown / combobox menu** (search, 28px rows, kbd hints, check, number keys): persona switch, concept actions, context menu. (f, h)
11. **Tooltip + kbd chip**: every icon button. (all)
12. **Toast with Undo**: remove concept, publish done. (f)
13. **Dialog** (publish confirm, rename if modal): (f)
14. **Group header + collapsible section** (24px caret header, counts): home, readiness, editor. (e, f)
15. **Marketing hero + product frame** (tight tracked display text, light pill, soft top glow): entry page, optional pitch. (g)

Second wave if time remains: command menu (Cmd+K), progress bar/ring, avatar, empty state, skeleton, scrollbar styles, peek panel, split button.

## Risks and gaps

- List-row height (40px), dropdown, command menu, tooltip, toast and dialog numbers are **[R]**, not measured. Open the real app or a screenshot gallery side by side before freezing them; the hero frame values (28px, 24px, 13px, radii) are measured and safe.
- Status icon geometry is [OS] plus recall; draw our own SVGs from the measurements (circle r=6, stroke 1.5, r=2 stroke-4 wedge), never copy paths.
- The mock frame on the homepage runs a scripted demo that navigates to `/login` after a few seconds when the page is scrolled to the intake section; scripts reading the DOM should query immediately after load.

## Sources

- linear.app homepage, /plan, /intake (live DOM, 2026-11-28) [M]
- https://linear.app/now/how-we-redesigned-the-linear-ui [S]
- https://linear.app/now/behind-the-latest-design-refresh [S]
- https://linear.app/changelog/2026-03-12-ui-refresh [S]
- https://linear.app/changelog/2024-12-18-personalized-sidebar (via search summary) [S]
- https://linear.app/docs/search, https://linear.app/docs/display-options [S]
- https://github.com/generalaction/emdash (`issue-status-indicator.tsx`) [OS]
