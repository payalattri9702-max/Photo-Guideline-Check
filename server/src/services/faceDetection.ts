import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { tf } from "../lib/tensorflow";
import * as faceapi from "@vladmandic/face-api/dist/face-api.node";
import { config } from "../config";

export interface FaceAnalysis {
  faceCount: number;
  /** Area of the largest detected face as a fraction of the whole frame. */
  largestFaceAreaRatio: number;
}

const MODEL_FILES: Record<string, string> = {
  ssdMobilenetv1: "ssd_mobilenetv1_model-weights_manifest.json",
  tinyFaceDetector: "tiny_face_detector_model-weights_manifest.json",
};

let modelsReady: Promise<void> | null = null;

/**
 * Loads detector weights from disk once and reuses them for every request.
 * Safe to call concurrently: the in-flight promise is shared.
 */
export function loadFaceModels(): Promise<void> {
  if (!modelsReady) {
    modelsReady = (async () => {
      const detector = config.validation.faceDetector;
      const manifest = MODEL_FILES[detector];
      const manifestPath = path.join(config.modelsDir, manifest);

      if (!fs.existsSync(manifestPath)) {
        throw new Error(
          `Face model "${manifest}" not found in ${config.modelsDir}. ` +
            `Download the ${detector} weights into server/models.`,
        );
      }

      const net =
        detector === "tinyFaceDetector"
          ? faceapi.nets.tinyFaceDetector
          : faceapi.nets.ssdMobilenetv1;

      await net.loadFromDisk(config.modelsDir);
    })().catch((error) => {
      // Let the next request retry instead of caching the failure forever.
      modelsReady = null;
      throw error;
    });
  }

  return modelsReady;
}

function detectorOptions() {
  const { faceDetector, faceMinConfidence } = config.validation;
  return faceDetector === "tinyFaceDetector"
    ? new faceapi.TinyFaceDetectorOptions({
        inputSize: 416,
        scoreThreshold: faceMinConfidence,
      })
    : new faceapi.SsdMobilenetv1Options({ minConfidence: faceMinConfidence });
}

/**
 * Counts faces and measures how much of the frame the biggest one fills.
 * The image is downscaled first: detection is much faster and the area ratio is
 * scale invariant, so the measurement is unchanged.
 */
export async function analyseFaces(buffer: Buffer): Promise<FaceAnalysis> {
  await loadFaceModels();

  const prepared = await sharp(buffer)
    .rotate()
    .resize({
      width: config.validation.analysisMaxEdge,
      height: config.validation.analysisMaxEdge,
      fit: "inside",
      withoutEnlargement: true,
    })
    .removeAlpha()
    .jpeg({ quality: 92 })
    .toBuffer();

  const tensor = tf.node.decodeImage(prepared, 3) as tf.Tensor3D;

  try {
    const [height, width] = tensor.shape;
    // face-api bundles its own tfjs typings, so the tensor needs a structural cast.
    const detections = await faceapi.detectAllFaces(
      tensor as unknown as faceapi.TNetInput,
      detectorOptions(),
    );

    const frameArea = width * height;
    let largestFaceAreaRatio = 0;

    for (const detection of detections) {
      const { width: boxWidth, height: boxHeight } = detection.box;
      const ratio = frameArea > 0 ? (boxWidth * boxHeight) / frameArea : 0;
      if (ratio > largestFaceAreaRatio) largestFaceAreaRatio = ratio;
    }

    return { faceCount: detections.length, largestFaceAreaRatio };
  } finally {
    tensor.dispose();
  }
}
