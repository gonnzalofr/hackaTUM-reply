# Product plan (draft from the whiteboard)

> **Status:** draft for team review. Transcribed and structured from the whiteboard session. Anything marked *(suggestion)* or listed under **Open questions** was not on the board. Agree on it or delete it.

## Goal

**Make sure every student arrives prepared for the lecture.**

The lecturer sets the goal for each lecture. The agents help each student reach it before class, and later help them practise towards the exam.

How this maps to Reply's tracks *(suggestion)*:
- **Learning: "Don't Just Solve It. Learn It!"** covers the pre-lecture visual and Socratic agents, which help "without taking over the thinking".
- **Assessment: "Show Your Reasoning, Not Just Your Output"** covers the Socratic and Practice agents, which check the student's explanation and not just the final answer.

## Big picture

```
                 Professor
       (uploads slides/textbook, sets goals + deadlines)
                     │
        ┌────────────┼────────────┐
     Student      Student      Student
        │
   ┌────┴─────┬───────────┐
 Visual     Socratic    Practice      ← agents adapt to this student's knowledge
```

The professor lays out the **skeleton** of the course. Each student gets agents that **go deeper** where that student's knowledge is weak.

## 1. Agent harness (the skeleton)

One shared harness that every agent plugs into. It holds the course content, the lecture goals, the student's progress, and the Bedrock call.

| Agent | When | What it does | Owner |
|---|---|---|---|
| **Visual + interactive** | Pre-lecture | Explains the lecture's concepts visually (3Blue1Brown-style), step by step and interactive. | Gonzalo |
| **Socratic** | Pre-lecture | The student explains a concept, and the agent asks questions that target the weakest point. It never gives the answer. | Bart |
| **Practice** | Towards the exam | Works through exercises to practise for the exam and internalise the concepts. | TBD |
| **Teacher platform** | Before and during the course | The professor uploads content (slides, textbook, …) and sets deadlines. The system suggests content. The teacher lays out the skeleton, and the agents go deeper per student. | TBD |

**Pre-lecture** (Visual + Socratic): the goal is set by the lecturer.
**Practice**: towards the exam, going through exercises.

### How AWS fits *(suggestion)*

| Need | AWS service |
|---|---|
| All agents' reasoning (explain, question, generate exercises, visual steps) | **Bedrock** (Claude), called only from `server/` |
| Professor uploads (slides, PDFs) | **S3** |
| Courses, lecture goals, deadlines, student progress | **DynamoDB** (or start with `localStorage` / JSON for the demo) |
| Public demo URL | Small **EC2** instance, or similar |

"Training" the agents here means prompt and behaviour design (system prompts, examples, structured output), not model training. Reply provides no GPUs.

## 2. Design

- Inspiration: **Linear app** (clean, minimal, linear flow).
- **Agent mascot**: one friendly character that represents the agents.
- Component library: **shadcn/ui**. This is a new dependency, so Teammate A needs to approve it (see `CLAUDE.md`).

Owner: TBD

## 3. Marketing (demo) and pitch

- Structure of the app (high level): the big-picture diagram above.
- Decision making: why we built it this way (link `docs/decisions.md`).
- Problem → pain → solution.
- **Video (final)**.

Owner: TBD. A 3-minute pitch; scoring is Creativity 40 %, Impact 20 %, Technical 20 %, Presentation 20 %.

## Open questions

1. **Scope vs. the current build.** The repo currently implements *Prove It* (Socratic exam prep for GAD). This plan widens it to a pre-lecture platform with a teacher side. Do we keep Prove It as the Socratic agent and build around it, or restart?
2. **Owners** for Practice, Teacher platform, Design, and Marketing/Pitch (Daniel, Jaime, and who else?).
3. **Demo scope.** Which journey do we show live in 3 minutes? *(suggestion: professor uploads one lecture → student does the visual explanation → Socratic check → progress visible to the professor)*
4. **Teacher platform depth.** Should we build real uploads plus content suggestion, or show a mocked professor view?
5. **Demo topic.** Do we stay with GAD (algorithms visualise well), or pick something else?
6. **Shared contract.** The visual agent's output format (e.g. JSON animation steps) and the progress model need agreement in `src/types/contracts.ts` before people work in parallel.
