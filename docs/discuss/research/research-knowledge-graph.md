# Research: how to design the knowledge graph

Date: 2026-11-28. Scope: the questions in the brief (atomic notes, tool models, LLM-maintained wikis, schema, visualisation) and then concrete options.

How to read the sources. "Read" means I fetched the page and the claim comes from its text. "Snippet" means the claim comes from a search-result summary and the page itself was not read; treat those as leads. Quotes are short and marked. The final section "Not found / not verified" lists what I could not confirm. Design inferences are labelled "our inference" so they are not mistaken for something a source said.

---

## 1. Atomic-note practice: one note or several, and duplication

**Matuschak's evergreen notes (read).** Five properties: atomic, concept-oriented, densely linked, associative ontology, and written for yourself. The index page only lists them ([Evergreen notes](https://notes.andymatuschak.org/Evergreen_notes)).

- *Atomic:* "create notes which are only about one thing" and capture "the entirety of that thing". He gives no test for splitting: "There's no clear litmus test or correct answer here—just a bunch of tradeoffs." Too broad: you "might not notice when you encounter some new idea" about a topic inside the note, and links to it become muddied. Too fragmented: "you'll also fragment your link network". He compares it to separation of concerns in software ([Evergreen notes should be atomic](https://notes.andymatuschak.org/Evergreen_notes_should_be_atomic)).
- *Concept-oriented:* "It's best to factor Evergreen notes by concept (rather than by author, book, event, project, topic, etc)." With book-oriented notes the same concept is re-recorded in each source note, leaving "a scattered set of notes on the concept, perhaps referring to it by different names". The concept approach updates and links one existing note instead. This is the duplication rule, and it is exactly the product owner's "concept-based, not lecture-based" requirement ([Evergreen notes should be concept-oriented](https://notes.andymatuschak.org/Evergreen_notes_should_be_concept-oriented)).
- *Titles are APIs:* well-factored, well-titled notes make "those titles become an abstraction for the note itself", so a title can stand in for the note when linking ([Evergreen note titles are like APIs](https://notes.andymatuschak.org/Evergreen_note_titles_are_like_APIs)).
- *Associative over hierarchical:* categories imposed early "limit what can emerge"; ideas fit several categories at once. He admits the cost: "It's hard to navigate to unlinked 'neighbors' in associative note systems", and "Tags are an ineffective association structure" ([Prefer associative ontologies to hierarchical taxonomies](https://notes.andymatuschak.org/Prefer_associative_ontologies_to_hierarchical_taxonomies)).
- *Densely linked:* prefer fine-grained associations; you may link to a stub that does not exist yet ([Evergreen notes should be densely linked](https://notes.andymatuschak.org/Evergreen_notes_should_be_densely_linked)).

**Zettelkasten (read, zettelkasten.de).**

- Atomicity is "a processing direction in note-taking, aiming for one knowledge building block per note", a guiding principle rather than a strict law ([Introduction](https://zettelkasten.de/introduction/)).
- The advice to "put things which belong together in a Zettel, but try to separate concerns" and the claim that atomicity "fosters re-use which in turn multiplies the amount of connections" are quoted second-hand through Matuschak's atomic-notes page above. The `zettelkasten.de/posts/atomicity/` URL returned 404, so I did not read that article directly.
- Links point to a unique ID, and each link should say why it exists, "because bare links without explanation don't produce knowledge" (paraphrase of the Introduction).
- Structure notes: "A Structure Note is a Meta-Note: it is a Zettel about other Zettel and their relationships." They act like tables of contents or hubs, can be hierarchical or sequential, and can overlap, forming a semilattice (Introduction). A separate page describes three layers: content notes, structure notes, main structure notes ([Overview](https://zettelkasten.de/posts/overview/)).
- Luhmann: "It is not important where you place a new note as long as you can link to it." His register listed only a few central notes per term, as entry points rather than a tag system (Introduction).
- Duplication: no explicit rule on either page. The nearest guidance is to write in your own words and, when building on a note, link to its ID instead of restating it (Introduction).

**Ahrens (secondary only).** I did not read the book. A zettelkasten.de analysis says permanent notes are self-contained and written "as if for print", literature notes are a kind of permanent note, and Ahrens never names the slip-box note type; it also says the article does *not* cover a one-idea rule, a linking rule or duplicate avoidance ([Concepts of Sönke Ahrens explained](https://zettelkasten.de/posts/concepts-sohnke-ahrens-explained/)). A reader summary gives "Write exactly one note for each idea, and write as if you're writing for someone else" ([Ali Abdaal's notes](https://aliabdaal.com/book-notes/how-to-take-smart-notes/)); that is a reader's paraphrase, not a page-cited quote.

**Maps of Content, Nick Milo (read).**

- An MOC is "just a note — a very special type of note"; it groups links like a tag and lets you position them deliberately like a folder. MOCs "don't limit access, they curate it." Direct links are "a system of streets connecting one block to another" and cannot give high-level navigation alone. "Tags alone don't scale." Folders are "rigid and exclusive", suited at most to inboxes or private areas. "Hard stances become fragile stances": he recommends combining a Home note, MOCs, links, proximity, some tags and a few folders ([In what ways can we form useful relationships between notes](https://www.linkingyourthinking.com/ideaverse/in-what-ways-can-we-form-useful-relationships-between-notes)).
- A Home note helps most once a library grows beyond roughly 1,000 notes (same page).
- He gives no rule for how many notes belong in an MOC or exactly when to create one. The "mental squeeze point" idea appears in forum summaries, not on his page (not found in a primary source).

**What this means for us.**

- All sources agree that one concept belongs in one place and is reached by links, not copies. None gives a mechanical test for "one concept". The tests in section 6 are therefore our own.
- A lecture, chapter or course is the "book, event, project, topic" that Matuschak says not to factor by. The owner's container type matches the structure note/MOC: a note *about* notes that curates and never owns concept content.
- The one weakness the sources admit is navigation to unlinked neighbours. A container plus a parent spine is the answer that both Milo and Zettelkasten.de reach: add some top-down structure above the associative layer.

---

## 2. How existing tools model hierarchy vs links

| Tool | Hierarchy | Links | Structure/types |
|---|---|---|---|
| Obsidian | Folders (optional) | Wikilinks, backlinks | YAML properties |
| Logseq | Namespaces (`[[a/b]]`), block indentation | Page and block refs | Page and block properties |
| Dendron | Dot-delimited filenames | Wikilinks | Schemas (optional type system) |
| Foam | Folders | Wikilinks, placeholders | Frontmatter |
| Tana | Outline nesting | References | Supertags with fields |
| Roam | Block nesting, daily pages | Page and block refs | Attributes (not read) |

**Obsidian (read).**

- Properties are YAML at the top of the file. Types: text, list, number, checkbox, date, date and time, tags. A type is fixed per property name across the whole vault. Links in text and list properties work if quoted (`"[[Link]]"`). The docs do not say whether property links appear in the graph or backlinks ([Properties](https://obsidian.md/help/properties)).
- Graph view has filters (search, tags, attachments, existing files only, orphans), colour groups from search terms, force sliders, and a local graph with a depth slider ([Graph view](https://obsidian.md/help/plugins/graph)).
- Criticism, from a forum thread asking what the graph is for: "hairballs of ideas and connections" need filtering to yield insight; "a bunch of dots ... but you can't actually do anything with it"; "the position of each note changes on every load" and nodes become "crowded and unreadable due to overlapping nodes". Workarounds users name: full-text filter, the local graph ("much more intuitive"), saved filter bookmarks, colour groups, and plugins such as ExcaliBrain ([forum thread](https://forum.obsidian.md/t/whats-the-point-of-the-graph-view-how-are-you-using-it/71316)). A counter-thread argues the graph is useful once filtered ([You All Say the Graph Is Useless](https://forum.obsidian.md/t/you-all-say-the-graph-is-useless-let-me-show-you-how-to-use-it/116738), snippet only).
- Lesson (our inference): the failure is an unfiltered, global, unstable layout of an untyped link soup. A graph with typed edges, a hierarchy to collapse, and a local focus view addresses each complaint.

**Dendron (read and snippet).**

- Notes are dot-delimited Markdown files and the first segment is the domain. Schemas are "an optional type system for your notes that describe the hierarchy of your data", written in `*.schema.yml`; notes outside a schema are marked `?` ([Schemas](https://wiki.dendron.so/notes/c5e5adde-5459-409b-b34d-a0d75cbb1052)).
- Refactoring renames a hierarchy and its links together ([Refactor Hierarchy](https://wiki.dendron.so/notes/9zwkp44wnlaa8p8dpt4w8tq)).
- Criticism: an Obsidian-forum author says dot hierarchies hide notes and force extra work when the hierarchy changes ([thread](https://forum.obsidian.md/t/dendron-style-notes-in-obsidian/47291), snippet). Kevin Lin is reported (snippet) as acknowledging that hierarchy-first makes creating notes easy and finding them hard ([Ness Labs interview](https://nesslabs.com/?p=12030)).
- Dendron went into maintenance-only mode in early 2023, per a blog post quoting the Discord announcement ([randomgeekery](https://randomgeekery.org/post/2023/02/dendron-is-officially-in-maintenance-mode/), secondary). The original announcement was not found.
- Lesson (our inference): our sub-concepts are generated later and intermediate parents will be inserted when the student zooms. A hierarchy encoded in file names means renames on every re-parenting.

**Logseq (secondary).** Pages are special blocks; slash titles such as `[[parent/child]]` create "namespaces" and are described by users as a different kind of hierarchy from indentation ([blocks and pages, third-party docs mirror](https://chrislasar.github.io/logseq-doc/docs/explanation/blocks-and-pages)). The database version removes the namespace from the stored page name, "so renaming part of a namespace doesn't affect every page beneath it", and says pages without common properties suit namespaces while pages with common properties suit tags ([db-version-changes](https://github.com/logseq/docs/blob/master/db-version-changes.md), via a search summary; check the file before relying on it). I did not reach the official namespace page.

**Foam (snippet).** Wikilinks plus an Orphans view (no incoming or outgoing links) and a Placeholders view (links to notes that do not exist) ([repo](https://github.com/foambubble/foam)). These are the two lint views we also want (orphans, dangling stubs).

**Tana (read).** "Supertags turn a node into a typed object with a template of fields." A tag is an "is a" test; tagged nodes form a collection viewable as a table; `Extend` copies the parent tag's template and locks inherited content ([Supertags](https://outliner.tana.inc/learn/features/supertags)). Relevant to us: typed notes with a field template is the pattern for `concept` vs `container`.

**Roam (secondary).** Page-per-concept with linked and unlinked references at the bottom, block-level references ([beginner's guide](https://thesweetsetup.com/a-thorough-beginners-guide-to-roam-research/)). Official docs: not found.

**Lessons across tools (our inference).**

- Every tool that succeeded at scale pairs free links with some typed structure (properties, schemas, supertags).
- Hierarchy encoded in names or folders is the thing people complain about when they have to change it.
- Graph views fail globally and work locally.

---

## 3. LLM-maintained knowledge bases and stopping near-duplicates

**Karpathy's "LLM Wiki" (read; gist dated 4 April 2026, per search results).** It is an abstract idea file, not software ([gist](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)).

- Three layers: immutable raw sources, an LLM-owned wiki of markdown (summaries, entity pages, concept pages, comparisons), and a schema document (`CLAUDE.md` or `AGENTS.md`) that makes the LLM "a disciplined wiki maintainer rather than a generic chatbot".
- Operations: *ingest* (a source "might touch 10-15 wiki pages"; update existing entity and concept pages, update the index, append to the log), *query* (answers can be filed back as pages), *lint* (contradictions, stale claims, orphan pages, "important concepts mentioned but lacking their own page", missing cross-references).
- `index.md` is a content catalogue read first on every query ("~100 sources, ~hundreds of pages", no embedding RAG needed); `log.md` is an append-only chronological record.
- **No dedup mechanism.** The gist only says to update existing pages rather than create new ones; how the LLM decides a page already exists is left to the schema. Commenters report mixed results, for example a compiled wiki scoring lower than direct retrieval on precise factual questions (comment thread, not part of the pattern).

**Microsoft GraphRAG (read).** Paper: Edge et al., "From Local to Global: A Graph RAG Approach to Query-Focused Summarization", arXiv 2404.16130, April 2024 ([abstract](https://arxiv.org/abs/2404.16130)). The pipeline builds an entity knowledge graph, then summaries of communities. In the default dataflow, entities with the same title and type are merged by building an array of their descriptions, which the LLM then condenses into one short description. The docs describe no fuzzy matching of name variants. Communities come from the Hierarchical Leiden algorithm with recursive clustering, and the LLM writes a report per community; top-level communities summarise the whole graph and lower ones a local cluster ([default dataflow](https://microsoft.github.io/graphrag/index/default_dataflow/)). The abstract does not discuss entity resolution; I did not read the full paper. Relevance: the community hierarchy is a ready-made pattern for zoom levels, but exact-name merging alone would leave "Dijkstra" and "Dijkstra's algorithm" as two nodes.

**KGGen (read; Mo et al., arXiv 2502.09956).** The closest published recipe for our dedup gate ([paper](https://arxiv.org/html/2502.09956v2)).

- Embed every item with S-BERT and cluster with k-means into clusters of 128. For each item, take the top 16 candidates "using a fused BM25 and semantic embedding approach".
- The LLM finds duplicates (differences in tense, plurality, case, abbreviation count as duplicates) and "selects a canonical representative that best captures the shared meaning"; the other forms are kept as aliases, which the paper compares to Wikidata.
- Over-merging guard: strong prompt constraints so the model does not group things "similar in meaning but not actually the same"; examples are "Type 1 diabetes" vs "Type 2 diabetes" and "MRI" vs "CT scan".
- Result at 1M characters: entities 4,602 to 3,573, edges 3,180 to 2,448. Resolution cost about 3.15M tokens and 279 s. The authors admit "over or under de-duplication of entities and relations" remains.

**Zep / Graphiti (read; Rasmussen et al., arXiv 2501.13956).** Incremental, which is our setting (notes arrive one upload at a time) ([paper](https://arxiv.org/html/2501.13956v1)). Each extracted entity name is embedded (1024-dimensional) and matched by cosine similarity to existing nodes; a full-text search over names and summaries adds candidates. The LLM sees candidates plus context and returns `is_duplicate`, the existing node's id and "the most complete full name"; the prompt says to use name *and* summary because "duplicate nodes may have different names". On a duplicate it updates name and summary. Edges are deduplicated only among edges between the same entity pair. Thresholds and the resolver model are not specified. A competing paper (ATOM, [arXiv 2510.22590](https://arxiv.org/pdf/2510.22590)) reports that Graphiti's incremental resolution degrades as the graph grows (snippet only; a competitor's claim).

**Educational concept graphs from LLMs (read abstracts only).**

- Graphusion (Yang et al., arXiv 2407.10794): a fusion module that does "entity merging, conflict resolution, and novel triplet discovery" over extracted triplets, for NLP education. The abstract does not explain how duplicates are found ([abstract](https://arxiv.org/abs/2407.10794)).
- InstructKG (AlRabah et al., arXiv 2602.17111, Feb 2026, revised Nov 2026): builds concept graphs from lecture materials with `part-of` and `depends-on` edges, using teaching order and semantic signals. The abstract does not discuss duplicates or granularity ([abstract](https://arxiv.org/abs/2602.17111)). The abstract says earlier approaches are "surface-level or disregard the rich pedagogical signals" of course materials; the search summary adds that LLM extraction without instructor signals gives inaccurate pedagogical graphs (snippet).
- A-MEM (Xu et al., arXiv 2502.12110, NeurIPS 2025): Zettelkasten-style agent memory where each new note gets keywords and tags, is linked to similar memories, and may update older notes. The abstract does not mention duplicate handling ([abstract](https://arxiv.org/abs/2502.12110)).

**Thresholds (snippet only, treat as leads).** Search summaries of other resolvers give different numbers. One package (nodecanon) routes pairs in an ambiguous band, default 0.65 to 0.80 cosine, to an LLM ([nodecanon](https://pypi.org/project/nodecanon/)). A Rust resolver checks an alias table first, merges above 0.85 and sends 0.70 to 0.85 to an LLM ([zeph-memory](https://docs.rs/crate/zeph-memory/0.18.4/source/src/graph/resolver/mod.rs)). A particle-physics pipeline clusters then asks an LLM judge for identical concepts and writes a unified name ([arXiv 2509.06855](https://arxiv.org/pdf/2509.06855)). A summarised clinical paper warns that a similarity cutoff alone cannot separate correct matches from confident wrong ones (the paper itself was not identified). The numbers differ by embedding model, so the transferable lesson is the shape, not the values: exact alias check, then similarity candidates, then an LLM judge for the middle band, then calibrate on our own data.

**Controlled vocabulary for names (read).** SKOS allows one preferred label per language and any number of alternative labels, and the sets must be disjoint for the same language ([SKOS Reference](https://www.w3.org/TR/skos-reference/)). This is the model behind `title` plus `aliases`, and the rule that an alias may belong to only one concept.

**Vague notes.** I found no source that tests how to stop an LLM writing vague, multi-topic notes. The only mechanisms found are Karpathy's lint ("concepts mentioned but lacking their own page", orphans) and the schema document. Guards against vagueness in section 6 are our design.

**Lessons (our inference).** The workable pattern combines four things: (1) a canonical name with aliases; (2) retrieval of candidates before any write, by lexical and semantic similarity; (3) an LLM judge that sees names and definitions and returns one of a few fixed verdicts; (4) a scheduled lint. Nobody in the sources removes the residual error, so merges and splits must be reversible (git history on the markdown files gives that for free).

---

## 4. Schema: frontmatter and typed links for learning

**Novak concept maps (read; Novak and Cañas, IHMC Technical Report 2006-01 Rev 2008).** A concept is "a perceived regularity in events or objects ... designated by a label". Words on the line between two concepts are "linking words or linking phrases"; two concepts plus a linking phrase form a proposition, "semantic units, or units of meaning". Maps are hierarchical, "most inclusive, most general concepts at the top", and depend on a *focus question*. "Cross-links" connect different segments and "often represent creative leaps". Examples are an optional extra ([paper](https://cmap.ihmc.us/Publications/ResearchPapers/TheoryUnderlyingConceptMaps.pdf)). Novak's links are free-text phrases, not a closed type list. For software that must traverse and validate, we need a closed vocabulary; the free-text reason goes in the prose.

**Knowledge space theory (snippet).** The prerequisite-like object is the *surmise relation*: mastering item q' implies having mastered q. Downward-closed sets of a surmise-ordered set form a knowledge space, drawn as a Hasse diagram. ALEKS is built on it (Doignon and Falmagne 1985 and 1999; [overview of knowledge spaces and learning spaces](https://arxiv.org/pdf/1511.06757); [ALEKS practical perspective](https://www.mheducation.com/content/dam/mhe/research/prek-12/essa-tier-4/aleks-practical-perspective-knowledge-space-theory.pdf)). Consequence (our inference): `requires` must be an acyclic relation, stored as direct prerequisites only (a Hasse diagram), so "what can the student attempt next" is a graph query.

**SKOS (read).** `broader` links direct parent only (`broaderTransitive` is the derived closure); `related` is symmetric, non-transitive, and disjoint from the hierarchy, so a pair cannot be both broader and related. Collections can be ordered. Semantic relations cannot target a collection, so grouping and concept-to-concept links are kept separate ([SKOS Reference](https://www.w3.org/TR/skos-reference/)). We adopt the same separation: containers are not connected to concepts by concept relations.

**Education vocabularies (snippet).**

- IMS CASE: association types include Precedes (one-directional sequence), Is Part Of, Exact Match Of, Is Related To; less common ones are in a login-gated document ([CASE manual](https://www.imsglobal.org/sites/default/files/CASE/CASE%20Network%20Documentation%20-%20Creating%20Associations.docx.pdf)). `isChildOf` was not found.
- LRMI (Dublin Core, schema.org): `teaches` and `assesses` are direct properties linking a resource to a competency, and the generic alignment class "should not be used where the alignment can be described using a simple property" ([LRMI terms](https://www.dublincore.org/specifications/lrmi/lrmi_terms/2022-06-14/)). Useful model for container `teaches` concept and for exercise type `assesses` concept.

**Knowledge components (snippet).** Koedinger, Corbett and Perfetti define a knowledge component as an acquired unit of cognitive function or structure inferred from performance on related tasks, covering facts, concepts, misconceptions and skills; KCs cannot be observed directly and are inferred from assessment events (Cognitive Science 36(5), 2012, pp. 757-798; [CMU record](https://kilthub.cmu.edu/articles/journal_contribution/The_knowledge-learning-instruction_framework_bridging_the_science-practice_chasm_to_enhance_robust_student_learning_/6470522)). A Q-matrix is the classic item-to-skill table: one row per item, one column per attribute, binary entries; Tatsuoka's Rule Space (1983) is the origin ([overview, PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC4539161)). The owner's requirement that each concept lists exercise types and how the concept leads to the solution is a Q-matrix at the level of exercise *types*, with a sentence of role per cell (our inference).

**Typed links in note tools (read).** Breadcrumbs for Obsidian stores a typed link as a frontmatter key whose value is a wikilink (`parent: "[[Mother]]"`), or inline `parent:: [[Mother]]`; fields are registered in settings and five exist by default (`up`, `same`, `down`, `next`, `prev`) ([Edge Fields](https://publish.obsidian.md/breadcrumbs-docs/Edge+Fields)). That page does not document inverse or implied edges. In our design the app computes inverses, so notes store each fact once.

**Link types worth having (our synthesis from the above).**

| Type | Direction and meaning | Cardinality | Why it earns its place |
|---|---|---|---|
| `parent` | Finer concept to its broader concept. The spine used for zoom. | 0..1 | Single parent keeps the zoom tree a tree (SKOS `broader`, InstructKG `part-of`). |
| `requires` | Concept needs these first. | 0..n, acyclic, direct only | Surmise relation / `depends-on`; drives "what next". |
| `contrasts_with` | Commonly confused with. Symmetric. | 0..n | Drives Socratic probes and misconception checks. |
| `generalises` | Cross-branch generalisation (A* generalises Dijkstra). Inverse derived. | 0..n | Optional; adds structure the spine cannot hold. |
| `related` | Associative, reason required in prose. | 0..n | Novak cross-links, Matuschak's associations. |
| container `members` | Container to concept, with `role: introduces | uses`. | n..m | Many-to-many; inverse ("appears in") derived. |
| container `part_of` | Lecture to chapter to course. | 0..1 | Container nesting only. |
| `exercise_types` | Concept to registry ids of exercise types, with role text in the body. | 0..n | Q-matrix at type level; types are not nodes. |

Frontmatter carries only the types the app computes on (first five rows plus `exercise_types`). The reason for a link lives in one prose sentence next to the wikilink, which follows the Zettelkasten rule that every link says why.

---

## 5. Visualising a large concept graph for navigation

**Principles from the visualisation literature.**

- Shneiderman's mantra: "Overview first, zoom and filter, then details-on-demand"; the paper's seven tasks add relate, history and extract (IEEE Symposium on Visual Languages, 1996, pp. 336-343, [paper](https://webspace.science.uu.nl/~telea001/uploads/VACourse/Shneiderman96.pdf)).
- Furnas' generalised fisheye: a Degree-of-Interest function `DOI(x|y) = API(x) − D(x,y)` (a priori importance minus distance from the focus) decides what to show, in any structure where both parts can be defined (CHI '86, pp. 16-23, [PDF](https://pages.cpsc.ucalgary.ca/%7Esaul/581/exer.eps/4furnas86.pdf); content from snippets).
- van Ham and Perer extend DOI from trees to general graphs: score nodes using attributes and topology, show the maximal interest subgraph around the focus, expand on demand. They argue a full overview is often irrelevant for users with semi-specific needs; their test used more than 3 million legal citations (IEEE TVCG 15(6), 2009, [record](https://dig.cmu.edu/publications/2009-doigraphs.html)).
- Herman, Melançon and Marshall's survey lists focus+context, fisheye and clustering as the core navigation families (IEEE TVCG 6(1), 2000, [DBLP](https://dblp.org/rec/bibtex/journals/tvcg/HermanMM00); I read only the index terms).
- Cluster meta-nodes have known costs. A paper citing Wojton et al. reports readers have difficulty with layouts that use hierarchical cluster meta-nodes, and that they make semantic zoom counter-intuitive (secondhand; the Wojton paper was not read). De Luca et al.'s Zoomable Multi-Level Tree shows real vertices and paths at every level instead of abstract summaries ([arXiv 1906.05996](https://arxiv.org/abs/1906.05996)). The Gansner, Koren and North paper on topological fisheye views builds a hierarchy of coarser graphs with a node per cluster ([PDF](https://graphviz.org/documentation/GKN04a.pdf)); I could not fetch it (over the size limit), so only the search summary supports this.
- Community hierarchy for aggregation: graphology provides Louvain (resolution option, weighted edges, dendrogram in detailed output; no Leiden implementation on that page) ([docs](https://graphology.github.io/standard-library/communities-louvain.html)); GraphRAG uses Hierarchical Leiden (section 3).

**What these imply for our product (our inference).**

1. Do not draw the whole graph. Render a view: the DOI-selected subgraph at the current zoom level. Cost and clutter then depend on the view size (tens to low hundreds), not on the vault size.
2. Our parent concepts are real concepts, not synthetic cluster nodes. A zoomed-out view that shows real parents avoids the meta-node problem the user studies describe. Only the levels above the concept spine (containers of type `topic` and `course`) are aggregations, and those are real notes too.
3. Draw the spine as nesting or containment, not as edges. Draw `requires` only for the focus node and a small depth (Obsidian's local graph depth slider is the same idea). Hide `related` until asked.
4. A container is a lens: select it and the concepts it contains are highlighted, or the view is filtered to its members. This is Obsidian's filters and colour groups made first-class.
5. Layouts must be stable. Obsidian users complain that positions change on every load. Cache positions per view or use a seeded deterministic layout, and when a node expands, add children near it without moving the rest.

**Libraries.** None of the pages I read gives a verified node-count limit, so every size statement here is a project claim; benchmark before relying on them.

| Library | Rendering | Hierarchy and layout support (read) | Fit and risk |
|---|---|---|---|
| [React Flow](https://reactflow.dev) (xyflow) | DOM and SVG, custom React nodes | No built-in layout; docs point to dagre, d3-hierarchy, d3-force, ELK. dagre "if you need to organize your flows into a tree"; d3-force iterative and "can hurt performance on large graphs"; ELK most capable (sub-flows, edge routing) but the page rarely recommends it for complexity ([layouting](https://reactflow.dev/learn/layouting/layouting)). Perf guide: unnecessary re-renders are the main problem; collapse trees with `hidden`; avoid heavy CSS ([performance](https://reactflow.dev/learn/advanced-use/performance)). `onlyRenderVisibleElements` exists, default false, "can help ... but adds some overhead" ([API](https://reactflow.dev/api-reference/react-flow)). | Best for rich concept cards (HTML, Tailwind, our own UI kit). We write the zoom logic and layouts ourselves. Good if the view stays at about 300 nodes or fewer. |
| [Cytoscape.js](https://js.cytoscape.org/) | Canvas; no WebGL mention on its homepage | MIT. Compound nodes (parent field, size and position inferred from children). Layout extensions listed include fCoSE, CoSE Bilkent, Cola, ELK, Dagre. The `cytoscape-expand-collapse` extension collapses and expands compound nodes and recommends a non-randomised layout to preserve the mental map (snippet, [npm](https://npmjs.com/package/cytoscape-expand-collapse)). The core also includes graph algorithms. | Closest to what the owner describes (zoom in and out through nested groups) with the least custom code. Node styling is canvas style rules, so rich cards are harder; React integration is a thin wrapper we would own. |
| [Sigma.js](https://www.sigmajs.org/) | WebGL, on graphology | MIT, "Render large graphs in the browser. Fast." README says "hundreds of thousands of nodes and edges" while the repo About says "thousands". Layouts and community detection come from graphology. No React package named in the README. | Right if we ever need to show the entire landscape of thousands of nodes. Weakest at custom node content and no compound-node support documented. |
| [d3-force](https://d3js.org/d3-force/many-body) | Layout only | Velocity-Verlet simulation; many-body force uses a quadtree and Barnes-Hut, O(n log n) per application, `theta` default 0.9. | A layout engine, not a viewer; pair with React Flow or SVG/canvas. Output is non-deterministic unless seeded. |
| [cosmos.gl](https://openjsf.org/blog/introducing-cosmos-gl) | GPU layout and rendering | Project claims over a million nodes; Cosmograph's docs say CPU force layouts hit walls around 50,000 nodes (self-reported). Fixed square simulation space. | Overkill at our scale; useful as an escape hatch. |

---

## 6. Options for us

All three options share what the sources agree on: one concept per file, canonical title plus aliases, links instead of copies, containers as a separate note type, an app-owned index rebuilt from the files, and zoom driven by a spine plus a DOI view. They differ in where hierarchy lives and who owns the truth.

### Shared definitions

- **Concept test (our heuristic, not from a source).** A note is a concept if (a) its definition fits in one sentence without "and" joining two ideas, (b) a student could be asked "what is X?" and a single answer is correct, and (c) it has a noun-phrase name a textbook index would use. If not, it is a container (a topic) or it must be split.
- **Split triggers (our heuristic, drawing on Zettelkasten.de's reuse argument).** Split when another note needs only half of it as a prerequisite; when the two halves have different `requires`; when different exercise types depend on different halves; or when the definition needs "and".
- **Merge triggers.** Merge when the definitions are the same idea in different words, when the notes would have identical `requires` and exercise types, or when one title is a known alias of the other.
- **Exercise types are not nodes.** A registry `_meta/exercise-types.yml` holds each type once: id, label and a one-line description of the task. A concept lists the ids and, in its body, one sentence per type on how the concept leads to the solution. The description lives once; each concept holds only its own role, so nothing repeats. Past exam questions live in a sidecar index (question to exercise type to concept ids) for the practice mode and statistics, never as notes.
- **Provenance.** Which slide or page introduced a concept is recorded on the container (`sources`), not in the concept file, so a concept note stays lecture-neutral.

### Option A (recommended): flat concept files, hierarchy in frontmatter, derived index

**Layout.**

```
knowledge/
  concepts/            one file per concept, flat
  containers/          one file per course / chapter / lecture / topic, flat
  _meta/
    exercise-types.yml
    schema.md          rules for the LLM maintainer (the Karpathy "schema" layer)
  sources/             raw uploads, immutable
.index/                derived (SQLite or JSON), rebuildable, git-ignored
```

**File naming.** `concepts/<slug>.md`, slug = lowercase kebab-case of the canonical title, immutable once created and used as `id`. A rename changes `title` and adds the old title to `aliases`; the file name stays. Containers: `containers/<course>-<kind>-<n>-<slug>.md`, for example `gad-lecture-11-shortest-paths.md`. Links are `[[dijkstras-algorithm]]` (slug), with the display title resolved by the app.

**Concept note.**

```yaml
---
id: dijkstras-algorithm
type: concept
title: Dijkstra's algorithm
aliases: [Dijkstra, Dijkstra's shortest-path algorithm]
definition: Algorithm that finds shortest paths from one source in a graph whose edge weights are all non-negative, by repeatedly settling the closest unsettled vertex.
domain: cs/algorithms
parent: single-source-shortest-paths
requires: [priority-queue, edge-relaxation, non-negative-edge-weights]
contrasts_with: [bellman-ford-algorithm]
exercise_types: [trace-algorithm-by-hand, spot-violated-precondition]
status: stable            # stub | draft | stable
updated: 2026-11-28
---
## What it is
Two to six sentences on this one idea.

## Why it works, and where it fails
Correctness argument in a few lines. Fails with negative edges, see [[bellman-ford-algorithm]]: the settled-vertex invariant breaks.

## In exercises
- trace-algorithm-by-hand: fill the distance table round by round; the concept gives the rule for which vertex is settled next.
- spot-violated-precondition: a negative edge makes the settled distances wrong; the concept gives the invariant that fails.

## Connections
Needs [[edge-relaxation]] because every step is a relaxation. Easily confused with [[bellman-ford-algorithm]]: that one tolerates negative weights at higher cost.
```

**Container note.**

```yaml
---
id: gad-lecture-11-shortest-paths
type: container
container_type: lecture   # course | chapter | lecture | topic
title: GAD lecture 11, Shortest paths
part_of: gad-ws2526       # container to container
order: 11
members:
  - {concept: single-source-shortest-paths, role: introduces}
  - {concept: dijkstras-algorithm,         role: introduces}
  - {concept: priority-queue,              role: uses}
sources:
  - {file: sources/gad/slides-11.pdf, pages: "1-48"}
---
One paragraph on what this lecture covers and the order in which it builds the ideas, with wikilinks to its concepts. No concept content is repeated here.
```

**Link types.** `parent` (0..1), `requires` (acyclic, direct), `contrasts_with`, optional `generalises`, `related` (reason in prose), `members` with role, container `part_of`, `exercise_types`. Inverses (children, "required by", "appears in") are computed by the app and never written.

**Dedup rule.** The app, not the model, owns file creation: the LLM calls `propose_concept(title, definition, context)` and never writes a file directly.

1. Normalise the name and look it up in the alias table (exact match). A hit means update that note.
2. Otherwise retrieve candidates by BM25 plus embedding similarity over `title`, `aliases` and `definition` (the KGGen/Graphiti pattern). Embed the definition as well as the name, since Graphiti's prompt says duplicates "may have different names".
3. Above a high similarity or in the ambiguous band, an LLM judge sees the candidate's definition and returns exactly one of `same`, `child`, `parent`, `related`, `different`, with a one-line reason. Counter-examples (Type 1 vs Type 2 diabetes style pairs) go in the prompt to resist over-merging.
4. `same` adds the new surface form to `aliases` and merges any new content into the existing note. `child` or `parent` creates the note with `parent` set. `different` creates a new note. Low-confidence results create `status: stub` and appear in a review queue instead of being written as final.
5. Lint (scheduled and after each ingest): orphans, notes with no `definition`, definitions that fail the concept test, duplicate pairs above threshold, `requires` cycles, an alias owned by two notes, dangling links (Foam's placeholders), and notes over a size cap. The cap is our choice; start at around 400 words and tune.
6. Thresholds: the literature gives different values per embedding model (section 3), so calibrate on a hand-labelled sample of our own concept pairs before shipping.

**Zoom and hierarchy.** The spine is `parent`. Zoom in on a concept with children shows them; zoom in on a leaf asks the LLM for sub-concepts, which go through the dedup gate and are written with `parent` set to that leaf. Zoom out collapses to the parent, then to the owning `topic` container, then to the course. A concept with a second natural home is handled by a container (many-to-many) or `requires`, never by a second `parent`.

**Trade-offs.**

- Plus: a re-parent edits one field, no renames, no broken links. The files read well for an LLM, and the index is disposable. Containers give many-to-many membership without touching concept files.
- Minus: the file explorer shows no structure, so the app must be the way people browse. A flat folder of a few thousand files is fine for the filesystem but unhelpful to a human scanning it. Two kinds of truth to keep consistent (frontmatter and index), mitigated because the index is rebuilt from the files.
- Single `parent` loses genuine polyhierarchy (SKOS allows it; Zettelkasten.de describes heterarchy). We trade expressiveness for a clean zoom tree.

### Option B: Dendron-style dotted names

**Layout and naming.** `concepts/cs.algorithms.shortest-paths.dijkstra.md`; the file name is the hierarchy; the container note is `containers/gad.lecture-11.md`.

**Frontmatter, links, dedup.** Same fields as A minus `parent` (derived from the name). Links as A. Dedup runs the same way, but the "child" verdict forces choosing a path, and `same` merges may force renames.

**Trade-offs.**

- Plus: hierarchy visible in any file listing and in plain-text tools, no `parent` field to maintain, and Dendron-style schemas are a precedent for validating a hierarchy.
- Minus: every re-parenting or inserted intermediate level renames files and every link to them. Our on-demand zoom does exactly that regularly. A concept cannot sit under two parents. Dendron's own reception shows the cost (Lin's remark that finding notes is hard; forum comments that dots hide notes) and the project has been in maintenance mode since early 2023, so there is no tool to lean on. Not recommended.

### Option C: database-first graph, markdown generated

**Layout and naming.** The truth is a typed graph in SQLite (nodes, typed edges, alias table). `knowledge/concepts/<slug>.md` files are generated views for LLM reading and export. User edits are imported back or discouraged.

**Frontmatter.** As A, but generated, never hand-edited.

**Dedup.** The strongest: a unique constraint on aliases, transactional merges, entity resolution implemented as in Graphiti with full control over history and bi-temporal records.

**Trade-offs.**

- Plus: integrity is enforced by the database; merges and splits are single transactions; analytics (communities, prerequisite closure) are easy.
- Minus: two sources of truth, which breaks the "the markdown is the knowledge" premise and makes user edits and LLM edits awkward; more build work. Karpathy's pattern keeps the markdown as the artefact for exactly that reason. Choose this only if user-editable files turn out not to matter.

### Recommendation: Option A, with the index and the gate from C's discipline

Reasons.

- It is the only option where re-parenting is cheap, and our zoom feature re-parents routinely. B's cost is structural; A's is a smaller browsing inconvenience.
- It keeps files as the source of truth (readable by any AI model, editable by the student, versionable), which the brief asks for, while C's integrity guarantees are mostly reproduced by the app-owned write gate and the lint.
- Every rule in the brief maps to a mechanism: one concept per file (concept test and split triggers); no repeated content (concept-oriented factoring, registry for exercise types, provenance on containers, links not copies); containers separate and many-to-many (`members`); exercise types without nodes (registry plus role sentence); noise removal with organisation (single-parent spine for zoom, `requires` and `contrasts_with` for meaning, `related` hidden by default).

**Renderer recommendation.** Prototype with Cytoscape.js (compound nodes for containers and parent groups, fCoSE or dagre layouts, expand-collapse) rendering the DOI view, not the whole graph. Use React Flow instead if rich per-concept cards turn out to matter more than built-in grouping. Before committing, run a one-day spike: generate 2,000 synthetic concepts with a realistic parent tree, render a 200-node view, and measure pan and zoom frame rate and the time to expand a node. Sigma.js stays the fallback if a full-landscape view of thousands of nodes is wanted.

**Risks and open questions (these need a decision or a spike).**

- The 400-word cap and thresholds are untested numbers.
- Whether the LLM judge can reliably tell `child` from `related` is unmeasured; the sources report remaining over- and under-merging even for strong pipelines (KGGen).
- Whether students will accept a single-parent tree for concepts that feel like they belong in two places.
- On-demand sub-concept generation needs a rule for how deep to go; Novak's focus-question idea (each zoom-in is a question like "what are the parts of X?") is one candidate, not tested.

---

## Not found / not verified

- Ahrens' book was not read; only secondary summaries and a zettelkasten.de analysis (which says the article does not cover one-idea or duplicate rules).
- `zettelkasten.de/posts/atomicity/` returned 404; its quotes reach me only through Matuschak's atomic-notes page.
- Nick Milo: no primary source for when to make an MOC or how many notes it should hold; "mental squeeze point" came from forum summaries.
- Roam: no official documentation reached.
- Logseq: official namespace documentation not reached; used a third-party docs mirror and the database-version changelog via search summary.
- Dendron: the founder's comment (Ness Labs) and the maintenance-mode announcement are secondhand; the original announcement was not found.
- GraphRAG paper: only the abstract and the docs were read, not the full text.
- Graphusion: abstract only; the merging method was not read. InstructKG: abstract only.
- Gansner et al. (topological fisheye): PDF over the fetch size limit; only the search summary supports it. Wojton et al.: not read, cited via another paper's text.
- Threshold values (0.65 to 0.85) are from search summaries; no study of concept-level deduplication for education was found, and none tests how an LLM avoids vague multi-topic notes.
- IMS CASE `isChildOf`: not found; the full CASE best-practice vocabulary is behind a login.
- Library node-count limits: no verified benchmarks found for React Flow, Cytoscape.js or Sigma.js; only project claims (Sigma "hundreds of thousands", cosmos.gl "over a million").
- Expand-collapse and fCoSE details come from npm summaries, not a read of their documentation.
