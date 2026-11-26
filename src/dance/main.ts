import './style.css'
import { PoseCamera } from './camera.ts'
import { connections, visible } from './motion.ts'
import { createStage } from './scene.ts'
import type { Pose } from './vision.ts'

document.title = 'HUMANOID DANCE — Vibe Coding Workshop'
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#101219')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="dance">
    <header class="dance-header">
      <a href="./" aria-label="워크숍 홈"><span aria-hidden="true">↖</span> VIBE WORKSHOP</a>
      <span>INTERACTIVE MOTION STUDY</span>
    </header>
    <div class="dance-intro">
      <h1>HUMANOID <em>DANCE</em></h1>
      <p>웹캠 앞에서 몸을 움직여 보세요. <br>휴머노이드가 거울처럼 자세를 따라 합니다.</p>
    </div>
    <section class="dance-stage" id="dance-stage" aria-label="휴머노이드 모션 시연">
      <canvas id="dance-canvas" aria-hidden="true"></canvas>
      <div class="dance-stage-top">
        <span><i aria-hidden="true"></i> MOTION STAGE</span>
        <span id="dance-status" data-state="idle" role="status">STANDBY</span>
      </div>
      <div class="dance-camera">
        <div class="dance-camera-title"><span>CAMERA INPUT</span><span>MIRROR VIEW</span></div>
        <div class="dance-preview">
          <video id="dance-video" muted playsinline hidden aria-label="좌우 반전된 웹캠 영상"></video>
          <canvas id="dance-landmarks" width="320" height="240" aria-hidden="true" hidden></canvas>
          <div id="dance-empty"><span class="dance-camera-icon" aria-hidden="true"></span><span>카메라 꺼짐</span></div>
        </div>
        <button type="button" id="dance-enable" aria-pressed="false">카메라 켜기 <span aria-hidden="true">↗</span></button>
      </div>
      <div class="dance-views" role="group" aria-label="휴머노이드 시점">
        <button type="button" data-angle="0" aria-pressed="true">정면</button>
        <button type="button" data-angle="90" aria-pressed="false">측면</button>
        <button type="button" data-angle="180" aria-pressed="false">후면</button>
      </div>
      <div class="dance-unavailable" id="dance-unavailable" hidden>WebGL 2를 지원하는 브라우저에서 3D 휴머노이드를 볼 수 있어요.</div>
    </section>
    <footer class="dance-footer"><p id="dance-hint" role="status">전신이 보이면 다리도 추적합니다. 상체만 보여도 시연할 수 있어요.</p><span>MEDIAPIPE POSE / THREE.JS</span></footer>
  </main>
`

const get = <T extends HTMLElement>(id: string) => document.getElementById(id)! as T
const stage = get('dance-stage')
const canvas = get<HTMLCanvasElement>('dance-canvas')
const video = get<HTMLVideoElement>('dance-video')
const markers = get<HTMLCanvasElement>('dance-landmarks')
const context = markers.getContext('2d')!
const empty = get('dance-empty')
const status = get('dance-status')
const hint = get('dance-hint')
const button = get<HTMLButtonElement>('dance-enable')
const idleHint = '전신이 보이면 다리도 추적합니다. 상체만 보여도 시연할 수 있어요.'

let view: ReturnType<typeof createStage> | null = null
let stream: MediaStream | null = null
let tracker: PoseCamera | null = null
let session = 0
let mode: 'off' | 'starting' | 'running' = 'off'
let frame = 0, previousTime = 0, lastPose = -Infinity
let moving = true, dirty = true, freshPose = false, disposed = false

function setStatus(text: string, state: string) {
  if (status.textContent !== text) status.textContent = text
  status.dataset.state = state
}

function drawMarkers(pose: Pose | null) {
  const { width, height } = markers
  context.clearRect(0, 0, width, height)
  if (!pose || !video.videoWidth) return
  const scale = Math.min(width / video.videoWidth, height / video.videoHeight)
  const w = video.videoWidth * scale, h = video.videoHeight * scale
  const x = (width - w) / 2, y = (height - h) / 2
  const point = (i: number) => [x + (1 - pose.image[i].x) * w, y + pose.image[i].y * h] as const
  const indices = new Set<number>()
  context.strokeStyle = '#ffd1ad'
  context.fillStyle = '#fff0e8'
  context.lineWidth = 1.35
  context.beginPath()
  for (const [a, b] of connections) {
    if (!visible(pose, a) || !visible(pose, b)) continue
    context.moveTo(...point(a))
    context.lineTo(...point(b))
    indices.add(a)
    indices.add(b)
  }
  context.stroke()
  for (const index of indices) {
    context.beginPath()
    context.arc(...point(index), 2.1, 0, 2 * Math.PI)
    context.fill()
  }
}

function clearPose() {
  freshPose = false
  lastPose = -Infinity
  view?.setPose(null)
  drawMarkers(null)
  dirty = true
}

function acceptPose(pose: Pose | null) {
  if (mode !== 'running' || document.hidden || !pose) return
  const coverage = view?.setPose(pose)
  if (coverage !== 'upper' && coverage !== 'full') return
  freshPose = true
  lastPose = performance.now()
  dirty = true
  setStatus(coverage === 'full' ? 'FULL BODY' : 'UPPER BODY', 'live')
  drawMarkers(pose)
  queue()
}

function queue() {
  if (!frame && !disposed && !document.hidden && view) frame = requestAnimationFrame(render)
}

function render(now: number) {
  frame = 0
  if (!view) return
  const dt = previousTime ? Math.min(.055, (now - previousTime) / 1000) : 1 / 60
  previousTime = now
  if (mode === 'running') {
    tracker?.update(video, now)
    if (freshPose && now - lastPose > 280) {
      clearPose()
      setStatus('SEARCHING', 'waiting')
    }
  }
  if (moving || dirty) {
    moving = view.render(dt)
    dirty = false
  }
  if (moving || mode === 'running') queue()
  else previousTime = 0
}

function syncCamera() {
  const on = mode !== 'off'
  const show = !!stream
  video.hidden = markers.hidden = !show
  empty.hidden = show
  button.setAttribute('aria-pressed', String(on))
  button.innerHTML = on ? '카메라 끄기 <span aria-hidden="true">×</span>' : '카메라 켜기 <span aria-hidden="true">↗</span>'
}

function stopCamera(message = idleHint) {
  session++
  mode = 'off'
  tracker?.close()
  tracker = null
  stream?.getTracks().forEach(track => track.stop())
  stream = null
  video.pause()
  video.srcObject = null
  syncCamera()
  clearPose()
  setStatus('STANDBY', 'idle')
  hint.textContent = message
  queue()
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    stopCamera('보안 연결과 웹캠 접근을 지원하는 브라우저에서 다시 열어주세요.')
    return
  }
  const token = ++session
  const current = () => session === token && !disposed
  const failed = () => { if (current()) stopCamera('자세 추적을 시작할 수 없어요. 카메라를 다시 켜 주세요.') }
  mode = 'starting'
  syncCamera()
  setStatus('STARTING', 'waiting')
  hint.textContent = '웹캠과 자세 추적 모델을 준비하고 있어요.'

  try {
    const camera = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } },
    })
    if (!current()) { camera.getTracks().forEach(track => track.stop()); return }
    stream = camera
    syncCamera()
    const track = camera.getVideoTracks()[0]
    track.addEventListener('ended', () => {
      if (current()) stopCamera('웹캠 연결이 끊겼어요. 카메라를 다시 켜 주세요.')
    }, { once: true })
    track.enabled = !document.hidden
    video.srcObject = camera
    const input = new PoseCamera(pose => { if (current()) acceptPose(pose) }, failed)
    tracker = input
    await Promise.all([video.play(), input.start()])
    if (!current()) return
    mode = 'running'
    setStatus('SEARCHING', 'waiting')
    hint.textContent = idleHint
    queue()
  } catch (error) {
    if (!current()) return
    if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) {
      stopCamera('브라우저에서 웹캠 접근을 허용한 뒤 카메라를 다시 켜 주세요.')
    } else if (error instanceof DOMException && error.name === 'NotFoundError') {
      stopCamera('웹캠을 찾을 수 없어요. 연결 상태를 확인해 주세요.')
    } else failed()
  }
}

button.addEventListener('click', () => {
  if (!view) return
  if (mode === 'off') void startCamera()
  else stopCamera()
})

const viewpoints = [...stage.querySelectorAll<HTMLButtonElement>('[data-angle]')]
let angle = 0
let drag: { pointer: number; x: number } | null = null
function changeView(next: number, selected?: HTMLButtonElement) {
  angle = next
  view?.orbit(angle)
  for (const control of viewpoints) control.setAttribute('aria-pressed', String(control === selected))
  dirty = true
  queue()
}
for (const control of viewpoints) {
  control.addEventListener('click', () => changeView(Number(control.dataset.angle) * Math.PI / 180, control))
}
canvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return
  drag = { pointer: event.pointerId, x: event.clientX }
  canvas.setPointerCapture(event.pointerId)
})
canvas.addEventListener('pointermove', event => {
  if (!drag || drag.pointer !== event.pointerId || drag.x === event.clientX) return
  changeView(angle - (event.clientX - drag.x) * .012)
  drag.x = event.clientX
})
canvas.addEventListener('lostpointercapture', () => { drag = null })

const resize = new ResizeObserver(() => {
  view?.resize(stage.clientWidth, stage.clientHeight)
  dirty = true
  queue()
})
document.addEventListener('visibilitychange', () => {
  stream?.getVideoTracks().forEach(track => { track.enabled = !document.hidden })
  if (document.hidden) {
    cancelAnimationFrame(frame)
    frame = previousTime = 0
    clearPose()
    if (mode === 'running') setStatus('SEARCHING', 'waiting')
  } else queue()
})
function webglUnavailable() {
  button.disabled = true
  for (const control of viewpoints) control.disabled = true
  get('dance-unavailable').hidden = false
}
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault()
  stopCamera()
  view?.dispose()
  view = null
  webglUnavailable()
})
window.addEventListener('pagehide', () => {
  disposed = true
  cancelAnimationFrame(frame)
  stopCamera()
  resize.disconnect()
  view?.dispose()
  view = null
})
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })

try {
  view = createStage(canvas)
  resize.observe(stage)
} catch (error) {
  console.error('Humanoid stage:', error)
  webglUnavailable()
}
