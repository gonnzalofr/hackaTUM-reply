/**
 * Question-pressure policy of the socratic mode (`QuestionPressurePolicy`, see core/contracts.ts).
 * OWNER: Socratic mode owner (docs/agent-harness/socratic/README.md).
 *
 * Deliberately no directive here. The core passes this policy only the CURRENT session's last answers across all
 * nodes (`QuestionPressureInput.recentAnswers`), while the Socratic state is per node over every session of the
 * student. Directives computed from that slice would disagree with the tool and with `<socratic_node>` (wrong target
 * difficulty, `ready_to_advance` never firing). So the directive (ease off / steady / push harder / move on) is
 * written into `<socratic_node>` by context.ts, from the full node history, in the same place as the target.
 * To move it back here, the core-loop owner would add node-scoped answers to `QuestionPressureInput`.
 */
import type { QuestionPressurePolicy } from '../../core/contracts'

export const socraticPressure: QuestionPressurePolicy = () => null
