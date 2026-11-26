import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import type { Detection, Detectors, WorkerReply, WorkerRequest } from './detectors.ts'
import type { Point } from './model.ts'

export type TrackedHand = {
  visible: boolean; pinched: boolean; pressed: boolean
  point: Point; wrist: Point | null; landmarks: NormalizedLandmark[]
}
const root = `${import.meta.env.BASE_URL}mediapipe/`

export class RubberTracking {
  face: NormalizedLandmark[] | null = null
  readonly hands: TrackedHand[] = Array.from({ length: 2 }, () => ({
    visible: false, pinched: false, pressed: false, point: { x: .5, y: .5 }, wrist: null, landmarks: [],
  }))
  private worker: Worker | null = null
  private detectors: Detectors | null = null
  private ready = false
  private busy = false
  private captureFailures = 0
  private epoch = 0
  private lifetime = 0
  private pending: Detection | null = null
  private failure: unknown = null
  private cancelStartup: (() => void) | null = null
  private lastVideoTime = -1
  private lastInference = -Infinity
  private lastResult = -Infinity
  private loading: Promise<void> | null = null

  initialize() {
    if (this.ready) return Promise.resolve()
    if (this.loading) return this.loading
    const lifetime = this.lifetime
    const loading = this.load(lifetime)
    this.loading = loading
    void loading.finally(() => { if (this.loading === loading) this.loading = null }).catch(() => {})
    return loading
  }

  private async load(lifetime: number) {
    if (typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && typeof createImageBitmap === 'function') {
      try { await this.openWorker() }
      catch { if (lifetime === this.lifetime) await this.loadFallback(lifetime) }
    } else await this.loadFallback(lifetime)
    if (lifetime !== this.lifetime) throw new Error('Tracking initialization cancelled')
    this.ready = true
  }

  private async loadFallback(lifetime: number) {
    const { loadDetectors } = await import('./detectors.ts')
    if (lifetime !== this.lifetime) return
    const detectors = await loadDetectors(root)
    if (lifetime === this.lifetime) this.detectors = detectors
    else detectors.close()
  }

  private openWorker() {
    return new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL('./tracking.worker.ts', import.meta.url), { type: 'module' })
      this.worker = worker
      const fail = (error: string) => {
        if (this.worker !== worker) return
        clearTimeout(timeout)
        if (this.cancelStartup) {
          worker.terminate(); this.worker = null
          this.cancelStartup = null
          reject(new Error(error))
        } else this.fallbackFromWorker(worker)
      }
      const timeout = window.setTimeout(() => fail('Tracking worker initialization timed out'), 20000)
      this.cancelStartup = () => fail('Tracking initialization cancelled')
      worker.onerror = event => fail(event.message)
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (this.worker !== worker) return
        if (data.type === 'ready') {
          clearTimeout(timeout); this.cancelStartup = null; resolve()
        } else if (data.type === 'error') fail(data.message)
        else {
          this.busy = false
          if (data.epoch === this.epoch) this.pending = data.data
        }
      }
      const request: WorkerRequest = { type: 'initialize', root: new URL(root, location.href).href }
      worker.postMessage(request)
    })
  }

  private fallbackFromWorker(worker: Worker) {
    if (this.worker !== worker) return
    worker.terminate(); this.worker = null; this.busy = false
    const lifetime = this.lifetime
    void this.loadFallback(lifetime).catch(reason => { if (lifetime === this.lifetime) this.failure = reason })
  }

  private submit(worker: Worker, video: HTMLVideoElement, now: number) {
    const epoch = this.epoch
    this.busy = true
    void createImageBitmap(video).then(frame => {
      if (this.worker === worker && this.epoch === epoch) {
        const request: WorkerRequest = { type: 'detect', frame, now, epoch }
        try {
          worker.postMessage(request, [frame]); this.captureFailures = 0
          return
        } catch { this.fallbackFromWorker(worker) }
      }
      frame.close()
      if (this.worker === worker) this.busy = false
    }, () => {
      if (this.worker !== worker) return
      this.busy = false
      if (epoch === this.epoch && ++this.captureFailures >= 3) this.fallbackFromWorker(worker)
    })
  }

  update(video: HTMLVideoElement, now: number, videoFrame = video.currentTime) {
    if (this.failure) throw this.failure
    if (!this.ready || video.readyState < 2) return false
    if (now - this.lastResult > 250) this.hands.forEach(hand => { hand.visible = false; hand.pinched = false; hand.pressed = false })
    if (!this.busy && videoFrame !== this.lastVideoTime && now - this.lastInference >= 1000 / 24) {
      this.lastInference = now; this.lastVideoTime = videoFrame
      // Only one frame is allowed in flight. Always take the newest available frame.
      if (this.worker) this.submit(this.worker, video, now)
      else if (this.detectors) this.pending = this.detectors.detect(video, now)
    }
    const data = this.pending
    if (!data) return false
    this.pending = null
    this.face = data.face
    const result = data.hands
    const distance = (slot: number, index: number) => this.hands[slot].wrist
      ? Math.hypot(this.hands[slot].wrist!.x - result[index][0].x, this.hands[slot].wrist!.y - result[index][0].y) : .8
    const slots = result.length === 2
      ? distance(0, 0) + distance(1, 1) <= distance(0, 1) + distance(1, 0) ? [0, 1] : [1, 0]
      : result.length ? [distance(0, 0) <= distance(1, 0) ? 0 : 1] : []
    this.hands.forEach((hand, index) => {
      hand.pressed = false
      if (!slots.includes(index)) { hand.visible = false; hand.pinched = false; hand.wrist = null; hand.landmarks = [] }
    })
    result.forEach((landmarks, index) => {
      const hand = this.hands[slots[index]]
      const changedIdentity = distance(slots[index], index) > .28
      const pixelDistance = (a: number, b: number) => Math.hypot((landmarks[a].x - landmarks[b].x) * video.videoWidth, (landmarks[a].y - landmarks[b].y) * video.videoHeight)
      const palm = Math.max(pixelDistance(5, 17), pixelDistance(0, 9), 12)
      const wasPinched = hand.pinched && !changedIdentity
      // Relative to palm size, with hysteresis to prevent a noisy release.
      hand.pinched = pixelDistance(4, 8) / palm < (wasPinched ? .48 : .29)
      hand.pressed = hand.pinched && !wasPinched
      hand.point = { x: 1 - (landmarks[4].x + landmarks[8].x) / 2, y: 1 - (landmarks[4].y + landmarks[8].y) / 2 }
      hand.visible = true; hand.wrist = { x: landmarks[0].x, y: landmarks[0].y }; hand.landmarks = landmarks
    })
    this.lastResult = now
    return true
  }

  reset() {
    this.epoch++; this.pending = null; this.captureFailures = 0
    this.face = null; this.lastVideoTime = -1; this.lastResult = -Infinity
    this.hands.forEach(hand => { hand.visible = false; hand.pinched = false; hand.pressed = false; hand.wrist = null; hand.landmarks = [] })
  }

  dispose() {
    this.lifetime++; this.cancelStartup?.()
    this.worker?.terminate(); this.detectors?.close()
    this.worker = null; this.detectors = null; this.loading = null
    this.ready = false; this.busy = false; this.failure = null; this.reset()
  }
}
