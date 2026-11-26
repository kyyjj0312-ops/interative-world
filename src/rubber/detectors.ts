import { FaceLandmarker, FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision'

export type Detection = { face: NormalizedLandmark[] | null; hands: NormalizedLandmark[][] }

export async function loadDetectors(root: string, worker = false) {
  const files = await FilesetResolver.forVisionTasks(`${root}wasm`, worker)
  const faceOptions = {
    baseOptions: { modelAssetPath: `${root}face_landmarker.task`, delegate: 'GPU' as 'GPU' | 'CPU' },
    runningMode: 'VIDEO' as const, numFaces: 1,
    minFaceDetectionConfidence: .5, minFacePresenceConfidence: .5, minTrackingConfidence: .5,
    outputFaceBlendshapes: false, outputFacialTransformationMatrixes: false,
  }
  const handOptions = {
    baseOptions: { modelAssetPath: `${root}hand_landmarker.task`, delegate: 'GPU' as 'GPU' | 'CPU' },
    runningMode: 'VIDEO' as const, numHands: 2,
    minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5,
  }
  const face = await FaceLandmarker.createFromOptions(files, faceOptions).catch(() => {
    faceOptions.baseOptions.delegate = 'CPU'
    return FaceLandmarker.createFromOptions(files, faceOptions)
  })
  try {
    const hands = await HandLandmarker.createFromOptions(files, handOptions).catch(() => {
      handOptions.baseOptions.delegate = 'CPU'
      return HandLandmarker.createFromOptions(files, handOptions)
    })
    return {
      detect(frame: HTMLVideoElement | ImageBitmap, now: number): Detection {
        return {
          face: face.detectForVideo(frame, now).faceLandmarks[0] ?? null,
          hands: hands.detectForVideo(frame, now).landmarks,
        }
      },
      close() { face.close(); hands.close() },
    }
  } catch (error) {
    face.close()
    throw error
  }
}

export type Detectors = Awaited<ReturnType<typeof loadDetectors>>
export type WorkerRequest = { type: 'initialize'; root: string } | { type: 'detect'; frame: ImageBitmap; now: number; epoch: number }
export type WorkerReply = { type: 'ready' } | { type: 'error'; message: string } | { type: 'result'; data: Detection; epoch: number }
