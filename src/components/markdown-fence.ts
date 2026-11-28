/**
 * True while a fenced block's source has no closing fence yet: the model is still streaming it. Used so a diagram
 * being written shows a quiet placeholder instead of a parse error that flickers on every token.
 * A closing fence inside a blockquote carries `>` prefixes.
 */
export function fenceIsOpen(raw: string): boolean {
  return !/\n[ \t]*(?:>[ \t]*)*(`{3,}|~{3,})[ \t]*$/.test(raw)
}
