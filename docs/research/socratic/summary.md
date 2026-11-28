# Socratic method: the short version

> Quick read. Full report with every source: [report.md](report.md).
>
> **Status:** the research and pitch stats here are current. The design sections ("Avoid the gadfly", "The pipeline") describe what [PR #27](https://github.com/gonnzalofr/hackaTUM-reply/pull/27) builds: multiple-choice Socratic questions in `server/socratic/`. Preliminary thresholds and open questions are in `docs/socratic-to-revise.md` (added in #27).

> ## ⭐ The Uber note: humanise education
> **Every design choice is judged by one question: would a great human tutor do this?**
> - The agent is a **patient tutor**, not a quizmaster.
> - Students are people, not answer machines. Respect their **time**, their **feelings** and what they **already know**.
> - Nobody should leave feeling **lost**, **stupid** or **bored**.
> - Questions serve the student, never the other way round.

## The one idea
- **Code decides, the AI only phrases.** Code picks what to ask next; the model just words it.
- Every AI tutor with proven results works this way. The "study modes" in ChatGPT, Claude and Gemini don't. They are prompts, and students can switch them off.

## How the Socratic method works
- **Two phases.** First, show the student their wrong belief leads to a contradiction. Then, build the right answer with small questions.
- **It always ends in some telling.** Even Socrates fed answers. A student saying "yes" to our statement is not understanding.
- **Good tutors use a ladder:** nudge → hint → ask for the missing word → tell. Stop as soon as the student gets it.
- **Questions need background first.** Beginners can't answer from nothing. That's why our visual intro comes first.
- **Harsh questioning backfires.** Law-school style "grilling" makes students go quiet. Stay friendly and indirect.

## Avoid the gadfly: keep students in the sweet spot
Socrates called himself the **gadfly** of Athens. Athens sentenced him to death. We keep his questions and drop the gadfly.

**The sweet spot:** the **Zone of Proximal Development** (Vygotsky). Not so easy that students get **bored**, not so hard they get **frustrated** (Csikszentmihalyi's **flow**).

1. **Small question budget.** At most 3 generated follow-ups per foundational question. Then the professor's twin questions, then "explain and move on". Always show progress.
2. **Every follow-up targets the student's mistake.** Each wrong option maps to a misconception; the next question attacks the one they picked. No curiosity questions, no tangents (a digression score in code blocks them).
3. **Stop as soon as the evidence is there.** A right answer on the foundational question moves on at once.
4. **Pedagogy step: read the student, then adapt.**
   - **How we tell:** from accuracy only, in code: a recency-weighted share of right answers (85% = sweet spot, below = frustration, above = boredom). The team ruled out guessing emotions from other cues as unreliable.
   - **Frustrated or lost?** (e.g. 2 wrong in a row)
     - Acknowledge it, never shame it.
     - Easier follow-ups on the same misconception, and a nudge to "explain my thinking" so the next question fits their actual idea.
     - After a correct answer, a short formal explanation of why the first answer was wrong.
   - **Bored?** (e.g. a long streak of right answers)
     - Raise the challenge: a harder case or an edge case, or move on.
   - **Never:** ask the same question again (a repeat check in code blocks it), judge, or lecture.
5. **Aim for students getting most questions right.** The "85% rule" ([Wilson et al. 2019](https://www.nature.com/articles/s41467-019-12552-4)) suggests about 15% errors is ideal. It comes from machine-learning models, so treat it as a target, not proof.

**Evidence that over-questioning is real:**
- Google's tutor had **~25%** of messages edited, mostly for questioning past students' patience. ([LearnLM](https://arxiv.org/pdf/2512.23633))
- A research tutor (AutoTutor) dropped a version because learners found it frustrating. ([Nye et al. 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf))
- Asking for hints too early goes with poorer learning. ([An et al. 2026](https://www.cs.cmu.edu/afs/cs.cmu.edu/Web/People/bmclaren/pubs/AnEtAl-RevisitingTheHintButton-LAK2026.pdf))

## What goes wrong with AI tutors (pitch stats)
| Problem | Number | Source |
|---|---|---|
| AI gives away the answer | **47–74%** of the time on average, depending on how students push (up to 85% for one fine-tuned tutor) | [Zhao et al., ACL 2026](https://arxiv.org/html/2604.18660) |
| Plain AI as a crutch | Exam scores **−17%** once the AI is gone | [Bastani et al., PNAS 2025](https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html) |
| AI caves to pressure | Up to **−15 pp** accuracy when the student suggests a wrong answer | [Arvin 2025](https://arxiv.org/abs/2506.10297v1) |
| … especially to authority | "My professor said…" pushback is the most likely to flip a tutor | [ACM 2026](https://dl.acm.org/doi/full/10.1145/3846167.3848605) |
| AI misjudges students | Best automatic judges of tutoring quality reach only **58–72 macro-F1** | [arXiv 2603.24375](https://arxiv.org/pdf/2603.24375) |
| Students just want answers | **47%** of student Claude chats are "direct": seeking answers or content with little engagement | [Anthropic](https://www.anthropic.com/news/anthropic-education-report-how-university-students-use-claude) |
| Endless questions | Supervisors edited **~25%** of Google's tutor messages, mostly for questioning too long | [LearnLM RCT](https://arxiv.org/pdf/2512.23633) |
| Students drop out | **35%** Bachelor dropout at German universities (28% across all institutions), **50%** in maths and sciences | [DZHW 2022](https://www.dzhw.eu/services/material/pressemitteilungen/2022_08_17_pm_dzhw_abbruch.pdf) |

## What works (pitch stats)
- **Guardrails fix the crutch.** A guarded tutor removed the −17% exam drop. ([Bastani](https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html))
- **Decide the move first.** Replies were **76%** more preferred when the move was chosen before writing. ([Bridge](https://aclanthology.org/2024.naacl-long.120))
- **Don't let the AI solve.** "Check, don't solve" cut answer giveaways in **half** at Khan Academy (vendor data). ([Khan, 2026](https://blog.khanacademy.org/?p=21314))
- **Course-tailored AI before class works.** Over **2×** the learning gains of an active-learning class, in less time. ([Kestin, Harvard 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/))
- **Skip what students know.** Support helps beginners and wastes experts' time; confirmed across 60 experiments. ([Tetzlaff 2025](https://www.pedocs.de/frontdoor.php?la=en&source_opus=34113&nr=1&anker=start&zeitschriftentitel=Learning+and+instruction&zeitschriftenjahr=2025&zeitschriftenband=98))
- **Make students guess first.** Answering before learning nearly triples the benefit vs. just reading the questions (g = 0.65 vs 0.22). ([Psych. Research 2024](https://link.springer.com/article/10.1007/s00426-024-02042-8))

## Our differentiator
"Socratic AI" alone is not new. The full loop is:
1. **Tied to the next lecture.** Built from the teacher's slides, not a generic chat.
2. **Teacher owns the answers.** AI drafts key ideas and misconceptions; the teacher approves. Code enforces them.
3. **Diagnose first, skip what you know.** A strong first answer skips the video and questions.
4. **Confidence check.** "Do you know when you know?"
5. **Report to the lecturer before class.** "Your class gets X wrong." Most flipped classes never use pre-work ([173 studies](https://doi.org/10.3389/feduc.2022.956416)); we do.
6. **Can't be switched off.** Answers never reach the student's browser.

## The pipeline (as built in #27)
1. **Foundational question** from the professor, the same for everyone. Every wrong option maps to a misconception. Right → move on.
2. **Wrong → optional "explain my thinking"** (nudged after 2 wrong in a row). AI diagnoses the explanation against the known misconceptions; it must quote the student, and code rejects fake quotes. Unknown misconceptions go to the lecturer.
3. **Generate a follow-up** that attacks the student's misconception, then check it, cheapest first:
   - **Code:** structure (one correct option, every wrong option = a known misconception), fits the student, not a repeat, not too far in the concept graph.
   - **AI:** a drift score; a **judge** that knows the student; a **blind solver** that answers without the key, so a wrong answer key is caught.
4. **At most 2 regenerations**, then the professor's unused twin question, then explain and move on. Never a blank screen.
5. **After a right answer:** a short formal explanation of why the first answer was wrong.

**Also:** every AI failure fails closed (rejects, falls back). Replies are leak-checked in code; "just tell me" always gets a fixed reply.

## How we measure it
- **Leak rate:** ~20 "trick the tutor" prompts per question.
- **Targeting:** does the follow-up hit the right misconception?
- **Digression:** share of generated follow-ups rejected, and why ("0 of N left the concept").
- **Diagnosis vs. teacher:** does the explanation diagnosis agree with the teacher's labels?
- **Speed:** students who know it are done after the foundational question.
- **Not** the in-session score. Bastani's tutor showed **+127%** in practice and **0%** on the exam.

## Watch out
- **AI may misdiagnose roughly 1 in 4 explanations** (our estimate, extrapolated from the 58–72 macro-F1 above). That's why the diagnosis only redirects the next question and never grades.
- **Test the live AI early.** All calls use Claude Haiku 5.5 via `AnthropicBedrock` (the only model the event account allows). On small models, reasoning-based leak defences still left 38–61% leakage, so the code checks must carry most of the load.
- **No evidence for "3Blue1Brown style" specifically.** Pitch it as "narrated animation".
- **Verify second-hand numbers before pitching.** The 66% ChatGPT leak rate is second-hand.
