import { loadDetectors, type Detectors, type WorkerReply, type WorkerRequest } from './detectors.ts'

// MediaPipe 1.2.3 clears ModuleFactory after initializing each task. Restore
// the loader's export on every import, including cached imports for task two.
const scope = self as typeof self & {
  import?: (url: string) => Promise<void>
  ModuleFactory?: unknown
}
scope.import = async url => {
  const module = await import(/* @vite-ignore */ url)
  scope.ModuleFactory = module.default
}

let detectors: Detectors | undefined
const send = (message: WorkerReply) => self.postMessage(message)

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  if (data.type === 'initialize') {
    try {
      detectors = await loadDetectors(data.root, true)
      send({ type: 'ready' })
    } catch (error) {
      send({ type: 'error', message: String(error) })
    }
    return
  }

  try {
    if (!detectors) throw new Error('Tracking worker is not ready')
    send({ type: 'result', data: detectors.detect(data.frame, data.now), epoch: data.epoch })
  } catch (error) {
    send({ type: 'error', message: String(error) })
  } finally {
    data.frame.close()
  }
}
