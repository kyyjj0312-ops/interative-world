import { openSegmenter, type Reply, type Request, type Segmenter } from './segmenter.ts'

const scope = self as typeof self & { postMessage(message: Reply, transfer: Transferable[]): void }
// The ESM loader is cached while MediaPipe clears its factory between tasks.
const loaderScope = self as typeof self & { import?: (url: string) => Promise<void>; ModuleFactory?: unknown }
loaderScope.import = async url => {
  const module = await import(/* @vite-ignore */ url)
  loaderScope.ModuleFactory = module.default
}
let segmenter: Segmenter | undefined
scope.onmessage = async ({ data }: MessageEvent<Request>) => {
  let reply: Reply
  try {
    if ('root' in data) {
      segmenter = await openSegmenter(data.root, true)
      reply = { ready: true }
    } else {
      if (!segmenter) throw new Error('Camera tracking is not ready')
      reply = segmenter.detect(data.frame, data.time)
    }
  } catch (error) {
    reply = { error: String(error) }
  } finally {
    if ('frame' in data) data.frame.close()
  }
  scope.postMessage(reply, 'mask' in reply && reply.mask ? [reply.mask.pixels.buffer as ArrayBuffer] : [])
}
