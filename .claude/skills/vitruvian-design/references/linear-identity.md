# Linear's identity: what it is and why it looks that way

Three sources, kept apart: what Linear wrote (primary), the curated taste entry the team's design
direction came from, and outside analyses (secondary, marked). Exact values are in
`linear-tokens.md`, read off the live CSS; where a secondary source disagrees with that file, the
file wins.

## What Linear wrote

- **Calm, honest tools.** The product should "literally not draw attention to itself" (Sequoia
  profile, quoting the team); Karri Saarinen: "If I'm building a house, I don't want my tools to be
  fun." "Clarity and control are more important than visual flourish"; the interface is
  "purpose-built, disciplined, and designed for sustained focus" ([Liquid Glass](https://linear.app/blog/linear-liquid-glass)).
- **Quality by reducing scope.** "Quality is not perfection." "The simplest way to increase quality
  is to reduce scope." "The best design is opinionated." ([Saarinen's 10 rules](https://www.figma.com/blog/karri-saarinens-10-rules-for-crafting-products-that-stand-out/))
- **Colour from three inputs.** Themes are generated in LCH, "one of the closest color spaces to the
  human eye", from a base colour, an accent colour and a contrast value, replacing "98 specific
  variables for each theme"; LCH keeps surface elevations (background, panels, dialogs, modals)
  perceptually even. Chrome colour is deliberately limited: text and neutral icons are darker in
  light mode and lighter in dark mode ([redesign part II](https://linear.app/now/how-we-redesigned-the-linear-ui)).
  The 2026 refresh moved from "cool and blue-ish" to "a warmer gray that still feels crisp, but less
  saturated", with the sidebar "a few notches dimmer" ([refresh](https://linear.app/now/behind-the-latest-design-refresh)).
- **Type.** "Inter Display to add more expression to our headings", "regular Inter for the rest"
  (part II). On the web this is one variable Inter with the optical-size axis on auto.
- **Structure.** An "inverted L-shape" (sidebar plus top bar) frames the content; higher density in
  navigation; alignment fixed "both vertically and horizontally" (part II). The 2026 refresh made
  tabs compact with rounded corners, cut borders and separators that "had quietly proliferated",
  softened their contrast, and reduced and shrank icons ([changelog](https://linear.app/changelog/2026-03-12-ui-refresh)).
- **Keyboard.** The comment composer lets you choose Enter or Cmd/Ctrl+Enter to send (2026
  changelog). The Cmd/Ctrl+K command menu and single-key shortcuts are well known but described only
  by secondary sources.
- **Brand use** ([brand](https://linear.app/brand)): do not alter Linear's files, imply affiliation,
  use its graphics in your own product name, or combine them with other graphics. So Vitruvian takes
  Linear's design language (tokens, type, density, restraint) and never its logo, name or
  illustrations; the pitch presents the palette as ours (`branding/README.md`).

## The taste entry (curated by the design-system owner)

The team's direction, "Linear.app reference" in `docs/decisions.md`, came from this entry in the
owner's taste library. Its screenshot stays in the taste library, not in this repository (a third-party image); look at linear.app itself.

**Vocabulary.** Ground is #08090a, near-black, never #000, with the raised surfaces only one or two
steps up (#131415, #141415), so the whole page reads as one material lit from above rather than as
stacked cards. Display type over 15 px body is a jump of more than four times with nothing in
between, which makes the headline land as a statement instead of a large paragraph. Tracking on the
headline is visibly negative. The product shot sits in an 8 px-radius frame with a soft light bloom
behind its top edge: the only glow on the page, and it points at the product. Two accents are
declared and do different jobs: #5e6ad2 indigo is the brand, #e4f222 acid yellow is reserved for
the one live link. Spacing is a 4 px base unit. The single filled element in the nav is a white
pill; everything else is unstyled text.

**Brief.**
- *Aesthetic*: minimalist, dark variant. Space does the grouping; no boxes, no shadows.
- *Content*: say what the product is, who it is for and the one action before building; this style
  has no decoration to hide thin copy behind.
- *Always*: pull the ink off pure black at both ends (ground #08090a, body text about 90% white, not
  #fff); exactly one filled element in the nav; one soft bloom, behind the product and nowhere else.
- *Never*: a second glow, a shadow, or a border added to make something feel like a component. Two
  accents only when they have separate jobs.

## Outside analyses (secondary)

Treat as approximations; `linear-tokens.md` is the measured source.

- [VoltAgent's DESIGN.md for linear.app](https://raw.githubusercontent.com/VoltAgent/awesome-design-md/main/design-md/linear.app/DESIGN.md):
  4 px base with steps of 4, 8, 12, 16, 24, 32, 48 and 96; radius 4 for chips, 8 for buttons and
  inputs, 12 for cards, 16 for product panels, 9999 for pills; elevation from the surface ladder,
  not drop shadows; nav height 56 px; lavender only for the brand mark, the primary action, focus
  and links ("don't use lavender as a fill"); lead sections with product screenshots.
- [buildmvpfast](https://www.buildmvpfast.com/blog/linear-aesthetic-tokens-density-keyboard-first-ux-2026):
  app rows 32 to 36 px; app body 13 px at a line height of about 1.45.
- Not published anywhere found: Linear's spacing scale, icon set and stroke, motion spec (the
  easings and speeds in `linear-tokens.md` are the only evidence), and the contents of the brand zip.
