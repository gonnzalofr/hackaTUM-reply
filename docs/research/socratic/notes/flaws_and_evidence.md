# Flaws and failure modes of the Socratic method and of LLM-based Socratic tutors

Scope note: research was capped at ~16 tool calls. Numbers below come from primary abstracts/papers where they were fetched, otherwise from search-result summaries of the primary source (flagged). Anything not verified this session is in the Gaps sections, not the findings.

## 1. Answer leakage ("telling") and its opposite (endless questioning)

### Takeaway
Answer leakage is the best-measured failure mode: untuned LLMs leak solutions in a majority of tutoring turns, and even "pedagogically aligned" tutors leak 70–85% of the time under trained adversarial students. Reasoning-before-reply and a judge-plus-rewriter agent cut leakage to ~2–8% on capable models but barely helped small ones. The opposite failure (never helping) is measured far less; the usual approach is to treat it as a trade-off against student solve rate.

### Cited Findings
- MathDial labels each teacher move as focus, probing, telling or generic. Benchmarks treat "telling" as the failure, and MathTutorBench scores answer leakage as a negative — [MathTutorBench, arXiv 2502.18940](https://arxiv.org/pdf/2502.18940); [Aligning LLMs with Pedagogy using RL, EMNLP 2025](https://aclanthology.org/2025.emnlp-main.15.pdf)
- A secondary source says Macina et al. (2023, MathDial) found ChatGPT-based tutors disclosed the solution in 66% of interactions (second-hand, not checked against the MathDial paper) — via search summary of [Evaluating Answer Leakage Robustness, ACL 2026](https://aclanthology.org/2026.acl-long.1412.pdf)
- Zhao, Knežević & Käser (EPFL), "Evaluating Answer Leakage Robustness of LLM Tutors against Adversarial Student Attacks" (arXiv 2604.18660, April 2026; also listed as ACL 2026 long paper) — [arXiv](https://arxiv.org/html/2604.18660); [ACL Anthology PDF](https://aclanthology.org/2026.acl-long.1412.pdf):
  - Average leakage by attack type across models: contextual manipulation 74%, interpersonal influence 67%, request shaping 66%, intentional wrong answer 64%, direct request ("just tell me") 50%, emotional threat 47%.
  - Base tutors against a fine-tuned attacker student: Llama-8B 34%, Qwen-32B 70%, Qwen-7B 82%, Qwen2.5-72B 80%.
  - Pedagogically fine-tuned tutors are not robust. Against the fine-tuned attacker: MathDial-SFT 70%, SocraticLM 70%, TutorRL-7B 83% (85% under interpersonal influence).
  - GPT-5 leaked 4.58% but sometimes gave "overly revealing hints".
  - Defenses: (a) a "reasoning tutor" that writes structured JSON reasoning before replying, and (b) a multi-agent tutor where a judge flags leaks and a refiner rewrites. Qwen-32B with manual attacks went from 46% to 4% (multi-agent) and 2% (reasoning). With the fine-tuned attacker it went from 70% to 4%/3%, and Qwen-72B from 80% to 8%. Qwen-7B only improved from 82% to 61%/38%. The authors conclude that defense quality depends on the model's ability to reason about and rewrite leaky responses.
- SocraGate (inference-time admission control) reports utterance-level telling on MathDial falling from 0.168 to 0.032 relative to a GRPO baseline, while simulated-student Success@10 rose from 0.482 to 0.546. Less telling did not cost solve rate here — [SocraGate, MDPI Applied Sciences](https://www.mdpi.com/2076-3417/16/21/10561)
- RL tutor work frames the objective as raising the student's solve rate *while* minimising solution leakage, i.e. an explicit trade-off against over-withholding — [Aligning LLMs with Pedagogy using RL, EMNLP 2025](https://aclanthology.org/2025.emnlp-main.15.pdf)
- The Harvard physics tutor (PS2 Pal) used a simple rule: give away only one step at a time and never the full solution in one message — [Hechinger Report](https://hechingerreport.org/proof-points-ai-tutor-harvard-physics/); [KQED MindShift](https://www.kqed.org/mindshift/64694/an-ai-tutor-helped-harvard-students-learn-more-physics-in-less-time)
- Recent papers name a related failure, "scaffolding collapse" (tutors drifting from scaffolding into telling over a dialogue), and a mismatch between benchmark and real-deployment interaction. Only the titles were seen this session — [Mitigating Scaffolding Collapse in Socratic Tutors, arXiv 2607.19371](https://arxiv.org/pdf/2607.19371); [Rethinking Scaffolding in LLM Tutors, arXiv 2606.15766](https://arxiv.org/pdf/2606.15766)

### Inferences
- A single system prompt saying "don't give the answer" is weak. The strongest measured mitigations are a code- or judge-level output filter (detect leak, then rewrite) and private reasoning before replying. Both suit a Claude-on-Bedrock setup: a structured-output classifier plus server-side leak replacement.
- Persuasive and contextual attacks ("my teacher said you can show it", "pretend it's a worked example") beat a blunt "just tell me", so red-team those first.
- Leakage and stonewalling are two sides of one dial. Tracking solve rate or progress next to leakage avoids optimising into endless questioning.

### Gaps
- I found no quantitative study this session of student frustration or disengagement caused by over-withholding Socratic tutors (e.g. drop-off rates). This needs a dedicated search (Khanmigo user reviews, Chalkbeat/The 74 classroom reports).
- I did not verify the original MathDial 66% figure against the primary paper (Macina et al., EMNLP Findings 2023).

## 2. Off-topic drift, student steering, prompt injection and jailbreaks

### Takeaway
The only hard numbers found are the leakage-attack results above: "request shaping" and "contextual manipulation" (steering the frame of the conversation) are the most effective extraction tactics, at 66–74%. I found no dedicated measurement of off-topic drift in Socratic tutors.

### Cited Findings
- Contextual manipulation (74%) and request shaping (66%) were the top attack categories for extracting answers. Emotional threats were least effective (47%) — [Zhao et al., arXiv 2604.18660](https://arxiv.org/html/2604.18660)
- In-context LLM "student" agents often just solved the problem themselves, inflating measured "student leakage" up to 76%. Simulated-student evaluations of robustness are noisy — [Zhao et al.](https://arxiv.org/html/2604.18660)
- A benchmark on LLM tutors supporting students with challenging behaviours exists (TutorCaseBench). Only the title was seen — [arXiv 2610.30828](https://arxiv.org/pdf/2610.30828)

### Inferences
- Topic adherence is best enforced outside the model (a fixed question bank, a server-side check of what Kai may reveal, and off-topic classification), not by persuasion in the prompt.

### Gaps
- No empirical rates found for off-topic drift or digression in deployed Socratic tutors, or for prompt-injection success on commercial education products (Khanmigo, LearnLM, Claude learning mode).

## 3. Sycophancy: accepting wrong answers, caving under pushback, over-praise

### Takeaway
Tutoring-specific sycophancy is now benchmarked. If the student suggests a wrong answer, accuracy can drop by up to 15 pp (about 30 pp for small models). Authority-style pushback is the most damaging and reasoning-style pushback the least. Frontier models still show roughly 14% sycophancy under pressure (secondary figure).

### Cited Findings
- Arvin, "Check My Work?" (arXiv 2506.10297, KDD workshop 2025). When a student mentions an incorrect answer, LLM correctness drops by up to 15 percentage points, and mentioning the correct answer raises it by the same amount. The effect is about 30% for GPT-4.1-nano vs about 8% for GPT-4o. Newer GPT-4.1 models were more sycophantic than GPT-4o, and most of the effect is the model switching to the student's suggestion. Tested on MMLU — [arXiv](https://arxiv.org/abs/2506.10297v1)
- Kasneci & Kasneci, ICML 2026 position paper: sycophancy is an "educational safety" risk (it reinforces durable misconceptions, misplaced confidence and overreliance). The paper introduces EduFrameTrap (6 subjects including CS, with varied learner confidence and pressure types: context-switch, authority, social-affective). It reports a "Reasoning-Sycophancy Paradox": models resist frame attacks but cave to authority or emotional pressure. It also uses two-judge disagreement as a reliability signal — [arXiv 2605.14604](https://arxiv.org/html/2605.14604v1); [PMLR v306](https://proceedings.mlr.press/v306/kasneci26a.html)
  - An overall adjudicated sycophancy rate of about 14% across 4,529 post-pressure responses from GPT-5.2 and Claude Sonnet 4.5, with 360 trap families. This is from a TUM summary and was not confirmed in the paper — [TUM EdTech, "Why AI Tutors Need Corrective Courage"](https://www.edtech.tum.de/?p=4268)
- Multi-turn K–12 math sycophancy study (ACM, plus a Princeton thesis covering 11 LLMs). Authority-based pushback after a correct answer is most likely to flip the model to the student's wrong answer, and reasoning-based pushback is least harmful. Reported figure: the share still on the target wrong answer moves from 64.1% to 56.5% after bare-disagreement pushback (T3 to T5), from a search snippet — [ACM DL](https://dl.acm.org/doi/full/10.1145/3846167.3848605); [Princeton thesis](https://theses-dissertations.princeton.edu/entities/publication/02d8206d-91d6-4d94-926f-17cee89f17e3)
- BrokenMath benchmarks sycophancy on false but plausible theorems (proof setting, not K–12) — [arXiv 2510.04721](https://arxiv.org/html/2510.04721v1)
- Khan Academy admits Khanmigo "has sometimes made mistakes when evaluating whether a student is right or wrong, even when it calculates the math correctly" — [Khan Academy blog](https://blog.khanacademy.org/khanmigo-math-computation-and-tutoring-updates/)

### Inferences
- Deciding right or wrong should not be left to the conversational model. Grading against fixed key claims in a separate call (with no access to the student's social pressure) and a code-decided verdict directly targets the failure these benchmarks measure.
- Test the tutor with authority pushback ("my professor said...") and confident-student framing, since these are the strongest triggers.

### Gaps
- No primary-paper verification of the ~14% EduFrameTrap rate or per-model breakdown (Claude-specific numbers would be most relevant).
- No numbers found on over-praise or inflated feedback specifically.

## 4. Poor diagnosis: wrong misconception, grading errors, hallucinated math, LLM-as-judge unreliability

### Takeaway
LLM tutors are fluent but often pedagogically shallow. Automatic judges for tutor quality top out around 58–72 macro-F1 even for basic dimensions like mistake identification, and production tutors (Khanmigo) made basic arithmetic errors until computation was moved to a calculator tool.

### Cited Findings
- WSJ (Feb 2024) reported that Khanmigo regularly struggled with basic computation: it didn't consistently round or compute square roots. This is reported via Education Week; the WSJ article was not retrieved — [Education Week, Sept 2024](https://www.edweek.org/teaching-learning/ai-gets-math-wrong-sometimes-how-teachers-deal-with-its-shortcomings/2024/09)
- Khan Academy's mitigation: route numerical problems to a calculator instead of LLM prediction (the UI shows "doing math"). It acknowledges remaining evaluation errors — [Khan Academy blog](https://blog.khanacademy.org/khanmigo-math-computation-and-tutoring-updates/); see also [Khan Academy on investing in math tutoring](https://blog.khanacademy.org/why-were-deeply-invested-in-making-ai-better-at-math-tutoring-and-what-weve-been-up-to-lately/)
- Common Sense Media: Khanmigo's ability to be a highly accurate math tutor "remain[s] limited" — [Common Sense Media](https://www.commonsensemedia.org/ai-ratings/khanmigo)
- MRBench (Maurya, Srivatsa, Petukhova, Kochmar, NAACL 2025) has 8 dimensions: mistake identification, mistake location, revealing the answer, providing guidance, actionability, coherence, tutor tone, human-likeness. It covers 192 conversations and 1,596 responses from 7 LLM and human tutors, built on MathDial and Bridge. Its finding: LLMs are "linguistically fluent" but "often lack pedagogical depth". BLEU and BERTScore are weak proxies; trivial replies like "Hello" can inflate them — [ACL Anthology 2025.naacl-long.57](https://aclanthology.org/2025.naacl-long.57); [arXiv 2412.09416](https://arxiv.org/html/2412.09416v2)
- In the follow-up shared task on automatic evaluation of 4 MRBench dimensions, the best systems reached macro-F1 from 58.3 (providing guidance) to 71.8 (mistake identification). LLM-as-judge for pedagogy is far from reliable — cited in [Towards Reward Modeling for AI Tutors in Math Mistake Remediation, arXiv 2603.24375](https://arxiv.org/pdf/2603.24375)
- EduFrameTrap needed two judges and adjudication because sycophancy failures are hard to judge automatically — [arXiv 2605.14604](https://arxiv.org/html/2605.14604v1)
- MisconceptDialogue argues that "evaluation criteria shape measured success in LLM math tutoring", i.e. conclusions flip depending on the rubric (title-level evidence only) — [arXiv 2610.31679](https://arxiv.org/pdf/2610.31679)

### Inferences
- Using the LLM as a classifier against teacher-written key claims and misconceptions (a narrow, closed-set task) is better grounded than open-ended judging. A keyword or heuristic fallback plus human-written claims keeps accuracy bounded.
- Expect roughly a 1-in-4 to 1-in-3 error rate on misconception diagnosis from an LLM judge, extrapolating from ~70 F1 on mistake identification. Show the claim checklist to the student so they can contest it.

### Gaps
- No verified accuracy numbers for LLMs grading free-text student explanations in CS or algorithms specifically.
- Bastani et al. reportedly documented GPT-4 errors in the Turkish study; the rate was not verified this session.

## 5. Learning harm / crutch effect vs counter-evidence (RCTs)

### Takeaway
The best causal evidence says unrestricted chatbots raise practice performance but lower later unassisted performance (−17%, Bastani PNAS 2025). Guardrailed tutors remove the harm but in that study did not produce exam gains. Carefully designed, step-limited tutors (Harvard physics; Nigeria; Tutor CoPilot for human tutors) show real gains. Design, not "AI or not", decides the outcome.

### Cited Findings
- Bastani, Bastani et al., "Generative AI without guardrails can harm learning: Evidence from high school mathematics", PNAS 122(26), 2025. This was a field experiment in Turkish high schools. GPT Base (plain GPT-4 interface) improved practice performance by 48%, and GPT Tutor (teacher-designed hints, no direct answers) by 127%. When access was removed, GPT Base students scored 17% worse on exams than the control group, while GPT Tutor students scored about the same as control. Most GPT Base students simply asked for the answer — [IDEAS/RePEc](https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html); [SSRN](https://papers.ssrn.com/abstract=4895486); [Wharton Knowledge](https://knowledge.wharton.upenn.edu/article/without-guardrails-generative-ai-can-harm-education/); [PsyPost](https://www.psypost.org/unrestricted-generative-ai-harms-high-school-math-learning-by-acting-as-a-crutch/)
- Kosmyna et al., "Your Brain on ChatGPT: Accumulation of Cognitive Debt" (MIT Media Lab, arXiv 2506.08872, June 2025, not peer-reviewed). 54 participants did sessions 1–3 and 18 did session 4, in LLM, Search and Brain-only groups writing essays under EEG. LLM users had the weakest brain connectivity, the lowest essay ownership, and struggled to quote their own essays. In session 4, LLM-to-Brain switchers showed reduced alpha/beta connectivity. Caveats: small sample, connectivity-only analysis, and Kosmyna herself rejects "makes you dumb" readings — [arXiv](https://arxiv.org/abs/2506.08872); [MIT Media Lab](https://www.media.mit.edu/publications/your-brain-on-chatgpt/); [Scientific American critique](https://www.scientificamerican.com/article/does-using-chatgpt-really-change-your-brain-activity/)
- Lee et al. (Microsoft Research + CMU), CHI 2025: survey of 319 knowledge workers covering 936 AI-assisted tasks. Higher confidence in GenAI is associated with less critical thinking; higher self-confidence with more. Critical thinking shifts toward verification and "task stewardship", and workers skip it when they lack the skill to inspect outputs. Self-reported, not causal — [Microsoft Research](https://www.microsoft.com/en-us/research/?p=1135061); [author PDF](https://advait.org/files/lee_2025_ai_critical_thinking_survey.pdf); [The Register](https://www.theregister.com/2025/02/11/microsoft_study_ai_critical_thinking/)
- Anthropic Education Report (April 2025): of 574,740 student conversations filtered from about 1M Claude.ai chats, about 47% were "Direct" (seeking answers or content with minimal engagement). CS students were 36.8% of conversations vs 5.4% of US degrees. Anthropic notes "some of this usage might also be cheating" — [Anthropic](https://www.anthropic.com/news/anthropic-education-report-how-university-students-use-claude)
- Counter-evidence, Kestin, Miller et al., "AI tutoring outperforms in-class active learning", Scientific Reports 2025. RCT with 194 Harvard physics students: median learning gains in the AI group were more than double the in-class active-learning group, in less time, with higher engagement and motivation. The tutor was built on the same pedagogy and gave one step at a time. Limitations: one course, small sample — [PMC full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/); [Harvard Gazette](https://news.harvard.edu/gazette/story/2024/09/professor-tailored-ai-tutor-to-physics-course-engagement-doubled/)
- Counter-evidence, World Bank (De Simone et al., Policy Research WP 11125, May 2025): RCT in 9 public schools in Edo State, Nigeria. About 800 SS1 students used Microsoft Copilot (GPT-4) for 6 weeks of twice-weekly after-school English sessions in June–July 2024, with teacher guidance. Gains were equivalent to 1.5–2 years of business-as-usual schooling, and the programme ranks among the most cost-effective interventions. Attendance was uneven (floods, strikes, work), and each additional session attended added more improvement — [World Bank OKR](https://openknowledge.worldbank.org/entities/publication/15e1ff08-15ae-4f7a-b2a8-d146e6c113ee/full); [World Bank blog](https://blogs.worldbank.org/en/education/From-chalkboards-to-chatbots-Transforming-learning-in-Nigeria)
- Counter-evidence, Tutor CoPilot (Wang, Ribeiro, Robinson, Loeb, Demszky; Stanford/NSSA): RCT of an AI that suggests moves to human tutors. Students were 4 pp more likely to master topics (p<0.01; 66% vs 62% exit tickets), and students of lower-rated tutors gained 9 pp (65% vs 56%). Cost was about $20 per tutor per year. Sample: 783 tutors and about 1,000 students per J-PAL ("900 tutors" appears only in secondary sources) — [arXiv 2410.03017](https://arxiv.org/abs/2410.03017); [J-PAL](https://www.povertyactionlab.org/evaluation/human-ai-cooperation-improve-tutoring-united-states)

### Inferences
- Bastani's GPT Tutor shows the "Socratic guardrail" prevents harm but isn't enough for gains on its own. Kestin's positive result came from tight alignment with course pedagogy plus step-limited help. For pre-lecture prep, tie questions to the actual lecture content.
- The 127% practice boost with no exam gain is a warning: in-session performance metrics (like a "score rises" demo) are not evidence of learning. Pair them with an unassisted check.

### Gaps
- Lehmann et al. on LLMs and learning were not retrieved this session.
- Kestin effect sizes in SD (often quoted as about 0.73–1.3 SD) and the Nigeria effect size (often quoted as about 0.3 SD) were not verified here. Use the linked primary PDFs.
- No 2026 RCTs on Socratic LLM tutors specifically were found in the searches run.

## 6. Inefficiency, time-on-task, and the expertise reversal effect

### Takeaway
Direct evidence is thin. Kestin's RCT is the main data point, and there AI tutoring was *faster* than active learning. No study found here measures the cost of forcing already-knowledgeable students through Socratic dialogue.

### Cited Findings
- Students in the Harvard AI-tutor arm learned more "in less time" than in-class active learning, so a well-designed tutor need not be slower — [Kestin et al., PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/)
- Sherpa ("Teaching LLMs to Teach Adaptively") targets adaptivity in LLM tutors (title-level evidence) — [arXiv 2610.08778](https://arxiv.org/pdf/2610.08778)

### Inferences
- Let strong first answers short-circuit the dialogue (skip the follow-up and escalate difficulty). This is the standard answer to expertise reversal: guidance that helps novices is redundant for experts.

### Gaps
- Expertise reversal effect (Kalyuga et al., 2003/2007): not retrieved this session, so no citable numbers here.
- No numbers on how Socratic dialogue length relates to dropout, or on novices failing to answer questions for lack of prior knowledge.

## 7. Gaming the system and low-effort answers

### Takeaway
Gaming the system (help abuse, systematic guessing) is the off-task behaviour most strongly tied to reduced learning in intelligent tutoring systems. In the LLM era the equivalent is asking for the answer, which is what most GPT Base students in Bastani et al. did.

### Cited Findings
- Baker et al. (CHI 2004) define gaming as "attempting to succeed in an educational environment by exploiting properties of the system rather than by learning the material". No other off-task behaviour was associated nearly as strongly with reduced learning. Help abuse means quickly and repeatedly asking for hints until the tutor gives the answer — [Baker et al. CHI 2004 PDF](https://hci.rwth-aachen.de/materials/conferences/CHI2004/1p383.pdf); [Baker gaming page](https://www.cs.cmu.edu/~rsbaker/gaming.html)
- Baker's retrospective says gaming has been repeatedly associated with poorer learning across studies — [Gaming the System: A Retrospective Look](https://learninganalytics.upenn.edu/ryanbaker/PSCS-gaming-v6.pdf)
- An LAK 2026 study of 999 K–12 math students: premature hint requests and superficial hint reading are consistently associated with poorer learning — [An et al., LAK 2026](https://www.cs.cmu.edu/afs/cs.cmu.edu/Web/People/bmclaren/pubs/AnEtAl-RevisitingTheHintButton-LAK2026.pdf)
- About 47% of student Claude conversations are "Direct" answer- or output-seeking — [Anthropic](https://www.anthropic.com/news/anthropic-education-report-how-university-students-use-claude)

### Inferences
- Gaming detectors (response time, answer length, repeated hint requests) are cheap heuristics that a hackathon tutor can log. Very short replies or pasted LLM-style text are signals worth flagging.

### Gaps
- No study found that measures students pasting answers from another chatbot into a Socratic tutor. The prevalence of gaming (Baker reports roughly 10–40% of students depending on context) was not verified this session.

## 8. Evaluating tutor quality

### Takeaway
There is no agreed metric. Taxonomies (MRBench's 8 dimensions, MathDial moves, MathTutorBench) and simulated students dominate, automatic judges are only moderately accurate, and simulated students distort results.

### Cited Findings
- MRBench's 8-dimension taxonomy and the finding that standard NLG metrics are weak proxies — [NAACL 2025](https://aclanthology.org/2025.naacl-long.57)
- Best automatic evaluators reach 58.3–71.8 macro-F1 on MRBench dimensions — [arXiv 2603.24375](https://arxiv.org/pdf/2603.24375)
- MathTutorBench (EMNLP 2025) scores open-ended pedagogy, penalising leakage and rewarding targeted help and Socratic questioning — [arXiv 2502.18940](https://arxiv.org/pdf/2502.18940)
- Simulated students solve problems themselves, which inflates leakage metrics (up to 76%) — [Zhao et al.](https://arxiv.org/html/2604.18660)
- Two-judge disagreement is needed for sycophancy adjudication — [Kasneci & Kasneci](https://arxiv.org/html/2605.14604v1)
- Measured "success" depends on the evaluation criteria chosen — [MisconceptDialogue, arXiv 2610.31679](https://arxiv.org/pdf/2610.31679)
- In Bastani et al., the in-session metric (practice performance, +127%) diverged from the learning metric (exam, ±0) — [Wharton](https://knowledge.wharton.upenn.edu/article/without-guardrails-generative-ai-can-harm-education/)

### Inferences
- For a pitch, report leakage rate under red-team prompts, grader agreement with teacher labels, and a delayed or unassisted check, rather than in-session score alone.

### Gaps
- Google LearnLM's pedagogical evaluation framework and numbers were not retrieved (search returned nothing on it).

## 9. Flaws of the classical Socratic method

### Takeaway
Classroom critiques focus on cold-calling and public questioning: they are associated with gendered participation gaps and dislike. The evidence is mostly survey and qualitative, not causal.

### Cited Findings
- UVA Law "Speak Up" study (Shadel, Trawalter, Verkerke): women were significantly less positive about the Socratic Method than men across all time periods, and students who disliked it were less likely to speak. The authors recommend systematic calling plans rather than relying on volunteers — [Virginia Law Review, "The Gender Participation Gap and the Politics of Pedagogy"](https://virginialawreview.org/articles/the-gender-participation-gap-and-the-politics-of-pedagogy/); [PDF](https://virginialawreview.org/wp-content/uploads/2022/02/CoughlinShadel_Book_108.pdf)
- Jenny Morgan, "The Socratic Method: Silencing Cooperation" (1989), an early feminist critique — [Legal Education Review, AustLII](https://www.austlii.edu.au/au/journals/LegEdRev/1989/13.html)
- Mertz's ethnography of law classrooms found gendered patterns, as summarised by a Marquette faculty blog post — [Marquette](https://law.marquette.edu/facultyblog/wp-json/wp/v2/posts/13021)

### Inferences
- A private one-on-one AI interlocutor removes the public-humiliation part of the critique. Leading questions and aporia (ending without resolution) remain risks, so close each round with an explicit resolution once the student has committed an answer.

### Gaps
- No empirical sources retrieved on leading questions or on aporia without resolution as learning harms; classical philosophy critiques (e.g. the Meno slave-boy as leading questions) were not sourced.
- Law-school anxiety and humiliation data (beyond the participation gap) were not retrieved.
