import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { renderDiagram } from './render'

/**
 * A Mermaid-syntax diagram as an academic figure: no card, Computer Modern text (`--pele-font`), ink lines.
 * Drawn once with an estimate, then again with the real font measured after mount and once KaTeX's font has loaded,
 * so boxes fit their text.
 */
export function Diagram({ chart, pending = false, className }: { chart: string; pending?: boolean; className?: string }) {
  const ref = useRef<HTMLElement>(null)
  const [font, setFont] = useState<string>()
  const [mathReady, setMathReady] = useState(false)
  const idPrefix = `dg${useId().replace(/\W/g, '')}`

  useLayoutEffect(() => {
    if (ref.current) setFont(getComputedStyle(ref.current).fontFamily)
  }, [])
  useLayoutEffect(() => {
    let live = true
    void document.fonts.load('15px KaTeX_Main').then(
      () => live && setMathReady(true),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [])

  // mathReady is not read inside, it only forces a fresh measurement once the font is there
  // While the fence is still streaming nothing is drawn: no partial diagrams, no layout jumps.
  const result = useMemo(
    () => (pending ? null : renderDiagram(chart, { font, idPrefix })),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [chart, font, idPrefix, mathReady, pending],
  )

  return (
    <figure data-diagram ref={ref} className={cn('m-0', className)} style={{ fontFamily: 'var(--pele-font)' }}>
      {result === null ? (
        <p className="text-shimmer text-xs">Drawing the diagram…</p>
      ) : result.svg !== null ? (
        <div dangerouslySetInnerHTML={{ __html: result.svg }} />
      ) : (
        <>
          <figcaption className="text-xs text-destructive-foreground">Diagram could not be drawn: {result.error}</figcaption>
          <pre className="mt-1 overflow-x-auto text-xs">{chart}</pre>
        </>
      )}
    </figure>
  )
}
