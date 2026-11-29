# Agent mascot

Owner: Jaime (branding owner); the orb is his (`branding/`). **The collaborator proposed using the orb in the app** (decision 2026-11-28 19:20, reversing the S53 cut; Jaime to confirm the branding status): the app wraps `branding/mascot/orb.js` in `src/components/brand/Orb.tsx`. Base look: [design-system](../design-system/README.md).

## Settled
- A mascot is wanted: an orb or a pixel character, animated, humanoid also floated (whiteboard, S39, meeting notes).
- While the tutor thinks, the **orb** shows (calm `idle` mood; the turbulent `confused` mood was removed on 2026-11-29) next to a shimmering "Thinking…", then "Worked for N sec" (design session, C18; replaces the three dots of the meeting notes). Wired in `src/features/session/Transcript.tsx`; also in the design gallery (`/debug/gallery`).
- ~~No animated mascot in the event scope (S53 cut).~~ Superseded 2026-11-28 19:20: the orb is in.
- Orb, pixel character or humanoid: the orb, an iridescent particle orb with moods (idle, wrong, corrected; `confused` removed 2026-11-29 and kept only as an alias of idle); prototype and API in [`branding/mascot/`](../../../branding/README.md#mascot-the-orb-mascot).
- Owner: Jaime (design director). Whether a mascot is worth building before the pitch is no longer open: it is built and in.

## Interface
`src/components/brand/Orb.tsx` wraps `branding/mascot/orb.js` and is shown in the session view while the tutor works (`src/features/session/Transcript.tsx`: the orb in the turbulent mood next to "Thinking…", then "Worked for N sec") and in the design gallery. No change to the loop: the UI knows when a turn is running from the SSE stream. Not done: the orb next to finished tutor messages.

## First tasks
1. ~~Wire the orb into the session view in place of the three dots.~~ Done (main #68). Later changes to its look or moods are design-system work.
