# Aragon.ai — Photo Guideline Check

Full-stack photo intake flow. Users drop in photos, each one is validated against
a set of guidelines (format, resolution, sharpness, exactly one reasonably large
face, and no near-duplicates), and the results come back split into **Accepted**
and **Didn't meet our guidelines** with a specific reason on every rejection.

- **Backend** — Node.js, Express 5, TypeScript, Prisma 7 + PostgreSQL (Supabase),
  Supabase Storage, sharp, `@vladmandic/face-api` on `@tensorflow/tfjs-node`.
- **Frontend** — React 19, TypeScript, Vite, Tailwind CSS v4, lucide-react.

---

## Project layout

```
server/
  models/                       face-api detector weights (ssdMobilenetv1, tinyFaceDetector)
  prisma/schema.prisma          Image model
  prisma.config.ts              CLI-only datasource (uses DIRECT_URL)
  scripts/
    validate-local.ts           run the pipeline on local files, no DB or storage
    check-services.ts           read-only preflight for Postgres + storage
  src/
    config.ts                   env parsing and every tunable threshold
    types.ts                    ImageStatus, RejectionReason, user-facing copy
    index.ts                    Express app and the three endpoints
    lib/
      nodeCompat.ts             util shim required before tfjs-node loads
      tensorflow.ts             tfjs-node entrypoint
      prisma.ts                 PrismaClient over the pg driver adapter
      storage.ts                Supabase Storage upload/remove/public URL
    services/
      imageProcessing.ts        format sniffing, HEIC transcode, EXIF rotation, rasters
      blurDetection.ts          Laplacian variance
      faceDetection.ts          model loading and face measurement
      perceptualHash.ts         dHash + Hamming distance
      validator.ts              the pipeline, in order

client/
  src/
    App.tsx                     two-column layout
    hooks/usePhotoLibrary.ts    upload/delete state with optimistic updates
    lib/api.ts                  fetch wrappers
    lib/constants.ts            target count, size limit, rejection copy
    components/                 UploadPanel, Dropzone, AcceptedPanel, RejectedPanel, …
```

---

## Setup

### 1. Prerequisites

- Node.js 20+ (developed on 24)
- A Supabase project: PostgreSQL + a Storage bucket

### 2. Backend

```bash
cd server
npm install
npm run models:fetch       # downloads the face detector weights into server/models
cp .env.example .env       # then fill in your values
npm run db:push            # creates the Image table
npm run check:services     # confirms Postgres + storage are reachable
npm run dev                # http://localhost:5000
```

### 3. Frontend

```bash
cd client
npm install
npm run dev                # http://localhost:5173
```

Vite proxies `/api` to `http://localhost:5000`, so the browser stays on one
origin and uploads need no CORS preflight. Override with `VITE_API_TARGET`, or
point the client at a deployed API with `VITE_API_BASE_URL`.

### 4. Supabase Storage

Create a bucket (default name `aragon-uploads`) and make it **public**, so the
returned public URLs render in the browser.

The server also needs permission to *write* to it. Either:

- **Recommended** — set `SUPABASE_SERVICE_ROLE_KEY` in `server/.env`. The service
  role bypasses storage RLS and the key never leaves the server.
- Or add an RLS policy allowing the `anon` role to insert into the bucket.

With only `SUPABASE_ANON_KEY` and no insert policy, validation still runs but
every upload fails with `new row violates row-level security policy`.

### Two database URLs

`DATABASE_URL` points at Supabase's **transaction pooler** (port 6543) and is
what the running app uses. `DIRECT_URL` points at the **session pooler**
(port 5432) and is used only by the Prisma CLI: the migration engine takes
session-level locks that the transaction pooler doesn't support, so
`prisma db push` hangs against port 6543.

---

## Validation pipeline

Checks run cheapest-first, and the first failure decides the reason — so an
unreadable file never reaches the neural net.

| # | Check | Rule | Reason code | Message shown |
|---|---|---|---|---|
| 1 | Format | JPEG, PNG or HEIC, detected from the bytes | `INVALID_FORMAT` | Unsupported file format |
| 2 | Resolution | width and height ≥ 512px | `LOW_RES` | Resolution is too low |
| 3 | Sharpness | focus score ≥ 80 | `BLURRY` | Blurry face detected |
| 4 | Face count | exactly 1 face | `NO_FACE` / `MULTIPLE_FACES` | No face detected / Multiple faces detected |
| 5 | Face size | face area ≥ 5% of the frame | `FACE_TOO_SMALL` | Face is too far away |
| 6 | Similarity | dHash Hamming distance > 5 | `DUPLICATE` | Too similar to another upload |

Every threshold is overridable via env vars — see `server/.env.example`.

**HEIC** is transcoded to JPEG (browsers can't render HEIC) via libvips, falling
back to `heic-convert` for files libvips rejects. EXIF rotation is baked into the
pixels so stored dimensions, previews and face coordinates always agree.

**Sharpness.** The 3×3 Laplacian kernel `[0,1,0, 1,-4,1, 0,1,0]` is applied to
raw grayscale pixels rather than through sharp's `convolve`, because an 8-bit
convolve clamps negative responses to zero and deflates the variance.

The score is the mean variance of the sharpest 5% of 64px tiles, not the
frame-wide variance. Whole-frame variance produces false positives: a perfectly
sharp portrait against a plain wall is mostly flat pixels, which drags the
average below the threshold. Measured on the test fixtures — a sharp subject on a
flat background scored **71** frame-wide (a false rejection at a threshold of 80)
but **1257** on its sharpest tiles, while a genuinely blurred photo scored **5**
either way. Both numbers are returned in `metrics` for inspection.

**Duplicates** are compared against photos already **accepted**, including ones
accepted earlier in the same batch, so a rejected photo never blocks a good one.
A 64-bit dHash survives resizing and re-compression: a 720px, quality-68 copy of
a 512px original lands at Hamming distance 1.

### Trying it without a database

`validate-local.ts` runs the full pipeline on local files and prints the verdict
plus every metric. Files share one duplicate set, so passing two similar photos
shows the second being rejected.

```bash
cd server
npx tsx scripts/validate-local.ts ./photos/*.jpg
```

```
┌─────────┬─────────────────────────┬────────────┬─────────────────────────────────┬─────────────┬───────────┬───────┬──────────┬─────────┐
│ (index) │ file                    │ status     │ reason                          │ size        │ blur      │ faces │ faceArea │ dupDist │
├─────────┼─────────────────────────┼────────────┼─────────────────────────────────┼─────────────┼───────────┼───────┼──────────┼─────────┤
│ 0       │ '01-good-lena.jpg'      │ 'ACCEPTED' │ '-'                             │ '512x512'   │ '1181.9'  │ '1'   │ '10.49%' │ '-'     │
│ 1       │ '02-duplicate-lena.jpg' │ 'REJECTED' │ 'Too similar to another upload' │ '720x720'   │ '439.5'   │ '1'   │ '10.16%' │ '1'     │
│ 2       │ '03-blurry.jpg'         │ 'REJECTED' │ 'Blurry face detected'          │ '800x800'   │ '5.2'     │ '-'   │ '-'      │ '-'     │
│ 3       │ '04-lowres.jpg'         │ 'REJECTED' │ 'Resolution is too low'         │ '300x300'   │ '-'       │ '-'   │ '-'      │ '-'     │
│ 4       │ '05-multiple-faces.jpg' │ 'REJECTED' │ 'Multiple faces detected'       │ '1100x560'  │ '1438.6'  │ '2'   │ '4.07%'  │ '-'     │
│ 5       │ '06-face-too-far.jpg'   │ 'REJECTED' │ 'Face is too far away'          │ '1024x1024' │ '1256.9'  │ '1'   │ '0.87%'  │ '-'     │
│ 6       │ '07-no-face-noise.jpg'  │ 'REJECTED' │ 'No face detected'              │ '800x800'   │ '51013.6' │ '0'   │ '0.00%'  │ '-'     │
│ 7       │ '08-other-face.jpg'     │ 'REJECTED' │ 'Face is too far away'          │ '900x562'   │ '846.8'   │ '1'   │ '0.77%'  │ '-'     │
│ 8       │ '09-invalid.jpg'        │ 'REJECTED' │ 'Unsupported file format'       │ '-'         │ '-'       │ '-'   │ '-'      │ '-'     │
└─────────┴─────────────────────────┴────────────┴─────────────────────────────────┴─────────────┴───────────┴───────┴──────────┴─────────┘
```

---

## API

| Method | Route | Notes |
|---|---|---|
| `POST` | `/api/upload` | `multipart/form-data`, field `images` (repeatable). Runs the pipeline, stores each file, persists a row. |
| `GET` | `/api/images` | All images, `createdAt` descending. |
| `DELETE` | `/api/images/:id` | Removes the row and the stored object. `204`, or `404` if unknown. |
| `GET` | `/api/health` | Reports database, storage and model status. Useful first stop when something breaks. |

`POST /api/upload` returns both verdicts and per-file errors, so one unusable
file can't sink the rest of the batch:

```json
{
  "images": [
    {
      "id": "e1c9…",
      "originalName": "portrait.jpg",
      "url": "https://<project>.supabase.co/storage/v1/object/public/aragon-uploads/accepted/e1c9….jpg",
      "format": "jpeg",
      "width": 1024,
      "height": 1024,
      "pHash": "b4c3a1…",
      "status": "ACCEPTED",
      "rejectionReason": null,
      "createdAt": "2026-09-01T12:20:31.442Z",
      "message": null,
      "metrics": { "blurVariance": 1181.9, "faceCount": 1, "faceAreaRatio": 0.1049 }
    }
  ],
  "failures": []
}
```

Rejected photos are stored too, so the UI can show the user what was wrong with
which photo. Files that can't be decoded at all have an empty `url` and render as
a placeholder tile.

Deleting removes both the row and the stored object. Public URLs are served
through Supabase's CDN, so a just-deleted image can still be served until its
cache entry expires — uploads set a 5 minute `cacheControl` to bound that, rather
than Supabase's default hour.

---

## Frontend behaviour

- **Optimistic tiles.** Dropped files appear immediately as "Checking…" tiles
  built from local object URLs, then resolve into Accepted or Rejected when the
  response lands. Object URLs are revoked shortly after, so switching to the
  remote image doesn't flash.
- **Deletes** apply instantly and roll back if the request fails.
- **Try again** on a rejected card removes it and reopens the file picker.
- Files over 20MB are filtered client-side, because multer's size limit aborts
  the entire multipart request rather than a single file.

---

## Implementation notes

**`util.isNullOrUndefined` shim.** `@tensorflow/tfjs-node@4.22` still calls
`util.isNullOrUndefined`, removed in Node 22+. Without the shim in
`src/lib/nodeCompat.ts` the native backend throws on its first reduction op.
It has to be imported before `@tensorflow/tfjs-node`, which is why
`lib/tensorflow.ts` exists as the single entrypoint.

**Prisma 7** generates TypeScript sources that import with explicit `.ts`
specifiers, so the server runs through `tsx` (`npm start`) and `tsc` is used for
type checking only (`npm run typecheck`).

**Detector choice.** `ssdMobilenetv1` is the default for accuracy;
`FACE_DETECTOR=tinyFaceDetector` is roughly 2x faster and 30x smaller, but it
missed one of the two faces in the multi-face fixture — which would let a group
photo through as accepted. Prefer the default unless throughput matters more than
correctness. Weights load once at boot and are reused. Validation runs at roughly 40–80ms per photo, sequentially
so each photo can see the ones accepted before it.

## Scripts

| Location | Command | Purpose |
|---|---|---|
| `server` | `npm run dev` | API with reload |
| `server` | `npm start` | API |
| `server` | `npm run typecheck` | Type check |
| `server` | `npm run db:push` | Sync schema to Postgres |
| `server` | `npm run models:fetch` | Download face detector weights |
| `server` | `npm run check:services` | Preflight Postgres + storage |
| `server` | `npx tsx scripts/validate-local.ts <files>` | Pipeline on local files |
| `client` | `npm run dev` | Vite dev server |
| `client` | `npm run build` | Type check + production build |
| `client` | `npm run lint` | ESLint |
