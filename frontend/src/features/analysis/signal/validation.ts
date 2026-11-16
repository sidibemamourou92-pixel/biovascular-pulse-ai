/**
 * Validation shared by every signal-processing step. Mirrors
 * backend/app/signal/validation.py (same codes and rules).
 */

export const MIN_FS = 10
export const MAX_FS = 240
export const EPS = 1e-12

export type SignalErrorCode =
  | 'shape'
  | 'non_finite'
  | 'sampling_rate'
  | 'band'
  | 'too_short'
  | 'non_positive'
  | 'invalid_output'
  | 'timestamps'
  | 'degenerate'
  | 'no_valid_segment'
  | 'algorithm'
  | 'invalid_window'
  | 'not_converged'

export class SignalValidationError extends Error {
  readonly code: SignalErrorCode

  constructor(code: SignalErrorCode, message: string) {
    super(message)
    this.name = 'SignalValidationError'
    this.code = code
  }
}

/** Three equally long colour channels (column-major RGB traces). */
export type Rgb = readonly [Float64Array, Float64Array, Float64Array]

export function validateFs(fs: number): number {
  if (!Number.isFinite(fs) || fs < MIN_FS || fs > MAX_FS) {
    throw new SignalValidationError('sampling_rate', `Sampling rate must be between ${MIN_FS} and ${MAX_FS} Hz.`)
  }
  return fs
}

export function validateBand(band: readonly [number, number], fs: number): [number, number] {
  const [low, high] = band
  if (!(low > 0 && low < high && high < fs / 2)) {
    throw new SignalValidationError('band', 'Pass band must satisfy 0 < low < high < fs/2.')
  }
  return [low, high]
}

export function mean(x: ArrayLike<number>): number {
  let s = 0
  for (let i = 0; i < x.length; i++) s += x[i]
  return s / x.length
}

/** Population standard deviation (ddof = 0), as numpy's default. */
export function std(x: ArrayLike<number>): number {
  const m = mean(x)
  let s = 0
  for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2
  return Math.sqrt(s / x.length)
}

export function validateRgb(rgb: Rgb, fs: number, minDurationS: number): Rgb {
  if (rgb.length !== 3 || rgb[0].length !== rgb[1].length || rgb[1].length !== rgb[2].length) {
    throw new SignalValidationError('shape', 'RGB traces must have shape (n, 3).')
  }
  for (const channel of rgb) {
    for (let i = 0; i < channel.length; i++) {
      if (!Number.isFinite(channel[i])) {
        throw new SignalValidationError('non_finite', 'RGB traces contain NaN or infinite values.')
      }
    }
  }
  validateFs(fs)
  const needed = Math.ceil(minDurationS * fs)
  if (rgb[0].length < needed) {
    throw new SignalValidationError('too_short', `At least ${minDurationS} s of signal (${needed} samples) is required.`)
  }
  if (rgb.some((c) => mean(c) <= 0)) {
    throw new SignalValidationError('non_positive', 'Each colour channel must have a positive mean.')
  }
  return rgb
}

export function validateOutput(signal: Float64Array, n: number): Float64Array {
  if (signal.length !== n || !signal.every(Number.isFinite)) {
    throw new SignalValidationError('invalid_output', 'Algorithm produced an invalid signal.')
  }
  return signal
}

export function validateTimestamps(t: ArrayLike<number>): void {
  if (t.length < 2) throw new SignalValidationError('timestamps', 'Timestamps must be a finite 1-D array.')
  for (let i = 0; i < t.length; i++) {
    if (!Number.isFinite(t[i])) throw new SignalValidationError('timestamps', 'Timestamps must be finite.')
    if (i > 0 && t[i] <= t[i - 1]) {
      throw new SignalValidationError('timestamps', 'Timestamps must be strictly increasing.')
    }
  }
}
