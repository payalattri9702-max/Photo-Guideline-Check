import { Check } from 'lucide-react'
import type { RefObject } from 'react'
import { Dropzone } from './Dropzone'
import { TARGET_PHOTO_COUNT } from '../lib/constants'

interface UploadPanelProps {
  onFiles: (files: File[]) => void
  isUploading: boolean
  pendingCount: number
  acceptedCount: number
  inputRef: RefObject<HTMLInputElement | null>
}

const GUIDELINES = [
  'One clearly visible face, looking at the camera',
  'Sharp focus with no motion blur',
  'At least 512 x 512 pixels',
  'A mix of poses, outfits and backgrounds',
]

export function UploadPanel({
  onFiles,
  isUploading,
  pendingCount,
  acceptedCount,
  inputRef,
}: UploadPanelProps) {
  const remaining = Math.max(0, TARGET_PHOTO_COUNT - acceptedCount)

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
      <h1 className="text-lg font-semibold text-ink">Add your photos</h1>
      <p className="mt-1 text-sm text-ink-soft">
        {remaining > 0
          ? `Upload ${remaining} more photo${remaining === 1 ? '' : 's'} of yourself. We check each one before it's added.`
          : "You've hit the target. Add more if you'd like a wider variety."}
      </p>

      <div className="mt-5">
        <Dropzone onFiles={onFiles} inputRef={inputRef} disabled={isUploading} />
      </div>

      {isUploading && (
        <div
          className="mt-4 rounded-xl border border-line bg-slate-50 p-4"
          role="status"
          aria-live="polite"
        >
          <p className="text-sm font-medium text-ink">
            Hang tight — we're checking your photos
          </p>
          <p className="mt-0.5 text-xs text-ink-soft">
            {pendingCount} photo{pendingCount === 1 ? '' : 's'} in the queue.
            Face detection takes a moment.
          </p>

          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200">
            <div className="animate-indeterminate h-full w-1/3 rounded-full bg-brand" />
          </div>
        </div>
      )}

      <div className="mt-6 border-t border-line pt-5">
        <h2 className="text-xs font-semibold tracking-wide text-ink-soft uppercase">
          What makes a good photo
        </h2>
        <ul className="mt-3 space-y-2.5">
          {GUIDELINES.map((guideline) => (
            <li key={guideline} className="flex items-start gap-2.5 text-sm text-ink">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
              {guideline}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
