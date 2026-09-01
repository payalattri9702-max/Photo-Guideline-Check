import { Loader2, X } from 'lucide-react'
import { PhotoFrame } from './PhotoFrame'
import { TARGET_PHOTO_COUNT } from '../lib/constants'
import type { PendingPhoto, Photo } from '../types'

interface AcceptedPanelProps {
  photos: Photo[]
  pending: PendingPhoto[]
  onRemove: (id: string) => void
}

export function AcceptedPanel({ photos, pending, onRemove }: AcceptedPanelProps) {
  const progress = Math.min(100, (photos.length / TARGET_PHOTO_COUNT) * 100)
  const isEmpty = photos.length === 0 && pending.length === 0

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Accepted Photos</h2>
          <p className="mt-0.5 text-sm text-ink-soft">
            These meet every guideline and are ready to train on.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">
          {photos.length} of {TARGET_PHOTO_COUNT}
        </span>
      </header>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-brand transition-[width] duration-500 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      {isEmpty ? (
        <div className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="aspect-square rounded-xl border border-dashed border-line bg-slate-50"
            />
          ))}
          <p className="col-span-full mt-1 text-sm text-ink-soft">
            Approved photos will appear here as soon as you upload.
          </p>
        </div>
      ) : (
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {pending.map((item) => (
            <li key={item.localId} className="animate-tile-in">
              <PhotoFrame src={item.previewUrl} alt={item.name}>
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/70 backdrop-blur-[2px]">
                  <Loader2 className="h-5 w-5 animate-spin text-brand" />
                  <span className="text-[11px] font-medium text-ink-soft">
                    Checking…
                  </span>
                </div>
              </PhotoFrame>
            </li>
          ))}

          {photos.map((photo) => (
            <li key={photo.id} className="animate-tile-in">
              <PhotoFrame src={photo.url} alt={photo.originalName}>
                <button
                  type="button"
                  onClick={() => onRemove(photo.id)}
                  aria-label={`Remove ${photo.originalName}`}
                  className="absolute top-2 right-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-ink/70 text-white opacity-100 transition hover:bg-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </PhotoFrame>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
