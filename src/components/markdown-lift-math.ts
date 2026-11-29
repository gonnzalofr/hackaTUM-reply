/**
 * Remark steps for tall formulas (a fraction, limit, sum, integral or environment in `$...$`).
 * In a sentence, such a formula is lifted onto a display line of its own, splitting the paragraph around it: the
 * formatting prompt asks the tutor for this, code makes it hold when the model slips. In a one-line slot (a table cell,
 * or an answer option through `<Markdown keepInlineMath>`) it stays on the line but is set in display style, so a
 * fraction (`\tfrac` included) is full size instead of script size. Short inline math is left as written; in a
 * sentence, a number fraction written with `\tfrac` stays inline.
 */
type MdNode = { type: string; value?: string; children?: MdNode[]; data?: unknown }

const TALL = /\\(?:d?frac|lim(?:sup|inf)?|sum|int|begin)(?![A-Za-z])/
// Only sentence punctuation (followed by a space or the end), never the point of a decimal such as `.5`.
const LEADING_PUNCTUATION = /^[.,;:!?]+(?=\s|$)/
// Block containers whose paragraphs are sentences; a table holds cells, never paragraphs, and only gets display style.
const CONTAINERS = new Set(['root', 'list', 'listItem', 'blockquote'])

const isTall = (n: MdNode) => n.type === 'inlineMath' && TALL.test(n.value ?? '')

/** The node remark-math itself builds for `$$...$$` (mdast-util-math), so rehype-katex renders it in display mode. */
function displayMath(value: string): MdNode {
  const code = { type: 'element', tagName: 'code', properties: { className: ['language-math', 'math-display'] }, children: [{ type: 'text', value }] }
  return { type: 'math', value, data: { hName: 'pre', hChildren: [code] } }
}

// In a one-line slot a number fraction written with `\tfrac` (script size by definition) is set full size too.
const TFRAC = /\\tfrac(?![A-Za-z])/g
const hasTfrac = (n: MdNode) => n.type === 'inlineMath' && /\\tfrac(?![A-Za-z])/.test(n.value ?? '')

/** Display style on the line: the formula's text lives both in `value` and in the hast child remark-math prepared. */
function setDisplayStyle(node: MdNode) {
  const value = `\\displaystyle ${(node.value ?? '').replace(TFRAC, '\\frac')}`
  node.value = value
  node.data = { ...(node.data as object), hChildren: [{ type: 'text', value }] }
}

function displayStyleAll(node: MdNode) {
  if (isTall(node) || hasTfrac(node)) setDisplayStyle(node)
  for (const c of node.children ?? []) displayStyleAll(c)
}

function splitParagraph(paragraph: MdNode): MdNode[] {
  const kids = [...(paragraph.children ?? [])]
  if (!kids.some(isTall)) return [paragraph]
  const out: MdNode[] = []
  let run: MdNode[] = []
  const flush = () => {
    if (run.some((k) => k.type !== 'text' || (k.value ?? '').trim() !== '')) out.push({ ...paragraph, children: run })
    run = []
  }
  for (let i = 0; i < kids.length; i++) {
    const kid = kids[i]!
    if (!isTall(kid)) {
      run.push(kid)
      continue
    }
    let value = kid.value ?? ''
    // The full stop or comma that ends the formula's sentence goes inside the display, as in print.
    const next = kids[i + 1]
    const punctuation = next?.type === 'text' ? LEADING_PUNCTUATION.exec(next.value ?? '')?.[0] : undefined
    if (next && punctuation) {
      value += punctuation
      kids[i + 1] = { ...next, value: (next.value ?? '').slice(punctuation.length).trimStart() }
    }
    flush()
    out.push(displayMath(value))
  }
  flush()
  return out
}

function walk(node: MdNode) {
  if (!node.children || !CONTAINERS.has(node.type)) return
  node.children = node.children.flatMap((c) => (c.type === 'paragraph' ? splitParagraph(c) : [c]))
  for (const c of node.children) {
    if (c.type === 'table') displayStyleAll(c)
    else walk(c)
  }
}

export function remarkLiftTallMath() {
  return (tree: MdNode) => walk(tree)
}

export function remarkDisplayStyleInline() {
  return (tree: MdNode) => displayStyleAll(tree)
}
