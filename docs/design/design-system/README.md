# Design system

Owner: the collaborator. First priority after the skeleton: reusable components before screens, so the lanes build on one base. Screens that use it: [student app](../../agent-harness/student-app/README.md), [teacher platform](../../agent-harness/teacher-platform/README.md).

## Settled
- Look: **Linear.app** (as LunaBots does): minimal, futuristic, spacious. **Dark and light** themes. The generic cream colour is rejected; models without a reference produce generic designs (meeting notes, S39).
- Library: **shadcn** (whiteboard, S39). Taste reference: the collaborator's local taste library (linear entry) (the collaborator's curated entry; values there are reference, not yet tokens).
- Reusable component base first, as a priority; UI/UX foundation docs matter more than screens (S38, S39).
- Smooth transitions between contexts are a primary UX goal (S4).
- While the agent thinks: three dots, function before form (meeting notes).
- The visual box where the AI draws is part of the design; its stage palette and tokens belong to [visual](../../agent-harness/visual/README.md).

## Reference points from the taste entry (not decisions)
Near-black ground `#08090a` (never pure black) with raised surfaces one or two steps lighter; 4 px base unit; 8 px radius; Inter for body; one brand accent (indigo `#5e6ad2`), with a second accent reserved for one live element.

## Interface
- Folders: `src/components/ui/` (primitives), `src/index.css` (tokens, themes). Mode cards use these components and never restyle them.
- Deliverables: tokens, both themes, shadcn primitives, app shell with the role switch, a components gallery page (also used to check cards in both themes).

## First tasks
1. Tokens and themes; shell with Teacher and Student buttons.
2. Question card, roadmap node, session message list, note card.
3. Gallery page.

## Open questions
- Exact palette and type scale (the reference values are Linear's, ours are not chosen).
- Whether the proposed orb mascot may use colours beyond the single indigo accent (an iridescent violet/teal/peach/pink edge, coral `#EB5757` for wrong, green `#4CB782` for corrected), perhaps as the "second accent reserved for one live element". Proposal: [`branding/`](../../../branding/README.md#colour).
- Whether the visual stage follows the app theme or stays dark in both.
- Accessibility targets (contrast, reduced motion); visual research proposes 3:1 for graphics and 4.5:1 for text.
