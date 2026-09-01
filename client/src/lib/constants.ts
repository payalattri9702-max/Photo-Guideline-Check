import type { RejectionReason } from '../types'

/** How many approved photos the user is working toward, shown as "7 of 10". */
export const TARGET_PHOTO_COUNT = 10

export const MAX_FILE_SIZE_MB = 20
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024

export const ACCEPTED_FILE_TYPES =
  '.jpg,.jpeg,.png,.heic,.heif,image/jpeg,image/png,image/heic,image/heif'

/** Pill copy shown under a rejected photo. Mirrors REJECTION_MESSAGES on the server. */
export const REJECTION_LABELS: Record<RejectionReason, string> = {
  BLURRY: 'Blurry face detected',
  MULTIPLE_FACES: 'Multiple faces detected',
  NO_FACE: 'No face detected',
  FACE_TOO_SMALL: 'Face is too far away',
  DUPLICATE: 'Too similar to another upload',
  LOW_RES: 'Resolution is too low',
  INVALID_FORMAT: 'Unsupported file format',
}

/** Secondary line in the card tooltip, explaining how to fix the photo. */
export const REJECTION_HINTS: Record<RejectionReason, string> = {
  BLURRY: 'Hold the camera steady and make sure the face is in focus.',
  MULTIPLE_FACES: 'Upload a photo with only you in the frame.',
  NO_FACE: "We couldn't find a face. Try a clear, front-facing photo.",
  FACE_TOO_SMALL: 'Move closer so your face fills more of the frame.',
  DUPLICATE: 'Pick a photo with a different pose, outfit or background.',
  LOW_RES: 'Photos need to be at least 512x512 pixels.',
  INVALID_FORMAT: 'Use a JPG, PNG or HEIC file.',
}

export function rejectionLabel(reason: RejectionReason | null): string {
  return reason ? REJECTION_LABELS[reason] : "Doesn't meet our guidelines"
}

export function rejectionHint(reason: RejectionReason | null): string {
  return reason ? REJECTION_HINTS[reason] : 'Try a different photo.'
}
