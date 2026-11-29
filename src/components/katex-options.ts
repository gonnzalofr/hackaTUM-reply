import rehypeKatex from 'rehype-katex'
import type { Options } from 'react-markdown'

/**
 * KaTeX settings shared by every place model or seed text renders math.
 * A limit keeps its subscript underneath even inline (`\lim_{h\to0}` stacks `h\to0` under "lim"), the way it reads in a
 * textbook; TeX's inline default sets it beside the operator. An explicit `\nolimits` still wins.
 */
const macros = {
  '\\lim': '\\mathop{\\mathrm{lim}}\\limits',
  '\\limsup': '\\mathop{\\mathrm{lim\\,sup}}\\limits',
  '\\liminf': '\\mathop{\\mathrm{lim\\,inf}}\\limits',
}

/**
 * The rehype plugin with those settings. KaTeX writes `\gdef` definitions into the macros object it is given, so each
 * render gets a fresh copy: one message cannot redefine a command for the next.
 */
export const freshMacros = (): Record<string, string> => ({ ...macros })

type Transform = ReturnType<typeof rehypeKatex>
const freshKatex = (): Transform => (tree, file) => rehypeKatex({ macros: freshMacros() })(tree, file)
export const rehypeKatexPlugins: NonNullable<Options['rehypePlugins']> = [freshKatex]
