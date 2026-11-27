# Path analysis: choosing our direction and problem

The team has not chosen a direction yet. This is the framework for choosing one together. It holds no scores or recommendations on purpose: we fill it in as a team so nobody's first idea anchors the rest.

**Decide by:** Saturday 2026-11-28, before hackaTUM's **project registration deadline at 10:00** (hack.tum.de; confirm on site). Submission is **Sunday 10:00**, pitches run 10:15–12:30, and the finals and awards 14:00–16:30.

Sources: brief [`challenge.md`](../challenges/reply-ai-on-campus/challenge.md), tracks [`pitch-deck.md`](../challenges/reply-ai-on-campus/pitch-deck.md), prizes and access [`deep-dive.md`](../challenges/reply-ai-on-campus/deep-dive.md).

## 1. Hard filters (a candidate that fails one is out)

1. **In scope:** it is about how students learn, how teachers teach or how learning is assessed. Admin and logistics are out (enrolment, fees, timetables, rooms, campus services, transport).
2. **Our university:** a real course and a real moment at **TU/e** that one of us lived through. The brief: "One course, one exam, one precise moment beats 'all students everywhere'."
3. **Full loop:** the prototype can run **challenge → action → feedback → reflection → progress**, the learner actively does something (solve, explain, decide, create, practise), and the AI does more than answer questions ("a simple chatbot ... may not be enough").
4. **Two outcomes:** at least two learner inputs or paths that visibly lead to different experiences.
5. **Buildable:** four people can make one complete interaction work by Sunday 10:00, including deployment and a testing round.
6. **Needs AI:** "Would this still work without AI? If yes, you probably don't need it." We can name the non-AI baseline (checklist, search page, fixed feedback bank, rule-based workflow) and say what AI does better.

## 2. Scoring (1–5 per criterion, weighted)

| Criterion | Weight | Scores high when... (from the brief) |
|---|---|---|
| Creativity & Innovation | 40% | It changes what is possible, not just speeds up today's process. It is specific and surprising, not a generic tutor chatbot. |
| Impact | 20% | A precisely named user has a real, frequent pain. We can say what evidence would show it works, and we observed some of it. |
| Technical | 20% | The AI actively shapes the experience (adapts, simulates, detects mistakes, picks the next challenge), with guardrails in code, structured memory and logs. A Level 3 bonus fits naturally. |
| Effective Presentation | 20% | The jury can repeat the idea in their own words after 3 minutes, and the demo shows the loop and two outcomes without explanation. |

**Weighted score** = 0.4·C + 0.2·I + 0.2·T + 0.2·P (max 5).

### Judge gates: every candidate needs an answer to each

| Question | What a weak answer looks like |
|---|---|
| Is this genuinely new, or just faster? | "Students get answers faster." |
| Does it help someone think, or think for them? | The AI produces the work product (the essay, the solution, the summary). |
| Who benefits, and who might be left out? | "Everyone." No mention of access, language, disability, students without devices. |
| What are the risks? | No answer on who owns the student data, what happens when the tool is down the night before the exam, or who lacks reliable access. |

## 3. The three paths

Reply's taglines are the language judges listen for; use them in the pitch.

| Path | Reply's tagline and description | Brief's examples | Questions we must answer for this path |
|---|---|---|---|
| **Teaching** | *Catch Confusion Before the Exam!* Turn student questions, errors and uncertainty into timely teaching action. | After-class Q&A on lecture content; turning last year's slides into a draft of the new course; a digital-twin lecturer available 24/7. | Who is the teacher-user, and can we reach a lecturer or TA at the venue to test? How does a teacher get value in a 3-minute demo? Do we need two user types (students and teacher)? |
| **Learning** | *Don't Just Solve It. Learn It!* Help students master difficult problems without taking over the thinking. | Practice that adapts to what you keep getting wrong; an oral-exam simulator that pushes back on shaky reasoning. | How is ours different from the many AI tutors judges have seen? Where exactly does the AI stop helping so the student still thinks? |
| **Assessment** | *Show Your Reasoning, Not Just Your Output.* Better ways for students to demonstrate understanding, decisions and progress in an AI-enabled university. | Essay feedback that explains why an argument fails; a readiness check that says which gaps still matter. | Who trusts the assessment (student, lecturer, examiner)? How do we show it is fair and hard to game? |

### Path matrix (team fills in: average of the four individual scores)

| Path | Creativity (40) | Impact (20) | Technical (20) | Presentation (20) | Weighted | Strongest candidate idea |
|---|---|---|---|---|---|---|
| Teaching | | | | | | |
| Learning | | | | | | |
| Assessment | | | | | | |

## 4. Pain-point inventory (do this first: 10 minutes each, alone)

Write moments, not topics: "the night before the Signals & Systems exam I could do the transforms but didn't know which one to use" beats "Fourier is hard".

| Who | Programme (TU/e) | Course | The moment (when, what happened) | Why it hurt | Who else has it |
|---|---|---|---|---|---|
| Daniel Tárraga | Applied Physics + Mathematics | | | | |
| Jaime Blanchard | Electrical Engineering | | | | |
| Gonzalo Ferrero | Electrical Engineering | | | | |
| Bartolomé Lanjarín | Electrical Engineering | | | | |

## 5. Candidates

| # | Name | Path | One line | Proposed by | Passes filters? | Weighted score |
|---|---|---|---|---|---|---|
| 1 | Prove It | Learning / Assessment | The student explains why an algorithm works; an AI examiner checks it against key claims written by the teaching team and asks one Socratic follow-up. Already scaffolded in `main` (#3). | Claude, when the kickoff idea field was empty (see `TASKS.md` → Blockers) | Filter 2 open: it targets TUM informatics (GAD); our team is TU/e EE and physics | |
| 2 | | | | | | |
| 3 | | | | | | |

### Idea card (copy for each shortlisted candidate)

These fields are the Level 1 deliverables, so the winning card becomes our Level 1 story and pitch.

```markdown
### <Name>: <one line>
- **Path:** Teaching / Learning / Assessment
- **Problem and context:** what is difficult, in which TU/e course, at which moment of the year, and why it matters.
- **Target user:** who exactly (programme, year, situation), and who uses it day to day.
- **Idea:** how it works, in plain words.
- **Why AI:** the non-AI baseline, and what AI does that the baseline can't.
- **Concrete scenario:** one realistic moment, step by step: what the user does, what happens next.
- **Loop:** challenge → action → feedback → reflection → progress, one line each.
- **Two outcomes:** input/path A leads to ...; input/path B leads to ...
- **Expected benefit and evidence:** what changes for whom; what we would measure; what we can observe by Sunday.
- **Judge gates:** new or faster? / think with or think for? / who is left out?
- **Risks:** data ownership, outage before the exam, access.
- **Level 3 bonus that fits:** adaptation / multi-agent / integration / structured outputs / lean AI.
- **Demo in 3 minutes:** what the jury sees.
- **Build risk:** the hardest part, and what we cut if it fails.
```

## 6. How we decide (about 90 minutes)

1. **Inventory** (10 min): everyone fills section 4 alone.
2. **Generate** (20 min): each pain point becomes one or more candidates in section 5, on any path.
3. **Filter** (10 min): drop what fails section 1.
4. **Card** (20 min): write the idea card for the top 3–4.
5. **Score** (10 min): everyone scores each shortlisted card alone (section 2), then we average.
6. **Discuss** (15 min): only the largest disagreements, then pick. Record the choice and its reason in [`decisions.md`](decisions.md).
7. **Commit:** the winning card replaces "The problem" in `README.md` and "Goal & primary demo journey" in `CLAUDE.md`; then roles are assigned ([`roles.md`](roles.md)).
