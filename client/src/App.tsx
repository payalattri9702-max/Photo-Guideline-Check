import { useCallback, useRef } from 'react'
import { Sparkles } from 'lucide-react'
import { AcceptedPanel } from './components/AcceptedPanel'
import { ErrorBanner } from './components/ErrorBanner'
import { RejectedPanel } from './components/RejectedPanel'
import { UploadPanel } from './components/UploadPanel'
import { usePhotoLibrary } from './hooks/usePhotoLibrary'

export default function App() {
  const {
    accepted,
    rejected,
    pending,
    isLoading,
    isUploading,
    error,
    addFiles,
    removePhoto,
    dismissError,
  } = usePhotoLibrary()

  // Shared with the dropzone so a rejected card can reopen the same picker.
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFiles = useCallback(
    (files: File[]) => {
      void addFiles(files)
    },
    [addFiles],
  )

  const handleTryAgain = useCallback(
    (id: string) => {
      void removePhoto(id).then(() => fileInputRef.current?.click())
    },
    [removePhoto],
  )

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-10 border-b border-line bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center gap-2.5 px-5 py-3.5 sm:px-8">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-white">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="font-semibold tracking-tight text-ink">Aragon</span>
          <span className="ml-auto text-sm text-ink-soft">
            Photo guideline check
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1400px] items-start gap-6 px-5 py-6 sm:px-8 sm:py-8 lg:grid-cols-[minmax(340px,400px)_1fr]">
        <div className="lg:sticky lg:top-20">
          <UploadPanel
            onFiles={handleFiles}
            isUploading={isUploading}
            pendingCount={pending.length}
            acceptedCount={accepted.length}
            inputRef={fileInputRef}
          />
        </div>

        <div className="space-y-6">
          {error && <ErrorBanner message={error} onDismiss={dismissError} />}

          {isLoading ? (
            <LoadingPanel />
          ) : (
            <>
              <AcceptedPanel
                photos={accepted}
                pending={pending}
                onRemove={(id) => void removePhoto(id)}
              />
              <RejectedPanel photos={rejected} onTryAgain={handleTryAgain} />
            </>
          )}
        </div>
      </main>
    </div>
  )
}

function LoadingPanel() {
  return (
    <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
      <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="aspect-square animate-pulse rounded-xl bg-slate-100"
          />
        ))}
      </div>
    </section>
  )
}
