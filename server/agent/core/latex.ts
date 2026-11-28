/**
 * Repair LaTeX the model wrote into a tool's JSON arguments, inside `$$…$$` and `$…$` math only:
 * - a command whose `\` and first letter were read as a JSON escape (`\frac` -> form feed + "rac", `\theta` -> tab +
 *   "heta", `\neq` -> newline + "eq", `\beta` -> backspace + "eta", `\rightarrow` -> CR + "ightarrow") gets its
 *   backslash back, but only when the letters after the control character complete a known command;
 * - a command written with a doubled backslash (`\\frac`) gets one backslash;
 * - `frac`, `dfrac`, `tfrac` and `sqrt` written without their backslash get it back when an argument follows
 *   (`{`, a digit or `[`): `dfrac1x` -> `\dfrac1x`.
 * Inline `$…$` counts as math only when it neither opens nor closes on a space and holds no blank line, so
 * prose with currency ("costs $5 … three times") is left alone. Applied to the copy a tool runs on and to the grading
 * path; the stored call stays as the model wrote it, because replayed reasoning is only valid against the exact history.
 */
const AFTER_CONTROL: Record<string, RegExp> = {
  '\f': /^(?:rac|orall)/,
  '\t': /^(?:frac|heta|imes|au|ext|an|o\b|riangle|ilde)/,
  '\n': /^(?:eq|abla|u\b|ot|e\b|eg|ewline)/,
  '\b': /^(?:eta|egin|inom|ar|oldsymbol|ig)/,
  '\r': /^(?:ightarrow|ho|angle|m\b|ight)/,
}
const CONTROL_TO_LETTER: Record<string, string> = { '\f': 'f', '\t': 't', '\n': 'n', '\b': 'b', '\r': 'r' }
const BARE_WITH_ARGUMENT = /(?<![\\A-Za-z])(dfrac|tfrac|frac|sqrt)(?=[{[0-9])/g

function repairMath(math: string): string {
  let out = ''
  for (let i = 0; i < math.length; i++) {
    const c = math[i]!
    const rule = AFTER_CONTROL[c]
    out += rule && rule.test(math.slice(i + 1)) ? `\\${CONTROL_TO_LETTER[c]}` : c
  }
  // An over-escaped command (`\\frac`, written with a doubled backslash) collapses to one backslash; a real line break
  // (`\\` before a space or a non-letter) stays.
  return out.replace(/\\\\(?=[A-Za-z])/g, '\\').replace(BARE_WITH_ARGUMENT, '\\$1')
}

// Inline math may open on a control character (a lost `\t`, `\n`…), never on a plain space, and never closes after one.
const MATH = /\$\$([\s\S]+?)\$\$|(?<!\\)\$(?! )([^$]*?[^ $])\$/g

export function repairLatex(text: string): string {
  return text.replace(MATH, (whole, display: string | undefined, inline: string | undefined) => {
    if (display !== undefined) return `$$${repairMath(display)}$$`
    if (inline === undefined || /\n\s*\n/.test(inline)) return whole
    return `$${repairMath(inline)}$`
  })
}

/** The same repair on every string inside a tool input, as a copy. */
export function repairLatexDeep(value: unknown): unknown {
  if (typeof value === 'string') return value.includes('$') ? repairLatex(value) : value
  if (Array.isArray(value)) return value.map(repairLatexDeep)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, repairLatexDeep(v)]))
  return value
}
