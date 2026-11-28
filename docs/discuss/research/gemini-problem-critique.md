## 1. Critique of Claude's Pruning

Claude's cut from 32 to 13+3 is disciplined, and the citations are solid. It still has **four bad merges, one misdiagnosed boundary, and three meaningful losses**.

### Wrongly merged
- **P6 (7 + 8 + 19) mixes two orthogonal axes: *scaffolding* and *granularity*.** Giving Socratic questions before foundations (8) is a *scaffolding* error; interrogating every atomic step (19) is a *resolution/cadence* error. Even when the mode is right, the wrong chunk size exhausts the learner. Because the collaborator is now making **resolution** a first-class design axis, burying grain-size mismatch inside generic "state mismatch" weakens traceability.
- **P9 (11 + 29) commits a category error.** Memorizing templates (11) is a *learner behavior*. Modeling STEM knowledge as verbal sentences without process-to-object reification (29) is an *epistemic design flaw*. A student can follow every proposition in a derivation and still fail to reify a procedure into an object they can reason with.
- **P12 (22 + 23 + 31) lumps three distinct things together.** "Courses don't connect" (half of 23) is a **structural topology** problem—it belongs in P1, not forgetting. And **memory decay** (22, 31) is distinct from **session amnesia** (the tool restarting from zero, 23): a persistent learner model fixes amnesia without fixing forgetting, and spaced practice fixes forgetting without connecting courses.

### On Claude's doubt: keep P9 and P10 separate
Claude is wrong to worry P9 and P10 are one problem. They require **different product mechanisms**:
- **P9 (structure & why)** is failing to understand *why* Dijkstra works or *when* it breaks even when Dijkstra is named on screen. Mitigated by causal explanation, boundary probing, and Teach-Kai.
- **P10 (transfer / blank canvas)** is failing to *recognize* a shortest-path structure inside an unlabeled problem—even if you already understand Dijkstra cold. Mitigated *only* by interleaved, unlabeled practice.

Fixing P9 does not fix P10. Keep them distinct.

### Still overlapping or awkwardly placed
- **P13 (Answer-giving AI replaces thinking)** is not a problem of *conventional* university learning; it is the primary failure mode of *AI learning tools*. Move it into the Risks/Guardrails bucket—it sits right next to R2 and R3.
- **P4 (5 + 17 + 18)** merges *upstream diagnosis* (5: not knowing where a student stands before teaching) with *downstream feedback* (17, 18). Keep P4 tightly focused on feedback/error-localization, and let upstream calibration sit explicitly with P3/P6.

### Lost in the pruning
1. **Vague goals (2) disappeared into "logistics" (P2).** Novices don't just lack a study schedule; they literally cannot decompose what "understanding Fourier transforms" even consists of. That directly motivates the collaborator's segmentation/resolution framing—keep it visible.
2. **Failure boundaries (Lakatos).** Nowhere does the list name that conventional teaching teaches the *happy path* of formulas without the broken assumptions and limiting cases that define where they hold. Fold this explicitly into P5 (our revised P9).
3. **A brand-new risk from the collaborator's latest decisions: *friction escape*.** Letting students freely pick their resolution and switch between "lecture" and "Socratic" at any moment collides head-on with Deslauriers et al. (2019): students mistake lower-friction lecture mode for better learning and will systematically flee productive struggle. If switching is frictionless, your own UI will quietly sabotage learning.

---

## 2. Is the "Problems vs. Risks" Split Right?

**Yes—it is the sharpest architectural move in Claude's list.** Keep it, and sharpen the semantics:

- **Problems** justify *building a capability* ("we add linked visuals to mitigate P4").
- **Design Guardrails (Risks)** justify *imposing a constraint or veto* ("we cap detour depth and require a return-synthesis to mitigate R2").

Without a dedicated Guardrails bucket, teams ship additive features while silently recreating chatbot offloading, rabbit-hole disorientation, and cinematic fluency. The only cleanup needed: move **P13 (cognitive offloading)** out of "conventional learning" and into Guardrails alongside **friction escape**, so the first bucket is purely *why existing learning fails* and the second is purely *how our own AI architecture can fail*.

---

## 3. How to Group the List

Since the list's job is **feature-to-problem traceability** (every feature or rule cites the problem it mitigates):

- **Don't group by stage of the learning process** (orientation $\to$ diagnosis $\to$ first contact $\to$ practice $\to$ retention). That smuggles the linear syllabus straight back into your architecture. Diagnosis, doubts, and feedback do not live in one stage; they fire continuously. Stage grouping also nudges teams toward rigid, sequential wizard screens.
- **Don't group by root cause** (medium, pacing, incentives). Root causes explain *why universities are broken*, not *what your system must do*. "Static medium" causes disconnected visuals, stranded doubts, and delayed feedback—three unrelated engineering subsystems.
- **Group by *Functional Pillar of the Cognitive Loop*** (four problem pillars + one guardrails pillar):
  1. **Orientation & Structure** *(scoping, topology, motivation)*
  2. **Comprehension & Mental Models** *(representations, deep structure, misconceptions, doubts)*
  3. **Adaptation, Calibration & Feedback** *(self-judgment, scaffolding/resolution, error localization)*
  4. **Transfer & Retention** *(unlabeled recognition, forgetting, continuity)*
  5. **Design Guardrails** *(offloading, disorientation, polish-without-effort, hallucination)*

This axis is non-linear and maps cleanly onto product subsystems and design rules—every feature or constraint cites a pillar and an ID without pretending learning happens in sequential chapters.

---

## 4. Final Proposed List (12 Problems + 4 Guardrails)

### I. Orientation & Structure
- **P1. Line instead of landscape:** Sequential chapters and siloed courses hide the web of relationships and recurring structures across technical fields.
- **P2. Unscoped goals and learner-borne logistics:** Novices cannot decompose what mastering a topic requires, yet must still choose the goal, sequence, and sources themselves.
- **P3. Concepts without genesis:** Ideas arrive as finished definitions and theorems rather than emerging from the problem or failure that made them necessary.

### II. Comprehension & Mental Models
- **P4. Disconnected representations:** Equations stay severed from visual geometry, physical meaning, and alternative perspectives, leaving formalisms empty.
- **P5. Procedures without structure or limits:** Students memorize surface templates without knowing why they work, where their assumptions break, or how to treat a process as an object to think with.
- **P6. Hidden, context-dependent misconceptions:** Broken intuitive models survive correct procedural execution and resurface unpredictably when the framing shifts.
- **P7. Stranded doubts:** Fixed lectures and rigid lesson paths leave nowhere to unpack a confusion or explore a conceptual insight when it arises.

### III. Adaptation, Calibration & Feedback
- **P8. Blind self-assessment:** Familiarity and smooth derivations create an illusion of understanding, leaving weaker learners systematically overconfident.
- **P9. Mismatched scaffolding and resolution:** Instruction either re-explains what is held, questions what was never introduced, or traps the learner at the wrong chunk size.
- **P10. Late, output-only feedback:** Delayed grading flags wrong final answers without localizing which reasoning step broke.

### IV. Transfer & Retention
- **P11. Cued practice and the blank-canvas gap:** Chapter-labeled, blocked exercises strip away the hardest engineering skill—recognizing which concept applies in an unlabeled problem.
- **P12. Ephemeral, amnesic learning:** Understanding decays quickly without delayed retrieval, while tools optimize single-session epiphanies and restart from zero next time.

### V. Design Guardrails (Risks Our Own Product Must Not Create)
- **R1. Cognitive offloading and friction escape:** Answer-giving AI—or frictionless switching from effortful Socratic work into passive explanation—replaces the struggle that builds memory.
- **R2. Unbounded exploration:** Free branching without a visible spine and synthesis-on-return causes cognitive overload and disorientation.
- **R3. Polish without effort:** Smooth prose and cinematic animations inflate perceived understanding without changing mental models.
- **R4. Hallucinated authority:** A subtly wrong AI derivation, diagram, or simulation actively installs a durable misconception.
