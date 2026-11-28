import { fileURLToPath } from 'node:url'
import type { ModeModule } from '../../core/contracts'
import { deriveNodeStates } from '../../shared/roadmap/status'
import { socraticContext } from './context'
import { socraticPressure } from './pressure'
import { socraticTools } from './tools'

export const socraticMode: ModeModule = {
  id: 'socratic',
  promptDir: fileURLToPath(new URL('./prompts', import.meta.url)),
  sharedPrompts: ['00-stance', '05-session-blocks', '10-voice', '15-accuracy', '20-teaching-method', '25-reading-answers', '30-question-craft', '35-turn-shape', '36-continuity', '40-formatting', '45-untrusted-material'],
  tools: socraticTools,
  derive: deriveNodeStates,
  context: socraticContext,
  evaluatePressure: socraticPressure,
}
