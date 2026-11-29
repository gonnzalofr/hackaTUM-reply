# Branding

This folder holds the visual identity of the web app: name, logo, slogan, colours, type and the mascot.

> **Name: Vitruvian** (settled; see `docs/decisions.md`, "name is Vitruvian").

**Owner:** Jaime Blanchard. Ask before changing files in this folder.

**Status: settled (2026-11-29, `docs/decisions.md`).** The logo, slogan, colours, type and the mascot (the orb) are the app's identity. The app loads the logo files and the orb from this folder (`src/components/brand/`, decision 2026-11-28 19:20), so changes here reach the app. Deferred until after submission: `-bg` slide variants, stacked / mono / indigo lockups, `favicon.ico` and PNG / PWA / social-card exports, `branding/preview.html` and a usage guide; whether `-light` files and small marks drop the glow.

## Logo

The logo is a **golden-ratio spiral** next to the name **Vitruvian**. The palette was inspired by the Linear website (linear.app); that is an internal reference only, so present it as our own palette in the pitch.

- **Symbol:** a golden rectangle split into squares, with the spiral running through them in an indigo-to-lavender gradient and a soft glow. The largest square is tinted lavender. It stands for proportion and understanding, which ties to Da Vinci without drawing a person.
- **Wordmark:** "Vitruvian" in Inter Semibold, sentence case, tight tracking, with Linear's white-to-grey headline gradient (black-to-grey on light backgrounds).

### Logo files (`logo/`)

| File | Use |
|---|---|
| `logo-dark.svg` / `logo-light.svg` | **Main logo**: symbol + wordmark. App header, landing page, slides. |
| `logo-slogan-dark.svg` / `logo-slogan-light.svg` | Main logo with "Prepare to learn." underneath. Title slide, landing page hero. |
| `logo-animated-dark.svg` / `logo-animated-light.svg` | The main logo being drawn: the golden rectangle and its dividers draw in, the spiral traces through them, then "Vitruvian" is revealed left to right. Plays once, in about 1.7 seconds. For the loading screen, the app start or the pitch. |
| `logo-slogan-animated-dark.svg` / `logo-slogan-animated-light.svg` | The same, with "Prepare to learn." revealed last. Good as the opening slide. |
| `symbol-dark.svg` / `symbol-light.svg` | The spiral alone, where the name is already visible. |
| `icon-dark.svg` / `icon-light.svg` | App icon and favicon: the spiral on a rounded square with a hairline border. |

The animations respect `prefers-reduced-motion` (they show the finished logo straight away) and run when the SVG is used as an `<img>` or inline. To replay one, re-insert the element.

Every file is safe to inline next to the others: its ids carry a prefix taken from its file name (for example `vtv-logo-dark-…`), and the animation classes are namespaced (`vtv-draw`, `vtv-fade`, `vtv-wipe`) and only apply inside that file's root `<svg>`.

The logo and symbol files have a **transparent background**. Use the `-dark` files on dark surfaces and the `-light` files on light ones. The icons include their own background.

**Text is outlined.** The wordmark (Inter Semibold, −0.035 em) and the slogan (Inter Regular) are paths, not live text, so every file looks the same as an `<img>`, in slides, print or video, whether or not Inter is installed. The path data lives as constants in `generate.mjs`; to change the text, re-outline it with any font tool and paste the new path data there.

**Clear space.** The logo files leave about 12 units around the art on every side; `symbol-*.svg` pads the spiral by 8 units so its stroke and glow are never cut. The app's `Symbol` component compensates, so the spiral keeps its size on screen.

## Illustration (`illustration/`)

Da Vinci's *Vitruvian Man* drawn as an **architect's technical drawing**. It isn't the logo, but it is part of the identity: use it as a hero image, for the loading screen or as the pitch opener.

- **The figure** is one continuous body outline, inked twice with a slight offset like a pen sketch, with light hatching on its right half. Its proportions are fixed (see Regenerating).
- **Construction lines** run through the canon landmarks (top of head, chin, shoulders, navel, groin, knees, feet) and overshoot the square. The square's corners overshoot too, and the circle is drawn twice, like two compass passes.
- **The second pose** (arms raised, legs spread) is traced in faint lavender behind the figure.
- **Proportion notes:** a tick scale divides the height into eight heads, a dimension line reads "h = span", and "fig. 1" sits in the corner.
- **The centre stays empty.** There is no mark at the navel.

| File | Use |
|---|---|
| `vitruvian-dark.svg` / `vitruvian-light.svg` | Static drawing. |
| `vitruvian-animated-dark.svg` / `vitruvian-animated-light.svg` | Draws itself in once, in under 2 seconds. It respects `prefers-reduced-motion`. |

These files include their own background, because the figure is filled with the background colour to hide the construction lines behind it.

## Slogan

**Slogan: "Prepare to learn."**

Earlier candidates, kept for reference: "Know it before you need it.", "Teach it, and you know it." and "Prepared, not memorised."

In the pitch, pair the slogan with Reply's track lines rather than repeating them: *"Show Your Reasoning, Not Just Your Output"* (Assessment) and *"Don't Just Solve It. Learn It!"* (Learning).

## Colour

A Linear-style palette: a near-black base, greyscale linework and a single indigo/lavender accent.

| Role | Dark | Light |
|---|---|---|
| Background | `#08090A` | `#FBFBFC` |
| Hairline / border | `#1C1D21` | `#E6E7EA` |
| Construction lines | `#2A2C33` | `#D3D5DA` |
| Figure / text | `#F7F8F8` | `#0F1011` |
| Muted (spiral grid, square, hatching, labels, slogan) | `#8A8F98` | `#62666D` |
| Accent: spiral and circle gradient | `#828FFF` → `#5E6AD2` | same |
| Accent: spiral square tint, second pose, "fig. 1" | `#828FFF` lavender | same |

Indigo is the only brand colour. Keep everything else greyscale. The one exception is the mascot: its iridescent edge adds violet, teal, peach and pink, and its moods use coral `#EB5757` (wrong) and green `#4CB782` (corrected). Those colours stay inside its canvas (adopted with the orb at 19:20; see [`docs/design/design-system/README.md`](../docs/design/design-system/README.md)).

## Type

- **Wordmark:** Inter Semibold (600), sentence case, tight tracking (-0.035 em), with the vertical white-to-grey gradient Linear uses on its headlines. Inter is the free font closest to what Linear uses on its website.
- **Slogan:** Inter Regular, muted grey.
- **Labels on the illustration:** JetBrains Mono, like annotations on a drawing.

## Mascot: the orb (`mascot/`)

> **In the app since the 19:20 decision** (`docs/decisions.md`, 2026-11-28 19:20: the collaborator reversed the S53 cut of an animated mascot). The app loads `orb.js` as is through `src/components/brand/Orb.tsx`, so changes here reach the app without app changes. Where it shows and why: [`docs/design/mascot/README.md`](../docs/design/mascot/README.md).

The mascot is an **iridescent particle orb**: a round sphere of fine dots on the near-black base, with the indigo/lavender accent at its heart and violet, teal, peach and pink around its edge. It keeps its sphere shape in every mood (no wobble). The dots are placed by the golden angle (137.5°), the same Fibonacci rule as the spiral in the logo.

**Name: open.** The orb has no name yet.

It is a live `<canvas>` animation, not an SVG, so it reacts to the student:

- **Pointer:** moving the pointer over it (no click) makes the surface rise slightly toward the pointer and those dots brighten.
- **Moods** are set by the app from what it already knows about the turn, never by the model. Every change is gradual; nothing snaps.

| Mood | What it means | What the orb does | Agent state in `docs/design/mascot` |
|---|---|---|---|
| `idle` | Waiting, or the tutor is working | Slow spin; stays a calm sphere | idle, thinking |
| `wrong` | The answer or idea on the table is wrong | 22 low, soft coral spikes grow out over about half a second and sway slowly | (the mascot's misconception) |
| `corrected` | The student got it right | Fades to green over about 1.5 s, then rings of light travel from its centre to its edge (one every 1.8 s) | celebrating |

`confused` (the first version's turbulent mood) is removed. `orb.js` still accepts the name and shows the idle orb, so callers built for the first version keep working; drop it from callers when convenient.

*Prototype note:* in the Teach Kai prototype (superseded, removed in Phase 0) the moods mapped onto `BeliefStatus`: `reinforced` → `wrong`, `corrected` → `corrected`.

| File | Use |
|---|---|
| `orb.js` | The orb, as a dependency-free script. `VitruvianOrb.create(canvas, { scale, mood })` returns `{ setMood, mood, destroy }`. `scale` is the orb radius as a share of the canvas width (default 0.2). |
| `orb.html` | Demo page: the mood buttons, plus the orb at 120, 64 and 32 px. Open it in a browser. |

Notes for using it in the app:
- Size the canvas with CSS. If it has no CSS size, `create()` fixes it at its first measured size so it can't keep growing on high-DPI screens; this needs the canvas to be laid out when `create()` runs (React's `useEffect` is fine).
- It respects `prefers-reduced-motion`, live (the orb holds still, switches moods instantly, shows no light waves and only redraws when something changes), and stops drawing while it is off-screen. Without `ResizeObserver` (e.g. jsdom in Vitest) it still starts.
- The number and size of the dots scale with the drawn size, so it still reads at avatar size. At 32 px the spikes barely show; use 64 px or more where the mood matters.
- Call `destroy()` when the canvas unmounts; it also clears the canvas.
- Its colours stay inside its canvas and never become UI tokens (`docs/design/design-system/README.md`, "Where two sources meet").

The orb is our own design. Don't copy existing characters or product mascots.

## Regenerating

All SVGs come from `generate.mjs`, which draws them from shared geometry: a 200×200 viewBox for the illustration, with the circle centred on the navel at (100, 96), r = 84, the square from 30 to 170, the head from y = 37 and the feet at y = 180. To change colours, the slogan or a pose, edit the script and rerun it from the repo root:

```sh
node branding/generate.mjs
```

With no argument it writes next to the script (into `branding/`). Pass a folder to write somewhere else.

This overwrites the files in `logo/` and `illustration/`. The mascot in `mascot/` is hand-written and not generated.
