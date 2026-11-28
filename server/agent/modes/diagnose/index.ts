import { fileURLToPath } from 'node:url'
import type { ModeModule } from '../../core/contracts'
import { roadmapContext } from '../../shared/roadmap/context'
import { deriveNodeStates } from '../../shared/roadmap/status'
import { diagnoseTools } from './tools'

/** The opening round of a student's lecture session (decision F1). Core-owned; never a switch target. */
export const diagnoseMode: ModeModule = {
  id: 'diagnose',
  promptDir: fileURLToPath(new URL('./prompts', import.meta.url)),
  sharedPrompts: ['00-stance', '05-session-blocks', '10-voice', '15-accuracy', '25-reading-answers', '30-question-craft', '35-turn-shape', '36-continuity', '40-formatting', '45-untrusted-material'],
  tools: diagnoseTools,
  derive: deriveNodeStates,
  context: roadmapContext,
}
