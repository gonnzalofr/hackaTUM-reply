/** The modifier key as the student's keyboard names it, and the one floating-surface class the dock uses. */
export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
export const DOCK_SURFACE = 'rounded-xl bg-surface-2 surface-ring shadow-floating'
