import { FilesetResolver, PoseLandmarker, type Landmark, type NormalizedLandmark } from '@mediapipe/tasks-vision'

export type Pose = { image: NormalizedLandmark[]; world: Landmark[] }
export type Request = { root: string } | { frame: ImageBitmap; now: number }
export type Reply = { ready: true } | { pose: Pose | null } | { error: string }

export async function loadPose(root: string, worker: boolean) {
  const files = await FilesetResolver.forVisionTasks(root + 'wasm', worker)
  const detector = await PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: root + 'pose_landmarker_lite.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: .48,
    minPosePresenceConfidence: .45,
    minTrackingConfidence: .5,
  })
  return {
    detect(frame: HTMLVideoElement | ImageBitmap, now: number): Pose | null {
      const { landmarks: [image], worldLandmarks: [world] } = detector.detectForVideo(frame, now)
      return image && world ? { image, world } : null
    },
    close: () => detector.close(),
  }
}
export type Vision = Awaited<ReturnType<typeof loadPose>>
