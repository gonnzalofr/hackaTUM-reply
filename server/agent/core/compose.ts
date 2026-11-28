import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { TextBlockParam } from '@anthropic-ai/sdk/resources/messages'
import type { ModeModule } from './contracts'

/** A mode's own prompt fragment: numeric prefix, a name, `.md` (so a README next to them is never composed). */
export const FRAGMENT_RE = /^\d+-[\w.-]+\.md$/
export const SHARED_PROMPTS_DIR = fileURLToPath(new URL('../shared/prompts', import.meta.url))

const SEPARATOR = '\n\n---\n\n'
const composed = new Map<string, TextBlockParam[]>()

function readOwnFragments(dir: string): string[] {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error(`prompt directory not found: ${dir}`)
  return fs
    .readdirSync(dir)
    .filter((name) => FRAGMENT_RE.test(name))
    .sort()
    .map((name) => fs.readFileSync(path.join(dir, name), 'utf8').trim())
}

function readSharedFragment(name: string): string {
  const file = path.join(SHARED_PROMPTS_DIR, `${name}.md`)
  if (!fs.existsSync(file)) throw new Error(`shared prompt fragment not found: ${name}`)
  return fs.readFileSync(file, 'utf8').trim()
}

/** The mode's system prompt: its own fragments in numeric order, then its shared fragments in declared order. */
export function composeSystem(mode: ModeModule): TextBlockParam[] {
  const key = JSON.stringify([mode.promptDir, mode.sharedPrompts])
  const hit = composed.get(key)
  if (hit) return hit
  const parts = [...readOwnFragments(mode.promptDir), ...mode.sharedPrompts.map(readSharedFragment)]
  const blocks: TextBlockParam[] = [{ type: 'text', text: parts.join(SEPARATOR) }]
  composed.set(key, blocks)
  return blocks
}
