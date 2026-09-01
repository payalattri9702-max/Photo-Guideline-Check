export const ImageStatus = {
  ACCEPTED: "ACCEPTED",
  REJECTED: "REJECTED",
} as const;

export type ImageStatus = (typeof ImageStatus)[keyof typeof ImageStatus];

export const RejectionReason = {
  BLURRY: "BLURRY",
  MULTIPLE_FACES: "MULTIPLE_FACES",
  NO_FACE: "NO_FACE",
  FACE_TOO_SMALL: "FACE_TOO_SMALL",
  DUPLICATE: "DUPLICATE",
  LOW_RES: "LOW_RES",
  INVALID_FORMAT: "INVALID_FORMAT",
} as const;

export type RejectionReason =
  (typeof RejectionReason)[keyof typeof RejectionReason];

/** User-facing copy, mirrored in the client so both surfaces agree. */
export const REJECTION_MESSAGES: Record<RejectionReason, string> = {
  BLURRY: "Blurry face detected",
  MULTIPLE_FACES: "Multiple faces detected",
  NO_FACE: "No face detected",
  FACE_TOO_SMALL: "Face is too far away",
  DUPLICATE: "Too similar to another upload",
  LOW_RES: "Resolution is too low",
  INVALID_FORMAT: "Unsupported file format",
};

/** Diagnostics captured during validation, surfaced for debugging and the UI. */
export interface ValidationMetrics {
  /** Sharpness score that decided the blur check. */
  blurVariance?: number;
  /** Frame-wide Laplacian variance, kept for comparison. */
  globalBlurVariance?: number;
  faceCount?: number;
  faceAreaRatio?: number;
  duplicateDistance?: number;
  duplicateOfId?: string;
}

export interface ValidationOutcome {
  status: ImageStatus;
  rejectionReason?: RejectionReason;
  /** Decoded image, normalised to JPEG when the source was HEIC. */
  buffer?: Buffer;
  format?: string;
  extension?: string;
  width?: number;
  height?: number;
  pHash?: string;
  metrics: ValidationMetrics;
}
