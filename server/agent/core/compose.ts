/**
 * System prompt composition. Derived from LearnHarness `src/agent/prompt-segments.ts` (`listSourceSegments`) and
 * `composeInstructions` (`teacher-agent.ts`): only numeric-prefix `NN-name.md` files load (`^\d+-[\w.-]+\.md$`, so a
 * README in the folder never leaks into the prompt), sorted by filename; the mode's own fragments lead and the shared
 * fragments its `sharedPrompts` allowlist names trail as an appendix; joined with `\n\n---\n\n`. Dropped: the user
 * override files (LearnHarness settings); one composed string is cached per mode at first use.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { TextBlockParam } from '@anthropic-ai/sdk/resources/messages'
import type { ModeModule } from './contracts'

export const FRAGMENT_RE = /^\d+-[\w.-]+\.md$/
export const SHARED_PROMPTS_DIR = fileURLToPath(new URL('../shared/prompts', import.meta.url))
const SEPARATOR = '\n\n---\n\n'

const cache = new Map<string, string>()

function listFragments(dir: string): string[] {
  return fs
    .readdirSync(dir)
    .filter((f) => FRAGMENT_RE.test(f))
    .sort()
    .map((f) => path.join(dir, f))
}

function composeText(mode: ModeModule): string {
  if (!fs.existsSync(mode.promptDir)) throw new Error(`mode "${mode.id}": prompt directory not found: ${mode.promptDir}`)
  const own = listFragments(mode.promptDir)
  if (own.length === 0) throw new Error(`mode "${mode.id}": no NN-name.md prompt fragments in ${mode.promptDir}`)
  const shared = mode.sharedPrompts
    .map((name) => path.join(SHARED_PROMPTS_DIR, `${name}.md`))
    .sort((a, b) => path.basename(a).localeCompare(path.basename(b)))
  for (const file of shared) {
    if (!FRAGMENT_RE.test(path.basename(file)) || !fs.existsSync(file)) {
      throw new Error(`mode "${mode.id}": shared prompt fragment not found: ${path.basename(file)} (in ${SHARED_PROMPTS_DIR})`)
    }
  }
  return [...own, ...shared]
    .map((f) => fs.readFileSync(f, 'utf-8').trim())
    .filter(Boolean)
    .join(SEPARATOR)
}

/** The mode's composed system prompt as one text block (the client puts the cache breakpoint on it). */
export function composeSystem(mode: ModeModule): TextBlockParam[] {
  const key = `${mode.id}|${mode.promptDir}|${mode.sharedPrompts.join(',')}`
  let text = cache.get(key)
  if (text === undefined) {
    text = composeText(mode)
    cache.set(key, text)
  }
  return [{ type: 'text', text }]
}
