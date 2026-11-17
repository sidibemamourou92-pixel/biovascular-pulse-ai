/**
 * Systolic-peak detection and inter-beat intervals — mirrors
 * backend/app/signal/peaks.py, which uses scipy.signal.find_peaks. This file
 * replicates find_peaks(x, distance, prominence) exactly: local maxima
 * (plateaus → midpoint), then distance selection by height priority, then
 * topographic prominence. Cross-validated against SciPy on shared fixtures.
 *
 * Camera-derived intervals are pulse intervals (PRV), not ECG R-R intervals.
 */

export const DEFAULT_MIN_PROMINENCE = 0.5 // z-score units

export function peakDistanceSamples(fs: number, bandHighHz: number): number {
  return Math.max(1, Math.ceil(fs / bandHighHz))
}

/** scipy.signal._peak_finding_utils._local_maxima_1d */
function localMaxima(x: ArrayLike<number>): number[] {
  const peaks: number[] = []
  let i = 1
  const iMax = x.length - 1
  while (i < iMax) {
    if (x[i - 1] < x[i]) {
      let ahead = i + 1
      while (ahead < iMax && x[ahead] === x[i]) ahead++
      if (x[ahead] < x[i]) {
        peaks.push(Math.floor((i + ahead - 1) / 2))
        i = ahead
      }
    }
    i++
  }
  return peaks
}

/** scipy.signal._peak_finding_utils._select_by_peak_distance */
function selectByDistance(peaks: number[], x: ArrayLike<number>, distance: number): number[] {
  const d = Math.ceil(distance)
  const keep = new Uint8Array(peaks.length).fill(1)
  const order = peaks.map((_, j) => j).sort((a, b) => x[peaks[a]] - x[peaks[b]] || a - b)
  for (let i = order.length - 1; i >= 0; i--) {
    const j = order[i]
    if (!keep[j]) continue
    for (let k = j - 1; k >= 0 && peaks[j] - peaks[k] < d; k--) keep[k] = 0
    for (let k = j + 1; k < peaks.length && peaks[k] - peaks[j] < d; k++) keep[k] = 0
  }
  return peaks.filter((_, j) => keep[j])
}

/** scipy.signal._peak_finding_utils._peak_prominences (no window). */
export function peakProminence(x: ArrayLike<number>, peak: number): number {
  let leftMin = x[peak]
  for (let i = peak; i >= 0 && x[i] <= x[peak]; i--) if (x[i] < leftMin) leftMin = x[i]
  let rightMin = x[peak]
  for (let i = peak; i < x.length && x[i] <= x[peak]; i++) if (x[i] < rightMin) rightMin = x[i]
  return x[peak] - Math.max(leftMin, rightMin)
}

/** scipy.signal.find_peaks(x, distance=distance, prominence=minProminence) */
export function findPeaks(x: ArrayLike<number>, distance: number, minProminence: number): number[] {
  const spaced = selectByDistance(localMaxima(x), x, distance)
  return spaced.filter((p) => peakProminence(x, p) >= minProminence)
}

export function detectPeaks(
  x: ArrayLike<number>,
  fs: number,
  bandHighHz: number,
  minProminence = DEFAULT_MIN_PROMINENCE,
): number[] {
  return findPeaks(x, peakDistanceSamples(fs, bandHighHz), minProminence)
}

/** Peak times in seconds from the first sample, parabolically interpolated. */
export function refinePeakTimes(x: ArrayLike<number>, peaks: number[], fs: number): Float64Array {
  return Float64Array.from(peaks, (p) => {
    let delta = 0
    if (p > 0 && p < x.length - 1) {
      const a = x[p - 1]
      const b = x[p]
      const c = x[p + 1]
      const denom = a - 2 * b + c
      if (denom < 0) delta = (0.5 * (a - c)) / denom
    }
    return (p + delta) / fs
  })
}

export interface BeatIntervals {
  peakTimesS: Float64Array
  intervalsS: Float64Array
}

export function beatIntervals(
  x: ArrayLike<number>,
  fs: number,
  band: readonly [number, number],
  motion?: ArrayLike<number | boolean>,
  minProminence = DEFAULT_MIN_PROMINENCE,
): BeatIntervals {
  const peaks = detectPeaks(x, fs, band[1], minProminence)
  const times = refinePeakTimes(x, peaks, fs)
  const intervals: number[] = []
  for (let j = 1; j < peaks.length; j++) {
    if (motion && (motion[peaks[j]] || motion[peaks[j - 1]])) continue
    const ibi = times[j] - times[j - 1]
    if (ibi >= 1 / band[1] && ibi <= 1 / band[0]) intervals.push(ibi)
  }
  return { peakTimesS: times, intervalsS: Float64Array.from(intervals) }
}
