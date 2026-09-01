/**
 * Runs the validation pipeline against local files, without Postgres or Supabase.
 *
 *   npx tsx scripts/validate-local.ts ./photos/*.jpg
 *
 * Files are processed in order and share one duplicate-detection set, so passing
 * two similar photos shows the second being rejected as a near-duplicate.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { validateImage } from "../src/services/validator";
import type { HashCandidate } from "../src/services/perceptualHash";
import { REJECTION_MESSAGES, type RejectionReason } from "../src/types";

async function main() {
  const inputs = process.argv.slice(2);

  if (inputs.length === 0) {
    console.error("Usage: tsx scripts/validate-local.ts <image...>");
    process.exit(1);
  }

  const existingHashes: HashCandidate[] = [];
  const rows: Record<string, string>[] = [];

  for (const input of inputs) {
    const buffer = await fs.readFile(input);
    const started = Date.now();
    const outcome = await validateImage(
      { buffer, originalName: path.basename(input) },
      { existingHashes },
    );
    const elapsed = Date.now() - started;

    if (outcome.status === "ACCEPTED" && outcome.pHash) {
      existingHashes.push({ id: path.basename(input), pHash: outcome.pHash });
    }

    const reason = outcome.rejectionReason as RejectionReason | undefined;
    const { blurVariance, faceCount, faceAreaRatio, duplicateDistance } =
      outcome.metrics;

    rows.push({
      file: path.basename(input),
      status: outcome.status,
      reason: reason ? REJECTION_MESSAGES[reason] : "-",
      size:
        outcome.width && outcome.height
          ? `${outcome.width}x${outcome.height}`
          : "-",
      blur: blurVariance === undefined ? "-" : blurVariance.toFixed(1),
      faces: faceCount === undefined ? "-" : String(faceCount),
      faceArea:
        faceAreaRatio === undefined ? "-" : `${(faceAreaRatio * 100).toFixed(2)}%`,
      dupDist: duplicateDistance === undefined ? "-" : String(duplicateDistance),
      ms: String(elapsed),
    });
  }

  console.table(rows);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
