# Agent mascot

Owner: **unassigned**. Built last, only if time remains. Base look: [design-system](../design-system/README.md).

## Settled
- A mascot is wanted: an orb or a pixel character, animated, humanoid also floated (whiteboard, S39, meeting notes).
- For now the tutor shows **three dots while thinking**; function before form (meeting notes).
- No animated mascot in the event scope (S53 cut).

## Interface
Folder `src/components/mascot/` (not created). It would replace the three dots in the session view and appear in the demo video, with no change to the loop: the UI already knows when a turn is running from the SSE stream.

## First tasks
None until the demo path is green and an owner exists.

## Open questions
- Owner, and whether it is worth doing before the pitch.
- Orb, pixel character or humanoid. **Proposed:** an iridescent particle orb with moods (idle, wrong, confused, corrected); prototype and API in [`branding/mascot/`](../../../branding/README.md#mascot-the-orb-mascot). Still cut for the event (S53); this only answers the look if it is ever built.
- Which states it needs (idle, thinking, asking, celebrating) if built.
