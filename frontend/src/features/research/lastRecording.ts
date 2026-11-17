/**
 * The most recent recording of this browser tab, kept in memory only so the
 * research workspace can re-analyse it. It is lost on reload and never stored.
 */
import type { TraceSample } from '../analysis/traces'

export interface RememberedRecording {
  samples: readonly TraceSample[]
  sourceFps: number | null
  recordedAt: string
}

let last: RememberedRecording | null = null

export function rememberRecording(recording: RememberedRecording): void {
  last = recording
}

export function lastRecording(): RememberedRecording | null {
  return last
}

export function forgetRecording(): void {
  last = null
}
