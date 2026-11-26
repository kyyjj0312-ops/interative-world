import type { CameraResult, Hand, Mask } from './model.ts'
import type { Reply, Request, Segmenter } from './segmenter.ts'

const root = new URL(`${import.meta.env.BASE_URL}mediapipe/`, location.href).href

export class HumanSegmentation {
  private worker: Worker | null = null
  private workerReady = false
  private fallback: Segmenter | null = null
  private scratch = document.createElement('canvas')
  private context = this.scratch.getContext('2d')!
  private busy = false
  private closed = false
  private lastError = ''
  private lastFrame = -1
  private lastTime = -Infinity
  private cancelStart: (() => void) | null = null
  private fallbackLoading: Promise<void> | null = null
  mask: Mask | null = null
  maskAt = -Infinity
  hands: Hand[] = []
  handAt = -Infinity

  private accept({ mask, hands }: CameraResult) {
    const receivedAt = performance.now()
    this.mask = mask
    this.maskAt = receivedAt
    if (!hands.length) return
    this.hands = hands
    this.handAt = receivedAt
  }

  async start() {
    try {
      if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function' || typeof createImageBitmap !== 'function') {
        throw new Error('Segmentation worker is unavailable')
      }
      await this.startWorker()
    } catch (error) {
      if (this.closed) throw error
      this.worker?.terminate()
      this.worker = null
      await this.startFallback()
    }
  }

  private startFallback() {
    return this.fallbackLoading ??= import('./segmenter.ts').then(async ({ openSegmenter }) => {
      if (this.closed) return
      const segmenter = await openSegmenter(root, false)
      if (this.closed) segmenter.close()
      else this.fallback = segmenter
    })
  }

  private startWorker() {
    return new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL('./segmenter.worker.ts', import.meta.url), { type: 'module' })
      this.worker = worker
      let ready = false
      const finish = () => { clearTimeout(timeout); this.cancelStart = null }
      const fail = (message: string) => {
        finish()
        if (this.worker !== worker) return
        if (!ready) reject(new Error(message))
        else this.switchToFallback(worker)
      }
      const timeout = window.setTimeout(() => fail('Segmentation initialization timed out'), 20000)
      this.cancelStart = () => fail('Segmentation cancelled')
      worker.onerror = event => fail(event.message)
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (this.worker !== worker) return
        if ('ready' in data) { ready = true; this.workerReady = true; finish(); resolve() }
        else if ('error' in data) fail(data.error)
        else {
          this.busy = false
          this.accept(data)
        }
      }
      worker.postMessage({ root } satisfies Request)
    })
  }

  private switchToFallback(worker: Worker) {
    if (this.worker !== worker) return
    worker.terminate()
    this.worker = null
    this.workerReady = false
    this.busy = false
    void this.startFallback().catch(error => { this.lastError = String(error) })
  }

  update(video: HTMLVideoElement, now: number) {
    if (this.lastError) throw new Error(this.lastError)
    if (this.closed || this.busy || (!this.workerReady && !this.fallback) || video.readyState < 2 ||
      video.currentTime === this.lastFrame || now - this.lastTime < 54) return
    this.lastFrame = video.currentTime
    this.lastTime = now
    const scale = 416 / Math.max(video.videoWidth, video.videoHeight)
    const width = Math.max(1, Math.round(video.videoWidth * scale))
    const height = Math.max(1, Math.round(video.videoHeight * scale))
    const worker = this.worker
    if (worker) {
      this.busy = true
      void createImageBitmap(video, { resizeWidth: width, resizeHeight: height, resizeQuality: 'low' }).then(frame => {
        if (this.worker !== worker) { frame.close(); return }
        try { worker.postMessage({ frame, time: now } satisfies Request, [frame]) }
        catch { frame.close(); this.switchToFallback(worker) }
      }, () => this.switchToFallback(worker))
    } else if (this.fallback) {
      if (this.scratch.width !== width) this.scratch.width = width
      if (this.scratch.height !== height) this.scratch.height = height
      this.context.drawImage(video, 0, 0, width, height)
      this.accept(this.fallback.detect(this.scratch, now))
    }
  }

  close() {
    this.closed = true
    this.cancelStart?.()
    this.worker?.terminate()
    this.fallback?.close()
    this.worker = this.fallback = null
    this.workerReady = false
    this.mask = null
    this.hands = []
    this.handAt = -Infinity
  }
}
