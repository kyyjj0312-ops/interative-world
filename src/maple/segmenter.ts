import { FilesetResolver, HandLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision'
import type { CameraResult, Mask, Point } from './model.ts'

export async function openSegmenter(root: string, worker: boolean) {
  const files = await FilesetResolver.forVisionTasks(root + 'wasm', worker)
  const segmenter = await ImageSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetPath: root + 'selfie_segmenter_landscape.tflite', delegate: 'CPU' },
    runningMode: 'VIDEO',
    outputCategoryMask: false,
    outputConfidenceMasks: true,
  })
  const handOptions = {
    baseOptions: { modelAssetPath: root + 'hand_landmarker.task', delegate: 'GPU' as 'GPU' | 'CPU' },
    runningMode: 'VIDEO' as const,
    numHands: 2,
  }
  let handTracker: HandLandmarker
  try {
    handTracker = await HandLandmarker.createFromOptions(files, handOptions).catch(() => {
      handOptions.baseOptions.delegate = 'CPU'
      return HandLandmarker.createFromOptions(files, handOptions)
    })
  } catch (error) {
    segmenter.close()
    throw error
  }
  return {
    detect(input: ImageBitmap | HTMLCanvasElement, time: number) {
      let mask: Mask | null = null
      segmenter.segmentForVideo(input, time, result => {
        // Selfie Segmenter predicts the foreground confidence for each pixel.
        // Threshold it here so hit testing and the flash share the same boundary.
        const output = result.confidenceMasks?.at(-1)
        if (!output) return
        const confidence = output.getAsFloat32Array()
        const pixels = new Uint8Array(confidence.length)
        for (let i = 0; i < confidence.length; i++) pixels[i] = confidence[i] >= .55 ? 1 : 0
        mask = { pixels, width: output.width, height: output.height }
      })
      const hands = handTracker.detectForVideo(input, time).landmarks.map(landmarks => {
        const point = (i: number): Point => ({ x: landmarks[i].x, y: landmarks[i].y })
        const thumbSide = point(5), pinkySide = point(17)
        const fingers = [5, 9, 13, 17, 18, 14, 10, 6].map(point)
        const grip = {
          x: (thumbSide.x + pinkySide.x) / 2,
          y: (thumbSide.y + pinkySide.y) / 2,
        }
        const distance = (a: number, b: number) => {
          const first = landmarks[a], second = landmarks[b]
          return Math.hypot((first.x - second.x) * input.width, (first.y - second.y) * input.height, (first.z - second.z) * input.width)
        }
        let closedFingers = 0
        for (const joint of [5, 9, 13, 17]) {
          // A curled tip is much closer to its knuckle than a straight one.
          const length = distance(joint, joint + 1) + distance(joint + 1, joint + 2) + distance(joint + 2, joint + 3)
          if (length > 0 && distance(joint, joint + 3) / length < .73) closedFingers++
        }
        return { grip, thumbSide, pinkySide, fingers, closedFingers }
      })
      return { mask, hands } satisfies CameraResult
    },
    close() { segmenter.close(); handTracker.close() },
  }
}

export type Segmenter = Awaited<ReturnType<typeof openSegmenter>>
export type Request = { root: string } | { frame: ImageBitmap; time: number }
export type Reply = { ready: true } | { error: string } | CameraResult
