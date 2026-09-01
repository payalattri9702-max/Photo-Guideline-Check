/**
 * Downloads the face-api detector weights into server/models.
 *
 *   npm run models:fetch          # skips files that already exist
 *   npm run models:fetch -- --force
 *
 * The weights are binaries kept out of git, so a fresh clone needs this once.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE_URL =
  'https://raw.githubusercontent.com/vladmandic/face-api/master/model'

const FILES = [
  'ssd_mobilenetv1_model-weights_manifest.json',
  'ssd_mobilenetv1_model.bin',
  'tiny_face_detector_model-weights_manifest.json',
  'tiny_face_detector_model.bin',
]

const modelsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'models',
)
const force = process.argv.includes('--force')

const exists = (filePath) =>
  fs
    .access(filePath)
    .then(() => true)
    .catch(() => false)

const formatSize = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`

async function download(name) {
  const target = path.join(modelsDir, name)

  if (!force && (await exists(target))) {
    console.log(`skip     ${name} (already present)`)
    return
  }

  const response = await fetch(`${BASE_URL}/${name}`)
  if (!response.ok) {
    throw new Error(`${name}: ${response.status} ${response.statusText}`)
  }

  const body = Buffer.from(await response.arrayBuffer())
  await fs.writeFile(target, body)
  console.log(`download ${name} (${formatSize(body.byteLength)})`)
}

await fs.mkdir(modelsDir, { recursive: true })

for (const name of FILES) {
  await download(name)
}

console.log(`\nModels ready in ${modelsDir}`)
