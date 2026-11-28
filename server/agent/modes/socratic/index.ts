import { fileURLToPath } from 'node:url'
import type { ModeModule } from '../../core/contracts'
import { roadmapContext } from '../../shared/roadmap/context'
import { deriveNodeStates } from '../../shared/roadmap/status'
import { socraticPressure } from './pressure'
import { socraticTools } from './tools'

export const socraticMode: ModeModule = {
  id: 'socratic',
  promptDir: fileURLToPath(new URL('./prompts', import.meta.url)),
  sharedPrompts: ['00-base', '10-voice', '15-accuracy', '16-mental-model', '20-question-tools', '25-confidence', '40-formatting', '45-untrusted-material'],
  tools: socraticTools,
  derive: deriveNodeStates,
  context: roadmapContext,
  evaluatePressure: socraticPressure,
}
