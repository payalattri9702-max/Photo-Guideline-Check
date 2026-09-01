import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { deletePhoto, fetchPhotos, uploadPhotos } from '../lib/api'
import { MAX_FILE_SIZE_BYTES, MAX_FILE_SIZE_MB } from '../lib/constants'
import type { PendingPhoto, Photo } from '../types'

/** Object URLs are kept briefly after a verdict so the tile doesn't flash. */
const PREVIEW_RETENTION_MS = 4000

let localIdSeed = 0
const nextLocalId = () => `pending-${(localIdSeed += 1)}`

const byNewestFirst = (photos: Photo[]) =>
  [...photos].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback

export function usePhotoLibrary() {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [pending, setPending] = useState<PendingPhoto[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Mirrors state so async handlers can roll back without stale closures.
  const photosRef = useRef<Photo[]>([])
  const previewUrlsRef = useRef(new Set<string>())

  useEffect(() => {
    photosRef.current = photos
  }, [photos])

  useEffect(() => {
    let cancelled = false

    fetchPhotos()
      .then((list) => {
        if (!cancelled) setPhotos(byNewestFirst(list))
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(errorMessage(cause, 'Could not load your photos.'))
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const urls = previewUrlsRef.current
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [])

  const releasePreviews = useCallback((batch: PendingPhoto[]) => {
    window.setTimeout(() => {
      for (const item of batch) {
        URL.revokeObjectURL(item.previewUrl)
        previewUrlsRef.current.delete(item.previewUrl)
      }
    }, PREVIEW_RETENTION_MS)
  }, [])

  const addFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return
      setError(null)

      const withinLimit = files.filter(
        (file) => file.size <= MAX_FILE_SIZE_BYTES,
      )
      const oversized = files.filter((file) => file.size > MAX_FILE_SIZE_BYTES)

      // Filter here rather than let the server abort the whole multipart request.
      if (oversized.length > 0) {
        const names = oversized.map((file) => file.name).join(', ')
        setError(
          `${names} ${oversized.length === 1 ? 'is' : 'are'} larger than ${MAX_FILE_SIZE_MB}MB.`,
        )
      }

      if (withinLimit.length === 0) return

      const batch: PendingPhoto[] = withinLimit.map((file) => {
        const previewUrl = URL.createObjectURL(file)
        previewUrlsRef.current.add(previewUrl)
        return { localId: nextLocalId(), name: file.name, previewUrl }
      })

      // Show the tiles immediately; the verdict arrives when the request lands.
      setPending((current) => [...batch, ...current])

      try {
        const { images, failures } = await uploadPhotos(withinLimit)
        setPhotos((current) => byNewestFirst([...images, ...current]))

        if (failures.length > 0) {
          setError(
            `Couldn't process ${failures.map((f) => f.originalName).join(', ')}: ${failures[0].error}`,
          )
        }
      } catch (cause: unknown) {
        setError(errorMessage(cause, 'Upload failed. Please try again.'))
      } finally {
        const localIds = new Set(batch.map((item) => item.localId))
        setPending((current) =>
          current.filter((item) => !localIds.has(item.localId)),
        )
        releasePreviews(batch)
      }
    },
    [releasePreviews],
  )

  const removePhoto = useCallback(async (id: string) => {
    const snapshot = photosRef.current
    setPhotos((current) => current.filter((photo) => photo.id !== id))

    try {
      await deletePhoto(id)
    } catch (cause: unknown) {
      setPhotos(snapshot)
      setError(errorMessage(cause, 'Could not delete that photo.'))
    }
  }, [])

  const dismissError = useCallback(() => setError(null), [])

  const { accepted, rejected } = useMemo(
    () => ({
      accepted: photos.filter((photo) => photo.status === 'ACCEPTED'),
      rejected: photos.filter((photo) => photo.status === 'REJECTED'),
    }),
    [photos],
  )

  return {
    accepted,
    rejected,
    pending,
    isLoading,
    isUploading: pending.length > 0,
    error,
    addFiles,
    removePhoto,
    dismissError,
  }
}
