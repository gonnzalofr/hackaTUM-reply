# Where this skill comes from

Copied from https://github.com/cosscom/ui (formerly `cosscom/coss`) at commit
`106c20b698cad8f7a3f549fd55747a641c8cfd40` (2026-11-26):

- `references/` is `apps/ui/skills/coss/references/`.
- `references/particles.md` is `apps/ui/skills/coss-particles/SKILL.md`, whole, frontmatter included.
  It is a reference file here instead of a second skill, so that only one description loads.
- The body of `SKILL.md` under "The upstream skill" is `apps/ui/skills/coss/SKILL.md` without its
  frontmatter.

Edits to the upstream text:

- Every `shadcn@latest` (73 occurrences across `SKILL.md` and `references/`) became
  `shadcn@4.23.0`. The bare `shadcn add @coss/<component>` in `references/cli.md` became
  `pnpm dlx shadcn@4.23.0 add @coss/<component>`. Constraint 3 in `SKILL.md` says why.
- In `SKILL.md`, the upstream title `# coss ui` became the heading `## The upstream skill`, and the
  upstream's `##` headings moved one level down under it.
- `SKILL.md`'s frontmatter (`description`, `metadata`) describes this copy. The "Vitruvian
  constraints" block above the upstream text is ours.

To update: clone `cosscom/ui` at a new commit, copy the same three sources again, reapply the edits
above, and change the commit in this file and in `SKILL.md`.

## Licence

The repository's `LICENSE` at that commit is MIT, and the skill's own frontmatter says
`license: MIT`. The MIT licence requires this notice in every copy:

```
MIT License

Copyright (c) 2025 coss.com and Origin UI

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
