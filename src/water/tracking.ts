import { FilesetResolver, HandLandmarker, type HandLandmarkerResult } from '@mediapipe/tasks-vision'

export type WaterPoint = { x: number; y: number }
export type Finger = {
  position: WaterPoint
  target: WaterPoint
  active: boolean
  fresh: boolean
}

const TIP_IDS = [4, 8, 12, 16, 20] as const
const assetRoot = `${import.meta.env.BASE_URL}mediapipe/`

/** Match spatial hand identities, since result order and handedness can change. */
export class HandTracking {
  readonly fingers: Finger[] = Array.from({ length: 10 }, () => ({
    position: { x: .5, y: .5 }, target: { x: .5, y: .5 }, active: false, fresh: true,
  }))
  handCount = 0
  private detector: HandLandmarker | null = null
  private wrists: (WaterPoint | null)[] = [null, null]
  private lastFrame = -1
  private lastInference = -Infinity
  private lastSeen = -Infinity

  async initialize() {
    if (this.detector) return
    const files = await FilesetResolver.forVisionTasks(`${assetRoot}wasm`)
    const options = {
      baseOptions: { modelAssetPath: `${assetRoot}hand_landmarker.task`, delegate: 'GPU' as 'GPU' | 'CPU' },
      runningMode: 'VIDEO' as const,
      numHands: 2,
      minHandDetectionConfidence: .5,
      minHandPresenceConfidence: .5,
      minTrackingConfidence: .5,
    }
    try {
      this.detector = await HandLandmarker.createFromOptions(files, options)
    } catch {
      options.baseOptions.delegate = 'CPU'
      this.detector = await HandLandmarker.createFromOptions(files, options)
    }
  }

  update(video: HTMLVideoElement, now: number, width: number, height: number) {
    if (!this.detector || video.readyState < 2) return
    // Never infer twice on one frame; leave time for rendering between inferences.
    if (video.currentTime !== this.lastFrame && now - this.lastInference >= 1000 / 30) {
      this.lastFrame = video.currentTime
      this.lastInference = now
      this.accept(this.detector.detectForVideo(video, now), video, width, height)
      this.lastSeen = now
    }
    if (now - this.lastSeen > 220) this.reset()
  }

  private accept(result: HandLandmarkerResult, video: HTMLVideoElement, width: number, height: number) {
    const hands = result.landmarks.slice(0, 2)
    this.handCount = hands.length
    const nextWrists = hands.map(hand => ({ x: hand[0].x, y: hand[0].y }))
    const distance = (slot: number, hand: number) => this.wrists[slot]
      ? Math.hypot(this.wrists[slot]!.x - nextWrists[hand].x, this.wrists[slot]!.y - nextWrists[hand].y)
      : .7
    let assignments: number[] = []
    if (hands.length === 2) {
      assignments = distance(0, 0) + distance(1, 1) <= distance(0, 1) + distance(1, 0) ? [0, 1] : [1, 0]
    } else if (hands.length === 1) assignments = [distance(0, 0) <= distance(1, 0) ? 0 : 1]

    const scale = Math.max(width / video.videoWidth, height / video.videoHeight)
    const drawnWidth = video.videoWidth * scale, drawnHeight = video.videoHeight * scale
    const used = new Set(assignments)
    for (let slot = 0; slot < 2; slot++) {
      if (!used.has(slot)) {
        this.wrists[slot] = null
        this.fingers.slice(slot * 5, slot * 5 + 5).forEach(finger => { finger.active = false; finger.fresh = true })
      }
    }
    hands.forEach((hand, index) => {
      const slot = assignments[index]
      const jumped = distance(slot, index) > .22
      this.wrists[slot] = nextWrists[index]
      TIP_IDS.forEach((id, fingerIndex) => {
        const finger = this.fingers[slot * 5 + fingerIndex]
        // Same mirrored object-fit: cover mapping as the refraction shader.
        const x = ((1 - hand[id].x) * drawnWidth - (drawnWidth - width) / 2) / width
        const y = 1 - (hand[id].y * drawnHeight - (drawnHeight - height) / 2) / height
        finger.fresh ||= !finger.active || jumped || Math.hypot(x - finger.target.x, y - finger.target.y) > .2
        finger.target = { x, y }
        finger.active = x >= 0 && x <= 1 && y >= 0 && y <= 1
      })
    })
  }

  reset() {
    this.handCount = 0
    this.wrists = [null, null]
    this.lastFrame = -1
    this.lastSeen = -Infinity
    this.fingers.forEach(finger => { finger.active = false; finger.fresh = true })
  }

  dispose() { this.detector?.close(); this.detector = null; this.reset() }
}
