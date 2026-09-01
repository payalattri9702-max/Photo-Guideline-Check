export type ImageStatus = 'ACCEPTED' | 'REJECTED'

export type RejectionReason =
  | 'BLURRY'
  | 'MULTIPLE_FACES'
  | 'NO_FACE'
  | 'FACE_TOO_SMALL'
  | 'DUPLICATE'
  | 'LOW_RES'
  | 'INVALID_FORMAT'

/** Diagnostics from the validation pipeline; only present on a fresh upload. */
export interface ValidationMetrics {
  blurVariance?: number
  globalBlurVariance?: number
  faceCount?: number
  faceAreaRatio?: number
  duplicateDistance?: number
  duplicateOfId?: string
}

export interface Photo {
  id: string
  originalName: string
  url: string
  format: string
  width: number
  height: number
  pHash: string | null
  status: ImageStatus
  rejectionReason: RejectionReason | null
  createdAt: string
  message: string | null
  metrics?: ValidationMetrics
}

/** A file that is uploading: rendered from a local preview before the verdict. */
export interface PendingPhoto {
  localId: string
  name: string
  previewUrl: string
}

export interface UploadFailure {
  originalName: string
  error: string
}

export interface UploadResponse {
  images: Photo[]
  failures: UploadFailure[]
}
