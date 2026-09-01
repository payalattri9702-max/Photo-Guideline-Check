import sharp from "sharp";

const HASH_SIZE = 8;
const NIBBLE_BITS = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

/**
 * 64-bit difference hash (dHash), returned as 16 hex characters.
 *
 * The image is squashed to 9x8 grayscale and each pixel is compared with its
 * right-hand neighbour. Encoding relative gradients rather than absolute values
 * makes the hash stable across resizes, re-compression and exposure shifts,
 * while still differing for genuinely different photos.
 */
export async function computeDHash(buffer: Buffer): Promise<string> {
  const { data } = await sharp(buffer)
    .rotate()
    .resize(HASH_SIZE + 1, HASH_SIZE, { fit: "fill" })
    .grayscale()
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rowStride = HASH_SIZE + 1;
  let hash = "";

  for (let y = 0; y < HASH_SIZE; y += 1) {
    let nibble = 0;
    let bitsInNibble = 0;

    for (let x = 0; x < HASH_SIZE; x += 1) {
      const index = y * rowStride + x;
      const bit = data[index] > data[index + 1] ? 1 : 0;
      nibble = (nibble << 1) | bit;
      bitsInNibble += 1;

      if (bitsInNibble === 4) {
        hash += nibble.toString(16);
        nibble = 0;
        bitsInNibble = 0;
      }
    }
  }

  return hash;
}

/** Number of differing bits between two hex hashes; Infinity if incomparable. */
export function hammingDistance(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return Number.POSITIVE_INFINITY;

  let distance = 0;
  for (let i = 0; i < a.length; i += 1) {
    const left = Number.parseInt(a[i], 16);
    const right = Number.parseInt(b[i], 16);
    if (Number.isNaN(left) || Number.isNaN(right)) {
      return Number.POSITIVE_INFINITY;
    }
    distance += NIBBLE_BITS[left ^ right];
  }

  return distance;
}

export interface HashCandidate {
  id: string;
  pHash: string | null;
}

export interface DuplicateMatch {
  id: string;
  distance: number;
}

/** Closest existing image within the threshold, or null when the photo is novel. */
export function findNearestDuplicate(
  hash: string,
  candidates: HashCandidate[],
  threshold: number,
): DuplicateMatch | null {
  let best: DuplicateMatch | null = null;

  for (const candidate of candidates) {
    if (!candidate.pHash) continue;
    const distance = hammingDistance(hash, candidate.pHash);
    if (distance <= threshold && (!best || distance < best.distance)) {
      best = { id: candidate.id, distance };
    }
  }

  return best;
}
