import type { ToolDef } from './contracts'

/** Checks the loop applies to each tool call before running it. */

export function isAllowedTool(allowed: readonly ToolDef[], name: string): boolean {
  return allowed.some((tool) => tool.name === name)
}

export function notAllowedMessage(name: string, allowed: readonly ToolDef[], mode: string): string {
  const names = allowed.map((tool) => tool.name).join(', ') || 'none'
  return `The tool "${name}" is not available in ${mode} mode. You can call: ${names}.`
}

export const SECOND_TERMINAL_MESSAGE =
  'A question or problem has already been posed in this message, and it ends your turn. Nothing after it runs. Wait for the student to answer before asking anything else or calling more tools.'
