/**
 * The attach side of the chat composer: the paperclip button, the thumbnail chip (with its remove ×, and the pending
 * "Reading your photo…" state), the inline error, and paste / drag-and-drop handlers. The photo itself is the hook's
 * state (useSession); sending is in useSession.sendPhoto.
 */
import { useRef, useState } from 'react'
import { ImageIcon, Paperclip, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Hint } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { PHOTO_ACCEPT } from './photo'

export interface PhotoProps {
  /** The attached file and its thumbnail URL (made when it was attached, revoked when it goes). */
  photo: { file: File; previewUrl: string } | null
  onPhoto: (file: File | null) => void
  reading: boolean
  photoError: string | null
}

export function AttachButton({ onPhoto, disabled }: { onPhoto: (file: File) => void; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={PHOTO_ACCEPT}
        hidden
        data-testid="photo-input"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onPhoto(f)
          e.target.value = '' // the same file can be picked again after a remove
        }}
      />
      <Hint label="Attach a photo of your working">
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Attach a photo" disabled={disabled} onClick={() => input.current?.click()}>
          <Paperclip />
        </Button>
      </Hint>
    </>
  )
}

/** A small thumbnail chip with a remove ×; the thumbnail falls back to an icon for a format the browser cannot show (HEIC). */
export function PhotoChip({ file, previewUrl, reading, onRemove }: { file: File; previewUrl: string; reading: boolean; onRemove: () => void }) {
  const [broken, setBroken] = useState(false)
  return (
    <div className="flex items-center gap-2 px-1.5 pt-1.5">
      <span className="inline-flex h-9 items-center gap-2 rounded-lg bg-surface-3 py-1 pl-1 pr-1.5 text-xs text-text-secondary surface-ring" data-testid="photo-chip">
        <span className="relative flex size-7 items-center justify-center overflow-hidden rounded-md bg-card text-muted-foreground">
          {broken ? <ImageIcon className="size-4" /> : <img src={previewUrl} alt="" className={cn('size-full object-cover', reading && 'opacity-50')} onError={() => setBroken(true)} />}
          {reading && <Spinner className="absolute size-3.5 text-foreground" />}
        </span>
        <span className="max-w-[16rem] truncate" aria-live="polite">{reading ? 'Reading your photo…' : file.name || 'Photo'}</span>
        <Button type="button" size="icon-sm" variant="ghost" className="size-7" aria-label="Remove the photo" disabled={reading} onClick={onRemove}>
          <X />
        </Button>
      </span>
    </div>
  )
}

export function PhotoError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="px-2.5 pb-1 text-xs text-destructive-foreground">
      {message}
    </p>
  ) : null
}
