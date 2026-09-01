import { useCallback, useRef, useState, type DragEvent, type RefObject } from 'react'
import { CloudUpload } from 'lucide-react'
import clsx from 'clsx'
import { ACCEPTED_FILE_TYPES, MAX_FILE_SIZE_MB } from '../lib/constants'

interface DropzoneProps {
  onFiles: (files: File[]) => void
  disabled?: boolean
  /** Shared with the parent so "Try again" can reopen the picker. */
  inputRef: RefObject<HTMLInputElement | null>
}

export function Dropzone({ onFiles, disabled = false, inputRef }: DropzoneProps) {
  const [isDragging, setIsDragging] = useState(false)
  // Nested elements fire dragleave too, so depth is tracked instead of a boolean.
  const dragDepth = useRef(0)

  const openPicker = useCallback(() => {
    if (!disabled) inputRef.current?.click()
  }, [disabled, inputRef])

  const handleDragEnter = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault()
      if (disabled) return
      dragDepth.current += 1
      setIsDragging(true)
    },
    [disabled],
  )

  const handleDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault()
      dragDepth.current = 0
      setIsDragging(false)
      if (disabled) return

      const files = Array.from(event.dataTransfer.files)
      if (files.length > 0) onFiles(files)
    },
    [disabled, onFiles],
  )

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={clsx(
        'relative rounded-2xl border-2 border-dashed transition-colors',
        isDragging
          ? 'border-brand bg-brand-soft'
          : 'border-line bg-slate-50/60 hover:border-slate-300',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      <button
        type="button"
        onClick={openPicker}
        disabled={disabled}
        className="flex w-full cursor-pointer flex-col items-center gap-3 rounded-2xl px-6 py-10 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
      >
        <span
          className={clsx(
            'flex h-12 w-12 items-center justify-center rounded-full transition-colors',
            isDragging ? 'bg-brand text-white' : 'bg-white text-brand shadow-sm ring-1 ring-line',
          )}
        >
          <CloudUpload className="h-6 w-6" />
        </span>

        <span className="space-y-1">
          <span className="block text-sm font-semibold text-ink">
            {isDragging ? 'Drop your photos here' : 'Drag & drop your photos'}
          </span>
          <span className="block text-sm text-ink-soft">
            or <span className="font-medium text-brand underline">browse files</span>
          </span>
        </span>

        <span className="mt-1 text-xs text-ink-soft">
          PNG, JPG, HEIC up to {MAX_FILE_SIZE_MB}MB
        </span>
      </button>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED_FILE_TYPES}
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          // Reset so re-picking the same file still fires a change event.
          event.target.value = ''
          if (files.length > 0) onFiles(files)
        }}
      />
    </div>
  )
}
