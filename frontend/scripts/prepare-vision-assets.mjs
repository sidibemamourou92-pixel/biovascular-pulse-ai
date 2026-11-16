#!/usr/bin/env node
/**
 * Self-hosts the browser vision runtime so no request ever leaves our origin:
 *   1. copies the MediaPipe Tasks Vision ES-module WASM runtime from node_modules
 *   2. downloads the Face Landmarker model once, verified against a pinned SHA-256
 * Output: public/vision/ (git-ignored, regenerated on demand).
 * Runs automatically before `npm run dev` and `npm run build`.
 */
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'public', 'vision')
const wasmSrc = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')

// ES-module variant (SIMD is required by modern browsers and assumed by the loader).
const WASM_FILES = ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']

const MODEL = {
  file: 'face_landmarker.task',
  url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  sha256: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff',
  bytes: 3758596,
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')

async function exists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

async function copyWasm() {
  await mkdir(join(outDir, 'wasm'), { recursive: true })
  for (const file of WASM_FILES) {
    const src = join(wasmSrc, file)
    if (!(await exists(src))) throw new Error(`Missing ${src}. Run npm install first.`)
    await copyFile(src, join(outDir, 'wasm', file))
  }
}

async function ensureModel() {
  const target = join(outDir, MODEL.file)
  if (await exists(target)) {
    if (sha256(await readFile(target)) === MODEL.sha256) return 'cached'
    console.warn(`[vision] ${MODEL.file} checksum mismatch — downloading again`)
  }
  const response = await fetch(MODEL.url)
  if (!response.ok) throw new Error(`Model download failed: HTTP ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  const digest = sha256(data)
  if (digest !== MODEL.sha256 || data.length !== MODEL.bytes) {
    throw new Error(`Model checksum mismatch (got ${digest}, ${data.length} bytes). Refusing to use it.`)
  }
  const tmp = `${target}.download`
  await writeFile(tmp, data)
  await rename(tmp, target)
  return 'downloaded'
}

await mkdir(outDir, { recursive: true })
await copyWasm()
const model = await ensureModel()
console.log(`[vision] runtime copied, model ${model} → public/vision/`)
