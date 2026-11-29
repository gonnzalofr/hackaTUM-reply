import { ProgressPie, StatusIcon } from '@/components/ui/status-icon'

/** Readiness of a lecture: the grey upcoming ring at 0, a green pie as concepts are consolidated (never yellow). */
export function ReadyPie({ done, total }: { done: number; total: number }) {
  return done > 0 && total > 0 ? <ProgressPie value={done / total} className="text-state-consolidated" /> : <StatusIcon state="upcoming" />
}
