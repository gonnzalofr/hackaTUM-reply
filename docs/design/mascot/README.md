# Agent mascot

Owner: **unassigned**; the orb is Jaime's proposal (`branding/`). **The collaborator proposes using the orb in the app** (decision 2026-11-28 19:20, reversing the S53 cut; Jaime to confirm the branding status): the app uses `branding/mascot/orb.js` as is through `src/components/brand/Orb.tsx`. Base look: [design-system](../design-system/README.md).

## Settled
- A mascot is wanted: an orb or a pixel character, animated, humanoid also floated (whiteboard, S39, meeting notes).
- While the tutor thinks, the **orb** shows (calm `idle` mood; the turbulent `confused` mood was removed on 2026-11-29) next to a shimmering "Thinking…", then "Worked for N sec" (design session, C18; replaces the three dots of the meeting notes).
- ~~No animated mascot in the event scope (S53 cut).~~ Superseded 2026-11-28 19:20: the orb is in.
- Orb, pixel character or humanoid: the orb, an iridescent particle orb with moods (idle, wrong, corrected; `confused` removed 2026-11-29 and kept only as an alias of idle); prototype and API in [`branding/mascot/`](../../../branding/README.md#mascot-the-orb-mascot).
- Owner: Jaime (design director). Whether a mascot is worth building before the pitch is no longer open: it is built and in.

## Interface
The app uses `src/components/brand/Orb.tsx` (wrapping `branding/mascot/orb.js`). It appears in the session view while the tutor works and next to tutor messages, and appear in the demo video, with no change to the loop: the UI already knows when a turn is running from the SSE stream.

## First tasks
None: the orb is built and wired in (`src/components/brand/Orb.tsx`). Later changes to its look or moods are design-system work.
