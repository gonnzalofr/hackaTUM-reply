# Problems and guardrails

The problems in conventional learning that Vitruvian is built against, and the risks its own design must not create. Wording is from the problem-definition session ([archive](../discuss/2026-11-27-problem-definition.md)); the collaborator accepted the list as it stands (S1) and has not yet said which problems are central. A **problem** justifies building a capability; a **guardrail** justifies imposing a constraint.

Each entry says what addresses it, with a link to the doc that holds the detail, and what evidence backs it. "Not addressed in MVP" means no decision targets it. The assignment of studies to problems is ours: the session listed the studies without mapping them.

Evidence tags: **checked** = DOI verified against Crossref or the publisher by research agents; **unchecked** = cited by Gemini only, nobody has read the source. Do not put an unchecked citation on a slide.

## I. Orientation and structure

**P1. A line instead of a landscape.** Sequential chapters and siloed courses hide how ideas relate and the structures that recur across fields.
- Addressed: a concept map over the notes the sessions create ([knowledge base](../agent-harness/knowledge-base/README.md)); a student's roadmap grows with neighbouring concepts ([learning model](learning-model.md)). Links across subjects and zooming out into the whole landscape are later (S31); deep zoom is cut.
- Evidence: Nesbit & Adesope 2006, Rev. Educ. Res. 76(3): concept maps d=0.60; constructing one 0.82 vs studying one 0.37, high heterogeneity. doi:10.3102/00346543076003413

**P2. Unscoped goals, and the student does the logistics.** Novices cannot break down what "understanding Fourier" consists of, yet must choose the goal, the order and the sources.
- Addressed: the teacher uploads the lecture material and agrees a short roadmap per lecture; students start from it ([roadmap](../agent-harness/roadmap/README.md), [teacher platform](../agent-harness/teacher-platform/README.md)).
- Evidence: Kirschner, Sweller & Clark 2006, Educ. Psychol. 41(2): minimal guidance fails novices (a review, not an experiment). doi:10.1207/s15326985ep4102_1

**P3. Concepts without their origin.** Ideas arrive as finished definitions and theorems, not from the problem or failure that made them necessary.
- Addressed: not as a feature. The nearest things are the visual mode, which introduces a concept, and a roadmap that includes the notions and intuition a student may lack (S35). Gemini's "Orient" mode (why the idea had to exist) is not adopted.
- Evidence: none collected.

## II. Understanding and mental models

**P4. Disconnected representations.** The equation stays cut off from its picture, its physical meaning and other ways of seeing it.
- Addressed: the visual mode shows interactive scenes where the formula, the curve and a slider are linked ([visual](../agent-harness/visual/README.md)).
- Evidence: Ainsworth 2006, Learn. Instr. 16(3): DeFT framework for multiple representations, no effect size. doi:10.1016/j.learninstruc.2006.03.001 · Mayer 2009, *Multimedia Learning* ch. 12: words plus pictures, median d=1.39 (depends on the edition). doi:10.1017/CBO9780511811678.017 · Beichner 1994, Am. J. Phys. 62(8): students struggle to read kinematics graphs. doi:10.1119/1.17449

**P5. Procedures without structure or limits.** Templates are memorised without knowing why they work, where their assumptions break, or how to treat a procedure as an object to think with.
- Addressed: partly, by Socratic multiple-choice questions whose wrong options are known misconceptions, followed by follow-ups that attack the chosen misconception, preferably a concrete case where it visibly breaks (a generator preference, #36) ([socratic](../agent-harness/socratic/README.md)). No feature targets "where the assumptions break" in general.
- Evidence: Chi, Feltovich & Glaser 1981, Cogn. Sci. 5(2): novices sort problems by surface features, experts by principle (small N). doi:10.1207/s15516709cog0502_2 · Sfard 1991 (reification): **unchecked**.

**P6. Hidden misconceptions that depend on context.** Wrong models survive behind correct procedures and resurface when the framing changes.
- Addressed: partly. Every student answers the professor's foundational multiple-choice questions, where each wrong option maps to a known misconception, and every answer carries a confidence rating ([socratic](../agent-harness/socratic/README.md), [learning model](learning-model.md)). Teacher-written common mistakes exist in Jaime's practice spec, whose adoption is open ([practice](../agent-harness/practice/README.md)).
- Evidence: diSessa 1993, Cogn. Instr. 10(2-3): knowledge in pieces, p-prims (theory, no effect size).

**P7. Doubts with nowhere to go.** Fixed lectures and rigid lesson paths leave no room to unpack a confusion or follow an insight.
- Addressed: a struggling student's roadmap gains the neighbouring concepts; the student can switch mode at any time and ask for a higher or lower level ([learning model](learning-model.md)). Free exploration beyond the lecture is later (S31).
- Evidence: Graesser & Person 1994, Am. Educ. Res. J. 31(1): 0.17 questions per student-hour in class against 26.5 in tutoring. doi:10.3102/00028312031001104

## III. Adaptation, calibration and feedback

**P8. Students cannot judge their own understanding.** Familiarity and smooth derivations feel like understanding; the weakest students are the most overconfident.
- Addressed: the confidence rating is stored with every answer, and a wrong answer given at high confidence feeds the proposed struggle signal ([roadmap](../agent-harness/roadmap/README.md)). A calibration display for the student is not decided. The teacher's readiness overview is in the MVP scope ([teacher platform](../agent-harness/teacher-platform/README.md)).
- Evidence: Rozenblit & Keil 2002, Cogn. Sci. 26(5): illusion of explanatory depth, 12 studies. doi:10.1207/s15516709cog2605_1 · Hacker et al. 2000, J. Educ. Psychol. 92(1): overconfidence concentrated in the lowest performers. doi:10.1037/0022-0663.92.1.160 · Deslauriers et al. 2019, PNAS (feeling of learning): **unchecked**.

**P9. The wrong kind of guidance.** Re-explaining what is held, or questioning what was never taught.
- Addressed: the student chooses the mode; the visual mode introduces, the Socratic mode then finds the gaps, a right answer moves on at once, and nothing already mastered is re-drilled ([learning model](learning-model.md)).
- Evidence: Kalyuga, Ayres, Chandler & Sweller 2003, Educ. Psychol. 38(1): expertise reversal. doi:10.1207/s15326985ep3801_4 · Sinha & Kapur 2021, Rev. Educ. Res. 91(5): productive failure g=0.36 over 53 studies, only when followed by instruction. doi:10.3102/00346543211019105 · Chi & Wylie 2014 (ICAP): **unchecked**.

**P10. The wrong grain size and rhythm.** Pieces too big or too small, checks too frequent.
- Addressed: a high-level roadmap that skips the obvious, a per-student expansion on struggle, a level up or down on request, and no question after every step ([learning model](learning-model.md)). The student's own choice of resolution through zooming is cut.
- Evidence: none collected.

**P11. Late feedback that checks only the output.** A grade days later says "wrong" without locating which step broke.
- Addressed: every check and Socratic question is answered in the session; practice feedback per part of a solution is in Jaime's spec, whose adoption is open ([practice](../agent-harness/practice/README.md)).
- Evidence: none collected beyond the tutoring figures below.

## IV. Transfer and retention

**P12. Practice gives away which method to use.** Labelled, blocked exercises skip recognising which concept applies to an unlabelled problem.
- Addressed: partly. Practice mode runs on the teacher's past exams (S19, [practice](../agent-harness/practice/README.md)); no decision asks for unlabelled or interleaved sets.
- Evidence: Rohrer & Taylor 2007: interleaved 63% vs blocked 20% after a week (N=18, small). Chi et al. 1981 above.

**P13. Forgetting.** Understanding decays without spaced recall.
- Addressed: not in MVP. The tutor has no flashcards; they are on the skip list and whether they come back for this problem is open ([core loop](../agent-harness/core-loop/README.md)).
- Evidence: Roediger & Karpicke 2006: testing 61% vs restudy 40% after a week. Cepeda et al. 2006: spacing meta-analysis. Karpicke & Blunt 2011, Science (retrieval beats concept mapping): **unchecked**.

**P14. Tools start from zero.** Sessions do not remember each other; nothing carries over between sessions or courses.
- Addressed: what a student learns is kept as concept notes, one concept per note, and shown as a map ([knowledge base](../agent-harness/knowledge-base/README.md)). Carrying notes across courses is later (S31).
- Evidence: none collected beyond the concept-map figures under P1.

## V. Guardrails

**R1. The AI does the thinking, and students escape the effort.** Answer-giving AI, or a costless switch from effortful Socratic work to passive explanation. The collaborator's position: a tutor that gives answers is a guardrail, not a problem, since students can tell their agents not to give solutions.
- Addressed: the model never holds the right to reveal; code decides what is revealed, and Socratic and practice replies are checked for leaked answers (proposed, not agreed: [core loop](../agent-harness/core-loop/README.md)). **Open:** how mode switching is designed, given "visual first, then Socratic".
- Evidence: Bastani et al. 2025, PNAS 122(26) e2422633122: about 1,000 students; plain GPT left students with 17% lower grades once it was removed; a tutor with safeguards "largely mitigated" the harm (it did not improve results). doi:10.1073/pnas.2422633122 · Kestin et al. 2025, Sci. Rep. 15:17458: an AI tutor gave over double the median learning gain of in-class active learning, 49 vs 60 min, N=194, one Harvard physics course. doi:10.1038/s41598-025-97652-6 · Deslauriers et al. 2019, PNAS (students prefer lecture while learning less): **unchecked**.

**R2. Exploration without limits.** Branching with no visible main thread and no summary on return.
- Addressed: the lecture roadmap is the main thread, and free exploration is not in the MVP. Whether side trips close with a one-line link back is a recommendation, not a decision.
- Evidence: DeStefano & LeFevre 2007, Comput. Hum. Behav. 23(3): hypertext link choices add cognitive load (reading, not STEM). doi:10.1016/j.chb.2005.08.012

**R3. Polish without effort.** Smooth prose and cinematic animation raise confidence without changing the model.
- Addressed: visual scenes end in checks that test what was understood, and the Socratic prompts ask for a prediction before the reveal ([visual](../agent-harness/visual/README.md)).
- Evidence: Tversky, Morrison & Bétrancourt 2002, Int. J. Hum.-Comput. Stud. 57: animation is often no better than static (review). doi:10.1006/ijhc.2002.1017 · Höffler & Leutner 2007: animation d=0.37 overall, 0.40 representational, 1.06 procedural-motor; a later update gives g about 0.23 · Muller 2008 (videos raise confidence in wrong answers), Lowe 2003 and 2004: **unchecked**.

**R4. Wrong AI content.** A subtly wrong derivation, diagram or simulation installs a lasting misconception.
- Addressed: the model emits a validated JSON scene spec, never code, and numbers on screen are computed by the renderer ([visual](../agent-harness/visual/README.md)); tutoring is grounded in the teacher's uploaded material and the teacher approves the roadmap.
- Evidence: Ku et al. 2025, ACL (TheoremExplainAgent, arXiv:2502.19400): AI-generated Manim videos, where "success" meant the video was completed, not that it was correct: o3-mini 93.8%, GPT-4o 55%, Claude 3.5 Sonnet 2.1%, near zero without retries; layout errors are hard to detect from code.

## Evidence that backs the whole approach
- Hake 1998, Am. J. Phys. 66(1): Force Concept Inventory gain 0.23 in lecture vs 0.48 interactive, 6,542 students (a survey, not an RCT). doi:10.1119/1.18809
- Freeman et al. 2014, PNAS 111(23): failure 33.8% in lecture vs 21.8% active (about 1.5x), exams +0.47 SD. doi:10.1073/pnas.1319030111
- VanLehn 2011, Educ. Psychol. 46(4): human tutoring d=0.79, step-based tutoring systems 0.76; Bloom's "2 sigma" is not confirmed, so do not cite it. doi:10.1080/00461520.2011.611369
