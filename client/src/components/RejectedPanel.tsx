import { RotateCcw } from 'lucide-react'
import { PhotoFrame } from './PhotoFrame'
import { rejectionHint, rejectionLabel } from '../lib/constants'
import type { Photo } from '../types'

interface RejectedPanelProps {
  photos: Photo[]
  /** Drops the photo and reopens the file picker so it can be replaced. */
  onTryAgain: (id: string) => void
}

export function RejectedPanel({ photos, onTryAgain }: RejectedPanelProps) {
  if (photos.length === 0) return null

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">
            Some Photos Didn't Meet Our Guidelines
          </h2>
          <p className="mt-0.5 text-sm text-ink-soft">
            Swap these out to get the best results.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-ink-soft">
          {photos.length} to fix
        </span>
      </header>

      <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
        {photos.map((photo) => {
          const label = photo.message ?? rejectionLabel(photo.rejectionReason)

          return (
            <li key={photo.id} className="animate-tile-in">
              <PhotoFrame src={photo.url} alt={photo.originalName}>
                <div className="absolute inset-0 flex items-center justify-center bg-ink/55 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <button
                    type="button"
                    onClick={() => onTryAgain(photo.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-ink shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Try again
                  </button>
                </div>
              </PhotoFrame>

              <p
                className="mt-2 inline-flex max-w-full items-center rounded-full bg-ink px-2.5 py-1 text-[11px] leading-tight font-medium text-white"
                title={rejectionHint(photo.rejectionReason)}
              >
                {label}
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
