/**
 * Repair LaTeX the model wrote into a tool's JSON arguments, inside `$$…$$` and `$…$` math only:
 * - a command whose `\` and first letter were read as a JSON escape (`\frac` -> form feed + "rac", `\theta` -> tab +
 *   "heta", `\neq` -> newline + "eq", `\beta` -> backspace + "eta", `\rightarrow` -> CR + "ightarrow") gets its
 *   backslash back, but only when the letters after the control character complete a known command (and never for
 *   structural display-math newlines such as `$$\ne^x\n$$` or newlines right after `\\` / `\begin{...}`);
 * - an over-escaped TeX command written with a doubled backslash (`\\frac`, `\\lim`, `\\to`, `\\quad`…) collapses to
 *   one backslash, while genuine `\\` row breaks (including `a &= 1\\b &= 2` in `aligned`/`cases`/`array`/`matrix` and
 *   `\\\frac` where `\\` precedes `\frac`) stay intact;
 * - `frac`, `dfrac`, `tfrac` and `sqrt` written without their backslash get it back when an argument follows
 *   (`{`, a digit or `[`): `dfrac1x` -> `\dfrac1x`.
 * Inline `$…$` counts as math only when it neither opens nor closes on a space and holds no blank line, so
 * prose with currency ("costs $5 … three times") is left alone. Applied to the copy a tool runs on and to the grading
 * path; the stored call stays as the model wrote it, because replayed reasoning is only valid against the exact history.
 */
const AFTER_CONTROL: Record<string, RegExp> = {
  '\f': /^(?:rac|orall)/,
  '\t': /^(?:frac|heta|imes|au|ext|an|o\b|riangle|ilde|hinspace|hickspace|herefore)/,
  '\n': /^(?:eq|abla|u\b|ot|e\b|eg|ewline|obreakspace)/,
  '\b': /^(?:eta|egin|inom|ar|oldsymbol|ig)/,
  '\r': /^(?:ightarrow|ho|angle|m\b|ight)/,
}
const CONTROL_TO_LETTER: Record<string, string> = { '\f': 'f', '\t': 't', '\n': 'n', '\b': 'b', '\r': 'r' }
const BARE_WITH_ARGUMENT = /(?<![\\A-Za-z])(dfrac|tfrac|frac|sqrt)(?=[{[0-9])/g

/**
 * Known multi-letter TeX/KaTeX command names for collapsing over-escaped `\\cmd` -> `\cmd`.
 * Single letters (`a`, `b`, `x`, `y`…) and arbitrary words are intentionally excluded so row breaks such as
 * `a &= 1\\b &= 2` inside `aligned`, `cases`, `array`, or `matrix` are never corrupted into `\b`.
 */
const KNOWN_TEX_COMMANDS = new Set([
  // Environments, delimiters & layout
  'begin', 'end', 'left', 'right', 'middle', 'big', 'Big', 'bigg', 'Bigg',
  'bigl', 'bigr', 'Bigl', 'Bigr', 'biggl', 'biggr', 'Biggl', 'Biggr',
  'hline', 'cline', 'multicolumn', 'tag', 'notag', 'nonumber', 'newline',
  'displaystyle', 'textstyle', 'scriptstyle', 'scriptscriptstyle', 'limits', 'nolimits',
  'boxed', 'cancel', 'bcancel', 'xcancel', 'color', 'textcolor', 'colorbox', 'fbox',
  'phantom', 'hphantom', 'vphantom', 'smash', 'strut', 'mathstrut',
  'stackrel', 'overset', 'underset', 'overbrace', 'underbrace', 'xrightarrow', 'xleftarrow',
  // Fractions, roots & binomials
  'frac', 'dfrac', 'tfrac', 'cfrac', 'sqrt', 'binom', 'dbinom', 'tbinom', 'choose',
  // Spacing
  'quad', 'qquad', 'enspace', 'thinspace', 'medspace', 'thickspace', 'negthinspace', 'hspace', 'kern', 'mkern', 'mskip',
  // Text & math fonts
  'text', 'textrm', 'textbf', 'textit', 'textsf', 'texttt',
  'mathrm', 'mathbf', 'mathit', 'mathsf', 'mathtt', 'mathbb', 'mathcal', 'mathfrak', 'mathscr',
  'boldsymbol', 'bm', 'operatorname', 'rm', 'bf', 'sf', 'tt', 'cal', 'frak', 'Bbb',
  // Calculus & large operators
  'lim', 'limsup', 'liminf', 'sum', 'prod', 'coprod', 'int', 'iint', 'iiint', 'oint',
  'partial', 'nabla', 'infty', 'prime', 'ell', 'hbar',
  // Standard functions & operators
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh', 'coth', 'ln', 'log', 'exp',
  'det', 'dim', 'deg', 'gcd', 'hom', 'ker', 'arg', 'max', 'min', 'sup', 'inf',
  'Pr', 'Re', 'Im', 'mod', 'bmod', 'pmod', 'pod',
  // Relations & arrows
  'to', 'gets', 'mapsto', 'longmapsto',
  'rightarrow', 'leftarrow', 'leftrightarrow', 'Rightarrow', 'Leftarrow', 'Leftrightarrow',
  'longrightarrow', 'longleftarrow', 'longleftrightarrow', 'Longrightarrow', 'Longleftarrow', 'Longleftrightarrow',
  'uparrow', 'downarrow', 'updownarrow', 'Uparrow', 'Downarrow', 'nearrow', 'searrow', 'swarrow', 'nwarrow',
  'implies', 'impliedby', 'iff',
  'le', 'leq', 'leqslant', 'ge', 'geq', 'geqslant', 'neq', 'ne',
  'approx', 'equiv', 'sim', 'simeq', 'cong', 'propto', 'll', 'gg', 'prec', 'succ', 'preceq', 'succeq',
  'subset', 'subseteq', 'supset', 'supseteq', 'subsetneq', 'supsetneq',
  'in', 'notin', 'ni', 'perp', 'parallel', 'mid', 'nmid', 'vdash', 'models', 'not',
  // Binary, set & logic operators
  'pm', 'mp', 'times', 'div', 'cdot', 'cdots', 'ldots', 'dots', 'vdots', 'ddots',
  'circ', 'bullet', 'star', 'ast', 'oplus', 'ominus', 'otimes', 'oslash', 'odot',
  'cap', 'cup', 'sqcup', 'sqcap', 'setminus', 'smallsetminus',
  'wedge', 'vee', 'land', 'lor', 'neg', 'lnot', 'forall', 'exists', 'nexists',
  'emptyset', 'varnothing', 'therefore', 'because',
  // Delimiters & geometry symbols
  'langle', 'rangle', 'lfloor', 'rfloor', 'lceil', 'rceil',
  'lvert', 'rvert', 'lVert', 'rVert', 'vert', 'Vert', 'backslash',
  'angle', 'measuredangle', 'triangle', 'square', 'blacksquare', 'diamond', 'aleph', 'wp',
  // Accents
  'hat', 'widehat', 'bar', 'overline', 'underline', 'vec', 'tilde', 'widetilde',
  'dot', 'ddot', 'check', 'acute', 'grave', 'breve', 'mathring',
  // Greek letters
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta',
  'theta', 'vartheta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'varpi',
  'rho', 'varrho', 'sigma', 'varsigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega',
  'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega',
])

const STRUCTURAL_NEWLINE_BEFORE = /(?:\\\\\*?(?:\[[^\]]*\])?|\\begin\{[^}]+\}(?:\[[^\]]*\]|\{[^}]*\})*)[ \t]*$/

function repairMath(math: string, isDisplay: boolean): string {
  let out = ''
  const isMultilineDisplay = isDisplay && math.includes('\n', 1)
  for (let i = 0; i < math.length; i++) {
    const c = math[i]!
    const rule = AFTER_CONTROL[c]
    const isStructuralNewline =
      c === '\n' && isDisplay && ((i === 0 && isMultilineDisplay) || STRUCTURAL_NEWLINE_BEFORE.test(out))
    out += !isStructuralNewline && rule && rule.test(math.slice(i + 1)) ? `\\${CONTROL_TO_LETTER[c]}` : c
  }
  // Collapse an over-escaped TeX command (`\\frac`, `\\lim`, `\\to`…) to one backslash.
  // Negative lookbehind `(?<!\\)` preserves `\\\cmd` (`\\` row break + `\cmd`), and the command whitelist preserves
  // row breaks before variables or words (`a &= 1\\b &= 2`, `x^2 & x \ge 0\\x & x < 0`).
  // An over-escaped punctuation spacing command (`\\,` `\\;` `\\:` `\\!`) collapses too, except inside a multi-row
  // environment, where `\\` before punctuation is a row break.
  const collapsed = out.replace(/(?<!\\)\\\\([A-Za-z]+)/g, (whole, cmd: string) => (KNOWN_TEX_COMMANDS.has(cmd) ? `\\${cmd}` : whole))
  return (/\\begin\{/.test(collapsed) ? collapsed : collapsed.replace(/(?<!\\)\\\\(?=[,;:!])/g, '\\')).replace(BARE_WITH_ARGUMENT, '\\$1')
}

// Inline math may open on a control character (a lost `\t`, `\n`…), never on a plain space, and never closes after one.
const MATH = /\$\$([\s\S]+?)\$\$|(?<!\\)\$(?! )([^$]*?[^ $])\$/g

export function repairLatex(text: string): string {
  return text.replace(MATH, (whole, display: string | undefined, inline: string | undefined) => {
    if (display !== undefined) return `$$${repairMath(display, true)}$$`
    if (inline === undefined || /\n\s*\n/.test(inline)) return whole
    return `$${repairMath(inline, false)}$`
  })
}

/** The same repair on every string inside a tool input, as a copy. */
export function repairLatexDeep(value: unknown): unknown {
  if (typeof value === 'string') return value.includes('$') ? repairLatex(value) : value
  if (Array.isArray(value)) return value.map(repairLatexDeep)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, repairLatexDeep(v)]))
  return value
}
