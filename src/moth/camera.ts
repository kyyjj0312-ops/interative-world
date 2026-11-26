import type { Mouth, Reply, Request, Vision } from './vision.ts'

const root = new URL(`${import.meta.env.BASE_URL}mediapipe/`, location.href).href

export class FaceCamera {
  private worker: Worker | null = null
  private direct: Vision | null = null
  private cancel: (() => void) | null = null
  private ended = false
  private busy = false
  private lastFrame = -1
  private lastTime = -Infinity
  private fallback: Promise<void> | null = null

  private readonly receive: (mouth: Mouth | null) => void
  private readonly fail: (error: unknown) => void

  constructor(receive: (mouth: Mouth | null) => void, fail: (error: unknown) => void) {
    this.receive = receive
    this.fail = fail
  }

  async start() {
    if (typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && typeof createImageBitmap === 'function') {
      try { await this.startWorker(); return }
      catch { this.stopWorker() }
    }
    if (!this.ended) await this.startDirect()
  }

  private stopWorker() {
    this.worker?.terminate()
    this.worker = null
    this.busy = false
  }

  private startDirect() {
    return this.fallback ??= import('./vision.ts').then(async ({ loadMouth }) => {
      if (this.ended) return
      const detector = await loadMouth(root, false)
      if (this.ended) detector.close()
      else this.direct = detector
    })
  }

  private recover(worker: Worker) {
    if (this.ended || this.worker !== worker) return
    this.stopWorker()
    void this.startDirect().catch(this.fail)
  }

  private startWorker() {
    return new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' })
      this.worker = worker
      let ready = false
      const fail = (message: string) => {
        if (ready) { this.recover(worker); return }
        clearTimeout(timeout)
        this.cancel = null
        reject(new Error(message))
      }
      const timeout = window.setTimeout(() => fail('Face model timed out'), 20000)
      this.cancel = () => fail('Face session closed')
      worker.onerror = event => { event.preventDefault(); fail(event.message) }
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (this.worker !== worker) return
        if ('ready' in data) {
          ready = true
          clearTimeout(timeout)
          this.cancel = null
          resolve()
        } else if ('error' in data) fail(data.error)
        else {
          this.busy = false
          this.receive(data.mouth)
        }
      }
      worker.postMessage({ root } satisfies Request)
    })
  }

  update(video: HTMLVideoElement, now: number) {
    if (this.ended || this.busy || video.readyState < 2 || !video.videoWidth ||
        video.currentTime === this.lastFrame || now - this.lastTime < (this.direct ? 77 : 40)) return
    const worker = this.worker
    if (!worker && !this.direct) return
    this.lastFrame = video.currentTime
    this.lastTime = now
    if (!worker) {
      try { this.receive(this.direct!.detect(video, now)) }
      catch (error) { this.fail(error) }
      return
    }
    this.busy = true
    const ratio = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight))
    void createImageBitmap(video, {
      resizeWidth: Math.max(1, Math.round(video.videoWidth * ratio)),
      resizeHeight: Math.max(1, Math.round(video.videoHeight * ratio)),
    }).then(frame => {
      if (worker !== this.worker) { frame.close(); return }
      try { worker.postMessage({ frame, now } satisfies Request, [frame]) }
      catch { frame.close(); this.recover(worker) }
    }, () => this.recover(worker))
  }

  close() {
    this.ended = true
    this.cancel?.()
    this.stopWorker()
    this.direct?.close()
    this.direct = null
  }
}
