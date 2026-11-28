/**
 * FROZEN registry (Step 0): the four modes, pre-wired so no executor edits another's file.
 * A mode owner fills its own folder; this file never changes.
 */
import type { ModeId } from '../../../shared/core'
import type { ModeModule } from '../core/contracts'
import { diagnoseMode } from './diagnose'
import { practiceMode } from './practice'
import { socraticMode } from './socratic'
import { teacherRoadmapMode } from './teacher-roadmap'
import { visualMode } from './visual'

export const MODES: Record<ModeId, ModeModule> = {
  visual: visualMode,
  socratic: socraticMode,
  practice: practiceMode,
  'teacher-roadmap': teacherRoadmapMode,
  diagnose: diagnoseMode,
}
