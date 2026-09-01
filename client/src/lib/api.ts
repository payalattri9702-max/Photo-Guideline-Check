import type { Photo, UploadResponse } from '../types'

/** Empty by default so Vite's dev proxy handles /api on the same origin. */
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string }
    if (body.error) return body.error
  } catch {
    // Fall through to the status text below.
  }
  return `Request failed (${response.status} ${response.statusText})`
}

export async function fetchPhotos(): Promise<Photo[]> {
  const response = await fetch(`${BASE_URL}/api/images`)
  if (!response.ok) throw new Error(await readError(response))

  const body = (await response.json()) as { images: Photo[] }
  return body.images
}

export async function uploadPhotos(files: File[]): Promise<UploadResponse> {
  const form = new FormData()
  for (const file of files) form.append('images', file)

  const response = await fetch(`${BASE_URL}/api/upload`, {
    method: 'POST',
    body: form,
  })

  if (!response.ok) throw new Error(await readError(response))
  return (await response.json()) as UploadResponse
}

export async function deletePhoto(id: string): Promise<void> {
  const response = await fetch(`${BASE_URL}/api/images/${id}`, {
    method: 'DELETE',
  })

  if (!response.ok && response.status !== 404) {
    throw new Error(await readError(response))
  }
}
