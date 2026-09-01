import { randomUUID } from "node:crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import multer from "multer";
import { config } from "./config";
import { prisma, type Image } from "./lib/prisma";
import {
  checkStorage,
  checkStorageWrite,
  objectPathFromPublicUrl,
  removeImage,
  uploadImage,
} from "./lib/storage";
import { loadFaceModels } from "./services/faceDetection";
import { validateImage } from "./services/validator";
import type { HashCandidate } from "./services/perceptualHash";
import {
  ImageStatus,
  REJECTION_MESSAGES,
  type RejectionReason,
  type ValidationMetrics,
} from "./types";

const app = express();

app.use(cors({ origin: config.corsOrigins }));
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.upload.maxFileSizeBytes,
    files: config.upload.maxFilesPerRequest,
  },
});

interface ImageResponse extends Image {
  /** Human-readable copy for the rejection pill in the UI. */
  message: string | null;
  metrics?: ValidationMetrics;
}

function toResponse(image: Image, metrics?: ValidationMetrics): ImageResponse {
  const reason = image.rejectionReason as RejectionReason | null;
  return {
    ...image,
    message: reason ? REJECTION_MESSAGES[reason] ?? "Doesn't meet guidelines" : null,
    ...(metrics ? { metrics } : {}),
  };
}

app.get("/api/health", async (_req, res) => {
  // Storage is probed for writes as well as reads: listing succeeds with the
  // anon key even when RLS forbids inserts, which would make uploads fail
  // against an otherwise green health check.
  const [database, storageRead, storageWrite, models] = await Promise.all([
    prisma.image
      .count()
      .then((count) => ({ ok: true, count }))
      .catch((error: Error) => ({ ok: false, error: error.message })),
    checkStorage(),
    checkStorageWrite(),
    loadFaceModels()
      .then(() => ({ ok: true }))
      .catch((error: Error) => ({ ok: false, error: error.message })),
  ]);

  const ok =
    database.ok && storageRead.ok && storageWrite.ok && models.ok;

  res.status(ok ? 200 : 503).json({
    ok,
    database,
    storage: { read: storageRead, write: storageWrite },
    models,
  });
});

app.get("/api/images", async (_req, res) => {
  const images = await prisma.image.findMany({
    orderBy: { createdAt: "desc" },
  });
  res.json({ images: images.map((image) => toResponse(image)) });
});

app.post(
  "/api/upload",
  upload.array("images"),
  async (req: Request, res: Response) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];

    if (files.length === 0) {
      res.status(400).json({
        error: 'No files received. Attach one or more files as "images".',
      });
      return;
    }

    // Duplicate detection compares against the photos already in the set, plus
    // anything accepted earlier in this same batch.
    const accepted = await prisma.image.findMany({
      where: { status: ImageStatus.ACCEPTED, pHash: { not: null } },
      select: { id: true, pHash: true },
    });
    const existingHashes: HashCandidate[] = [...accepted];

    const images: ImageResponse[] = [];
    const failures: { originalName: string; error: string }[] = [];

    // Sequential on purpose: face detection is CPU-bound, and each photo must be
    // able to see the ones accepted before it.
    for (const file of files) {
      try {
        const outcome = await validateImage(
          { buffer: file.buffer, originalName: file.originalname },
          { existingHashes },
        );

        const id = randomUUID();
        let url = "";

        // Unreadable files have no bytes worth storing; everything else gets a
        // preview URL so rejected photos can be shown back to the user.
        if (outcome.buffer && outcome.extension) {
          const objectPath = `${outcome.status.toLowerCase()}/${id}.${outcome.extension}`;
          const stored = await uploadImage(
            objectPath,
            outcome.buffer,
            outcome.format === "png" ? "image/png" : "image/jpeg",
          );
          url = stored.publicUrl;
        }

        const record = await prisma.image.create({
          data: {
            id,
            originalName: file.originalname,
            url,
            format: outcome.format ?? "unknown",
            width: outcome.width ?? 0,
            height: outcome.height ?? 0,
            pHash: outcome.pHash ?? null,
            status: outcome.status,
            rejectionReason: outcome.rejectionReason ?? null,
          },
        });

        if (record.status === ImageStatus.ACCEPTED && record.pHash) {
          existingHashes.push({ id: record.id, pHash: record.pHash });
        }

        images.push(toResponse(record, outcome.metrics));
      } catch (error) {
        // One bad file shouldn't sink the rest of the batch.
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[upload] ${file.originalname} failed:`, message);
        failures.push({ originalName: file.originalname, error: message });
      }
    }

    res.status(failures.length && !images.length ? 502 : 201).json({
      images,
      failures,
    });
  },
);

app.delete(
  "/api/images/:id",
  async (req: Request<{ id: string }>, res: Response) => {
    const { id } = req.params;
    const image = await prisma.image.findUnique({ where: { id } });

    if (!image) {
      res.status(404).json({ error: "Image not found" });
      return;
    }

    const objectPath = image.url ? objectPathFromPublicUrl(image.url) : null;
    if (objectPath) {
      try {
        await removeImage(objectPath);
      } catch (error) {
        // An orphaned object is preferable to a row the user can't remove.
        console.warn(
          `[delete] storage cleanup failed for ${objectPath}:`,
          error instanceof Error ? error.message : error,
        );
      }
    }

    await prisma.image.delete({ where: { id } });
    res.status(204).end();
  },
);

app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof multer.MulterError) {
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? `Each photo must be under ${Math.round(config.upload.maxFileSizeBytes / (1024 * 1024))}MB.`
        : error.code === "LIMIT_FILE_COUNT"
          ? `Please upload at most ${config.upload.maxFilesPerRequest} photos at a time.`
          : error.message;
    res.status(413).json({ error: message });
    return;
  }

  const message = error instanceof Error ? error.message : "Unexpected error";
  console.error("[server]", error);
  res.status(500).json({ error: message });
});

const server = app.listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port}`);
  console.log(`Storage bucket: ${config.supabase.bucket}`);

  // Warm the detector so the first upload isn't paying for model load.
  loadFaceModels()
    .then(() => console.log(`Face models ready (${config.validation.faceDetector})`))
    .catch((error: Error) =>
      console.error("Face model load failed:", error.message),
    );
});

async function shutdown(signal: string) {
  console.log(`\n${signal} received, shutting down.`);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
