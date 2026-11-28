# Foundations of the Socratic Method and Its Use in Human Teaching (for an AI questioning policy)

Scope note: research done 2026-11-28 with about 20 tool calls. Some primary PDFs (Graesser, Person & Magliano 1995) are scanned images and could not be read; for those, the notes use the review by Nye, Graesser & Hu (2014), which summarises them in detail. Search-snippet-only findings are marked "(snippet)". Items recalled from memory but not verified this session are in Gaps, never in Cited Findings.

## 1. Classical forms: elenchus, maieutics, dialectic, move structure (Meno), and criticisms

### Takeaway
Classical Socratic questioning has two moves. First, refute the learner's confident but false belief through their own admissions (elenchus), which leaves them in productive confusion (aporia). Then draw out a better answer through step-by-step questions (maieutics, as in the Meno). The method has always been accused of being "rigged": Socrates knows the answer and leads the learner to it. An AI tutor should treat that as a design risk and handle it openly.

### Cited Findings
- Plato's early "elenctic dialogues" are the ones built around Socrates's "preferred method of questioning": *Apology, Charmides, Crito, Euthyphro, Gorgias, Hippias Minor, Ion, Laches, Protagoras*, and *Republic* I. — [SEP, "Socrates"](https://plato.stanford.edu/entries/socrates/)
- Socrates is described as "confusing, stinging, and stunning his conversation partners" until they recognise their ignorance. He compared his work to midwifery (*Theaetetus* 149a; his mother Phaenarete was a midwife). — [SEP, "Socrates"](https://plato.stanford.edu/entries/socrates/)
- Socratic irony: at minimum, Socrates claimed "he knew nothing of importance" while "keeping the upper hand in every discussion". He insisted he was "not a teacher" (*Apology* 33a–b). — [SEP, "Socrates"](https://plato.stanford.edu/entries/socrates/)
- Aporia is described as the intended purpose of elenchus. Continuous questioning leads the interlocutor into "total uncertainty" about what they thought they knew. (snippet) — [Meyer, "Teaching Virtue with Elenchus and Aporia" (UVic Sophia)](https://www.uvic.ca/humanities/philosophy/assets/docs/sophia/Meyer.html)
- **The Meno slave-boy scene (Meno 82b–85d) as a move structure** (snippet-level, from secondary commentaries):
  1. Socrates checks that the boy understands the terms of the task (what a square is, that it can be doubled).
  2. The boy gives a confident wrong answer (double the side).
  3. Socrates asks questions that make the boy see the consequence: doubling the side gives four times the area, not twice. This is the refutation.
  4. The boy tries a second wrong answer (a side of 3), which is refuted the same way.
  5. Aporia: the boy admits he does not know (about 84a–b). Socrates says this is a gain over his earlier false confidence.
  6. Constructive phase: Socrates draws in the diagonal and asks short questions until the boy answers that the doubled square is built "from this" diagonal (about 85a).
  7. Meta-commentary: Socrates tells Meno he is "not teaching the boy anything, only asking questions", which he offers as evidence for recollection (anamnesis).
  — [IEP, "Plato's Meno"](https://iep.utm.edu/meno-2/); [UVM annotated Meno 80–86](https://www.uvm.edu/~jbailly/courses/Plato/menoPassage80-86withNotes.html); [Wikipedia, "Anamnesis"](https://en.wikipedia.org/wiki/Anamnesis_(philosophy))
- **Criticism of the Meno: "leading questions" and disguised telling.** Commentators argue that Socrates's leading amounts to "feeding answers at crucial stages". On this view, the boy's success can be explained by ordinary learning helped by leading questions and diagrams, not by recollection. The boy ends with true belief that he "cannot account for". Critics also note the power asymmetry and the risk of manipulation, since Socrates controls both the questions and the examples. (snippet; mostly secondary, student-level, or blog sources) — [IEP, "Plato's Meno"](https://iep.utm.edu/meno-2/); [Philosophy Shop blog, "The discussion is rigged"](https://thephilosophyshop.wordpress.com/2010/12/05/%E2%80%98the-demonstration-with-the-slave-in-the-meno-proves-nothing-the-discussion-is-rigged-socrates-has-the-answers-from-the-outset-so-he-can-lead-the-slave-into-giving-the-answers-%E2%80%99-di/)
- Modern critics of the law-school "Socratic method" repeat the classical objections in a teaching setting. Critics argue that it "humiliates, intimidates and silences students". They also argue that it lets "those in a position of power ... interrogate those in a position of weakness", and that it presents law as something students passively absorb. — [Valparaiso Law faculty publication](https://scholar.valpo.edu/cgi/viewcontent.cgi?article=1008&context=law_fac_pubs); [Vanderbilt L. Rev., "What's Wrong with Langdell's Method"](https://scholarship.law.vanderbilt.edu/cgi/viewcontent.cgi?article=1549&context=vlr)

### Inferences
- A policy can map these phases onto states. (a) Elicit the student's initial belief and confidence. (b) If the belief is wrong, use elenchus: ask about consequences of the student's own statement until it contradicts something they accept (the "doubling the side → 4x area" move). (c) Accept and name aporia as progress ("good, now we know what we don't know"). (d) Switch to maieutic scaffolding with small steps and representations (diagram-like prompts). (e) Ask the student to state the conclusion in their own words.
- The "leading question" critique means an AI tutor should track how much of the final answer the student actually produced and how much the tutor produced. If the student only says "yes" to tutor-built propositions, count it as tutor telling, not as student understanding. This links to the "illusion of understanding" in Section 5 below.
- The SEP's "stinging and stunning" description, together with the law and medicine critiques, suggests the refutation phase needs affective safeguards. An AI tutor should refute ideas, not people, and should not keep the student in aporia for long.

### Gaps
- I could not fetch the SEP "Socratic method" or Vlastos's "standard elenchus" formalisation (the interlocutor asserts p; agrees to q and r; Socrates shows that q and r entail not-p). From memory this is the canonical four-step analysis (Vlastos 1983, "The Socratic Elenchus"), but it was not verified this session.
- Dialectic (Plato's later method of collection and division, and Hegelian thesis/antithesis) was not researched in sources. No cited findings.
- The "torpedo fish" image (Meno 80a, Meno says Socrates numbs people) is well known but was not confirmed in a fetched source.

## 2. Modern question taxonomies (Paul & Elder; Graesser & Person; Bloom-aligned; deep reasoning questions)

### Takeaway
Paul & Elder give a practical, discipline-neutral checklist of question types: purpose, information, inferences, concepts, assumptions, implications, point of view, the question itself, and clarity and precision standards. Graesser & Person give an empirically grounded taxonomy in which a small subset of "deep reasoning questions" (why, how, what if, what enables) predicts deeper learning. Together they give an AI tutor both a move menu and a depth scale.

### Cited Findings
- Richard Paul (1990, *Critical Thinking*) described six types of Socratic questions for classroom use: clarification; probing assumptions; probing reasons and evidence; viewpoints and perspectives; implications and consequences; and questions about the question. A later handout says these were expanded to nine. (snippet) — [SMU Studio, "Socratic Questions"](https://studio.smu.ca/socratic-questions); [Université de Genève handout](https://unige.ch/innovations-pedagogiques/download_file/view/1577/1044)
- Paul & Elder's *Thinker's Guide to the Art of Socratic Questioning* (2006) defines Socratic questioning as a discussion "led by a person who does nothing but ask questions", that is "systematic and disciplined (it is not a free-for-all)", where the leader "directs the discussion by the questions he/she asks" and helps participants "go beneath the surface". The guide distinguishes spontaneous, exploratory and focused Socratic questioning. — [Paul & Elder 2006, Foundation for Critical Thinking (PDF)](https://www.criticalthinking.org/TGS_files/SocraticQuestioning2006.pdf)
- Paul & Elder's leader rules: you may "only ask questions"; you may not answer any question "except by asking another question"; "Don't rush"; "Base each of your questions on the answer given by the last student"; "Take seriously every answer that is given. Make sure it is clarified". — [Paul & Elder 2006](https://www.criticalthinking.org/TGS_files/SocraticQuestioning2006.pdf)
- Paul & Elder's checklist, organised around the "Elements of Thought". Did the questioner:
  - respond to all answers with a further question;
  - make the goal clear ("What are we trying to accomplish?");
  - pursue relevant information ("What information are you basing that comment on?");
  - question inferences ("How did you reach that conclusion? ... Is there another possible interpretation?");
  - focus on key concepts ("What is the main idea you are putting forth?");
  - note assumptions ("What exactly are you taking for granted here?");
  - question implications ("If people accepted your conclusion ... what implications might follow?");
  - surface point of view ("Is there another point of view we should consider?");
  - keep the central question in focus;
  - clarify context.
  — [Paul & Elder 2006](https://www.criticalthinking.org/TGS_files/SocraticQuestioning2006.pdf)
- Paul & Elder's "Standards for Thought" probes:
  - clarity ("Could you give me an example or illustration of your point? Let me tell you what I understand you to be saying. Is my interpretation correct?");
  - precision ("Could you give us more details?");
  - accuracy ("How could we check that to see if it is true?");
  - relevance ("I don't see how what you said bears on the question");
  - depth ("What makes this a complex question?").
  Also, distinguish factual questions, subjective-preference questions and reasoned-judgment questions.
  — [Paul & Elder 2006](https://www.criticalthinking.org/TGS_files/SocraticQuestioning2006.pdf)
- Paul & Elder's four-way probe diagram around a belief:
  - origin ("How did you come to believe that?");
  - support ("How do you know? Are you assuming that...? What evidence do you have? Why is that relevant?");
  - implications ("If that's true, then what else must be true?");
  - opposing views ("How would you answer someone who said...?").
  — [Paul & Elder 2006](https://www.criticalthinking.org/TGS_files/SocraticQuestioning2006.pdf)
- Graesser & Person (1994), "Question Asking During Tutoring" (*AERJ* 31(1), 104–137), studied college research-methods tutoring and 7th-grade algebra tutoring. Student questions were about 240 times as frequent in tutoring as in classrooms. — [SAGE](https://journals.sagepub.com/doi/10.3102/00028312031001104); [ERIC EJ482577](https://eric.ed.gov/?id=EJ482577); [full text (gwern mirror)](https://gwern.net/doc/psychology/spaced-repetition/1994-graesser.pdf)
- Concrete rates: students asked about 26 questions per hour in tutoring versus 0.1 per hour in class, and were asked 104 versus 69 questions per hour. "Deep questions and explanations are associated with better student performance." — [Nye, Graesser & Hu 2014, IJAIED 24:427–469 (ERIC ED586834)](https://files.eric.ed.gov/fulltext/ED586834.pdf)
- The Graesser–Person–Huber (1992) scheme has 18 content categories ordered by depth, from shallow through intermediate to deep. Six categories are "deep reasoning": causal antecedent ("Why/how did X occur?"), causal consequence, goal orientation, enablement, instrumental/procedural, and expectational. (snippet) — [Graesser, Rus & Cai, "Question Classification Schemes" (QG 2008)](https://www.cs.memphis.edu/~vrus/questiongeneration/16-GraesserEtAl-QG08.pdf); [ResearchGate table of GPH categories](https://www.researchgate.net/figure/Question-Categories-in-the-Graesser-Person-and-Humber-1992-Scheme_tbl1_254949663)
- AutoTutor's macro-tenets, which follow from this research: help students "construct explanations"; "ask questions that tap deep levels of reasoning"; and "solve problems that involve deep reasoning". — [Nye, Graesser & Hu 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf)

### Inferences
- For the main check question on each prerequisite concept, use a Graesser deep-reasoning type ("Why does X happen?", "What would happen if...?", "What enables...?"). Reserve shallow verification questions for confirming terms.
- Paul & Elder's checklist translates almost directly into an intent label set for the dialogue agent: CLARIFY, PRECISION, EVIDENCE, ASSUMPTION, IMPLICATION, COUNTER-VIEW/COUNTEREXAMPLE, ORIGIN, REFOCUS-ON-QUESTION, RESTATE-AND-CONFIRM ("Let me tell you what I understand you to be saying"). Logging the label per turn makes the policy auditable.
- For STEM prerequisites, "implications" ("If that's true, then what else must be true?") and "counterexample" probes carry the elenctic function. "Viewpoint" probes matter less for factual content (Paul & Elder distinguish factual from judgment questions).

### Gaps
- Bloom-aligned questioning (for example, revised Bloom's taxonomy question stems) was not researched with sources. No cited findings.
- The full list of 18 GPH categories was not retrieved (the snippet list showed 16).

## 3. Where and how the method is used today (law, Paideia, medicine, Harkness, physics, Collins & Stevens)

### Takeaway
Human Socratic practice comes in two families. Interrogative, authority-led questioning (the law-school case method, medical "pimping") is widely criticised for intimidation. Collaborative, conceptual-conflict questioning (Collins & Stevens' inquiry teaching, Hake's SDI labs, Peer Instruction) has strong evidence in physics. Collins & Stevens give the most directly codable rule set.

### Cited Findings
- **Collins & Stevens' inquiry teaching** (Collins & Stevens 1981/1982, ONR report "A Cognitive Theory of Interactive Teaching"). The theory covers "goals, strategies, and control structure". — [DTIC ADA097939](https://apps.dtic.mil/sti/tr/pdf/ADA097939.pdf); [Wikipedia summary](https://en.wikipedia.org/wiki/Cognitive_Theory_of_Inquiry_Teaching)
- **Collins & Stevens goals:** (1) teach a general rule or theory; (2) teach how to derive a rule or theory. — [Cortland ID theories summary of Collins 1983 in Reigeluth (Ed.)](https://web.cortland.edu/frieda/ID/IDtheories/5.html)
- **Collins & Stevens strategies:**
  1. Select positive and negative exemplars.
  2. Vary cases systematically.
  3. Select counterexamples, to reveal misconceptions.
  4. Generate hypothetical cases.
  5. Have students form hypotheses.
  6. Test hypotheses.
  7. Consider alternative predictions.
  8. Entrap students: let students expose their own misconceptions so they can see why they are wrong.
  9. Trace consequences to a contradiction.
  10. Question authority: the teacher or text is an aid to building knowledge, not the "owner of a correct answer".
  — [Cortland summary](https://web.cortland.edu/frieda/ID/IDtheories/5.html)
- **Collins & Stevens control structure:** select cases that illustrate more important factors first; move from concrete to abstract; take important or frequent cases before less important ones. The method works best for causal relationships and discovery skills. It is "not self-sufficient": students need background material. — [Cortland summary](https://web.cortland.edu/frieda/ID/IDtheories/5.html)
- Stevens & Collins (1977), "The goal structure of a Socratic tutor", is an early computational model of Socratic tutoring, cited in the AutoTutor lineage. The SCHOLAR tutor provided "Socratic tutoring to learners using natural language text". — [Nye, Graesser & Hu 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf)
- **Physics: Hake's Socratic Dialogue-Inducing (SDI) labs.** Hake, "Socratic pedagogy in the introductory physics laboratory", *The Physics Teacher* 30(9), 546–552 (1992). These are "guided construction" mechanics labs based on Arnold Arons' work, in which "oppositional viewpoints are openly discussed". They aim at operational definitions, multiple representations and limiting cases. A 2012 *Physics Teacher* paper (50(1), 48–52) claims they have been fairly successful at getting students to think like scientists. — [ComPADRE record](https://www.compadre.org/portal/items/detail.cfm?ID=11763); [PER-Central](https://www.per-central.org/items/detail.cfm?ID=2733)
- **Physics: Peer Instruction** (Crouch & Mazur 2001, *Am. J. Phys.*). Ten years at Harvard showed sharp gains on the Force Concept Inventory and the Mechanics Baseline Test. In a survey of 30 courses, 27 of 30 PI courses fell in Hake's "medium-g" interactive-engagement range. Hake's survey found average normalised gain g ≈ 0.23 for traditional courses and ≈ 0.48 for interactive-engagement courses. — [Crouch & Mazur 2001 PDF (MIT mirror)](https://web.mit.edu/jbelcher/www/TEALref/Crouch_Mazur.pdf); [Hake, "Lessons from the physics-education reform effort" (arXiv)](https://arxiv.org/pdf/physics/0106087)
- **Law school (Langdell's case method plus Socratic questioning).** Critics say it "humiliates, intimidates and silences students" and does not really promote active learning. Defenders say it "has tremendous value when done well". Langdell's real innovation may have been using primary sources (cases), which "contributed even more than the Socratic method to the liveliness of law school classes". — [Valparaiso Law](https://scholar.valpo.edu/cgi/viewcontent.cgi?article=1008&context=law_fac_pubs); [U. Michigan Law repository](https://repository.law.umich.edu/cgi/viewcontent.cgi?article=3803&context=articles); [Vanderbilt L. Rev.](https://scholarship.law.vanderbilt.edu/cgi/viewcontent.cgi?article=1549&context=vlr); [BC Law Magazine, "Saving the Socratic Method" (2024)](https://lawmagazine.bc.edu/2024/07/saving-the-socratic-method/)
- **Medical "pimping".** The term was popularised by Brancati (1989): an attending "poses a series of difficult questions to a resident or medical student". Detsky's "The Art of Pimping" (*JAMA* 2009; 301(13):1379–1381) revisited it. Critics argue it cements hierarchy and is a "tradition of gendered disempowerment", and some call for dropping the term. — [PubMed 19336716](https://pubmed.ncbi.nlm.nih.gov/19336716/); [BMC Med Educ 2019, "Pimping: a tradition of gendered disempowerment"](https://bmcmededuc.biomedcentral.com/articles/10.1186/s12909-019-1761-1); [Am J Med, "Words Matter"](https://www.amjmed.com/article/S0002-9343(19)30419-X/fulltext)

### Inferences
- The Collins & Stevens strategy list is the closest thing in the literature to a ready-made Socratic policy for conceptual and causal content. Prerequisite concepts in a pre-lecture app usually fit "teach a rule or theory", so counterexamples, hypothetical cases, entrapment and trace-to-contradiction are the core moves. The "not self-sufficient" caveat supports the app's design, where the visual intro comes before the questioning.
- The physics evidence (Hake, Peer Instruction) supports an elicit-then-confront pattern on known misconceptions. Prompting a prediction before revealing a conflict is a cheap move for an AI.
- The law and medicine critiques are a cautionary pattern. Rapid-fire, high-stakes, public questioning by an authority harms affect. An AI tutor should be private, low-stakes and non-evaluative (see INSPIRE's "indirect" feedback in Section 5).

### Gaps
- Paideia Socratic seminars (Mortimer Adler) and the Harkness method (Phillips Exeter) were searched but no sources came back. No cited findings. Both are group-discussion formats and less relevant to a one-to-one agent.
- No effect-size evidence was found for the law-school method or for pimping specifically.

## 4. What learning science says about effectiveness and its limits

### Takeaway
Interactive, constructive engagement (self-explaining, being prompted to explain) reliably beats passive reception. Human tutoring is effective (d ≈ 0.79, not Bloom's 2.0), and step-level computer tutors come close (d ≈ 0.76). Generating before being told (productive failure) helps when followed by instruction. Pure unguided questioning fails novices who lack prior knowledge, so questioning must sit on top of some instruction and fade as competence grows.

### Cited Findings
- **Self-explanation effect.** In Chi, Bassok, Lewis, Reimann & Glaser (1989, *Cog Sci* 13:145–182), successful students generated about 15.3 self-explanations per example versus 2.8 for less successful students. In Chi, de Leeuw, Chiu & LaVancher (1994, *Cog Sci* 18:439–477), a controlled experiment, students prompted to self-explain after every sentence (with study time held constant) gained more than students who read twice. High explainers built more correct mental models. — [Chi et al. 1994 PDF](https://pcl.sitehost.iu.edu/rgoldsto/courses/cogscilearning/chiselfexplanation.pdf); [ASU abstract](https://asu.elsevierpure.com/en/publications/eliciting-self-explanations-improves-understanding/)
- **ICAP** (Chi & Wylie 2014, *Educational Psychologist* 49(4):219–243). Engagement behaviours fall into Interactive > Constructive > Active > Passive, and higher modes predict deeper learning. Critiques say ICAP classifies by overt behaviour and needs boundary conditions such as task complexity and learner preparedness. — [Chi & Wylie 2014 PDF](https://chilab.asu.edu/sites/default/files/lcl/chiwylie2014icap_2.pdf); [critique, PMC10652002](https://pmc.ncbi.nlm.nih.gov/articles/PMC10652002/)
- **Tutoring effect sizes** (VanLehn 2011, *Educational Psychologist* 46(4):197–221). Human tutoring d = 0.79 and ITS d = 0.76, against previously believed values of 2.0 and 1.0. The belief that effectiveness rises steadily as interaction granularity gets finer was not supported. Secondary sources report g = 0.31 for answer-based, 0.76 for step-based and 0.40 for substep-based systems. — [ERIC EJ946764](https://eric.ed.gov/?id=EJ946764); [secondary breakdown, Ma et al. 2014](https://www.cs.uky.edu/~sgware/reading/papers/ma2014intelligent.pdf)
- Earlier meta-analysis (Cohen et al. 1982): human tutoring about 0.4. Studies with gains above 0.8 tended to be short (under 4 weeks) and structured. Tutor training did not significantly change learning outcomes. — [Nye, Graesser & Hu 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf)
- **AutoTutor results.** About 0.5 over textbook controls with equal time: 0.15 on shallow questions, 0.28 on deep questions and 0.64 on cloze questions. Across AutoTutor-family systems, average gains were about 0.8, with higher gains for deep than shallow learning. Bystanders could not tell AutoTutor turns from human tutor turns. — [Nye, Graesser & Hu 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf)
- **Productive failure** (Sinha & Kapur 2021, *Review of Educational Research*). Problem solving before instruction (PS-I) gave a publication-bias-adjusted g ≈ 0.87 (snippet; not confirmed in the full text). The analysis covered 53 studies and 166 comparisons. A follow-up meta-analysis estimates g = 0.55 for PS-I versus alternatives, and found no significant benefit of adding scaffolding to the PS-I phase (g = −0.08). — [OUCI record](https://ouci.dntb.gov.ua/works/4KnMgZq7); [Phys.org summary](https://phys.org/news/2021-09-productively-wiser.pdf); [ETH Research Collection](https://www.research-collection.ethz.ch/entities/publication/087241d3-ca0e-469e-a7f3-df9c122e2585)
- **Productive confusion.** D'Mello & Graesser's model includes engagement, surprise, frustration, delight, disengagement, confusion and boredom. Inducing brief confusion (for example, with contradictory information) benefits learning, as shown experimentally by D'Mello et al. 2014 and Lehman et al. 2013. Frustrated low-knowledge learners need affective support. — [Nye, Graesser & Hu 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf)
- **When questioning fails novices.** Kirschner, Sweller & Clark (2006) argue that minimal-guidance instruction (discovery, inquiry, problem-based) does not work for novices, who lack the knowledge to avoid unproductive search. The **expertise reversal effect** (Kalyuga, Ayres, Chandler & Sweller 2003) holds that methods which help novices lose value, or hurt, as learners gain expertise. Many such studies rely on subjective cognitive-load measures. — [Kirschner, Sweller & Clark 2006 PDF](https://www.sfu.ca/~jcnesbit/EDUC220/ThinkPaper/KirschnerSweller2006.pdf); [Kalyuga et al. 2003 PDF](https://mrbartonmaths.com/resourcesnew/8.%20Research/Explicit%20Instruction/The%20Expertise%20Reversal%20Effect.pdf); [Wikipedia, "Expertise reversal effect"](https://en.wikipedia.org/wiki/Expertise_reversal_effect)
- An AutoTutor variant with a two-cycle process was "abandoned because learners found the two-cycle process frustrating". This is a concrete case of over-scaffolded questioning hurting. — [Nye, Graesser & Hu 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf)

### Inferences
- The app's sequence (visual intro, then Socratic check, then practice) fits the evidence. The intro supplies prior knowledge, which addresses the Kirschner–Sweller–Clark objection, and the questioning makes learners constructive and interactive. A "predict before the video" item would add a light productive-failure element.
- VanLehn's plateau suggests that step-level interaction, where each turn targets one missing idea, captures most of the tutoring benefit. Very fine-grained micro-questioning is not needed and risks frustration.
- Expertise reversal suggests adaptive fading. Strong students should get fewer, more open questions and can skip to practice. Weak students get more specific prompts and, eventually, an assertion.
- A brief, induced contradiction (elenchus) is supported by the confusion research, but only if it resolves quickly and frustration is detected and handled.

### Gaps
- Bjork's "desirable difficulties" was searched but no source came back. No cited findings.
- Chi et al. (2001), "Learning from human tutoring" (*Cog Sci* 25:471–533), is confirmed to exist and to compare tutor-centred, student-centred and interactive hypotheses ([Scilit](https://www.scilit.net/publications/699f6362f2b7c65e7ba46660e454f3e1)). From memory, its Study 2 had tutors suppress explanations and only prompt, and students learned about as much. This was not verified this session.
- Direct evidence on test anxiety caused by Socratic questioning (as opposed to law and medicine anecdotes) was not found.

## 5. Concrete moves expert and ordinary human tutors use

### Takeaway
Real tutors rarely run "pure" Socratic dialogue. They follow a 5-step frame and an escalating pump → hint → prompt → assertion ladder aimed at the expected answer parts, react to errors indirectly, and attend to motivation (INSPIRE). Wait time after questions (about 3 seconds or more) and revoicing are cheap, evidence-backed moves. Refutation-style handling of misconceptions (state the misconception, refute it, explain) is effective but debated.

### Cited Findings
- **The 5-step tutoring frame** (Graesser, Person & Magliano 1995, *Applied Cognitive Psychology* 9:495–522; about 100 hours of non-expert tutoring):
  1. Tutor poses a question or problem.
  2. Student attempts to answer.
  3. Tutor gives brief evaluative feedback.
  4. Tutor and student interact to improve the answer.
  5. Tutor checks whether the student understands.
  The authors note that step 5 (asking whether the student understands) is a weak check. — [Nye, Graesser & Hu 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf)
- **What ordinary tutors rarely do.** Non-expert tutors showed little student-chosen topics, few "advanced strategies (e.g., Socratic Method, faded scaffolding, modeling)", little anchoring in real-life examples, little convergence to shared meaning, little targeted misconception remediation, and little affective adaptation. They "seldom explicitly pointed out specific misconceptions" but "almost always reacted to such errors indirectly" with hints, leading questions, or asserting the correct answer. They "helped students explain good answers" rather than "identifying and correcting misconceptions". They were micro-adaptive but not macro-adaptive: the same questions went to every student. — [Nye, Graesser & Hu 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf)
- **Expectation–Misconception Tailored (EMT) dialogue.** Each main question has 2–10 expectations (parts of the ideal answer) and 0–5 misconceptions. The tutor works to get each expectation articulated by the student and corrects misconceptions when they are detected. Student input is matched semantically (LSA cosine with thresholds from .40 to .85 across versions). A full physics problem can take 30–100 turns. Even experts "have trouble anticipating or diagnosing students' misconceptions". — [Nye, Graesser & Hu 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf); [Graesser et al., FLAIRS 2005, "AutoTutor's Coverage of Expectations"](https://cdn.aaai.org/FLAIRS/2005/Flairs05-085.pdf)
- **AutoTutor move taxonomy (Graesser 2011):**
  - Main Question: deep, open-ended.
  - Pump: "Anything else?", "I bet you can explain this a little bit more."
  - Hint: a leading question or statement pointing toward the expectation ("What about the acceleration of the objects involved?").
  - Prompt: elicits a specific missing word ("The force on the objects from gravity acts in which direction?").
  - Short Feedback: positive ("Great!"), neutral ("Okay."), negative ("Not quite.").
  - Correction.
  - Assertion: the tutor states the idea.
  - Answer: replies to a student's definitional question.
  - Summary.
  — [Nye, Graesser & Hu 2014, Table 2](https://files.eric.ed.gov/fulltext/ED586834.pdf)
- **Escalation ladder.** For each uncovered expectation, AutoTutor goes "pump → hint → prompt → assertion", and the cycle "stopped as soon as the expectation was covered". Good students needed only pumps and hints. Lower-ability students needed prompts or the assertion (Jackson & Graesser 2006). AutoTutor 2.0 also made students restate a bottom-out assertion before moving on, with learning comparable to 1.1. Hints and prompts were written to elicit the missing content words of the expectation ("pattern completion"). — [Nye, Graesser & Hu 2014](https://files.eric.ed.gov/fulltext/ED586834.pdf)
- **INSPIRE model of expert tutors** (Lepper & Woolverton 2002, "The wisdom of practice", based on studies of expert elementary math tutors): Intelligent, Nurturant, Socratic, Progressive, Indirect, Reflective, Encouraging. Expert tutors attend to motivation and affect as well as cognition. They favour leading questions and incremental hints over direct telling, and give indirect feedback that lowers evaluative pressure and gets students to articulate their reasoning. Attribution varies across sources (Lepper, Drake & O'Donnell-Johnson 1997 versus Lepper & Woolverton 2002). — [UBC CWSEI INSPIRE Guidelines](https://www.eoas.ubc.ca/research/cwsei/resources/INSPIRE-Guidelines.pdf); [UBC EOS-SEI Times on tutors](https://www.eoas.ubc.ca/research/cwsei/eossei-times/EOSSEITimes_5.9-tutors.pdf); [Lepper 2002 reference](https://stafforini.com/works/lepper-2002-wisdom-practice-lessons/)
- **Wait time** (Rowe 1986, *J. Teacher Education* 37(1):43–50). Rowe distinguishes wait time 1 (after a question) from wait time 2 (after a student's response). Above about 2.7 s there are "marked changes" in student language, logic and attitudes. Teachers typically wait under 1 s. Tobin (1986) reported benefits up to about 3–5 s, with advantages lost beyond 5 s. The often-quoted "300–700% longer responses" figure is unverified. — [Rowe 1986 excerpt (Scribd)](https://www.scribd.com/document/373523659/Budd-Rowe-pdf); [EIU summary](https://castle.eiu.edu/~scienced/5660/options/Op-4-R-4.html); [Structural Learning summary](https://www.structural-learning.com/research-briefings/wait-time-three-seconds)
- **Refutation texts.** These name a common misconception, explicitly refute it, and explain the correct concept. Tippett (2010) reviewed two decades of science-education research (*IJSME* 8:951–970). Sinatra & Broughton (2011, *RRQ* 46:374–393) frame refutation texts as bridging comprehension and conceptual change. Zengilowski et al. (2021) urged scepticism, so the effect "needs to be qualified". — [Springer, Tippett 2010](https://link.springer.com/doi/10.1007/s10763-010-9203-x); [Sinatra & Broughton 2011 PDF](https://rossierapps.usc.edu/facultydirectory/publications/35/Sinatra_Broughton_RRQ.pdf); [PMC8784251 (meta-analysis context)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8784251)
- **Cognitive conflict and entrapment.** Collins & Stevens' "entrap students", "trace consequences to contradiction" and "select counterexamples" are the canonical conflict moves (see Section 3). — [Cortland summary](https://web.cortland.edu/frieda/ID/IDtheories/5.html)
- **Restating as a move.** Paul & Elder's clarification stem "Let me tell you what I understand you to be saying. Is my interpretation correct?" is a revoicing move. — [Paul & Elder 2006](https://www.criticalthinking.org/TGS_files/SocraticQuestioning2006.pdf)

### Inferences (actionable draft policy)
- **Content authoring per concept** (EMT pattern): one deep main question; 2–5 expectations, each with a pre-written hint and prompt that target its key words; 1–3 known misconceptions, each with a counterexample or consequence probe (elenchus) and a refutation-text-style explanation for bottom-out; and a summary.
- **Turn loop:**
  1. Ask the main question, then wait without nudging.
  2. Classify the answer against the expectations and misconceptions.
  3. Give short, non-evaluative or gentle feedback (INSPIRE "indirect").
  4. For the most important uncovered expectation, escalate pump → hint → prompt, stopping once it is covered.
  5. On a misconception, use a counterexample or trace the consequence to a contradiction, then ask the student to reconcile it.
  6. Ask the student to restate in their own words. Never accept a bare "yes" to a tutor-built proposition as coverage.
  7. End with a summary that the student produces or confirms, then go to practice.
- **"No answers" is a constraint with a release valve.** Every model found here, including Socrates in the Meno, eventually supplies content: the Meno diagram, AutoTutor's assertion, the bottom-out in refutation texts. A pre-lecture tool that never asserts risks frustration for low-knowledge students. Options: count the assertion as "tutor-provided" for mastery tracking, require a restatement afterwards (AutoTutor 2.0), or defer the assertion to the upcoming lecture or the visual intro ("we'll see exactly this in the lecture; hold onto your question").
- **Affect guards:** cap consecutive failed attempts per expectation (about 3 rungs), detect frustration signals (short or negative replies, "idk"), and switch to encouragement or simpler sub-questions. Reflect INSPIRE's "Nurturant/Encouraging" and avoid the law/medicine interrogation pattern.
- **Macro-adaptivity**, which human tutors lack: choose the next concept or question from the per-expectation coverage history. An AI tutor can beat ordinary tutors here.
- **A note for this repo:** this lines up with the existing Vitruvian design, where Kai's planted misconception is an elenctic "entrapment" in reverse. The student plays Socrates against Kai's false belief, which is close to learning by teaching. The key-claims checklist corresponds to AutoTutor's expectations.

### Gaps
- Primary sources were not retrieved for "splices" (where the tutor completes a partial student answer) or "revoicing" (O'Connor & Michaels' term from classroom discourse). Splices appear in Graesser et al. 1995, which is scanned and unreadable here, so the term is not defined from a source.
- Scaffolding and fading (Wood, Bruner & Ross 1976) were not fetched; fading is mentioned only as an "advanced strategy" ordinary tutors rarely use (Nye et al. 2014).
- Expert versus novice tutor comparisons beyond INSPIRE (for example, the Chi et al. 2001 interactive-tutoring findings, or Graesser's observation that expert tutors are also not very Socratic) were not verified in full text.
