# Task: an opinionated, philosophical review of a learning product concept

Read-only: no edits, no commits, no files written in the repo. Time cap: 25 minutes. Use any tool you need (reading files, web search).
When done, put your whole answer in your final message, then finish with the `worker_done` command your Orca preamble gives (`--subject "Learning philosophy review" --outcome succeeded`).

## Context

A team of four students (applied physics + maths, electrical engineering) is at hackaTUM 2026 (Reply challenge "AI on Campus", judged on Creativity 40%, Impact 20%, Technical 20%, Presentation 20%). Reply's track taglines: "Show Your Reasoning, Not Just Your Output" and "Don't Just Solve It. Learn It!" (AI that helps "without taking over the thinking").

They are designing an AI learning system for **technical fields only** (maths, physics, engineering: concepts that have a mathematical form, an abstraction, and a physical/engineering meaning). They are in the research and concept-exploration phase: **nothing is decided yet**. Do not converge on an MVP; widen and deepen the thinking.

Their main inspiration is LearnHarness, an open-source "agent harness for learning". Read its theory before answering:
- `<learnharness repo>/docs/teaching-methodology.md` (the canonical theory: two knowledge states, "learning is the goal feeling obviously true", the click, knowledge as a graph, one reasoning step at a time, a check after every step, the minimal tree)
- `<learnharness repo>/README.md`

The team's current prototype (a different, earlier idea: a Socratic AI examiner, reframed as "teach a confidently wrong AI classmate, Kai") is in `<repo>` (`README.md`, `CLAUDE.md`, `docs/decisions.md`). It may or may not survive.

## What the team lead (the collaborator) said, in his words (lightly cleaned)

- "Students right now memorize patterns they don't really comprehend, not the real landscape of content around a subject. The current system doesn't enforce a deeply entangled learning behaviour; it focuses on a linear learning path. There is not only one problem; we should make a list of problems."
- "The AI has to run a really intense round of questions that really try to prove the person's understanding of a topic and all adjacent concepts, to find blind spots and gaps. At the start of every session the agent needs a clear idea of what the student knows and which ideas to cover Socratically to make everything click. This is hard to standardise across fields and sessions; we narrow it to technical fields, which share a structure: mathematical concepts, abstractions, and how they relate to physical and engineering concepts."
- On LearnHarness: "It is not good at explaining things you have had no introduction to. The teach mode is literally spamming questions all the time. The Socratic method works up to a point; if you want to learn something you cannot skip the introduction to the content. Understanding things deeply is what LearnHarness already does right." Also: "It is kind of fixed once the path is defined; if you get doubts or conceptual insights you cannot expand on them."
- "Lectures and textbooks mostly lack interactivity and don't show the concepts graphically. The ultimate way of learning would be like 3Blue1Brown videos. If AI could create such media whenever students need to understand a concept deeply, and we also do practice and deep concept connection across questions and animations, that would be the best learning product ever built."
- "A tree-like navigation of content, for the branding and the whole UX: you can change branch whenever you want to explore side concepts, or side interpretations of the same idea, and connect them back to the same vertex that goes deeper into the core concept of the lesson. Then a second brain where all sessions are stored and you see the connections between them, folding into a fractal-like structure."
- "We need to define the different modes clearly: the real use of each one, why it matters, and which problem it solves, so the experience is intuitive."
- "Every feature or rule in our system should be tied to a problem in conventional learning that it mitigates."

## What Claude (the other agent in the session) proposed so far (treat as one opinion, challenge it)

- Choose the mode per concept from a diagnosis: never seen → introduce (explanation, worked example, visual), seen but shaky → Socratic questions, held but wrong → confront with prediction + simulation, held and solid → skip or stretch. Grounded in the expertise reversal effect (Kalyuga et al. 2003), Kirschner/Sweller/Clark 2006, productive failure (Sinha & Kapur 2021: struggle first works only when instruction follows).
- Standardise the shape of a concept, not its content: formal (equation) / mechanism (why) / representation (graph) / physical (real setup), plus prerequisites and adjacent concepts. The diagnostic samples every layer and walks the prerequisite tree like a binary search.
- Interactive visuals where the equation, the curve and the physical system move together; a prediction on the visual is a check that does not feel like another question.
- Evidence: Bastani et al. 2025 PNAS (plain GPT access → 17% lower exam grades once removed; guardrails largely mitigate), Kestin et al. 2025 Sci. Rep. (AI tutor built on pedagogy: over double the median learning gain of active learning in Harvard physics).

## What we want from you

Be philosophical and opinionated. Take positions, disagree with us where you think we are wrong, and argue from learning science, epistemology and design where you can (name sources; mark anything you are unsure of). Cover:

1. **What learning actually is** in technical fields, and what the "click" is. Is LearnHarness's "the goal feels obviously true" the right terminal condition? What does it miss?
2. **The problems** with conventional learning (lectures, textbooks, problem sheets, exams, plain chatbots, LearnHarness itself) that this team should name, including ones they have not named. For each: one line on why it happens.
3. **Linear vs entangled learning:** is the tree / branching / fractal second-brain metaphor right? Where does it break (a tree is not a graph; free exploration vs cognitive load; getting lost)? Is there a better structure or metaphor?
4. **Modes:** what modes should the perfect learning product have, why each exists, and what each must never do. Push back on our four-state split if you see a better one.
5. **AI-generated visuals and animations** (3Blue1Brown-style): when do animations actually help and when do they not (e.g. the research on animation vs static graphics)? What makes a visual a tool for thinking rather than decoration?
6. **The diagnostic round:** how to find blind spots and gaps without it feeling like an interrogation, and how to standardise it across technical fields.
7. **Three to five bold, opinionated principles** you would make non-negotiable for the perfect learning product, and the one idea you think the team is missing entirely.

Write it as a direct, argued essay with headings, 1500-2500 words. English.
