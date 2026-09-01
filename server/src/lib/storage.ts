import { createClient } from "@supabase/supabase-js";
import { config } from "../config";

const supabase = createClient(config.supabase.url, config.supabase.key, {
  auth: { persistSession: false },
});

const bucket = () => supabase.storage.from(config.supabase.bucket);

const PUBLIC_URL_MARKER = "/storage/v1/object/public/";

export interface UploadedObject {
  path: string;
  publicUrl: string;
}

/**
 * Stores the image bytes and returns its public URL.
 * Accepted and rejected images both live in the bucket, under separate prefixes,
 * so the UI can render a preview either way.
 */
export async function uploadImage(
  objectPath: string,
  body: Buffer,
  contentType: string,
): Promise<UploadedObject> {
  const { error } = await bucket().upload(objectPath, body, {
    contentType,
    upsert: true,
    // Objects live at unique UUID paths so they never change, but Supabase's CDN
    // will keep serving a deleted image until its TTL expires. Supabase defaults
    // to an hour; five minutes keeps deletes from lingering that long.
    cacheControl: "300",
  });

  if (error) {
    throw new Error(
      `Supabase upload failed for "${objectPath}": ${error.message}`,
    );
  }

  const { data } = bucket().getPublicUrl(objectPath);
  return { path: objectPath, publicUrl: data.publicUrl };
}

export async function removeImage(objectPath: string): Promise<void> {
  const { error } = await bucket().remove([objectPath]);
  if (error) {
    throw new Error(
      `Supabase delete failed for "${objectPath}": ${error.message}`,
    );
  }
}

/**
 * Recovers the object path from a public URL. The schema stores only the URL,
 * so deletes have to reverse it to clean up storage.
 */
export function objectPathFromPublicUrl(url: string): string | null {
  const markerIndex = url.indexOf(PUBLIC_URL_MARKER);
  if (markerIndex === -1) return null;

  const afterMarker = url.slice(markerIndex + PUBLIC_URL_MARKER.length);
  const prefix = `${config.supabase.bucket}/`;
  if (!afterMarker.startsWith(prefix)) return null;

  const objectPath = afterMarker.slice(prefix.length).split("?")[0];
  return objectPath ? decodeURIComponent(objectPath) : null;
}

/** Confirms the configured bucket is reachable, used by the health endpoint. */
export async function checkStorage(): Promise<{ ok: boolean; error?: string }> {
  const { error } = await bucket().list("", { limit: 1 });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/**
 * Confirms we can actually write, by round-tripping a throwaway object.
 *
 * Listing succeeds with the anon key even when RLS forbids inserts, so a
 * read-only check reports healthy right up until the first real upload fails.
 */
export async function checkStorageWrite(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const probePath = `.healthcheck/probe-${Date.now()}.txt`;

  const { error } = await bucket().upload(probePath, Buffer.from("ok"), {
    contentType: "text/plain",
    upsert: true,
  });

  if (error) return { ok: false, error: error.message };

  await bucket().remove([probePath]);
  return { ok: true };
}
