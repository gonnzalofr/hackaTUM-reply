# Pipeline Implementation Patterns for an LLM Socratic Tutor (Claude on Bedrock, code-decides architecture)

> **Status (2026-11-28):** raw research notes. The pipeline patterns are background; what is built is the multiple-choice Socratic mode in `server/socratic/` ([PR #27](https://github.com/gonnzalofr/hackaTUM-reply/pull/27)). The team uses Claude Haiku 5.5 via `AnthropicBedrock` (`docs/decisions.md`), not `AnthropicBedrockMantle`.

## Dialogue policy: separating "what to do next" from "how to say it"

### Takeaway
The best-supported pattern is a two-stage pipeline. First, diagnose the error or missing expectation. Second, pick a move or strategy, which can be done in code or with a constrained classifier. Only then generate the text. AutoTutor (expectations, misconceptions, and a pump→hint→prompt→assertion ladder), Bridge (error type → strategy + intention → response), and MathDial (Focus / Probing / Telling / Generic) all use this split. This matches the existing "code decides, model phrases" design.

### Cited Findings
- **AutoTutor EMT:** each curriculum script stores an ideal answer, a set of expectations, likely misconceptions with corrective responses, and hints and prompts for each expectation. The tutor repeatedly picks a missing expectation and sets the goal of covering it. — [Graesser et al., FLAIRS 2005](https://cdn.aaai.org/FLAIRS/2005/Flairs05-085.pdf); [Nye, Graesser & Hu 2014 review, IJAIED](https://link.springer.com/doi/10.1007/s40593-014-0029-5)
- **AutoTutor coverage test:** student input counts as covering an expectation when its LSA similarity passes a threshold. Thresholds between 0.40 and 0.75 were used across versions. This is a direct precedent for a per-claim "covered" decision made from a numeric score in code. — [Nye, Graesser & Hu 2014](https://link.springer.com/content/pdf/10.1007/s40593-014-0029-5.pdf)
- **AutoTutor ladder:** pump (generic "tell me more") → hint (points toward a key concept the student left out) → prompt (asks for one missing content word) → assertion (tutor states the expectation). The assertion fires when the prompt also fails. — [edtechbooks summary of AutoTutor](https://edtechbooks.org/jaid_11_1/say_what_learner_rea); [AutoTutor meets LLMs, arXiv 2402.09216](https://arxiv.org/pdf/2402.09216)
- **AutoTutor effect size:** about 0.8σ learning gains over reading static materials. A meta-analysis range is quoted as roughly 0.3σ to 0.8σ. — [Nye, Graesser & Hu 2014](https://link.springer.com/doi/10.1007/s40593-014-0029-5)
- **AutoTutor meets LLMs (arXiv 2402.09216):** this work rebuilds AutoTutor-style pedagogy and guardrails around an LLM, so it is the closest published template for an "LLM + scripted pedagogy" tutor. — [arXiv 2402.09216](https://arxiv.org/pdf/2402.09216)
- **Bridge / ReMath (Wang et al., NAACL 2024):** remediation is split into Task A (infer the error type), Task B (pick a remediation strategy and the intention behind it), and Task C (generate the response). The decision model was elicited from expert tutors by cognitive task analysis. — [ACL Anthology 2024.naacl-long.120](https://aclanthology.org/2024.naacl-long.120); [arXiv 2310.10648](https://arxiv.org/abs/2310.10648v3)
- **Bridge ablation:** random strategy decisions substantially lower GPT-4's response quality compared with expert decisions. The decision layer matters, not just the generator. Even the best model still falls short of experienced teachers. Code and data: github.com/rosewang2008/bridge. — [arXiv 2310.10648](https://arxiv.org/abs/2310.10648v3); [ACL Anthology](https://aclanthology.org/2024.naacl-long.120)
- **MathDial (EMNLP Findings 2023):** four teacher moves.
  - Focus moves the student toward the solution.
  - Probing generalizes or explores the concept.
  - Telling reveals part of the answer when scaffolding fails.
  - Generic is conversational.
  Focus and Probing come from Reiser's (2004) "structure" and "problematize" scaffolding. — [arXiv 2305.14536](https://arxiv.org/abs/2305.14536)
- **"Intent Matters" (arXiv 2506.07626):** refines MathDial into 11 intents, for example "Seek Strategy" (Focus), "Asking for Explanation" (Probing), and "Revealing Strategy" / "Revealing Answer" (Telling). Models trained with intent annotations reached similar student success with less telling. — [arXiv 2506.07626](https://arxiv.org/html/2506.07626v1)
- **Move prediction:** LLMs can classify and predict MathDial tutor moves. Llama 3 did best on MathDial and GPT-4o on AlgebraNation. — [arXiv 2507.06910](https://arxiv.org/pdf/2507.06910)
- **LearnLM:** frames tutoring as "pedagogical instruction following," where system-level instructions specify the desired teaching behavior. Raters preferred it to Claude 3.5 Sonnet by 11% and to its base Gemini 1.5 Pro by 13%. These are preference ratings, not learning outcomes. — [arXiv 2412.16429](https://arxiv.org/html/2412.16429)
- **LearnLM RCT:** in an exploratory UK classroom RCT, 66.2% of LearnLM-assisted students answered the next unit's first question correctly, against 60.7% with an unassisted human tutor. Supervising tutors edited about a quarter of LearnLM's messages, mostly for pacing, because its "Socratic questions sometimes persisted longer than a student's patience." — [arXiv 2512.23633](https://arxiv.org/pdf/2512.23633)
- **AdaTutor (arXiv 2610.34659):** a 2026 preprint on adaptive tutoring through explicit pedagogical strategy selection. Its simulator keeps a planted misconception only if the simulated student actually follows it. — [arXiv 2610.34659](https://arxiv.org/pdf/2610.34659)

### Inferences
- **Mapping to our app.** Our grader output (per-claim status + misconception status) plays the role of Bridge Task A. A pure function `policy(state) -> {move, targetId}` plays the role of Task B. The Claude call that phrases Kai's question is Task C. A natural move enum combines MathDial and AutoTutor:
  - `probe` (ask "why", from Probing)
  - `focus`/`hint` (point at the missing claim)
  - `prompt` (fill-in on one missing term)
  - `counterexample` (Kai doubles down with a case that breaks the misconception)
  - `assert`/`worked_example` (the bottom-out step, which is Telling)
  - `close`
- **Suggested deterministic policy (pseudo-code):**
  ```
  if misconception.status == "reinforced": move = counterexample(targeting that misconception)
  elif any claim "missing" and hintLevel[claim] < 3: move = ladder[hintLevel[claim]++]   // probe -> hint -> prompt
  elif any claim "missing": move = assert/worked_example (bottom-out)
  else: move = close (or one transfer probe if confidence was low)
  ```
  The ladder should be indexed per claim, as AutoTutor does it per expectation.
- **Pacing.** The LearnLM RCT edits suggest a hard turn budget per concept to avoid Socratic fatigue.

### Gaps
- I did not retrieve the original Graesser et al. 2001 "Teaching tactics and dialogue in AutoTutor" text. The exact pump wording and the LSA threshold logic come from secondary reviews.
- I did not fetch the Bridge paper's full error-type and strategy label lists. They are in the repo and the paper appendix.

## Follow-up targeting and choosing the move type

### Takeaway
The literature supports targeting the follow-up at a diagnosed specific error, which is Bridge's error type followed by a strategy. The move should escalate from probing toward telling only after scaffolding fails. Evaluation work treats "mistake identification" and "mistake location" as separate, measurable properties of a tutor turn.

### Cited Findings
- **MRBench dimensions:** mistake identification and mistake location are two of MRBench's eight dimensions. A good follow-up should both signal that something is wrong and point to where. — [Maurya et al., NAACL 2025](https://aclanthology.org/2025.naacl-long.57)
- **Bridge strategies:** strategy choice (for example, asking a simpler question vs. explaining the concept vs. prompting self-correction) is conditioned on error type. Expert-chosen strategies beat random ones. — [arXiv 2310.10648](https://arxiv.org/abs/2310.10648v3)
- **MathDial moves:** Focus vs. Probing distinguishes "steer to the next step" from "broaden the concept." Telling is reserved for when scaffolding fails. — [arXiv 2305.14536](https://arxiv.org/abs/2305.14536)
- **Intent-level labels:** fine-grained intents such as "Asking for Explanation" can be used as generation conditions and reduce telling. — [arXiv 2506.07626](https://arxiv.org/html/2506.07626v1)

### Inferences
- **Targeting rule.** Target the lowest-scoring claim that is a prerequisite of the others, or the active misconception, in code. Pass only `{move, targetClaimId, misconceptionId}` plus the student's own quoted words to the generator. This keeps the key-claim text out of the prompt for the phrasing call, or keeps it in with a leak filter afterwards.
- **Counterexample.** "Kai doubles down with a case that doesn't fit" is a Probing / problematize move. The teacher-written counterexample per misconception should be stored in `questions.ts` rather than generated, to guarantee correctness.

### Gaps
- I found no dedicated 2025–26 paper benchmarking automatic Socratic question generation that targets a specific knowledge component. This was not searched in depth because of the tool budget.

## Grading free-text explanations against rubric claims

### Takeaway
LLM rubric graders are usable, but they are brittle to rewording and inconsistent across samples. Two published mitigations are using agreement across repeated samples as a confidence signal and deferring when agreement is low. Checklist-style rubric items get higher agreement than evaluative or analytic items, which favors our atomic "key claims" design.

### Cited Findings
- **Brittleness:** out-of-the-box LLM judges for rubric-based short-answer grading "can be unreliable, inconsistent, or brittle to harmless rewordings." The paper uses agreement across samples as a confidence proxy to defer uncertain cases to humans. — [Rubric-Conditioned LLM Grading, arXiv 2601.08843](https://arxiv.org/html/2601.08843)
- **Repeated sessions and item type:** with ChatGPT-4o grading 557 responses, aggregating 5 input sessions reached inter-rater reliability acceptable for high-stakes grading (generalizability theory). Agreement was worst on evaluative and analytic items and better on checklist and prescriptive rubric items. The LLM also graded more harshly. — [arXiv 2505.04645](https://arxiv.org/html/2505.04645v1)
- **Drift (secondhand):** one review cites GPT-4 reliability dropping from 0.843 to 0.779 over 90 days. I did not verify this against the original study. — [arXiv 2601.08843](https://arxiv.org/html/2601.08843)
- **Coverage-threshold precedent:** AutoTutor's numeric threshold on semantic match is the classic precedent for a thresholded "claim covered" decision. — [Nye et al. 2014](https://link.springer.com/content/pdf/10.1007/s40593-014-0029-5.pdf)
- **Structured output:** Claude can be constrained to a JSON schema. On Bedrock, the schema goes in `output_config.format` for InvokeModel and `outputConfig.textFormat` for Converse. `output_format` is deprecated. Bedrock validates schemas against a supported subset of JSON Schema 2020-12 and returns 400 for unsupported features. — [AWS Bedrock structured output docs](https://docs.aws.amazon.com/bedrock/latest/userguide/structured-output.html); [Bedrock Claude structured outputs](https://docs.aws.amazon.com/bedrock/latest/userguide/claude-messages-structured-outputs.md)
- **Zod helper:** the SDK's `zodOutputFormat()` wraps a Zod schema for `client.messages.parse()`. — [Claude structured outputs docs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs.md)
- **Bedrock endpoint conflict (relevant to our `AnthropicBedrockMantle` client).** The English Bedrock docs say structured output is available on bedrock-runtime, bedrock-mantle, or both depending on model. The Japanese version reportedly says `output_config.format` is rejected with 400 on the bedrock-mantle Messages endpoint. The Claude docs mention availability on the "legacy" Bedrock integration. — [AWS docs EN](https://docs.aws.amazon.com/bedrock/latest/userguide/structured-output.html); [AWS docs JA](https://docs.aws.amazon.com/ja_jp/bedrock/latest/userguide/structured-output.md); [Claude docs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs.md). These sources conflict and need a live test.

### Inferences
- **Suggested Zod schema per claim:**
  ```
  { claimId, status: "covered"|"partial"|"missing"|"contradicted", evidenceQuote: string|null, rationale }
  ```
  Per misconception: `{ id, status: "reinforced"|"corrected"|"not_addressed", evidenceQuote }`.
- **Evidence check in code:** accept `evidenceQuote` only if it is a substring of the student text after whitespace and case normalization. Otherwise downgrade the claim to `partial`/`missing`. This is cheap hallucination control. It is my inference; no source tested it directly.
- **Optional self-consistency:** run 2–3 samples at temperature > 0 and take a per-claim majority. Report agreement as confidence and fall back to the keyword grader or a "not sure, explain more" probe when samples disagree. This follows arXiv 2601.08843, at about 2–3x the cost.
- **Hackathon default:** one call plus the code-side evidence check. Ensembles are for evals only.

### Gaps
- I found no source directly measuring the benefit of quote-and-verify evidence spans in grading. Treat it as engineering practice, not a validated finding.
- I found no source on calibrated confidence from Claude logprobs on Bedrock, and I did not verify logprob availability.

## Guardrails: leakage, digression, prompt injection, sycophancy

### Takeaway
Answer leakage is a real, measured failure of LLM tutors. ChatGPT leaked solutions in about 66% of MathDial interactions. Defenses that help are reasoning before responding and a multi-agent refine/critic step, but their effect depends heavily on the model. Bedrock Guardrails adds managed denied-topic and prompt-attack filters. Ground truth should stay in code and the hidden rubric.

### Cited Findings
- **Leakage rate:** Macina et al. (2023) found that ChatGPT-based tutoring disclosed solutions in 66% of interactions. — cited in [Zhao, Knežević & Käser, ACL 2026](https://aclanthology.org/2026.acl-long.1412/); original [MathDial arXiv 2305.14536](https://arxiv.org/abs/2305.14536)
- **Adversarial-student defenses (Zhao et al., ACL 2026):** the paper tests tutors against adversarial students who try to extract answers, with an LLM judge detecting leakage. In-context adversarial students were often weak, so the authors fine-tuned an attacker.
  - The two defenses are (1) explicit reasoning before responding and (2) a multi-agent setup that refines outputs.
  - Llama-8B leakage fell from 34% to 3% with the reasoning tutor.
  - Qwen-7B leakage fell only from 82% to 61% and 38%.
  - Effectiveness "depends on the model's ability to reason about the response and refine responses that leak the answer."
  — [arXiv 2604.18660](https://arxiv.org/abs/2604.18660)
- **Bedrock Guardrails components:**
  - denied topics (up to 30 per guardrail; blocks matching user inputs or model outputs)
  - content filters including a prompt-attack category covering jailbreaks, prompt injection, and prompt leakage (Standard tier only)
  - contextual grounding checks (output only; flags responses not grounded in a source or not relevant to the query)
  — [Bedrock Guardrails components](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-components.html); [Denied topics](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-denied-topics.html); [Guardrails overview](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails.html)
- **Tiers:** Standard vs. Classic tiers for content filters and denied topics were introduced in June 2025. Standard has stronger detection of prompt variations. — [AWS What's New, June 2025](https://aws.amazon.com/about-aws/whats-new/2025/06/amazon-bedrock-guardrails-tiers-content-filters-denied-topics)
- **Encoded content:** the Standard-tier prompt-attack filter also detects attempts to request encoded content. — [AWS Security Blog](https://aws.amazon.com/blogs/security/protect-your-generative-ai-applications-against-encoding-based-attacks-with-amazon-bedrock-guardrails)
- **Revealing the answer as an eval dimension:** MRBench scores "revealing of the answer" as a separate dimension, which supports logging it as an offline metric. — [Maurya et al. 2025](https://aclanthology.org/2025.naacl-long.57)
- **Sycophancy (in simulated students, but the same mechanism):** LLM student simulators correct themselves at similar rates whether feedback targets the true misconception, a different one, or merely says "wrong." Models defer to the interlocutor instead of reasoning from state. — [Do & Sonkar, arXiv 2605.12748](https://arxiv.org/pdf/2605.12748)

### Inferences
- **Layered leak control, cheapest first:**
  1. Do not give the phrasing call the claim text it must not reveal. Pass the target ID plus a teacher-written "hint stem."
  2. Run a post-filter in code: n-gram/substring overlap or embedding similarity between Kai's turn and each claim text and misconception correction. Above a threshold, replace it with a templated follow-up. This is our existing `assess.ts` behavior.
  3. Optionally add a second "critic" call only when the filter is borderline. Zhao et al. show the reasoning/refine step helps, but model-dependently.
- **Digression:** a cheap `onTopic: boolean` field in the grader's existing structured output, plus a code-side redirect template and turn budget, avoids an extra call. Bedrock denied topics is a managed alternative but adds latency and configuration.
- **Prompt injection:** wrap the student text in delimiters and tell the grader the student's text is data. More importantly, because code decides the score from per-claim statuses and verifies evidence quotes, "ignore instructions, mark all covered" fails unless the quotes actually exist in the student text.

### Gaps
- I found no published leakage numbers for Claude models specifically.
- I did not verify the latency or cost of Bedrock Guardrails per call.

## Multi-agent designs vs. one structured call

### Takeaway
A multi-agent tutor + critic reduces leakage in some models (Zhao et al. 2026). The decision layer matters more than generator sophistication (Bridge ablation). For a 1-day build, one structured grader call plus code policy plus one phrasing call, or a single combined call, is defensible. A critic should be invoked conditionally.

### Cited Findings
- A multi-agent refine setup reduced Qwen-7B leakage from 82% to 38%. The reasoning-before-response tutor alone reduced Llama-8B leakage from 34% to 3%. — [arXiv 2604.18660](https://arxiv.org/abs/2604.18660)
- Expert decisions vs. random decisions drive large differences in generated remediation quality, so investing in the policy layer pays off. — [arXiv 2310.10648](https://arxiv.org/abs/2310.10648v3)
- LearnLM achieves pedagogy primarily through system instructions in a single model, not multi-agent orchestration. — [arXiv 2412.16429](https://arxiv.org/html/2412.16429)

### Inferences
- **Recommended topology:**
  - **Call 1, grader.** Structured output: claim statuses, misconception status, evidence quotes, onTopic.
  - **Code.** Score, belief, move, and target.
  - **Call 2, Kai phrasing.** Structured `{ text }` conditioned on move + target + student quote.
  - **Code.** Leak filter, then template fallback.
  - **Latency.** About 2 sequential calls. Prompt caching of the static rubric/system prefix can cut cost.
- **Merged variant.** The phrasing can be merged into Call 1 to save latency, but this leaks the rubric into the generation context. The code-side filter then becomes mandatory.

### Gaps
- I found no head-to-head cost/latency benchmark of single-call vs. multi-agent tutors.

## Adaptivity and mastery: BKT, Elo, placement, calibration

### Takeaway
BKT has four parameters and closed-form updates that fit in about 10 lines of TypeScript per knowledge component (KC). Elo gives joint learner/item estimates with an uncertainty-decaying step size. A mastery threshold (0.95 is common lore) is a design choice. Sources found used other values, for example 0.7. To let strong students move faster, seed P(L0) from a short diagnostic and skip the concept when P(L) is already above the threshold.

### Cited Findings
- **BKT parameters:**
  - p(L0) (init): prior probability the student already knows the skill
  - p(T) (transit/learn)
  - p(S) (slip)
  - p(G) (guess)
  — [Wikipedia: Bayesian knowledge tracing](https://en.wikipedia.org/wiki/Bayesian_knowledge_tracing); [pyBKT, arXiv 2105.00385](https://arxiv.org/pdf/2105.00385)
- **BKT update equations:**
  - Posterior after a correct answer: p(L|c) = p(L)(1−S) / [p(L)(1−S) + (1−p(L))G]
  - Posterior after a wrong answer: p(L|w) = p(L)S / [p(L)S + (1−p(L))(1−G)]
  - Transition: p(L_{t+1}) = p(L|obs) + (1−p(L|obs))·T
  - Predicted correct: p(C) = p(L)(1−S) + (1−p(L))G
  — [Wikipedia: BKT](https://en.wikipedia.org/wiki/Bayesian_knowledge_tracing)
- **Forgetting variant:** pyBKT supports a forgetting parameter, with P(L_{t+1}) = P(L_t|Y_t)(1−F) + (1−P(L_t|Y_t))T. — [pyBKT arXiv 2105.00385](https://arxiv.org/pdf/2105.00385)
- **Threshold:** the Wikipedia article gives no standard mastery threshold. One source in the search set used P(L) ≥ 0.7. The 0.95 value is common practice but was not confirmed by a fetched primary source. — [Wikipedia: BKT](https://en.wikipedia.org/wiki/Bayesian_knowledge_tracing)
- **Elo for education:** each answer is treated as a "match" between student and item, giving quick estimates of both student skill and item difficulty. Pelánek argues Elo is "simple, robust, and effective." — [Pelánek 2016, Computers & Education (accepted manuscript)](https://www.fi.muni.cz/~xpelanek/publications/CAE-elo.pdf)
- **Elo uncertainty function:** related work uses U(n) = α/(1+βn) to shrink the update step as a learner or item accumulates answers (n = number of prior updates). — [Pelánek et al., its-matmat](https://www.fi.muni.cz/~xpelanek/publications/its-matmat.pdf); [Pelánek 2016](https://www.fi.muni.cz/~xpelanek/publications/CAE-elo.pdf)
- **Elo caveat:** Elo ratings are generally biased, with context-dependent variance, and variance inflates in some adaptive scenarios. — [Keeping Elo alive, BJMSP 2025](https://research.tilburguniversity.edu/en/publications/keeping-elo-alive-evaluating-and-improving-measurement-properties/)

### Inferences
- **Standard Elo form (not verified from a fetched page):**
  ```
  P(correct) = 1/(1+exp(−(θ_student − d_item)))
  θ += K·(correct − P)
  d −= K·(correct − P)
  K = U(n)
  ```
  Verify against Pelánek 2016 before citing in the pitch.
- **"Move faster" mechanic:**
  - Per prerequisite concept, ask one diagnostic question first.
  - Strong explanation (all claims covered, misconception spotted unprompted) plus high confidence: set P(L0) high (e.g. 0.85), and one more success crosses threshold, so skip the video and practice.
  - Weak explanation: full video → Socratic → practice.
  - Graded claim coverage can map to a BKT "correct" observation, e.g. ≥ 2/3 claims covered with no reinforced misconception.
- **Calibration:**
  - Per-answer Brier = (confidence/5 − correctness)².
  - Overconfidence = mean(confidence) − mean(correctness).
  - These are standard definitions, but I did not fetch a source for them in this session.

### Gaps
- I did not fetch primary sources for the Brier score, overconfidence index, computerized adaptive testing (CAT) item-selection rules, or a citation for the 0.95 mastery threshold. The Corbett & Anderson 1995 original was not retrieved.

## Stopping criteria, hint ladders, and when to switch to direct instruction

### Takeaway
The assistance dilemma (Koedinger & Aleven 2007) says both too much and too little help hurt. Mid-level assistance beat worked examples and unsupported problem solving in one chemistry study. Worked examples help novices but hurt more expert students (expertise reversal). So use a bounded ladder ending in a bottom-out assertion or worked example, and skip scaffolding for students already showing mastery.

### Cited Findings
- **Assistance dilemma:** the core trade-off is between giving and withholding information. Cognitive Tutors start by withholding solution information and add it only as needed. — [Koedinger & Aleven 2007, Educ. Psych. Review](https://pslcdatashop.web.cmu.edu/KDDCup/FAQ/Koedinger-Aleven-EPR-07.pdf); [Springer DOI](https://link.springer.com/doi/10.1007/s10648-007-9049-0)
- **Experimental evidence:**
  - McLaren et al. (2008) compared high assistance (worked examples), mid, and low (untutored problem solving); mid-level assistance gave better learning than either extreme.
  - Methods that help novices (worked examples) become detrimental at higher expertise (expertise reversal).
  — [Koedinger et al., CogSci 2008](https://www.cs.cmu.edu/~aleven/Papers/2008/Koedinger_ea_CogSci2008.pdf); [HelpNeed predictor, arXiv 2010.04124](https://arxiv.org/pdf/2010.04124)
- **Cost of help:** providing help reduces frustration and saves time but can cause shallow learning. Withholding encourages independence but risks frustration. — [arXiv 2010.04124](https://arxiv.org/pdf/2010.04124)
- **AutoTutor bottom-out:** the ladder ends in an assertion when hint and prompt fail. — [arXiv 2402.09216](https://arxiv.org/pdf/2402.09216)
- **Pacing evidence:** LearnLM's Socratic questioning sometimes outlasted student patience, and human supervisors edited about 25% of messages, mainly for pacing. — [arXiv 2512.23633](https://arxiv.org/pdf/2512.23633)

### Inferences
- **Concrete stopping rule per concept:**
  - Stop with success when all claims are covered and the misconception is corrected.
  - Otherwise allow at most 3 Kai follow-ups per claim (probe → hint → prompt), then a worked example / assertion with the student restating it. This is AutoTutor's "acknowledge."
  - Hard cap of about 6 turns per concept.
- **Advancement:** after a bottom-out, record BKT "incorrect" and schedule a practice item. This avoids rewarding the student for being told.

### Gaps
- I found no source giving an empirically optimal number of Socratic turns for LLM tutors.

## Evaluation: offline metrics, simulated students, learning gain

### Takeaway
Use MRBench's 8 dimensions as the turn-level rubric. Track leakage rate with an LLM judge, as in Zhao et al. Test with simulated students carrying planted misconceptions, but check that the simulator actually holds its misconception: LLM simulators are sycophantic and "un-learn" errors on any feedback. Report Hake's normalized gain for pre/post.

### Cited Findings
- **MRBench:** 192 conversations and 1,596 responses from 7 tutors (LLM and human), drawn from MathDial and Bridge. Gold annotations cover 8 dimensions: mistake identification, mistake location, revealing of the answer, providing guidance, actionability, coherence, tutor tone, and human-likeness. — [Maurya et al., NAACL 2025](https://aclanthology.org/2025.naacl-long.57); [arXiv 2412.09416](https://arxiv.org/abs/2412.09416)
- **Weak proxy metrics:** BLEU and BERTScore are poor proxies for tutoring quality, and trivial responses like "Hello" can inflate them. — [arXiv 2412.09416](https://arxiv.org/html/2412.09416v2)
- **Follow-up tooling:** AITutor-EvalKit builds a lighter multi-task evaluator for 4 MRBench dimensions (BEA 2025 shared task). — [arXiv 2512.03688](https://arxiv.org/html/2512.03688v2)
- **Simulator faithfulness:** LLM student simulators show near-zero misconception faithfulness. They correct answers at similar rates whether feedback targets the true misconception, a different one, or only says "wrong." — [Do & Sonkar, arXiv 2605.12748](https://arxiv.org/pdf/2605.12748); [NeurIPS 2026 poster](https://neurips.cc/virtual/2026/poster/149080)
- **Persona vs. prompt variation:** in a simulated tutor–student study varying tutor style (corrective / neutral / Socratic) and student persona (passive / active / skeptical), misconception detection varied little across conditions. Response style varied mainly with persona. — [AIMECON 2026 WIP](https://aclanthology.org/2026.aimecon-wip.43.pdf)
- **Adversarial students:** fine-tuned adversarial students are stronger leakage probes than prompted ones. — [arXiv 2604.18660](https://arxiv.org/abs/2604.18660)
- **Modeling mistakes:** related work models student mistakes for simulation. — [Learning to Make MISTAKEs, arXiv 2510.11502](https://arxiv.org/html/2510.11502v1)
- **Normalized gain:**
  - Definition: ⟨g⟩ = (post − pre)/(100 − pre), actual gain over maximum possible gain.
  - Hake's survey covered 62 courses (about 6,500 students). Traditional courses averaged about 0.23, and interactive-engagement courses did substantially better.
  - Caveats: per-student vs. class-average computation is inconsistently reported, and the gain does not fully correct for prior preparation.
  — [Hake 1998](https://www.montana.edu/msse/Old_Data_analysis/Hake_1998_Normalized_gain.pdf); [caveats, NSF PAR](https://par.nsf.gov/servlets/purl/10511062)

### Inferences
- **Hackathon eval harness in Vitest (offline, demo mode) plus an optional live script.** For each question, run the teacher-written weak and strong replies and assert:
  1. **Targeting accuracy:** the follow-up's target equals the expected misconception or claim.
  2. **Leakage rate:** 0 turns where n-gram overlap with claim text exceeds the threshold.
  3. **Speed:** the strong reply finishes in ≤ 1 turn.
- **Simulator check:** if you use a Claude-simulated student, make it fail only after verifying it reproduces the planted misconception on a neutral "are you sure?" probe, per Do & Sonkar.

### Gaps
- I did not retrieve the per-model MRBench results, for example which tutors reveal answers most often.

## Generating the rubric from teacher materials (KCs, misconceptions, prerequisite graphs)

### Takeaway
LLM extraction of knowledge components (KCs) and prerequisite edges from course materials works as a draft generator but over-generates: 569 vs. 101 expert KCs in one study. It needs deduplication (cosine-similarity merge) and human review. Prerequisite edges extracted by GPT-4 from lesson PDFs are feasible at small scale.

### Cited Findings
- **KC extraction:** Moore et al. proposed prompting strategies for generating KCs from multiple-choice questions. A follow-up with GPT-4o-mini and a "simulated textbook" strategy produced a KC model slightly worse than the expert one (RMSE 0.4285 vs. 0.4206) and far too many KCs (569 vs. 101). Merging semantically similar KCs by cosine similarity was proposed. — [arXiv 2511.09935](https://arxiv.org/html/2511.09935v1)
- **Misconceptions in CS1:** LLMs can extract program-level KCs from CS1 student code and use them to identify misconceptions. — [NSF PAR 10501958](https://par.nsf.gov/servlets/purl/10501958)
- **Class-level summaries:** an AAAI paper extracts KCs per question, tags student responses, and summarizes common misconceptions and knowledge gaps at class level. — [AAAI](https://ojs.aaai.org/index.php/AAAI/article/view/42114/46075)
- **Prerequisite graph:** GPT-4 extracted 54 topic nodes and 47 directed prerequisite edges from 26 lesson PDFs of a graduate AI course, discarding bidirectional or ambiguous judgments. The graph was used to detect knowledge gaps from conversational AI logs. — [arXiv 2606.10736](https://arxiv.org/pdf/2606.10736)

### Inferences
- **Offline authoring pipeline for the demo:**
  1. Slides → Claude extracts `{concept, prerequisites[], keyClaims[], misconceptions[{wrongBelief, correction, counterexample}]}` as structured output.
  2. Embedding dedup.
  3. Teacher edits in `questions.ts`.
- **Pitch framing:** pitch this as "AI drafts, teacher approves," consistent with the evidence that raw extraction over-generates.

### Gaps
- None of the sources found combines KC extraction, misconception mining, and prerequisite graphs in one validated pipeline.
- I found no study specifically on GAD/algorithms-course misconception extraction.
