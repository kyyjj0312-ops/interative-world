import { loadVision, type Reply, type Request, type Vision } from './vision.ts'

// Reapply the cached factory if MediaPipe retries with the CPU delegate.
const scope = self as typeof self & { import?: (path: string) => Promise<void>; ModuleFactory?: unknown }
scope.import = async path => {
  const module = await import(/* @vite-ignore */ path)
  scope.ModuleFactory = module.default
}
let vision: Vision | undefined
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  let reply: Reply
  try {
    if ('root' in data) {
      vision = await loadVision(data.root, true)
      reply = { ready: true }
    } else {
      reply = { signal: vision?.detect(data.frame, data.now) ?? null }
    }
  } catch (error) {
    reply = { error: String(error) }
  } finally {
    if ('frame' in data) data.frame.close()
  }
  self.postMessage(reply)
}
