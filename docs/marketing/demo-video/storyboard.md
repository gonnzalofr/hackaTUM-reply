# Demo video storyboard

The tick-list for recording. Full detail (voice-over, answers to give, what to avoid, fallbacks): [`script.md`](script.md). Window 1920x1080, dark theme, public demo code for rows 1 to 6 (shot 7 uses the presenter code, see below), "Reset demo" (sidebar bottom) and a page reload before every take of rows 2 to 6. Record each row as its own take.

Persona: Sam (picked under "Continue as" on the entry page). Lecture: Limits & Derivatives Intuition. Every wait over 3 s is cut or sped up with a `sped up` caption.

| Done | # | Time in cut | Screen | Clicks | Say (short) | Rubric point | Label on screen |
|---|---|---|---|---|---|---|---|
| [ ] | 1 | 0:00 to 0:18 (18 s) | Entry page, then student home | "Continue as" Sam, Pre-calculus course, card "Limits & Derivatives Intuition" | Half the class arrives unprepared, nobody knows which half. Meet Sam. | Impact, Presentation | `Sam: demo persona` |
| [ ] | 2 | 0:18 to 0:43 (25 s) | Start page, check-in question in the dock, "Where you stand" card | "Start"; pick a wrong-looking-right option, move the confidence slider, type a line in "Why this answer?", Submit; the rest of the round (one question per concept, up to 8); hold on the card | Check-in with confidence and a reason; code routes Sam to Visual | Creativity, Technical | none |
| [ ] | 2b | 0:43 to 0:53 (10 s) | Alex, Lecture 2, "Where you stand" card, every concept "holds" | The account switcher at the bottom of the sidebar, "Alex", Lecture 2, Start, answer all right (one question per concept); keep only the final card and stop there | Alex skips the detour, straight to the professor's questions | Level 2: two learner paths (required) | `Alex: demo persona` |
| [ ] | 3 | 0:53 to 1:15 (22 s) | Interactive lab, check in the dock, roadmap column | The single button under "Where you stand"; scroll lab into view; function chip, "Animate x", slider; answer the check wrongly, Submit; hold on "Added to your roadmap" and the dashed node | Lab, not a video; a wrong answer adds a prerequisite to Sam's roadmap only | Creativity, Technical | none |
| [ ] | 4 | 1:15 to 1:39 (24 s) | "Socratic · Question 1 of 3", then "Socratic · Follow-up" | Top-bar switch "Socratic"; pick option 2 (`a^2 + h^2 + 1`), confidence high, Submit; show "Not quite yet"; follow-up: pick the right one, Submit; hold on the explanation | Professor's questions, wrong options tied to misconceptions, nothing revealed, graded in code | Creativity, Technical, think vs substitute | none |
| [ ] | 5 | 1:39 to 2:07 (28 s) | Practice: exam question, working box, photo in chat, result card | Sidebar "Practice" (Next problem if shown); type `I am stuck at the start. Can I get a hint?` in the box headed "Practice · your working", Send; paperclip icon (tooltip "Attach a photo of your working"), pick handwritten JPG, note `Here is my working`, Send; open the thumbnail and "What the tutor read"; hold on the result card (outcome label chosen by the model) | Past exam, smallest hint, handwritten working read, honest verdict | Creativity, Impact, Technical (Show Your Reasoning) | none |
| [ ] | 6 | 2:07 to 2:15 (8 s) | Roadmap column | "Show roadmap" if hidden; slow pan over ticks, dashed node, "You are here" | Live roadmap, different for every student | Impact (progress), Creativity | none |
| [ ] | 7a | 2:15 to 2:31 (16 s) | Teacher, L1, "Class Readiness" (presenter code) | The account switcher at the bottom of the sidebar, "Prof. Müller"; hold on the yellow "Simulated" note and the bars | A simulated class of 30, class level only | Impact, Presentation | `SIMULATED: demo class of 30 students (seeded data, not real students)` |
| [ ] | 7b | 2:31 to 2:42 (11 s) | "Socratic Insights" | Tab "Socratic Insights"; click one of "Most challenging questions"; "Suggest how to adapt the lecture" once; hold on the card | Class wrong-answer report; the tutor suggests how to adapt the lecture | Impact, Creativity | same `SIMULATED` caption |
| [ ] | 7c | 2:42 to 2:51 (9 s) | "Lesson Plan" on L2 (presenter code only) | Button "L2: The Derivative as a Function", tab "Lesson Plan", "Suggest concepts from slides", "Generate missing questions" (speed up); stop before "Approve & publish" | AI drafts, teacher approves what students see | Impact, Creativity (teacher in control) | `sped up` |
| [ ] | 8 | 2:51 to 2:58 (7 s) | Entry page or logo with "Prepare to learn." | Sidebar wordmark "Vitruvian" | Every student arrives prepared; the teacher knows who needs what | Presentation | none |

**Total: 178 s = 2:58**, under the 3-minute pitch limit. Row 2b stays (the brief asks for at least two learner paths). Cut order if over: 7c, then 6.

**Row 7 is recorded with the presenter code.** On the public code the Lesson Plan buttons are disabled and writes answer 403; the presenter code has no "Reset demo" (nothing in row 7 needs one).

## Do not do on camera

- Use the top-bar "Acting as" buttons to reach Sam from the teacher page (lands on Alex). Use the sidebar menu.
- Type "next" in Socratic (the tutor may stall). Ask in words, or retake.
- Click "Approve & publish", the tab "Your students", the Lesson Plan tab of L1 (approval is locked there; use L2), the page `/visuals`, or look for an upload or roadmap-approval screen (not built).
- Linger on `h /= 0` in questions, "R0" in the Practice result, or the dock covering the lab. Show no concept-notes page (there is none).
- Say "real class", "students learned", or any measured effect. The class is simulated and nothing was measured.
