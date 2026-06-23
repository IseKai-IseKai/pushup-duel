// Shim for @mediapipe/pose.
//
// The TF.js pose-detection ESM bundle does `import { Pose } from '@mediapipe/pose'`
// for its BlazePose (MediaPipe) detector — which Pushup Duel never uses; we run
// MoveNet only. The real module is a Closure-compiled IIFE with no ES exports,
// so Vite 8 / rolldown fails to resolve the named `Pose` import. This shim
// satisfies that import without bundling all of MediaPipe.
export class Pose {
  constructor() {
    throw new Error('MediaPipe BlazePose is not bundled (Pushup Duel uses MoveNet only).')
  }
}

export default { Pose }
