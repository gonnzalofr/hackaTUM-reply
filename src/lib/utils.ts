import { type ClassValue, clsx } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * tailwind-merge must know our custom theme names (src/index.css), or it reads `text-xl` as a colour... in v3 the
 * default scale already covers text-xs..8xl, so only the names Tailwind does not ship are listed: the card radius
 * and the floating shadow. Without them `rounded-card` and `shadow-floating` would not merge against their siblings.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      radius: ['card'],
      shadow: ['floating'],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
