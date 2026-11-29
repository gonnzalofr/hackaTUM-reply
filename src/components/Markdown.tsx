/**
 * Tutor text: Markdown + KaTeX math, and ```mermaid fences drawn as diagrams by Pele.
 * Raw HTML is not rendered (react-markdown default), so model output cannot inject markup. Model text never loads or
 * links to anything outside the page: an image shows as its alt text and a link as its text. Pele runs with images,
 * links and untrusted TeX disabled (src/components/diagram/render.ts).
 */
import { useMemo } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import { Diagram } from './diagram/Diagram'
import { rehypeKatexPlugins } from './katex-options'
import { remarkDisplayStyleInline, remarkLiftTallMath } from './markdown-lift-math'
import { fenceIsOpen } from './markdown-fence'
import { cn } from '@/lib/utils'

type HastNode = { type: string; value?: string; tagName?: string; properties?: { className?: unknown }; children?: HastNode[] }

function mermaidSource(node?: HastNode): string | null {
  const code = node?.children?.[0]
  if (code?.tagName !== 'code') return null
  const cls = code.properties?.className
  if (!Array.isArray(cls) || !cls.includes('language-mermaid')) return null
  return (code.children ?? []).map((c) => c.value ?? '').join('')
}

/** `keepInlineMath`: for one-line slots (answer options, inline labels), where a tall formula must stay on the line. */
export function Markdown({ children, className, keepInlineMath = false }: { children: string; className?: string; keepInlineMath?: boolean }) {
  // A fence that runs to the end of the text without closing is still streaming: show a placeholder, not an error.
  const components = useMemo<Components>(
    () => ({
      img: ({ alt }) => <span className="text-muted-foreground">[image: {alt}]</span>,
      a: ({ children: kids }) => <>{kids}</>,
      pre({ node, children: kids }) {
        const chart = mermaidSource(node as HastNode | undefined)
        if (chart === null) return <pre>{kids}</pre>
        const pos = (node as { position?: { start: { offset?: number }; end: { offset?: number } } } | undefined)?.position
        const raw = pos ? children.slice(pos.start.offset ?? 0, pos.end.offset ?? children.length) : ''
        return <Diagram chart={chart} pending={fenceIsOpen(raw)} className="my-3" />
      },
    }),
    [children],
  )
  return (
    <div
      className={cn(
        'vit-md space-y-2 leading-relaxed [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-accent [&_pre]:p-2 [&_pre]:font-mono [&_pre]:text-xs [&_ul]:list-disc [&_ul]:pl-5 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:text-sm [&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-1.5 [&_th]:border [&_th]:border-border [&_th]:px-3 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-medium',
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath, keepInlineMath ? remarkDisplayStyleInline : remarkLiftTallMath]} rehypePlugins={rehypeKatexPlugins} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  )
}
