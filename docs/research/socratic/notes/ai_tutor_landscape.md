# AI Socratic Tutor Landscape (products, research systems, datasets, benchmarks), as of Nov 2026

Scope note: the research used about 20 tool calls. Items marked **[older]** predate 2025. Items marked **[vendor claim]** are the company's own unreviewed statements. Items in Gaps were not verified in this session; do not cite them as fact without checking.

## Products: what is Socratic about each, known architecture, published evaluation

### Takeaway
Every major general-purpose assistant now has a "don't give the answer" mode: ChatGPT Study mode (Jul 2025), Claude Learning mode (Apr 2025), Gemini Guided Learning/LearnLM (2025). These modes are mostly **system-prompt layers over the base model**, and the user can switch them off. The products that publish real engineering lessons (Khanmigo, CS50 Duck, Jill Watson) all concluded that **prompting alone is not enough**. Each added code-level components: verifier agents, response screeners, entailment checks, rate limits. They also run A/B evaluations with explicit "answer giveaway" guardrail metrics.

### Cited Findings

**Khan Academy Khanmigo**
- 2024–25 prompting lessons: the model "provides a different answer every time" for the same prompt, so Khan built evaluation systems that rerun each prompt repeatedly. When prompts grew too long, "the model starts randomly ignoring different parts of the instructions." The fix was to split prompts into chained sections. — [Khan Academy blog, 7-step prompt engineering](https://blog.khanacademy.org/khan-academys-7-step-approach-to-prompt-engineering-for-khanmigo); [Lesson-plan prompt post](https://blog.khanacademy.org/?p=14782)
- Math errors: Khanmigo runs a separate behind-the-scenes **"math agent"** that verifies calculations and expressions before the tutor responds, a tutor + verifier design. Accuracy improved when the system could see human-made exercises, steps, hints and solutions before calculating, and new symbolic-math capabilities improved geometry, calculus and trig. Khan also admits it "sometimes makes mistakes when evaluating whether a student is right or wrong, even when it calculates the math correctly." — [Khanmigo math computation updates](https://blog.khanacademy.org/khanmigo-math-computation-and-tutoring-updates/); [Why we're invested in AI math tutoring](https://blog.khanacademy.org/why-were-deeply-invested-in-making-ai-better-at-math-tutoring-and-what-weve-been-up-to-lately/)
- **May 2026 learnings post (most current):** About 20 A/B product tests ran from Oct 2025 to Apr 2026 over more than 15M tutoring threads. Core metrics were latency, next-item correctness, and "cognitive engagement" rated passive/active/constructive. Guardrail metrics were **answers given away before the student responded**, math error rate, and interactions per thread. A change shipped only if its "chance to win" exceeded 0.95 with no guardrail harm. — [Khan Academy blog, "How Khan Academy Is Building a Better AI Tutor"](https://blog.khanacademy.org/?p=21314)
- Context findings from the same post, directly relevant to prerequisite-aware tutoring:
  - Adding examples of different problem types to the prompt had **no effect**.
  - **Surfacing unmastered prerequisite skills with a brief review raised next-item correctness 2.7%.**
  - A summary of recent problem history raised it 3.4%, for about 6.1% total from learning-history context.
  - Full conversation logs helped only after switching **from JSON to plain text** (+5.09% cognitive engagement).
  - Limiting the math agent to *checking work already done*, rather than solving the remaining steps, cut answer giveaways by **50%** and saved 400 ms.
  - A full paper is due at AIED 2026.
  - [vendor claim, A/B data] — [Khan Academy blog](https://blog.khanacademy.org/?p=21314)
- Independent view: Common Sense Media rates Khanmigo's ability to be a highly accurate math tutor as "limited". — [Common Sense Media AI rating](https://www.commonsensemedia.org/ai-ratings/khanmigo)
- Scale: about 700k users across 380 US districts in the 2024–25 school year. — [Axios](https://www.axios.com/2025/07/29/openai-chatgpt-study-mode)

**OpenAI ChatGPT Study mode** (launched 29 Jul 2025)
- Built from **custom system instructions**, not a separate model. The instructions were written with teachers, scientists and pedagogy experts. Target behaviours: encourage active participation, manage cognitive load, build metacognition and self-reflection, foster curiosity, give actionable feedback. Features: Socratic questions and hints, sectioned responses, skill checks plus memory for personalization, quizzes, and a per-conversation toggle. OpenAI says it plans to "train this behavior directly into our main models". It publishes **no quantitative evaluation**, only student quotes and a planned study with Stanford SCALE. — [OpenAI, Introducing study mode](https://openai.com/index/chatgpt-study-mode/)
- Limitation: students can trivially switch back to normal mode to get the answer. — [TechCrunch](https://techcrunch.com/2025/07/29/openai-launches-study-mode-in-chatgpt)

**Anthropic Claude Learning mode / Claude for Education** (Apr 2025)
- Learning mode launched with Claude for Education inside Projects. It guides reasoning with questions such as "How would you approach this problem?" and "What evidence supports your conclusion?" — [Anthropic, Introducing Claude for Education](https://www.anthropic.com/news/introducing-claude-for-education)
- It was later opened to all Claude.ai users as a "Learning" style in the style dropdown, and it can be toggled off. A Claude Code variant pauses work and asks the developer to fill `#TODO` sections. — [Engadget](https://engadget.com/ai/anthropic-brings-claudes-learning-mode-to-regular-users-and-devs-170018471.html); [VentureBeat](https://venturebeat.com/business/anthropic-flips-the-script-on-ai-in-education-claude-learning-mode-makes-students-do-the-thinking)
- Being implemented as a style suggests a prompt layer; no Anthropic evaluation was found (see Gaps). Reviewers found it leans heavily, sometimes excessively, on Socratic questioning. — [Tom's Guide](https://www.tomsguide.com/ai/claudes-new-learning-modes-take-on-chatgpts-study-mode-heres-what-they-do)
- A Northeastern guide claims improved exam performance, but its source is an unlinked "Anthropic Education Research". **Unverified.** — [Northeastern](https://learning.northeastern.edu/ai-student-guides-using-claude-learning-mode-to-study)

**Google LearnLM / Gemini Guided Learning**
- **[older] LearnLM-Tutor (Jul 2024):** Gemini 1.0 **fine-tuned** for 1:1 tutoring, evaluated with 7 benchmarks combining human and automatic evaluation. Educators and learners preferred it over prompted Gemini on most pedagogical attributes. Deployed in ASU Study Hall intro programming. — [arXiv 2407.12687, "Towards Responsible Development of Generative AI for Education"](https://arxiv.org/html/2407.12687v3)
- **LearnLM tech report (Dec 2024, v3):** recasts pedagogy as **"pedagogical instruction following"**. Training and eval examples carry system-level instructions that describe the desired pedagogy attributes. Teachers specify behaviour; it is not hard-coded. Evaluation is a 3-stage pipeline in which experts role-play specific learners chatting with pairs of tutors. Expert preference over GPT-4o was +31%, over Claude 3.5 Sonnet +11%, and over Gemini 1.5 Pro +13%. — [arXiv 2412.16429](https://arxiv.org/abs/2412.16429)
- LearnLM was folded into Gemini 2.5 (I/O, May 2025). Google claims Gemini 2.5 Pro beat competitors on five learning-science principles. [vendor claim] — [Google blog](https://blog.google/outreach-initiatives/education/google-gemini-learnlm-update/); [Google Cloud LearnLM page](https://cloud.google.com/solutions/learnlm)
- **Outcome evidence:** a pre-registered RCT with 1,763 Grade 7–8 students in Sierra Leone (with Fab AI) found significant learning gains with ≥12 h of Guided Learning use over 8 weeks; 0.1% of messages had factual errors. In an Eedi maths study, students tutored by LearnLM were 5.5 pp more likely to solve novel problems on later topics than students with human tutors alone. [vendor-reported, not independently checked] — [Google Cloud LearnLM page](https://cloud.google.com/solutions/learnlm)

**Duolingo Max** [older, Mar 2023]
- *Explain My Answer* gives a GPT-4 explanation after an exercise, and the learner can ask follow-ups. *Roleplay* is a scenario chat with AI feedback on accuracy and complexity at the end. Duolingo says it "trained the model for our use case" (method unpublished) and that humans review generated output. Quality is proxied by how deep learners go before returning to the lesson. This is explanation-on-demand, **not Socratic**. — [OpenAI customer story](https://openai.com/index/duolingo); [Duolingo blog](https://blog.duolingo.com/duolingo-max/); [Duolingo investor release](https://investors.duolingo.com/news-releases/news-release-details/duolingo-max-shows-future-ai-education)

**Harvard CS50 Duck (CS50.ai)**
- SIGCSE 2024 paper (Liu, Zenke et al.): "pedagogical guardrails" that guide rather than give solutions. Piloted summer 2023 with about 70 students, then thousands online and about 500 on campus. — [Teaching CS50 with AI, SIGCSE 2024 PDF](https://cs.harvard.edu/malan/publications/V1fp0567-liu.pdf); [CS50.ai docs](https://cs50.readthedocs.io/cs50.ai/)
- SIGCSE 2025 follow-up ("Improving AI in CS50: Leveraging Human Feedback"): **"instruction dilution"** in long prompts causes non-compliance, such as the Duck emitting large code blocks. — [fp0627 PDF](https://cs.harvard.edu/malan/publications/fp0627-liu.pdf)
- Sep 2026 status: the Duck is built on the ChatGPT API. It has two layers, a plain-English prompt ("do not give students outright answers") plus **custom code that screens each response before the student sees it and can reject it and request a retry**. Despite this it still emits code blocks "up to a quarter of the time" (cited from the second paper). A Zelda-style **"heart" rate limit** caps questions per unit of time because some students asked about 200 questions. — [Harvard Gazette, Sep 2026](https://news.harvard.edu/gazette/story/2026/09/taming-the-duck-for-starters/)

**Georgia Tech Jill Watson (ChatGPT era)**
- 2024 paper: a modular, skill-based architecture inspired by XiaoIce. Safety comes from the OpenAI Moderation API on inputs and outputs, a skill classifier that rejects irrelevant queries, and polite-response prompts. Answers are restricted to validated course material and **each response is verified by textual entailment** against it. It outperformed legacy Jill and the OpenAI Assistants service. It is a Q&A teaching assistant, not a Socratic tutor. — [arXiv 2405.11070](https://arxiv.org/pdf/2405.11070); [GT news](https://www.cc.gatech.edu/news/georgia-techs-jill-watson-outperforms-chatgpt-real-classrooms)
- Deployed to about 1,300 students at Georgia Tech and two Technical College System of Georgia colleges. — [DILab](https://dilab.gatech.edu/publications/jill-watson-scaling-and-deploying-an-ai-conversational-agent-in-online-classrooms/)

**Newcomers (2025–2026)**
- LabNotes.ai is a Socratic STEM tutor for higher education, launched 26 Feb 2026. Socra is an eight-mode "Socratic AI tutor partner", launched 14 Mar 2026. A Product Hunt commenter asked how Socra differs from simply prompting an LLM, which is the key positioning question. Both are self-reported with no evaluation. — [Product Hunt LabNotes](https://www.producthunt.com/products/labnotes-ai-stem-learning-platform/launches/labnotes-ai); [Product Hunt Socra](https://www.producthunt.com/products/socra-socratic-ai-tutor-partner)
- Wild Zebra (Seattle) is a K-12 guide-don't-tell tutor: a pilot with 6,000+ students and a $2M raise (2025). — [GeekWire](https://www.geekwire.com/2025/new-startup-wild-zebra-brings-ai-tutor-to-thousands-of-students-raises-2m-for-wider-rollout/)

### Inferences
- The big-lab "study modes" are commodity, prompt-only, toggleable and unevaluated (except Google's). A product that can't be "switched off to get the answer" and that grounds questioning in *the teacher's own uploaded material* is differentiated from them.
- Khan's 2026 data is the strongest public evidence for the team's adaptivity thesis. Surfacing unmastered **prerequisites** measurably improved outcomes, and **"check, don't solve"** verifier scoping halved answer leakage. Both map directly onto prerequisite derivation plus a Claude grader that only checks.
- Practical lessons for a Bedrock/Claude build:
  - Keep prompts short and chained (Khan, CS50 "instruction dilution").
  - Feed context as plain text rather than JSON (Khan).
  - Screen outputs in code before display (CS50).
  - Verify answers against source material (Jill Watson entailment, Khan math agent).
  - Treat answer giveaway as a tracked guardrail metric.
- Duolingo Max is not really a Socratic competitor; it explains on demand.

### Gaps
- No Anthropic-published evaluation or architecture details for Learning mode were found. It is unclear whether it is purely a system prompt.
- Not researched this session (budget): Socratic by Google (acquired 2018, folded into Google Lens/Gemini; the app was reportedly shut down), Synthesis Tutor, Squirrel AI, Microsoft (e.g. Learning Zone / Copilot education features). No sourced claims about them are recorded here.
- The text of the CS50 SIGCSE 2024 paper's guardrail and RAG section could not be extracted (binary PDF). The architecture details above come from the Gazette and search abstracts.
- The model behind Khanmigo in 2026 is not named in the May 2026 post. The AIED 2026 paper was not located.

## Research systems, models, datasets and benchmarks

### Takeaway
Academic work has converged on three things:
- **datasets of tutoring dialogues**, often with an LLM playing the student (MathDial, SocraTeach, Bridge);
- **taxonomies and benchmarks for pedagogical quality**, which separate "mistake identification", "answer revealing" and "guidance" from correctness (MRBench);
- **training tutors with RL against simulated students**, rewarding student success and penalising answer leakage (Dinucu-Jianu et al. 2025).

The strongest evidence that structured *decision* inputs beat free-form generation is Bridge: giving GPT-4 the expert's decision raised preference by 76%.

### Cited Findings
- **SocraticLM (NeurIPS 2024 Spotlight):** a "Thought-Provoking" rather than Question-Answering paradigm. The **SocraTeach** dataset was built by a **multi-agent "Dean–Teacher–Student" pipeline**: 35K multi-round Socratic dialogues (described as 208K single-round; the repo separately lists 22K single-round). ChatGLM3-6B was fine-tuned on it. The authors claim it beats GPT-4 on Socratic teaching quality (author-reported). Maths word problems. — [NeurIPS paper](https://proceedings.neurips.cc/paper_files/paper/2024/file/9bae399d1f34b8650351c1bd3692aeae-Paper-Conference.pdf); [GitHub](https://github.com/CMLF-git-dev/SocraticLM)
- **MathDial (Macina et al., EMNLP Findings 2023) [older]:** about 3k dialogues, collected by pairing **real teachers with an LLM prompted to role-play a student making common errors**. Motivation: LLMs solve maths but tutor badly, giving incorrect feedback and revealing solutions too early. It benchmarks the trade-off between student success and "telling". — [arXiv 2305.14536](https://arxiv.org/abs/2305.14536); [ACL Anthology](https://aclanthology.org/2023.findings-emnlp.372)
- **Bridge (Wang, Zhang, Robinson, Loeb, Demszky, NAACL 2024) [older]:** uses cognitive task analysis to model an expert's remediation decisions: (A) the student's error type, (B) the remediation strategy, (C) the intention, all decided *before* generating a response. 700 real tutoring conversations with expert annotations. GPT-4 responses conditioned on expert decisions were **+76% more preferred**. Random decisions hurt quality badly (−97% per the abstract; the arXiv HTML says −67%, so the versions conflict). — [ACL Anthology 2024.naacl-long.120](https://aclanthology.org/2024.naacl-long.120); [arXiv 2310.10648](https://arxiv.org/abs/2310.10648v3)
- **Tutor CoPilot (Wang et al. 2024 RCT):** a human-AI system that gives live human tutors Bridge-style expert suggestions. Samples differ by version (900 tutors / 1,800 students in arXiv v1; J-PAL lists 783 tutors / 1,013 students). Topic mastery rose 4 pp overall, 7 pp for students of less-experienced tutors and 9 pp for lower-rated tutors. Cost about $20 per tutor per year. Suggestions were sometimes not grade-appropriate. — [arXiv 2410.03017](https://arxiv.org/abs/2410.03017v2); [J-PAL](https://www.povertyactionlab.org/evaluation/human-ai-cooperation-improve-tutoring-united-states)
- **MRBench / "Unifying AI Tutor Evaluation" (Maurya, Srivatsa, Petukhova, Kochmar, NAACL 2025):** 8 learning-science dimensions: mistake identification, mistake location, **revealing of the answer**, providing guidance, actionability, coherence, tutor tone, human-likeness. 192 conversations and 1,596 responses from 7 LLM tutors plus humans, built on MathDial and Bridge. Tests Prometheus2 as an LLM judge. Argues BLEU/BERTScore miss pedagogy. — [ACL Anthology 2025.naacl-long.57](https://aclanthology.org/2025.naacl-long.57); [arXiv 2412.09416](https://arxiv.org/html/2412.09416v2)
- **Dinucu-Jianu, Macina, Daheim, Hakimi, Gurevych, Sachan, "From Problem-Solving to Teaching Problem-Solving" (EMNLP 2025 oral):** online RL on **simulated student–tutor dialogues**. The reward combines the student's post-dialogue solve rate with pedagogical quality over the whole dialogue. A leakage-penalty weight traces a **Pareto frontier between helping and revealing answers**. A 7B Qwen-2.5 tutor trained without human labels approaches LearnLM, with no loss on MMLU, GSM8K or MATH. — [arXiv 2505.15607](https://arxiv.org/abs/2505.15607); [ACL Anthology 2025.emnlp-main.15](https://aclanthology.org/2025.emnlp-main.15)
  - A Jan 2026 follow-up adds rewards on the tutor's reasoning traces and uses Pólya's four steps as a prompting scaffold. — [arXiv 2601.14560](https://arxiv.org/pdf/2601.14560)
- **Socratic debugging benchmark (Al-Hossami et al., BEA 2023 + SIGCSE 2024) [older]:** 151 conversations of Socratic questioning for novice programmers' buggy code. GPT-4 beats GPT-3.5 but falls short of human experts on precision and recall. A later extension adds Llama and a reward model that scores good and bad Socratic utterances. — [ACL Anthology 2023.bea-1.57](https://aclanthology.org/2023.bea-1.57); [arXiv 2310.03210](https://arxiv.org/abs/2310.03210v1); [GitHub](https://github.com/taisazero/socratic-debugging-benchmark); [NSF PAR follow-up](https://par.nsf.gov/servlets/purl/10658359)
- **AutoTutor (Graesser et al.) [classic, 1997–2014+]:** **Expectation-Misconception Tailored (EMT) dialogue**. Curriculum scripts list the expected answer components ("expectations") and likely misconceptions. Student input is matched against them with LSA. Unmet expectations trigger pump, hint, prompt and assertion moves, and matched misconceptions trigger corrections. Reviews report learning gains of about 0.3–0.8 SD. — [Graesser et al. FLAIRS 2005](https://cdn.aaai.org/FLAIRS/2005/Flairs05-085.pdf); [Nye, Graesser & Hu 2014, IJAIED](https://link.springer.com/doi/10.1007/s40593-014-0029-5); [Behavior Research Methods article](https://link.springer.com/article/10.3758/s13428-013-0352-z/fulltext.html)
- **LearnLM-Tutor eval and LearnLM report:** see Products. These are the main published *pedagogy benchmark suites* from industry: 7 human and automatic evaluation types, plus expert role-play pairwise preference. — [arXiv 2407.12687](https://arxiv.org/html/2407.12687v3); [arXiv 2412.16429](https://arxiv.org/abs/2412.16429)

### Inferences
- MRBench's 8 dimensions make a ready-made rubric for the team's own grader or eval harness. "Revealing of the answer" and "mistake identification" map onto "never gives the answer" and "spotted the misconception".
- Bridge and Tutor CoPilot support the design principle **"decide the pedagogical move in structured output first, then phrase it"**. That is exactly what Claude `messages.parse` + Zod enables: an error type, a strategy and an intent as schema fields, before the utterance.
- The RL papers show where the field is going: pedagogy *trained in*, not only prompted. That is out of reach in a hackathon, but their simulated-student evaluation loop (MathDial, Dinucu-Jianu) is cheap to copy for demo QA.

### Gaps
- Not verified this session; candidate references to check before citing:
  - TutorEval/TutorChat (Chevalier et al. 2024, likely arXiv 2402.11111)
  - Book2Dial (Wang et al. 2024, likely arXiv 2403.03307), which generates tutoring dialogues from textbooks and is highly relevant to "teacher uploads textbook"
  - CIMA (Stasaski et al., BEA 2020)
  - StudyChat
  - SocraticMath
  - Ang et al. 2023 Socratic question generation (EACL)
  - the newer pedagogy benchmarks (e.g. MathTutorBench, the 2025 BEA shared task on tutor evaluation built on MRBench)
- No sourced claims were made about these.
- Bridge's random-decision effect size conflicts between paper versions (−67% vs −97%).

## Explicit dialogue state / knowledge components vs free-form prompting; multi-agent (tutor + verifier) designs

### Takeaway
There is a spectrum:
- **Explicit-state systems:** AutoTutor's expectation/misconception scripts; Bridge's decision triples; Khanmigo's skill and prerequisite history plus its math agent.
- **Hybrid pipelines with verifiers:** Khanmigo math agent, CS50 response screener, Jill Watson entailment checking and skill classifier.
- **Mostly free-form prompting:** ChatGPT Study mode, Claude Learning mode, and most startups.
- **Fine-tuned or RL-trained models:** LearnLM, SocraticLM, the Dinucu-Jianu RL tutor.

Multi-agent setups appear mainly in *data generation* (SocraTeach Dean–Teacher–Student, MathDial's LLM student) and as *verifiers* in production.

### Cited Findings
- **Explicit KC/state:**
  - AutoTutor tracks coverage of each expectation and misconception per turn. — [Graesser FLAIRS 2005](https://cdn.aaai.org/FLAIRS/2005/Flairs05-085.pdf); [AutoTutor expectation coverage](https://digitalcommons.memphis.edu/facpubs/7460)
  - Khanmigo injects mastery level, recent attempts and unmastered prerequisites into context. — [Khan blog May 2026](https://blog.khanacademy.org/?p=21314)
  - Bridge conditions generation on structured error/strategy/intention decisions. — [ACL Anthology](https://aclanthology.org/2024.naacl-long.120)
  - Study mode uses "skill checks" and memory, but no explicit state model is published. — [OpenAI](https://openai.com/index/chatgpt-study-mode/)
- **Tutor + verifier / screener:**
  - Khanmigo's math agent checks calculations before the response. Scoping it to *check* rather than *solve* halved giveaways. — [Khan blog](https://blog.khanacademy.org/?p=21314)
  - The CS50 Duck's code screens every response and can reject and retry. — [Harvard Gazette 2026](https://news.harvard.edu/gazette/story/2026/09/taming-the-duck-for-starters/)
  - Jill Watson uses entailment verification against course material, plus moderation on input and output. — [arXiv 2405.11070](https://arxiv.org/pdf/2405.11070)
  - The Socratic-debugging follow-up uses a reward model to score Socratic utterances. — [NSF PAR](https://par.nsf.gov/servlets/purl/10658359)
- **Multi-agent data generation:**
  - SocraTeach's Dean–Teacher–Student agents. — [NeurIPS 2024](https://proceedings.neurips.cc/paper_files/paper/2024/file/9bae399d1f34b8650351c1bd3692aeae-Paper-Conference.pdf)
  - MathDial's LLM student with planted errors. — [arXiv 2305.14536](https://arxiv.org/abs/2305.14536)
  - Simulated students for RL. — [arXiv 2505.15607](https://arxiv.org/abs/2505.15607)
- **Instruction-driven pedagogy:** LearnLM treats pedagogy as following system-level pedagogical instructions, so teachers or developers set behaviour via the prompt on top of a model trained to obey it. — [arXiv 2412.16429](https://arxiv.org/abs/2412.16429)
- **Evidence that prompt-only fails:**
  - CS50 sees code blocks up to 25% of the time despite instructions. — [Harvard Gazette](https://news.harvard.edu/gazette/story/2026/09/taming-the-duck-for-starters/)
  - CS50 reports "instruction dilution". — [SIGCSE 2025](https://cs.harvard.edu/malan/publications/fp0627-liu.pdf)
  - Khan reports instructions being ignored in long prompts. — [Khan blog](https://blog.khanacademy.org/khan-academys-7-step-approach-to-prompt-engineering-for-khanmigo)

### Inferences
- The team's planned design sits in the "explicit-state + verifier" camp, which has the best published evidence:
  - teacher material, then derived prerequisite concepts (knowledge components);
  - a Socratic agent conditioned on per-student KC mastery;
  - structured-output decisions;
  - code-side guardrails against answer leakage.
- A modern framing that judges will recognise: "AutoTutor's expectation/misconception scripts, auto-generated from the teacher's slides by Claude, with Khan-style prerequisite surfacing and a CS50/Jill-Watson-style verifier in code."
- Differentiation versus the big-lab study modes:
  - grounded in course material;
  - KC/prerequisite-adaptive, so students skip what they already know;
  - not switch-off-able by the student;
  - measurable pedagogy using MRBench-style dimensions and Khan-style giveaway metrics.

### Gaps
- No published architecture details were found for the Claude Learning mode or Study mode internals beyond "custom system instructions".
- Whether Gemini Guided Learning uses explicit learner state is unknown. Its pedagogy appears to live in model training plus instructions.
