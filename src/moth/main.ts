import './style.css'
import { FaceCamera } from './camera.ts'
import { createArt, projectMouth } from './art.ts'
import type { Mouth } from './vision.ts'

document.title = 'FACE BURST — Vibe Coding Workshop'
document.querySelector('#app')!.innerHTML = `
<main id="moth-stage" aria-label="얼굴 AR 카메라">
  <video muted playsinline hidden aria-label="실시간 웹캠 영상"></video>
  <canvas id="moth-art" aria-hidden="true"></canvas>
  <header class="moth-controls">
    <a href="./" aria-label="워크숍 홈">↖ VIBE WORKSHOP</a>
    <div><output id="moth-status" role="status">카메라 꺼짐</output><button id="moth-camera" type="button" aria-pressed="false">카메라 켜기</button></div>
  </header>
  <section id="moth-intro" aria-labelledby="moth-title">
    <h1 id="moth-title">FACE BURST</h1>
    <p>카메라를 켜고 입을 벌리면 입에서 얼굴이 튀어나옵니다.</p>
  </section>
  <p id="moth-note" role="status" hidden></p>
</main>`

const stage = document.querySelector<HTMLElement>('#moth-stage')!
const art = createArt(document.querySelector<HTMLCanvasElement>('#moth-art')!)
const video = document.querySelector('video')!
const intro = document.querySelector<HTMLElement>('#moth-intro')!
const status = document.querySelector<HTMLOutputElement>('#moth-status')!
const note = document.querySelector<HTMLElement>('#moth-note')!
const button = document.querySelector<HTMLButtonElement>('#moth-camera')!
let tracker: FaceCamera | null = null
let stream: MediaStream | null = null
let state: 'off' | 'starting' | 'running' = 'off'
let token = 0, frame = 0, prior = 0, latest = -Infinity
let tracked: Mouth | null = null
let width = 0, height = 0
let gone = false

function queue() {
  if (!frame && !gone && !document.hidden) frame = requestAnimationFrame(render)
}
function render(now: number) {
  frame = 0
  const dt = prior ? Math.min(.04, (now - prior) / 1000) : 1 / 60
  prior = now
  if (state === 'running') tracker?.update(video, now)
  const mouth = state === 'running' && tracked && now - latest < 180 ? projectMouth(tracked, video, width, height) : null
  if (state === 'running') {
    const text = mouth ? '입 추적 중' : '입 찾는 중'
    if (status.value !== text) status.value = text
  }
  const flying = art.step(mouth, dt, video)
  if (state === 'running' || flying) queue()
  else prior = 0
}
function sync() {
  video.hidden = !stream
  intro.hidden = !!stream
  button.textContent = state === 'off' ? '카메라 켜기' : '카메라 끄기'
  button.setAttribute('aria-pressed', String(state !== 'off'))
}
function stop(message = '') {
  token++
  state = 'off'
  tracker?.close()
  tracker = null
  stream?.getTracks().forEach(track => track.stop())
  stream = null
  video.srcObject = null
  latest = -Infinity
  tracked = null
  status.value = '카메라 꺼짐'
  note.textContent = message
  note.hidden = !message
  sync()
  queue()
}
async function start() {
  const session = ++token
  const current = () => token === session && !gone
  const modelFailure = () => { if (current()) stop('얼굴 추적을 시작할 수 없어요. 카메라를 다시 켜 주세요.') }
  state = 'starting'
  status.value = '카메라 준비 중'
  note.textContent = ''
  note.hidden = true
  sync()
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access unavailable')
    const camera = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
    })
    if (!current()) { camera.getTracks().forEach(track => track.stop()); return }
    stream = camera
    const track = camera.getVideoTracks()[0]
    track.enabled = !document.hidden
    track.addEventListener('ended', () => { if (current()) stop('카메라 연결이 끊겼어요.') }, { once: true })
    video.srcObject = camera
    sync()
    const input = new FaceCamera(mouth => {
      if (!current() || document.hidden) return
      latest = mouth === null ? -Infinity : performance.now()
      tracked = mouth
    }, modelFailure)
    tracker = input
    await Promise.all([video.play(), input.start()])
    if (!current()) return
    state = 'running'
    queue()
  } catch (error) {
    if (!current()) return
    if (!stream) stop(error instanceof DOMException && error.name === 'NotAllowedError'
      ? '웹캠 접근을 허용한 뒤 카메라를 다시 켜 주세요.' : '웹캠 연결과 브라우저의 카메라 접근 설정을 확인해 주세요.')
    else modelFailure()
  }
}
button.addEventListener('click', () => { if (state === 'off') void start(); else stop() })
const resize = new ResizeObserver(() => {
  width = stage.clientWidth
  height = stage.clientHeight
  art.resize(width, height)
  queue()
})
resize.observe(stage)
document.addEventListener('visibilitychange', () => {
  stream?.getVideoTracks().forEach(track => { track.enabled = !document.hidden })
  if (document.hidden) {
    cancelAnimationFrame(frame)
    frame = prior = 0
    latest = -Infinity
  } else queue()
})
window.addEventListener('pagehide', () => {
  gone = true
  cancelAnimationFrame(frame)
  resize.disconnect()
  stop()
})
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
