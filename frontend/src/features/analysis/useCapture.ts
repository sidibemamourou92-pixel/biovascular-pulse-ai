import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react'

import { CaptureController, defaultCaptureDeps, type CaptureDeps } from './controller'

/** Override in tests to inject a fake camera, frame source and engine. */
export const CaptureDepsContext = createContext<() => CaptureDeps>(defaultCaptureDeps)

export function useCaptureController() {
  const makeDeps = useContext(CaptureDepsContext)
  const [controller] = useState(() => new CaptureController(makeDeps()))
  // Release camera and worker when the page unmounts. dispose() is reversible,
  // so React StrictMode's mount → unmount → mount cycle is safe.
  useEffect(() => () => controller.dispose(), [controller])
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  return { controller, snapshot }
}
