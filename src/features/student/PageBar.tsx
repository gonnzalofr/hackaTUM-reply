import { cn } from '@/lib/utils'
import { useShell } from './shell-context'

/** The thin bar every student page draws at the top of the panel; it leaves room for the open-sidebar button. */
export function PageBar({ title }: { title: string }) {
  const { collapsed } = useShell()
  return (
    <header className={cn('flex h-11 shrink-0 items-center border-b border-border pr-3 text-sm font-medium text-muted-foreground transition-[padding] duration-250 ease-out', collapsed ? 'pl-12' : 'pl-4')}>
      <span className="truncate">{title}</span>
    </header>
  )
}
