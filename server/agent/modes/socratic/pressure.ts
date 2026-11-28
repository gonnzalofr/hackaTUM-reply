// Question-pressure policy (`QuestionPressurePolicy`, see core/contracts.ts): a stub until the Socratic owner designs it.
// Returning null means "no directive this turn". Wire-up is already done in ./index.ts (`evaluatePressure`).
import type { QuestionPressurePolicy } from '../../core/contracts'

export const socraticPressure: QuestionPressurePolicy = () => null
