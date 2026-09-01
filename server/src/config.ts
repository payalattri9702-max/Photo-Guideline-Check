import "dotenv/config";
import path from "node:path";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable "${name}". Add it to server/.env.`,
    );
  }
  return value;
}

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const config = {
  port: num("PORT", 5000),

  databaseUrl: required("DATABASE_URL"),

  supabase: {
    url: required("SUPABASE_URL"),
    /**
     * The service-role key bypasses storage RLS, so it is preferred when present.
     * The anon key only works if the bucket has a permissive insert policy.
     */
    key: process.env.SUPABASE_SERVICE_ROLE_KEY || required("SUPABASE_ANON_KEY"),
    bucket: process.env.SUPABASE_BUCKET || "aragon-uploads",
  },

  upload: {
    maxFileSizeBytes: num("MAX_FILE_SIZE_MB", 20) * 1024 * 1024,
    maxFilesPerRequest: num("MAX_FILES_PER_REQUEST", 20),
  },

  validation: {
    /** Images smaller than this on either axis are rejected as low resolution. */
    minDimension: num("MIN_DIMENSION", 512),
    /** Laplacian variance below this is considered blurry. */
    blurVarianceThreshold: num("BLUR_VARIANCE_THRESHOLD", 80),
    /** Tile edge, in pixels, for the localised sharpness measurement. */
    blurTileSize: num("BLUR_TILE_SIZE", 64),
    /** Fraction of sharpest tiles averaged into the "is anything in focus?" score. */
    blurFocusFraction: num("BLUR_FOCUS_FRACTION", 0.05),
    /** A face must cover at least this fraction of the frame. */
    minFaceAreaRatio: num("MIN_FACE_AREA_RATIO", 0.05),
    /** Hamming distance at or below this marks a near-duplicate. */
    duplicateHammingThreshold: num("DUPLICATE_HAMMING_THRESHOLD", 5),
    /** Longest edge used for blur/face analysis, so thresholds stay scale-stable. */
    analysisMaxEdge: num("ANALYSIS_MAX_EDGE", 1024),
    faceMinConfidence: num("FACE_MIN_CONFIDENCE", 0.5),
    /** "ssdMobilenetv1" is more accurate; "tinyFaceDetector" is faster. */
    faceDetector: (process.env.FACE_DETECTOR ?? "ssdMobilenetv1") as
      | "ssdMobilenetv1"
      | "tinyFaceDetector",
  },

  modelsDir: process.env.MODELS_DIR
    ? path.resolve(process.env.MODELS_DIR)
    : path.resolve(__dirname, "..", "models"),

  corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
} as const;

/**
 * sharp format identifiers we are willing to decode. Format is detected from the
 * bytes rather than the declared MIME type, which browsers often get wrong for HEIC.
 */
export const ACCEPTED_SHARP_FORMATS = ["jpeg", "png", "heif"] as const;
