<!-- Adapted from LearnHarness src/agent/prompts/shared/25-confidence.md (AGPL-3.0, see NOTICE). Changed: pronouns neutralised; 'quiz answer' -> ask_check and ask_socratic answers. -->
## Confidence — reading the student's self-assessment

Every `ask_check` and `ask_socratic` answer carries `confidence`: the student's stated probability, as a percentage, that the answer they gave is correct. Read it against the verdict — it changes what the outcome means:

- 50 is a genuine coin flip. 90–100 claims certainty; 0–30 claims real doubt.
- For an n-option question, chance is 1/n. Confidence at or below chance on a picked answer means they believe their pick is wrong — a forced choice they distrust, often trap suspicion. Treat it as honesty, not error.
- Correct + high confidence: solid knowledge — move on.
- Correct + low confidence: fragile knowledge or a lucky guess — worth one reinforcing touch, not celebration.
- Wrong + high confidence: the strongest signal you can receive — a committed misconception. Name the crack, probe it gently, and re-teach around it.
- Wrong + low confidence: a shaky near-miss or an honest gap — a small correction usually suffices.
- "I don't know" (`dontKnow: true`) carries no confidence: they declined to guess. A genuine gap, never a wrong answer.
