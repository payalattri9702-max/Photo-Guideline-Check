import { config } from "../config";
import type { GrayscaleRaster } from "./imageProcessing";

export interface SharpnessResult {
  /** Laplacian variance across the whole frame. */
  globalVariance: number;
  /**
   * Laplacian variance of the sharpest regions, used for the accept/reject call.
   * See measureSharpness for why this is the better signal.
   */
  focusVariance: number;
}

/**
 * Variance of the Laplacian, the standard "is this photo sharp?" metric.
 *
 * The 3x3 kernel [0, 1, 0, 1, -4, 1, 0, 1, 0] is applied directly to the raw
 * grayscale pixels rather than through sharp's convolve, because an 8-bit
 * convolve clamps negative responses to zero and deflates the variance.
 *
 * Two numbers are returned because the global variance alone produces false
 * positives: a perfectly sharp portrait against a plain wall is mostly flat
 * pixels, which drags the frame-wide variance under the threshold. Averaging the
 * sharpest tiles instead asks "is any part of this photo in focus?", which a
 * genuinely blurry photo fails everywhere. On the test fixtures this separates
 * cleanly: blurry scores ~5 while sharp photos score in the hundreds.
 */
export function measureSharpness(
  raster: GrayscaleRaster,
  tileSize: number = config.validation.blurTileSize,
  focusFraction: number = config.validation.blurFocusFraction,
): SharpnessResult {
  const { width, height } = raster;
  if (width < 3 || height < 3) {
    return { globalVariance: 0, focusVariance: 0 };
  }

  const globalVariance = regionVariance(raster, 0, 0, width, height) ?? 0;

  const tileVariances: number[] = [];
  for (let tileY = 0; tileY < height; tileY += tileSize) {
    for (let tileX = 0; tileX < width; tileX += tileSize) {
      const variance = regionVariance(
        raster,
        tileX,
        tileY,
        Math.min(tileX + tileSize, width),
        Math.min(tileY + tileSize, height),
      );
      if (variance !== null) tileVariances.push(variance);
    }
  }

  if (tileVariances.length === 0) {
    return { globalVariance, focusVariance: globalVariance };
  }

  // Average the sharpest tiles rather than taking a single maximum, so one
  // compression artefact can't make a blurry photo look sharp.
  tileVariances.sort((a, b) => b - a);
  const focusTileCount = Math.max(
    1,
    Math.ceil(tileVariances.length * focusFraction),
  );
  const focusVariance =
    tileVariances
      .slice(0, focusTileCount)
      .reduce((total, variance) => total + variance, 0) / focusTileCount;

  return { globalVariance, focusVariance };
}

/**
 * Laplacian variance inside a rectangle. Neighbouring pixels are read from the
 * full raster, so tiles are not penalised at their own borders. Returns null
 * when the rectangle has too few usable pixels to be meaningful.
 */
function regionVariance(
  raster: GrayscaleRaster,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): number | null {
  const { data, width, height } = raster;
  const MIN_PIXELS = 64;

  const fromX = Math.max(1, startX);
  const fromY = Math.max(1, startY);
  const toX = Math.min(width - 1, endX);
  const toY = Math.min(height - 1, endY);

  let sum = 0;
  let sumOfSquares = 0;
  let count = 0;

  for (let y = fromY; y < toY; y += 1) {
    const rowStart = y * width;
    for (let x = fromX; x < toX; x += 1) {
      const index = rowStart + x;
      const response =
        data[index - 1] +
        data[index + 1] +
        data[index - width] +
        data[index + width] -
        4 * data[index];

      sum += response;
      sumOfSquares += response * response;
      count += 1;
    }
  }

  if (count < MIN_PIXELS) return null;

  const mean = sum / count;
  return Math.max(0, sumOfSquares / count - mean * mean);
}
