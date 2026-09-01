import { config } from "../config";
import {
  ImageStatus,
  RejectionReason,
  type ValidationOutcome,
} from "../types";
import { normaliseImage, toGrayscaleRaster } from "./imageProcessing";
import { measureSharpness } from "./blurDetection";
import { analyseFaces } from "./faceDetection";
import {
  computeDHash,
  findNearestDuplicate,
  type HashCandidate,
} from "./perceptualHash";

export interface ValidationInput {
  buffer: Buffer;
  originalName: string;
}

export interface ValidationContext {
  existingHashes: HashCandidate[];
}

export async function validateImage(
  input: ValidationInput,
  context: ValidationContext,
): Promise<ValidationOutcome> {
  const { minDimension, blurVarianceThreshold, minFaceAreaRatio } =
    config.validation;

  const image = await normaliseImage(input.buffer);
  if (!image) {
    return {
      status: ImageStatus.REJECTED,
      rejectionReason: RejectionReason.INVALID_FORMAT,
      metrics: {},
    };
  }

  const base = {
    buffer: image.buffer,
    format: image.format,
    extension: image.extension,
    width: image.width,
    height: image.height,
  };

  // 2. Resolution.
  if (image.width < minDimension || image.height < minDimension) {
    return {
      ...base,
      status: ImageStatus.REJECTED,
      rejectionReason: RejectionReason.LOW_RES,
      metrics: {},
    };
  }

  const raster = await toGrayscaleRaster(image.buffer);
  const { focusVariance, globalVariance } = measureSharpness(raster);
  const blurMetrics = {
    blurVariance: focusVariance,
    globalBlurVariance: globalVariance,
  };

  if (focusVariance < blurVarianceThreshold) {
    return {
      ...base,
      status: ImageStatus.REJECTED,
      rejectionReason: RejectionReason.BLURRY,
      metrics: blurMetrics,
    };
  }

  const { faceCount, largestFaceAreaRatio } = await analyseFaces(image.buffer);
  const faceMetrics = {
    ...blurMetrics,
    faceCount,
    faceAreaRatio: largestFaceAreaRatio,
  };

  if (faceCount === 0) {
    return {
      ...base,
      status: ImageStatus.REJECTED,
      rejectionReason: RejectionReason.NO_FACE,
      metrics: faceMetrics,
    };
  }

  if (faceCount > 1) {
    return {
      ...base,
      status: ImageStatus.REJECTED,
      rejectionReason: RejectionReason.MULTIPLE_FACES,
      metrics: faceMetrics,
    };
  }

  if (largestFaceAreaRatio < minFaceAreaRatio) {
    return {
      ...base,
      status: ImageStatus.REJECTED,
      rejectionReason: RejectionReason.FACE_TOO_SMALL,
      metrics: faceMetrics,
    };
  }

  const pHash = await computeDHash(image.buffer);
  const duplicate = findNearestDuplicate(
    pHash,
    context.existingHashes,
    config.validation.duplicateHammingThreshold,
  );

  if (duplicate) {
    return {
      ...base,
      pHash,
      status: ImageStatus.REJECTED,
      rejectionReason: RejectionReason.DUPLICATE,
      metrics: {
        ...faceMetrics,
        duplicateDistance: duplicate.distance,
        duplicateOfId: duplicate.id,
      },
    };
  }

  return {
    ...base,
    pHash,
    status: ImageStatus.ACCEPTED,
    metrics: faceMetrics,
  };
}
