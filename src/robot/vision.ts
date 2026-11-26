import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { handSignal, type Signal } from './model.ts'

export async function loadVision(root: string, worker: boolean) {
  const files = await FilesetResolver.forVisionTasks(root + 'wasm', worker)
  const options = {
    baseOptions: { modelAssetPath: root + 'hand_landmarker.task', delegate: 'GPU' as 'GPU' | 'CPU' },
    runningMode: 'VIDEO' as const,
    numHands: 1,
  }
  const detector = await HandLandmarker.createFromOptions(files, options).catch(() => {
    options.baseOptions.delegate = 'CPU'
    return HandLandmarker.createFromOptions(files, options)
  })
  return {
    detect(frame: HTMLVideoElement | ImageBitmap, now: number) {
      const result = detector.detectForVideo(frame, now)
      const points = result.landmarks[0]
      if (!points) return null
      const aspect = 'videoWidth' in frame ? frame.videoWidth / frame.videoHeight : frame.width / frame.height
      return { ...handSignal(points, aspect), confidence: result.handedness[0]?.[0]?.score }
    },
    close() { detector.close() },
  }
}

export type Vision = Awaited<ReturnType<typeof loadVision>>
export type Request = { root: string } | { frame: ImageBitmap; now: number }
export type Reply = { ready: true } | { signal: Signal | null } | { error: string }
