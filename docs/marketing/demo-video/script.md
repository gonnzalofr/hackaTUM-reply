# Demo video script

For Jaime, who records it Sunday morning. Compact tick-list version: [`storyboard.md`](storyboard.md). Purpose and dependencies: [README](README.md).

**Length: 2:58.** The brief sets no video length; its only limit is the 3-minute pitch ("three minutes, no more"), so the video stays under 3:00. The video is also the backup if the live demo fails during the pitch.

**What the video must prove (Reply's Level 2 minimum):** a complete learning experience a juror can try (challenge, action, feedback, reflection, progress), an AI behaviour that responds to what the learner does, at least two different learner paths with different outcomes, and a clear line between what is functional and what is simulated. Rubric weights: Creativity and Innovation 40%, Impact 20%, Technical 20%, Effective Presentation 20% ([problem-pain](../problem-pain/README.md)). Taglines to land: Learning, "Don't Just Solve It. Learn It!"; Assessment, "Show Your Reasoning, Not Just Your Output".

## Rules for the recording

1. **Everything is the live app.** No canned model replies, no mock-ups ([`CLAUDE.md`](../../../CLAUDE.md), hard rules). Editing may cut and speed up waits; it never replaces or fakes a reply.
2. **Everything simulated is labelled twice, on screen and in the voice-over.** Simulated: the class of 30 students on the teacher screens, and Sam and Alex themselves (demo personas played by a team member, not real students). Put a lower-third caption on every teacher shot, `SIMULATED: demo class of 30 students (seeded data, not real students)`, and on shot 1 `Sam: demo persona`. The brief asks teams to "distinguish benefits you expect from effects you have actually observed"; this is that rule on screen. We state no learning effect in the video: we have not measured one.
3. **Sped-up waits get a small caption** `sped up`. Cut or speed up any wait longer than 3 seconds (turns take 5 to 20 s).
4. **Record each shot as its own take**, in order, then assemble. Record the voice-over afterwards over the finished picture, so it fits the timing.

## Preparation

**Window.** Use a large window: 1920x1080 browser viewport, browser zoom 100%, dark theme (the default). At 1440x900 the question dock under the Visual lab takes about half the viewport and hides the lab's controls (walk report B3); at 1920x1080 it takes about 40%. Close other tabs, hide bookmarks and notifications, and test one Visual turn at your size before recording.

**Where to record.** The live URL, with the demo code (given outside Git). Check that the gate accepts it and the entry page shows two buttons, "I'm a teacher" and "I'm a student". If the live server is down, run `pnpm dev` locally (no `DATABASE_URL`, seeded in-memory store, AWS keys in `.env`); restarting it is a full reset.

**Reset before every take of shots 2 to 6.** With the public demo code, the sidebar bottom has a "Reset demo" link (confirm the dialog): it clears this sandbox's conversations and progress. The team's presenter code has no reset (it works on the shared canonical students), so use the public code for the student shots. Reset, then reload the page, before each take.

**Shot 7 (the teacher) is recorded with the presenter code, not the public one.** On the public code the teacher page is read-only: a banner says so, "Suggest concepts from slides" and "Generate missing questions" are disabled, and the server answers 403 to every lesson-plan write. Drafting and generating work only with the presenter code. The presenter code has no "Reset demo", and a lesson-plan draft is stored per lecture (check in the dry run): re-running "Suggest concepts from slides" (it reads "Re-suggest concepts" once a draft exists) replaces it, so a retake needs no reset. Never click "Approve & publish".

**Personas.**
- Sam is the main character ("struggling": shaky on functions and graphs). The entry page's "I'm a student" button opens as Alex, so switch to Sam from the persona menu at the top of the sidebar (shot 1). Do not use the top-bar "Acting as" buttons to reach Sam: from the teacher page they land on Alex (walk report S1).
- Alex ("strong") appears in shot 2b, which is part of the cut: the brief asks for at least two different learner paths, and Sam and Alex are the two.

**The check-in questions are written live by the model, so they differ every time.** Do one full dry run first and note what the questions are. The round has one question per concept, up to 8 (lectures 1 and 2 have 4 concepts each; the model may end the round early); the student does not choose how many. The rule for Sam: answer them all; give at least one **confident wrong answer** (pick the option that looks like a typical mistake, set the confidence slider high, type one line under "Why this answer?"), at least one right answer, and at most one "I don't know" (it needs a reason of a few words, such as `I do not see why the h disappears`). The wanted outcome is a "Where you stand" card with at least one concept marked shaky and a button that starts Visual at Functions and graphs. If the card routes elsewhere, reset and retake.

**Answers to give in the other shots** (all for lecture 1, "Limits & Derivatives Intuition"):
- Visual: play with the lab first, then answer its check wrongly on purpose, with the option that looks plausible. A wrong check makes the tutor add a prerequisite, which is the shot.
- Socratic: Question 1 of 3 on Functions and graphs is `Let f(x) = x^2 + 1. What is f(a + h)?`. Options in this order: `a^2 + 1 + h`, `a^2 + h^2 + 1`, `a^2 + 2ah + h^2 + 1` (correct), `a^2 + h^2 + 2`. Pick the second one (the classic "(a+h)^2 = a^2 + h^2" mistake) with high confidence. The tutor shows "Not quite yet" without the answer, then a follow-up on that misconception; answer the follow-up correctly. Confirm the concept and the option order in the dry run: they depend on where the check-in sent Sam.
- Practice: the first problem is an exam question from the bank, either `Let f(x) = x^2. (a) Compute the average rate of change of f between x = 1 and x = 3. (b) What does this number mean geometrically?` or the `secant slope 4 + h` one. Prepare **two photos** of handwritten working, in clear dark pen on white paper, JPG, under 3 MB, saved on the recording laptop's desktop (never in Git, nothing permanent in Downloads):
  - Photo A: `(f(3) - f(1)) / (3 - 1) = (9 - 1) / 2 = 4`, and `slope of the secant line through (1,1) and (3,9)`.
  - Photo B: `4 + h -> 4 as h -> 0`, and `slope of the tangent at x = 2, f'(2) = 4`.
  Use the one that matches the problem shown.

**Keeping model latency off camera.** Record each shot continuously, then cut the waiting. Where the tutor is visibly working (the three dots, "Reading your photo...", the lesson-plan generation) speed it up 4x to 8x and add the `sped up` caption. Start each shot with the previous answer already submitted so the viewer never sees an empty wait. Roughly 5 to 20 s per tutor turn, so 12 live turns are about 2 to 3 minutes of raw waiting that the edit removes.

**If a live call is slow or fails during a take.**
- Slow (over 30 s): wait to 60 s, then cut it in the edit as above.
- Red inline error under the transcript: click its Retry button once. If it fails again, stop the take, reload, and redo that shot; do not invent a reply.
- Tutor says it will "hold here" instead of asking the next Socratic question (walk report B4): type `Yes, ask me the first question now.` Do not type "next". Or retake.
- The model is down for several minutes: record the other shots first, and use the best earlier take of the broken one.

## Shot list

Times are the length each shot runs in the final cut. Cumulative times are in the storyboard.

### Shot 1: Entry and Sam (0:00 to 0:18, 18 s)
**Screen.** The entry page (title "Vitruvian", two cards), then the student home.
**Clicks.**
1. Hold on the entry page for 3 s while the first line plays.
2. Click "I'm a student" (opens as Alex).
3. Click the name at the top of the sidebar ("Alex", with the up-down arrows), then "Sam" in the "Act as" list.
4. On the student home ("Hi Sam"), click the card "Limits & Derivatives Intuition" (Lecture 1).

**Caption.** `Sam: demo persona`.
**Voice-over.** "Every lecturer knows the problem: half the class arrives unprepared, and nobody knows which half. Vitruvian fixes that before the lecture starts. This is Sam, a demo student with a first calculus lecture tomorrow."
**Rubric.** Impact (a specific user, a specific moment) and Presentation (the problem first).

### Shot 2: Start and check-in (0:18 to 0:43, 25 s)
**Screen.** The lecture's start page (title, goal, a roadmap preview, one "Start" button), then check-in questions in the dock at the bottom, then a "Where you stand" card in the transcript.
**Clicks.**
1. Click "Start".
2. On the first question, click an option (the wrong one that looks right), drag the confidence slider to about 70 to 90 (it shows 50% until touched, and Submit stays off until you touch it), click into "Why this answer?" and type one short line, press Submit (or Ctrl+Enter).
3. Speed through the rest of the round the same way (one question per concept; include one right answer and at most one "I don't know" with a reason).
4. Hold 4 s on the "Where you stand" card: verdicts shaky, holds, shaky, each with a reason. Point the cursor at the button below it.

**Voice-over.** "Sam starts with a short check-in: hard questions, each answered with a confidence level and a reason. The tutor does not grade Sam. It finds where to start, and the route is decided in code, not by the model. Sam is shaky on functions, so the tutor offers a visual explanation first."
**Rubric.** Creativity (confidence plus reasoning as input) and Technical (code decides, the model phrases). Tagline: Show Your Reasoning, Not Just Your Output.
**Avoid.** Do not linger on a question that contains `h /= 0` (the "not equal" sign renders as a split slash and equals, walk report S4). Do not comment that every concept now shows the half-filled "introduced" icon: that is by design.

### Shot 2b: A second learner path (0:43 to 0:53, 10 s)
**Screen.** Alex, Lecture 2 "The Derivative as a Function", the "Where you stand" card.
**Caption.** `Alex: demo persona`.
**Clicks.** Persona menu, "Alex", card "The Derivative as a Function", Start, answer every check-in question correctly with high confidence (one per concept, up to 4 for lecture 2). Record the whole thing, use only the final card (every concept marked "holds", the single button under the card, whose text the model writes).
**Voice-over.** "A student who knows the ground skips the detour: Alex goes straight to the professor's questions. Same lecture, different path."
**Rubric.** Level 2's "two different learner paths". Required: the brief asks for at least two different learner paths. Stop at the card: do not click into Alex's Socratic questions here. Lecture 2 has no seeded professor questions, so its Socratic is generic (walk report S7).

### Shot 3: Visual (0:53 to 1:15, 22 s)
**Screen.** Back on Sam, Lecture 1. The tutor's answer with an interactive lab, a check question in the dock, the roadmap column on the right.
**Clicks.**
1. Click the single button under "Where you stand" (its text is written by the model, so it varies). The header now reads "Prepare · Visual".
2. When the lab appears, scroll the transcript so the whole lab sits above the dock. Click a function chip, press "Animate x", drag the slider once (the controls are in the lab card).
3. In the dock, pick the plausible wrong answer, set the confidence slider, press Submit.
4. Hold 3 s on the "Added to your roadmap" card (a new prerequisite concept) and on the new dashed node in the roadmap column.

**Voice-over.** "Visual mode: an interactive lab Sam can play with, not a video. A wrong answer is not a dead end. The tutor adds the missing prerequisite to Sam's roadmap, and only Sam's. Code checks every change to the roadmap before it is applied."
**Rubric.** Creativity and Impact (intuition, not formulas), Technical (validated roadmap changes). Learning tagline: Don't Just Solve It. Learn It!
**Avoid.** Dock covering the lab (use the large window and scroll the lab into view before you interact). The check marks the right option green straight after one wrong pick; say nothing about it (walk report C3). Do not open the Visual hub page at `/visuals`: it carries unfinished copy such as "Lecturer skeleton".

### Shot 4: Socratic (1:15 to 1:39, 24 s)
**Screen.** The header switch "Visual | Socratic", the question card in the dock labelled "Socratic · Question 1 of 3", then "Socratic · Follow-up".
**Clicks.**
1. Click "Socratic" in the segmented switch in the top bar.
2. Question 1: pick the second option, move the confidence slider high, Submit. Show the "Not quite yet" reply: the right answer is not revealed.
3. On the follow-up, pick the correct option, Submit. Hold 4 s on the explanation of why the first pick was wrong.

**Voice-over.** "Socratic mode asks the professor's own questions. Every wrong option is tied to a known misconception, and a wrong answer reveals nothing. Sam gets a follow-up that attacks that exact mistake, and the explanation comes only after Sam gets it right. The grading is code, so the tutor cannot be talked into giving the answer."
**Rubric.** Creativity (teacher-driven Socratic), Technical (guards in code), and the brief's question "does this help someone think, or does it think for them?".
**Optional beat (only if the cut has time).** After the wrong answer, "Explain my thinking" opens a field; one sentence of reasoning gets a follow-up aimed at that idea. It adds about 10 s of model time; skip it if the cut runs over. Do not answer more than 2 or 3 Socratic questions: after a finished concept the tutor can stall (B4, above).

### Shot 5: Practice with a photo (1:39 to 2:07, 28 s)
**Screen.** Sidebar entry "Practice" under the lecture, an exam question card, the working field, the photo in the chat, the result card.
**Clicks.**
1. Click "Practice" in the sidebar under the lecture. If it shows "Press Next problem to begin", click Next problem.
2. In the working box (header "Practice · your working") type `I am stuck at the start. Can I get a hint?` and press Send. The reply is a nudge ("Re-read part (a)..."), not the answer.
3. Click the paperclip icon in the working box (tooltip "Attach a photo of your working"), choose the prepared handwritten photo, add the note `Here is my working`, Send. The chip shows "Reading your photo..." (speed it up).
4. In the new message, click the thumbnail to show the photo, and open "What the tutor read" to show the transcription.
5. Hold 4 s on the tutor's verdict and the result card (an outcome label such as "Solved with hints", chosen by the model, and the teacher's solution).

**Voice-over.** "After the lecture, Sam practises on the teacher's own past exam. Stuck? Sam gets the smallest possible hint, never the answer. Then Sam photographs the handwritten working. The tutor reads it, mistakes included, and gives an honest verdict. Show your reasoning, not just your output."
**Rubric.** Creativity and Impact (past exams, handwritten work), Technical (a photo read by a separate model call). Tagline: Show Your Reasoning, Not Just Your Output.
**Avoid.** The result text can mention "R0", an internal hint-ladder code, and the exam text is plain `x^2` rather than typeset (walk report S2): do not zoom in on either. Do not dwell on the roadmap in this shot: "You are here" can jump over a concept in Practice (C7).

### Shot 6: The roadmap (2:07 to 2:15, 8 s)
**Screen.** The roadmap column (the graph on the right), with the top-bar button "Hide roadmap" / "Show roadmap".
**Clicks.** Click "Show roadmap" if it is hidden. Slow pan with the cursor over the nodes: ticks for finished concepts, the dashed prerequisite Sam was given, "You are here", and the counter at the top ("n/5 consolidated").
**Voice-over.** "The roadmap is live: it follows the tutor, and it differs for every student."
**Rubric.** Impact (progress made visible, the PROGRESS step of the learning loop), Creativity (a roadmap that adapts per student).

### Shot 7: The teacher (2:15 to 2:51, 36 s; presenter code)
**Caption on all of shot 7.** `SIMULATED: demo class of 30 students (seeded data, not real students)`.
**Clicks, part A: Class Readiness (16 s).**
1. Click the name at the top of the sidebar, then "Prof. Müller" in the "Act as" list. The Teacher page opens on lecture L1, tab "Class Readiness".
2. Hold on the yellow "Simulated" note (it says it is a simulated class, not real data) and the concept-state bars.

**Voice-over A.** "Now the teacher. This is a simulated class of 30 students, labelled as simulated because we have not tested with a real class. Readiness per concept, class level only."

**Clicks, part B: Socratic Insights (11 s).**
1. Click the tab "Socratic Insights" (the label "Demo class (simulated)" is selected).
2. Show the stat tiles and the "Most challenging questions" list. Click one question.
3. Click "Suggest how to adapt the lecture" once (it is rate-limited and cached; do not click twice). Wait for the card (cut the wait), then hold 4 s on it.

**Voice-over B.** "The wrong-answer report shows which misconceptions the class holds, and the tutor suggests how to adapt the lecture around them."

**Clicks, part C: Lesson Plan (9 s), presenter code only.**
1. Click the lecture button "L2: The Derivative as a Function", then the tab "Lesson Plan".
2. Click "Suggest concepts from slides" (cut the wait). Then "Generate missing questions" (about 70 s: speed up 8x with the `sped up` caption). Show one generated question with its options and the "Correct" badge.
3. Stop before "Approve & publish".

**Voice-over C.** "The teacher stays in control: the AI drafts the foundational questions from the slides, and the teacher approves what students see."

**Rubric.** Impact (the teacher knows who needs what before the lecture), Creativity (teacher-in-the-loop), Presentation (the simulation is stated, not hidden).
**Avoid.** Do not click "Approve & publish": on the presenter tier it changes lecture 2's roadmap for the students. Do not use lecture L1's Lesson Plan tab: on that demo lecture approval is locked (drafting still works), it carries a "Demo lecture locked" banner, and it starts empty ("No lesson plan draft yet"); lecture 2 is the one to show. Do not show the tab "Your students": real students are hidden below 3, so it reads as dashes. Do not look for upload or roadmap-approval screens: they are not built. Question options may show a raw misconception slug such as `the-derivative-is-a-single-number-for-the-whole`; keep it small and off the focus. Do not click the "Acting as" top-bar buttons from here to reach a student (S1).

### Shot 8: Close (2:51 to 2:58, 7 s)
**Screen.** The entry page with the title "Vitruvian", or the logo with the slogan "Prepare to learn." ([branding](../../../branding/README.md)).
**Clicks.** In the sidebar, click the wordmark "Vitruvian" at the top (goes to the student home), or open the app root URL.
**Voice-over.** "Vitruvian: every student arrives prepared, and the teacher knows who needs what. Prepare to learn."
**Rubric.** Presentation: the jury can repeat the idea in their own words.

## Timing total

Total: 18 + 25 + 10 + 22 + 24 + 28 + 8 + 36 + 7 = **178 s = 2:58** (shot 2b included). The voice-over is about 350 words (no shot above 2.5 words per second), which is a calm reading pace. If the final cut runs over 3:00, drop the Lesson Plan part (C) first, then the roadmap shot. Keep shot 2b: the brief asks for at least two learner paths.

## Known rough edges (from the live walk, 2026-11-29)

The full list with screenshots: `.claude/sessions/2026-11-29-orchestrator/walk/walk-report.md` (local, not in Git). Those that touch the path:
- The Visual question dock covers much of the lab at small windows (B3): large window, scroll the lab into view.
- The Socratic tutor can stall after a concept is finished (B4): ask for the question in words, never "next".
- The persona buttons in the top bar land on Alex from the teacher page (S1): use the sidebar persona menu.
- `≠` renders as a split `/ =` (S4): do not zoom into questions containing it.
- Practice prose can show an "R0" code and an untypeset exam statement (S2).
- Lesson Plan generation takes 70 s or more with only a spinner (S5): speed it up on camera.
- Lecture 2's Socratic is generic, not the professor's questions (S7): use lecture 1 for Socratic.
- Concept notes have no page in the app yet: do not claim to show them. The voice-over does not mention them.
- The teacher upload screen and the roadmap co-design screen are not built: the video never claims them. The README table says so.

## Not verified when this was written

- Class Readiness showing the simulated class by default was fixed after the walk (collab #41, import #80); read in code, not walked live.
- Photo transcription and the whole photo path were not exercised in the walk: do a dry run, and note how long "Reading your photo..." takes.
- Shot 7 part C needs the presenter code (on the public code the Lesson Plan writes are disabled and the server answers 403); the generation time and the quality of the questions are known only from the walk, so dry-run it.
- "Explain my thinking" in Socratic: on main (62942a63); an optional beat in shot 4, not yet dry-run on the live server.
- The exact check-in questions and the Visual check: written live by the model, so only the rules above are stable.
