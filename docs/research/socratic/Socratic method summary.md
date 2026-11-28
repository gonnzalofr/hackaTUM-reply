# Socratic method: the short version

> Quick read. Full report with every source and the pipeline detail: [Socratic method for AI tutoring.md](Socratic%20method%20for%20AI%20tutoring.md)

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

1. **Small question budget.** About 3 questions per concept, hard cap 6. Always show progress: "2 of 3 ideas done".
2. **Every question targets a missing key idea.** No curiosity questions, no tangents. Nothing missing → stop.
3. **Stop as soon as the evidence is there.** Strong students finish in 1 turn or skip entirely.
4. **Pedagogy step: read the student, then adapt.**
   - **Frustrated or lost?** Signals: "idk", very short answers, 2 misses in a row, "just tell me".
     - Acknowledge it: "This one's tricky. Lots of people get stuck here."
     - Explain it a different way: replay the matching visual clip, use an analogy, or try a smaller concrete example.
     - Drop down the ladder: a hint, or a worked example the student then restates in their own words.
     - "Just tell me" is allowed and never shamed. It just doesn't count as mastery.
   - **Bored or disengaged?** Signals: fast correct answers, high confidence, "yes, obviously".
     - Raise the challenge: a harder case, an edge case, or applying the idea somewhere new.
     - Or skip ahead to practice.
   - **Never:** ask the same question again, judge, or lecture.
   - Signals are computed **in code** (answer length, misses, request type, confidence), not guessed by the AI.
5. **Aim for students getting most questions right.** The "85% rule" ([Wilson et al. 2019](https://www.nature.com/articles/s41467-019-12552-4)) suggests about 15% errors is ideal. It comes from machine-learning models, so treat it as a target, not proof.

**Evidence that over-questioning is real:**
- Google's tutor had **~25%** of messages edited, mostly for questioning past students' patience. ([LearnLM](https://arxiv.org/pdf/2512.23633))
- A research tutor (AutoTutor) dropped a version because learners found it frustrating. ([Nye et al. 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf))
- Asking for hints too early goes with poorer learning. ([An et al. 2026](https://www.cs.cmu.edu/afs/cs.cmu.edu/Web/People/bmclaren/pubs/AnEtAl-RevisitingTheHintButton-LAK2026.pdf))

## What goes wrong with AI tutors (pitch stats)
| Problem | Number | Source |
|---|---|---|
| AI gives away the answer | 50–85% of the time when students push | [Zhao et al., ACL 2026](https://arxiv.org/html/2604.18660) |
| Plain AI as a crutch | Exam scores **−17%** once the AI is gone | [Bastani et al., PNAS 2025](https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html) |
| AI caves to pressure | Up to **−15 pp** accuracy when the student suggests a wrong answer; "my professor said…" works best | [Arvin 2025](https://arxiv.org/abs/2506.10297v1) |
| AI misjudges students | Best automatic judges only **58–72%** accurate (F1) | [arXiv 2603.24375](https://arxiv.org/pdf/2603.24375) |
| Students just want answers | **47%** of student Claude chats ask for the answer directly | [Anthropic](https://www.anthropic.com/news/anthropic-education-report-how-university-students-use-claude) |
| Endless questions | Supervisors edited **~25%** of Google's tutor messages, mostly for questioning too long | [LearnLM RCT](https://arxiv.org/pdf/2512.23633) |
| Students drop out | **35%** Bachelor dropout in Germany, **50%** in maths and sciences | [DZHW 2022](https://www.dzhw.eu/services/material/pressemitteilungen/2022_08_17_pm_dzhw_abbruch.pdf) |

## What works (pitch stats)
- **Guardrails fix the crutch.** A guarded tutor removed the −17% exam drop. ([Bastani](https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html))
- **Decide the move first.** Replies were **76%** more preferred when the move was chosen before writing. ([Bridge](https://aclanthology.org/2024.naacl-long.120))
- **Don't let the AI solve.** "Check, don't solve" cut answer giveaways in **half** at Khan Academy. ([Khan, 2026](https://blog.khanacademy.org/?p=21314))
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

## The pipeline in 5 steps
1. **Grade.** AI checks the answer against the teacher's key ideas. Each one: covered, partial, missing, or wrong. It must quote the student; code rejects fake quotes.
2. **Decide.** Code picks the target (active misconception first, then the most basic missing idea) and the move (nudge → hint → prompt → tell).
3. **Phrase.** A second AI call words the question. It never sees the answers, so it can't leak them.
4. **Filter.** Code blocks any reply that contains answer text and swaps in the teacher's stored question.
5. **Stop.** Done when every idea is covered. Hard cap: 6 turns per concept. Being told the answer never counts as mastery.

**Also:** off-topic or "just tell me" → fixed redirect, no AI call. Any AI error → teacher's stored text, never a blank screen.

## How we measure it
- **Leak rate:** ~20 "trick the tutor" prompts per question.
- **Targeting:** does the follow-up hit the right misconception?
- **Grader vs. teacher:** do they agree?
- **Speed:** strong students done in 1 turn.
- **Not** the in-session score. Bastani's tutor showed **+127%** in practice and **0%** on the exam.

## Watch out
- **AI misdiagnoses about 1 in 4.** Show students the checklist so they can contest it.
- **Test structured output on our Bedrock client early.** AWS docs disagree on whether it works.
- **No evidence for "3Blue1Brown style" specifically.** Pitch it as "narrated animation".
- **Verify second-hand numbers before pitching.** The 66% ChatGPT leak rate is second-hand.
