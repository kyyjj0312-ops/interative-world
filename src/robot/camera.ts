import type { Signal } from './model.ts'
import type { Reply, Request, Vision } from './vision.ts'

const root = new URL(`${import.meta.env.BASE_URL}mediapipe/`, location.href).href

export class CameraTracking {
  signal: Signal | null = null
  received = -Infinity
  latency: number | null = null
  error = ''
  private worker: Worker | null = null
  private direct: Vision | null = null
  private closed = false
  private busy = false
  private lastFrame = -1
  private lastTime = -Infinity
  private cancelStart: (() => void) | null = null
  private fallback: Promise<void> | null = null

  async start() {
    if (typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && typeof createImageBitmap === 'function') {
      try { await this.openWorker(); return }
      catch {
        if (this.closed) return
        this.worker?.terminate(); this.worker = null
      }
    }
    await this.openFallback()
  }

  private openFallback() {
    return this.fallback ??= import('./vision.ts').then(async ({ loadVision }) => {
      if (this.closed) return
      const vision = await loadVision(root, false)
      if (this.closed) vision.close()
      else this.direct = vision
    })
  }

  private switchToFallback(worker: Worker) {
    if (this.worker !== worker || this.closed) return
    worker.terminate(); this.worker = null; this.busy = false
    void this.openFallback().catch(error => { this.error = String(error) })
  }

  private openWorker() {
    return new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' })
      this.worker = worker
      let ready = false
      const fail = (message: string) => {
        clearTimeout(timeout); this.cancelStart = null
        if (!ready) reject(new Error(message))
        else this.switchToFallback(worker)
      }
      const timeout = window.setTimeout(() => fail('Hand model timed out'), 20000)
      this.cancelStart = () => fail('Hand tracking cancelled')
      worker.onerror = event => fail(event.message)
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (worker !== this.worker) return
        if ('ready' in data) { ready = true; clearTimeout(timeout); this.cancelStart = null; resolve() }
        else if ('error' in data) fail(data.error)
        else { this.busy = false; this.accept(data.signal) }
      }
      worker.postMessage({ root } satisfies Request)
    })
  }

  private accept(signal: Signal | null) {
    this.latency = Math.max(0, performance.now() - this.lastTime)
    this.signal = signal
    if (signal) this.received = performance.now()
  }

  update(video: HTMLVideoElement, now: number) {
    if (this.closed || this.busy || video.readyState < 2 ||
        video.currentTime === this.lastFrame || now - this.lastTime < 46) return
    this.lastTime = now; this.lastFrame = video.currentTime
    const worker = this.worker
    if (worker) {
      this.busy = true
      const ratio = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight))
      void createImageBitmap(video, { resizeWidth: Math.round(video.videoWidth * ratio), resizeHeight: Math.round(video.videoHeight * ratio) }).then(frame => {
        if (worker !== this.worker) { frame.close(); return }
        try { worker.postMessage({ frame, now } satisfies Request, [frame]) }
        catch { frame.close(); this.switchToFallback(worker) }
      }, () => this.switchToFallback(worker))
    } else if (this.direct) this.accept(this.direct.detect(video, now))
  }

  close() {
    this.closed = true
    this.cancelStart?.()
    this.worker?.terminate(); this.direct?.close()
    this.worker = this.direct = null
  }
}
