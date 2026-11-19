/**
 * Parse the "Raw colour samples (CSV)" export of the live analysis back into
 * trace samples, entirely in the browser (the file is never uploaded).
 */
import type { TraceSample } from '../analysis/traces'

export const SAMPLES_HEADER = 't_ms,valid,r,g,b,bg_r,bg_g,bg_b,face_cx_px,face_cy_px,face_width_px,landmarks_fresh'
export const MAX_SAMPLES = 60 * 60 * 30 // one hour at 30 frames per second

export type SamplesFileErrorCode = 'not-samples' | 'empty' | 'too-long' | 'bad-row' | 'order' | 'too-large'

/** `message` is English; `code` and `vars` let the interface show it in the user's language. */
export class SamplesFileError extends Error {
  constructor(
    message: string,
    readonly code: SamplesFileErrorCode = 'not-samples',
    readonly vars?: Record<string, number>,
  ) {
    super(message)
  }
}

export function parseSamplesCsv(text: string): TraceSample[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '' && !l.startsWith('#'))
  if (lines.length === 0 || lines[0].trim() !== SAMPLES_HEADER) {
    throw new SamplesFileError(
      'This is not a colour-samples file. Use “Raw colour samples (CSV)” exported from Live analysis.',
      'not-samples',
    )
  }
  const rows = lines.slice(1)
  if (rows.length < 2) throw new SamplesFileError('The file contains no samples.', 'empty')
  if (rows.length > MAX_SAMPLES) throw new SamplesFileError('The file is too long (more than one hour of samples).', 'too-long')
  let previous = -Infinity
  return rows.map((line, i) => {
    const f = line.split(',')
    const v = f.map(Number)
    if (f.length !== 12 || v.some((x) => !Number.isFinite(x))) {
      throw new SamplesFileError(`Line ${i + 2} is not a valid sample row.`, 'bad-row', { line: i + 2 })
    }
    if (v[0] <= previous) throw new SamplesFileError(`Timestamps must increase (line ${i + 2}).`, 'order', { line: i + 2 })
    previous = v[0]
    return {
      t: v[0],
      valid: v[1] === 1,
      r: v[2],
      g: v[3],
      b: v[4],
      bgR: v[5],
      bgG: v[6],
      bgB: v[7],
      cx: v[8],
      cy: v[9],
      width: v[10],
      fresh: v[11] === 1,
    }
  })
}
