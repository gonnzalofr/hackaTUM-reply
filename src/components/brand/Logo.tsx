/**
 * Brand marks, loaded straight from Jaime's files in branding/ (A1): when he improves a file there, the app picks it up.
 * The wordmark is HTML text in Inter next to the symbol, as branding/README.md recommends (exact font match).
 */
import symbolDark from '../../../branding/logo/symbol-dark.svg?url'
import symbolLight from '../../../branding/logo/symbol-light.svg?url'
import logoSloganAnimatedDark from '../../../branding/logo/logo-slogan-animated-dark.svg?raw'
import logoSloganAnimatedLight from '../../../branding/logo/logo-slogan-animated-light.svg?raw'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

// symbol-*.svg pads the art with 8 units of clear space (viewBox 108 wide around 92 of art); the image is drawn larger
// by that ratio and pulled back with negative margins, so the spiral keeps its size and its layout box stays `size`.
const SYMBOL_PAD = 108 / 92

export function Symbol({ size = 16, className }: { size?: number; className?: string }) {
  const { theme } = useTheme()
  const drawn = size * SYMBOL_PAD
  return (
    <img
      src={theme === 'dark' ? symbolDark : symbolLight}
      alt=""
      width={drawn}
      height={drawn}
      style={{ margin: (size - drawn) / 2 }}
      className={cn('shrink-0', className)}
    />
  )
}

/** Symbol + "Vitruvian" in Inter Semibold with tight tracking (the wordmark spec). */
export function Wordmark({ size = 'sm', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <Symbol size={size === 'sm' ? 16 : size === 'md' ? 24 : 28} />
      <span
        className={cn(
          'font-semibold tracking-[-0.035em] text-foreground',
          size === 'sm' ? 'text-sm' : size === 'md' ? 'text-[17px]' : 'text-2xl',
        )}
      >
        Vitruvian
      </span>
    </span>
  )
}

/** The animated logo with the slogan, inlined so it loads Inter and replays on mount (hero). */
export function AnimatedLogo({ className }: { className?: string }) {
  const { theme } = useTheme()
  return (
    <div
      className={cn('[&_svg]:h-auto [&_svg]:w-full [&_text]:font-sans', className)}
      role="img"
      aria-label="Vitruvian. Prepare to learn."
      dangerouslySetInnerHTML={{ __html: theme === 'dark' ? logoSloganAnimatedDark : logoSloganAnimatedLight }}
    />
  )
}
