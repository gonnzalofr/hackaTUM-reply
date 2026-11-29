# Follow-up: critique a pruned problem list

Same topic as your essay. Read-only, no files written. Time cap 15 minutes. Put the whole answer in your final message, then send `worker_done` (`--subject "Problem list critique" --outcome succeeded`).

## What the collaborator (team lead) settled after reading your essay

- He agrees with your critiques of: "feels obviously true" as the finish line, the tree as the knowledge structure, the passive second brain, passive 3Blue1Brown-style video, and front-loaded interrogation. He agrees with your mode critique (user-facing modes vs tutor moves) and with "one concept has no single state".
- His own framing of learning: a big step is segmenting knowledge into the individual elements needed to reach full understanding of the goal; between concepts you can go deeper and raise the **resolution** of your understanding as you go. The student chooses the resolution level (bigger or smaller pieces), and the AI breaks the content up accordingly.
- The AI starts by calibrating what the student actually knows in the field.
- Answer feedback: adopt the reference tutor's simple way (reveal the answer after a multiple-choice question; for open answers, say what was misunderstood and maybe ask reflective questions). Building something more sophisticated may be too much; to be studied.
- Modes to study: "learn with explanations / lecture" and "Socratic", and the student can switch between them at any time.
- He agrees with most problems in the list but wants similar ones folded together into a curated list. Which problems are central comes later.

## The original list (32 items, for reference)

1 No map of the landscape · 2 Vague goal · 3 Unknown unknowns (illusion of explanatory depth) · 4 Miscalibration · 5 Diagnosis late and coarse · 6 Misconceptions survive correct procedures · 7 One pace for everyone · 8 Questions before foundations · 9 Abstractions without a picture · 10 The answer arrives before the question · 11 Memorising patterns instead of understanding · 12 Linear learning, concepts never tied together · 13 The three layers (maths, abstraction, physical) stay apart · 14 Only one perspective / interpretation · 15 Doubts have nowhere to go · 16 Free exploration gets lost · 17 Feedback checks output, not reasoning · 18 Feedback is slow · 19 Too much checking · 20 Blocked practice gives away the method · 21 Knowledge doesn't transfer · 22 Forgetting · 23 Every session starts from zero; courses don't connect · 24 The student carries the logistics · 25 Answer-giving AI replaces thinking · 26 AI content can be wrong · 27 Textbooks present finished results (your axiomatic inversion) · 28 Illusion of fluency · 29 Knowledge modelled as sentences only (no process-to-object reification) · 30 Understanding is context-dependent · 31 Tools optimise the session, not retention · 32 The blank canvas (uncued recognition)

## Claude's pruned list: 13 problems + 3 risks our own design must not create

Problems in conventional learning:

- **P1. Knowledge arrives as a line, not a landscape.** Chapters in sequence and courses in silos; the student never sees the web around a topic or that the same structure recurs across courses. (merges 1, 12)
- **P2. The student carries the logistics.** Defining the goal, choosing the order, the next step and the sources is left to the learner. (2, 24)
- **P3. Students can't judge their own understanding.** Familiarity and following a derivation feel like understanding; overconfidence is concentrated in the weakest students. (3, 4, 28) Evidence: Rozenblit & Keil 2002; Hacker et al. 2000.
- **P4. Feedback is late, coarse and checks only the output.** A grade days later says "wrong", not which link in the reasoning broke. (5, 17, 18)
- **P5. Wrong mental models hide behind correct procedures** and surface only in some contexts. (6, 30) Evidence: Hake 1998; diSessa 1993.
- **P6. Guidance doesn't match the learner's state.** Lectures re-explain what some already hold and rush others; Socratic tools question what was never introduced; per-step checks interrogate what is already held. (7, 8, 19) Evidence: Kalyuga et al. 2003; Kirschner, Sweller & Clark 2006.
- **P7. Concepts arrive without the problem that made them necessary.** Definition → theorem → proof instead of problem → failure → need. (10, 27)
- **P8. Abstractions stay disconnected from their pictures, physical meaning and other interpretations.** The equation never visibly does anything; one derivation, one reading. (9, 13, 14) Evidence: Beichner 1994; Mayer 2009.
- **P9. Students memorise templates instead of understanding why.** They run the procedure but cannot explain it or treat it as an object to think with. (11, 29) Evidence: Chi, Feltovich & Glaser 1981.
- **P10. Knowledge doesn't transfer to unlabelled problems.** Blocked, labelled practice means students never learn to recognise which concept applies. (20, 21, 32) Evidence: Rohrer & Taylor 2007.
- **P11. Doubts have nowhere to go.** Lectures can't stop, planned paths are fixed. (15) Evidence: Graesser & Person 1994 (0.17 questions per student-hour in class vs 26.5 in tutoring).
- **P12. Learning isn't kept.** Forgetting after cramming; nothing carries over between sessions or courses; tools optimise the in-session "aha". (22, 23, 31) Evidence: Roediger & Karpicke 2006; Cepeda et al. 2006.
- **P13. Answer-giving AI replaces the thinking.** (25) Evidence: Bastani et al. 2025.

Risks our own design must not create:

- **R1. Exploration gets lost** (branching without a way back). (16) Evidence: DeStefano & LeFevre 2007.
- **R2. AI-generated content is wrong** (a wrong visual installs a wrong model). (26) Evidence: TheoremExplainAgent, Ku et al. ACL 2025.
- **R3. Polish without effort** (beautiful explanations and visuals inflate confidence without learning). (from 28 and your Muller point)

Claude's open doubt: P9 and P10 may be one problem (cause and consequence). It kept them apart because P9 is the collaborator's central point.

## What we want from you

1. Critique the pruning: anything wrongly merged (two different problems forced together), anything still duplicated, anything lost from the original 32 or from your essay. Propose concrete merges, splits or rewordings.
2. Is the split between "problems in conventional learning" and "risks our design must not create" right?
3. **Grouping** (the collaborator asked for your view): should the curated list be organised by **stage of the learning process** (orientation, diagnosis, first contact, building understanding, exploration, feedback, practice, retention) or by **root cause** (e.g. the medium, pacing, structure, feedback, incentives)? Or another axis? Argue it, keeping in mind the list's purpose: every feature or rule in the product must cite the problem it mitigates.
4. Give your final proposed list: one line per problem (name + one-sentence statement), in your proposed grouping.

Be direct and opinionated. Under 1200 words.
