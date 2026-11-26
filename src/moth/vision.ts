import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

export type Point = { x: number; y: number }
export type Mouth = { center: Point; outline: Point[]; face: Point[]; openness: number; width: number }
export type Request = { root: string } | { frame: ImageBitmap; now: number }
export type Reply = { ready: true } | { mouth: Mouth | null } | { error: string }

const innerLip = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]
const faceOval = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152,
  148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]

export async function loadMouth(root: string, worker: boolean) {
  const files = await FilesetResolver.forVisionTasks(root + 'wasm', worker)
  const detector = await FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: root + 'face_landmarker.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
  })
  return {
    detect(frame: HTMLVideoElement | ImageBitmap, now: number): Mouth | null {
      const points = detector.detectForVideo(frame, now).faceLandmarks[0]
      if (!points) return null
      const aspect = 'videoWidth' in frame ? frame.videoWidth / frame.videoHeight : frame.width / frame.height
      const span = (a: number, b: number) => Math.hypot(
        (points[a].x - points[b].x) * aspect, points[a].y - points[b].y,
        (points[a].z - points[b].z) * aspect)
      const ratio = span(13, 14) / Math.max(.001, span(61, 291))
      const upper = points[13], lower = points[14]
      return {
        center: { x: (upper.x + lower.x) / 2, y: (upper.y + lower.y) / 2 },
        outline: innerLip.map(index => ({ x: points[index].x, y: points[index].y })),
        face: faceOval.map(index => ({ x: points[index].x, y: points[index].y })),
        openness: Math.max(0, Math.min(1, (ratio - .035) / .67)),
        width: Math.hypot(points[78].x - points[308].x, (points[78].y - points[308].y) / aspect),
      }
    },
    close: () => detector.close(),
  }
}
export type Vision = Awaited<ReturnType<typeof loadMouth>>
