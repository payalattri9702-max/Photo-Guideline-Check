import sharp, { type Metadata } from "sharp";
import heicConvert from "heic-convert";
import { ACCEPTED_SHARP_FORMATS, config } from "../config";

export interface NormalisedImage {
  /** Bytes to persist: JPEG when the source was HEIC, otherwise the original. */
  buffer: Buffer;
  format: "jpeg" | "png";
  extension: "jpg" | "png";
  contentType: string;
  width: number;
  height: number;
}

export interface GrayscaleRaster {
  data: Buffer;
  width: number;
  height: number;
}

/**
 * Validates the container format and returns display-ready bytes.
 *
 * HEIC is transcoded to JPEG (browsers cannot render HEIC), and EXIF rotation is
 * baked into the pixels so that stored dimensions, previews and face-detection
 * coordinates all agree. Returns null when the bytes are not a supported image.
 */
export async function normaliseImage(
  input: Buffer,
): Promise<NormalisedImage | null> {
  let metadata: Metadata;
  try {
    metadata = await sharp(input).metadata();
  } catch {
    return null;
  }

  const sourceFormat = metadata.format;
  if (
    !sourceFormat ||
    !ACCEPTED_SHARP_FORMATS.includes(
      sourceFormat as (typeof ACCEPTED_SHARP_FORMATS)[number],
    )
  ) {
    return null;
  }

  const needsRotation = (metadata.orientation ?? 1) !== 1;
  let buffer = input;
  let format: "jpeg" | "png" = sourceFormat === "png" ? "png" : "jpeg";

  if (sourceFormat === "heif") {
    buffer = await heicToJpeg(input);
    format = "jpeg";
  } else if (needsRotation) {
    // Re-encode so the pixel data matches the reported orientation.
    const pipeline = sharp(input).rotate();
    buffer =
      format === "png"
        ? await pipeline.png().toBuffer()
        : await pipeline.jpeg({ quality: 95 }).toBuffer();
  }

  let finalMetadata: Metadata;
  try {
    finalMetadata = await sharp(buffer).metadata();
  } catch {
    return null;
  }

  const width = finalMetadata.width;
  const height = finalMetadata.height;
  if (!width || !height) return null;

  return {
    buffer,
    format,
    extension: format === "png" ? "png" : "jpg",
    contentType: format === "png" ? "image/png" : "image/jpeg",
    width,
    height,
  };
}

async function heicToJpeg(input: Buffer): Promise<Buffer> {
  try {
    // libvips handles most HEIC files and preserves EXIF rotation.
    return await sharp(input).rotate().jpeg({ quality: 90 }).toBuffer();
  } catch {
    // Pure-JS fallback for files libvips refuses (e.g. some 10-bit variants).
    const converted = await heicConvert({
      buffer: input,
      format: "JPEG",
      quality: 0.9,
    });
    return Buffer.from(converted);
  }
}

/**
 * Single-channel pixels for blur analysis, downscaled to a fixed longest edge so
 * the variance threshold means the same thing for a phone photo and a DSLR shot.
 */
export async function toGrayscaleRaster(
  buffer: Buffer,
  maxEdge: number = config.validation.analysisMaxEdge,
): Promise<GrayscaleRaster> {
  const { data, info } = await sharp(buffer)
    .rotate()
    .resize({
      width: maxEdge,
      height: maxEdge,
      fit: "inside",
      withoutEnlargement: true,
    })
    .grayscale()
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return { data, width: info.width, height: info.height };
}

/** Interleaved RGB pixels, ready to become a tensor for face detection. */
export async function toRgbRaster(
  buffer: Buffer,
  maxEdge: number = config.validation.analysisMaxEdge,
): Promise<{ data: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(buffer)
    .rotate()
    .resize({
      width: maxEdge,
      height: maxEdge,
      fit: "inside",
      withoutEnlargement: true,
    })
    .removeAlpha()
    .toColorspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });

  return { data, width: info.width, height: info.height };
}
