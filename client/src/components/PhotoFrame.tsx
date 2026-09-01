import { ImageOff } from 'lucide-react'
import clsx from 'clsx'
import type { ReactNode } from 'react'

interface PhotoFrameProps {
  /** Empty when the file could not be decoded, so no preview exists. */
  src: string
  alt: string
  className?: string
  children?: ReactNode
}

/**
 * Square preview tile. Falls back to a placeholder when there is no image to
 * show, which happens for files we couldn't decode.
 */
export function PhotoFrame({ src, alt, className, children }: PhotoFrameProps) {
  return (
    <div
      className={clsx(
        'group relative aspect-square overflow-hidden rounded-xl border border-line bg-slate-100',
        className,
      )}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center">
          <ImageOff className="h-6 w-6 text-slate-400" />
          <span className="line-clamp-2 text-[11px] font-medium text-ink-soft">
            {alt}
          </span>
        </div>
      )}
      {children}
    </div>
  )
}
