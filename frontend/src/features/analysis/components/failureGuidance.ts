import type { FailureReason } from '../signal/heartRate'

/** What to change before trying again, per failure reason. */
export const FAILURE_GUIDANCE: Record<FailureReason, string> = {
  insufficient_duration: 'Record for at least 30 seconds and keep your face inside the guide the whole time.',
  no_signal: 'Check that your face is lit from the front and that the camera image is not frozen.',
  excessive_motion: 'Rest your arms, lean back against a chair and keep your head still while recording.',
  low_signal_quality:
    'Use brighter, even light on your face (a window or lamp in front of you), move a little closer to the camera and avoid light behind you.',
  unstable_estimate: 'Sit still and breathe normally for a minute before recording, then try again.',
}
