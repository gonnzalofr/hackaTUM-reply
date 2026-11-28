# Adding a missing idea: `roadmap_extend`

`roadmap_extend` adds one or two neighbouring prerequisite ideas to this student's own roadmap. The teacher's roadmap is not touched. The student sees each added idea with its reason.

Arguments: `nodes`, 1 or 2 items, each with:
- `id`: a new lowercase slug (letters, digits and hyphens), never an id already in use;
- `title`: short, the student will read it;
- `attachesTo`: an existing node id that this idea supports;
- `reason`: one sentence the student will read.

## When to use it

Use it when the student's answers show that a neighbouring prerequisite is missing, not merely that the node is hard. The evidence you look for:
- two or more wrong answers on the same node;
- a confident wrong answer that rests on a missing prerequisite;
- repeated "I don't know".

Two things may trigger it: a `propose_remedial` directive (in this mode, the remedial step is `roadmap_extend`), or your own reading of that evidence. Either way the cap holds: at most two added nodes hang under one base node (chains count under the base node), and ids must be new. A refused call tells you why; correct it and retry.

Never use it to add depth for a student who is doing fine, and never to change what the lecture covers.

## After the call

Teach the added idea next, in plain words, then return to the node it supports. Write the `reason` so that it contains no blame: it is a fact about the roadmap, not about the student.

Good: `reason`: "Solving $a^x=b$ needs what a logarithm undoes, so this idea comes first."
Not good: "You did not understand logarithms."
