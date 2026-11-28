import type { ShowVisualUi } from '@shared/modes/visual'

/**
 * The card opens the interactive lab (not the clip) when the model gave starting `params`, whether `sceneId` named the
 * lab or the clip asset: every asset resolves to its lab, and params only mean something there.
 */
export function opensLab(ui: Pick<ShowVisualUi, 'kind' | 'params'>): boolean {
  return ui.kind === 'lab' || (ui.params !== undefined && Object.keys(ui.params).length > 0)
}

/** `/debug/visual/:id` accepts the chapter as `?focusStep=` (the tool's own field name) or `?step=` (the documented one). */
export function focusStepOf(q: URLSearchParams): string | undefined {
  return q.get('focusStep') ?? q.get('step') ?? undefined
}
