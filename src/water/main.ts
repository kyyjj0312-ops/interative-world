import './style.css'
import { HandTracking, type WaterPoint } from './tracking.ts'
import { WaterSurface } from './surface.ts'

document.title = 'WaterTouch — Experiment 008'
document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', '#071c22')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="water-page">
    <canvas id="water-canvas" aria-label="손가락의 움직임으로 카메라 영상에 물결을 만드는 WaterTouch. 카메라를 켜거나 마우스와 터치로 물결을 만들어보세요."></canvas>
    <video id="water-video" muted playsinline aria-hidden="true"></video>
    <div class="water-shade" aria-hidden="true"></div>
    <div id="fingertips" aria-hidden="true">${Array.from({ length: 10 }, () => '<i class="fingertip"></i>').join('')}</div>

    <header class="water-header">
      <a class="water-brand" href="./" aria-label="Vibe Coding Workshop 홈">vibe<span>®</span></a>
      <div class="water-heading"><span class="eyebrow">EXPERIMENT / 008</span><h1>WaterTouch<span>↗</span></h1></div>
      <div class="session-status"><i id="status-light"></i><span id="session-label">READY TO FLOW</span></div>
    </header>

    <section class="welcome" id="welcome" aria-labelledby="welcome-title">
      <div class="water-symbol" aria-hidden="true"><span></span><span></span><span></span><i>↓</i></div>
      <span class="eyebrow">A LITTLE TOUCH. AN ENDLESS RIPPLE.</span>
      <h2 id="welcome-title">화면 너머,<br>물결을 만지다.</h2>
      <p>열 개의 손끝으로 만드는 작은 흐름.<br>손을 펼치고, 눈앞의 물을 천천히 저어보세요.</p>
      <button class="start-button" id="start-camera" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="3"/><path d="m16 10 5-3v10l-5-3"/></svg><span>카메라 켜고 시작하기</span><span aria-hidden="true">↗</span></button>
      <span class="privacy-note">영상은 이 브라우저 안에서만 처리됩니다.</span>
      <p class="start-message" id="start-message" role="status" aria-live="polite"></p>
    </section>

    <aside class="tracking-readout" aria-label="손 인식 현황">
      <span class="eyebrow">LIVE TRACKING</span>
      <div><strong id="hand-count">00</strong><span>/ 02 HANDS</span></div>
      <div class="finger-readout"><span id="finger-count">00</span> / 10 FINGERTIPS <span class="tracking-dots" id="tracking-dots" aria-hidden="true">${'<i></i>'.repeat(10)}</span></div>
      <p id="tracking-hint">카메라를 켜고 두 손을 펼쳐보세요.</p>
    </aside>

    <footer class="water-footer">
      <div class="water-guide"><span class="guide-mark" aria-hidden="true">≈</span><div><b>LET YOUR HANDS FLOW.</b><p id="interaction-guide">마우스를 움직이거나 터치해 물결을 미리 만나보세요.</p></div></div>
      <div class="water-controls" aria-label="WaterTouch 설정">
        <label class="strength-control" for="water-strength"><span>물결 강도</span><input id="water-strength" type="range" min="0.4" max="2.4" step="0.1" value="1.2"><output id="strength-value" for="water-strength">1.2</output></label>
        <span class="control-divider" aria-hidden="true"></span>
        <button id="clear-water" class="icon-button" type="button" aria-label="물결 초기화" title="물결 초기화"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/></svg></button>
        <button id="marker-toggle" class="icon-button" type="button" aria-label="손끝 표시" aria-pressed="true" title="손끝 표시"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></svg></button>
        <button id="fullscreen-toggle" class="icon-button" type="button" aria-label="전체 화면" aria-pressed="false" title="전체 화면"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/></svg></button>
        <button id="stop-camera" class="camera-control" type="button" hidden>카메라 끄기 <i aria-hidden="true"></i></button>
      </div>
      <div class="water-colophon"><span>VIBE CODING WORKSHOP</span><span>YOUR MOVEMENT, A FLUID CANVAS.</span><span>MEDIAPIPE · TWO HANDS · TEN TOUCHES</span></div>
    </footer>
    <p class="sr-only" id="water-announcement" role="status" aria-live="polite"></p>
  </main>
`

const element = <T extends HTMLElement>(id: string) => document.getElementById(id)! as T
const page = document.querySelector<HTMLElement>('.water-page')!
const canvas = element<HTMLCanvasElement>('water-canvas')
const video = element<HTMLVideoElement>('water-video')
const startButton = element<HTMLButtonElement>('start-camera')
const stopButton = element<HTMLButtonElement>('stop-camera')
const message = element<HTMLParagraphElement>('start-message')
const sessionLabel = element<HTMLSpanElement>('session-label')
const light = element<HTMLElement>('status-light')
const handCount = element<HTMLElement>('hand-count')
const fingerCount = element<HTMLElement>('finger-count')
const hint = element<HTMLElement>('tracking-hint')
const guide = element<HTMLElement>('interaction-guide')
const announcement = element<HTMLElement>('water-announcement')
const markers = [...document.querySelectorAll<HTMLElement>('.fingertip')]
const dots = [...document.querySelectorAll<HTMLElement>('.tracking-dots i')]
const tracking = new HandTracking()
let surface: WaterSurface | null = null
let stream: MediaStream | null = null
let running = false, starting = false, disposed = false
let generation = 0, frameId = 0, lastFrame = 0, lastReadout = 0
let width = innerWidth, height = innerHeight
let pointer: WaterPoint | null = null
let pointerId: number | null = null
let pointerSeen = 0
let visibleMarkers = true
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

function announce(text: string) { announcement.textContent = text }

function resetTracking() {
  tracking.reset()
  markers.forEach(marker => { marker.hidden = true })
  dots.forEach(dot => dot.classList.remove('detected'))
  handCount.textContent = '00'; fingerCount.textContent = '00'
  pointer = null; pointerId = null
}

function resize() {
  width = innerWidth; height = innerHeight
  surface?.resize(width, height)
  resetTracking()
}

function cameraError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return '카메라 접근이 허용되지 않았어요. 브라우저의 사이트 설정에서 카메라를 허용한 뒤 다시 시작해주세요.'
    if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') return '연결된 카메라를 찾지 못했어요. 카메라 연결을 확인한 뒤 다시 시작해주세요.'
    if (error.name === 'NotReadableError' || error.name === 'AbortError') return '카메라를 열지 못했어요. 다른 앱에서 카메라를 사용 중인지 확인해주세요.'
  }
  return '시작하지 못했어요. 카메라 연결을 확인한 뒤 다시 시도해주세요.'
}

async function startCamera() {
  if (starting || running || !surface || disposed) return
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    message.textContent = '카메라는 HTTPS 또는 localhost에서 사용할 수 있어요.'
    return
  }
  starting = true
  const current = ++generation
  startButton.disabled = true
  startButton.querySelector('span')!.textContent = '카메라 연결 중…'
  message.textContent = '브라우저에서 카메라 접근을 허용해주세요.'
  let phase: 'camera' | 'model' = 'camera'
  try {
    const acquired = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } },
    })
    if (current !== generation || disposed) { acquired.getTracks().forEach(track => track.stop()); return }
    stream = acquired
    video.srcObject = stream
    await video.play()
    if (current !== generation || disposed) return
    surface.setVideo(video)
    phase = 'model'
    startButton.querySelector('span')!.textContent = '손 트래킹 준비 중…'
    message.textContent = '처음 시작할 때는 손 인식 모델을 불러오는 데 잠시 걸릴 수 있어요.'
    await tracking.initialize()
    if (current !== generation || disposed) { tracking.dispose(); return }
    running = true
    resetTracking()
    page.classList.add('camera-active')
    element('welcome').hidden = true
    stopButton.hidden = false
    sessionLabel.textContent = 'CAMERA LIVE'
    light.classList.add('live')
    hint.textContent = '카메라를 향해 양손을 펼쳐보세요.'
    guide.textContent = '열 손가락을 펼치고, 물을 가르듯 천천히 움직여보세요.'
    message.textContent = ''
    const track = stream.getVideoTracks()[0]
    track.addEventListener('ended', () => {
      if (running) { stopCamera(); message.textContent = '카메라 연결이 끊어졌어요. 다시 시작할 수 있어요.' }
    }, { once: true })
    if (document.hidden) stream.getVideoTracks().forEach(item => { item.enabled = false })
    announce('카메라와 손 트래킹을 시작했습니다. 양손의 다섯 손가락을 모두 움직여보세요.')
  } catch (error) {
    if (current !== generation || disposed) return
    stopCamera()
    message.textContent = phase === 'model'
      ? '손 인식 모델을 불러오지 못했어요. 페이지를 새로고침한 뒤 다시 시도해주세요.'
      : cameraError(error)
    console.error('WaterTouch start:', error)
  } finally {
    if (current === generation || !starting) {
      starting = false
      startButton.disabled = !surface
      startButton.querySelector('span')!.textContent = '카메라 켜고 시작하기'
    }
  }
}

function stopCamera() {
  generation++
  running = false; starting = false
  stream?.getTracks().forEach(track => track.stop())
  stream = null
  video.pause(); video.srcObject = null
  surface?.setVideo(null)
  surface?.clear()
  resetTracking()
  page.classList.remove('camera-active')
  element('welcome').hidden = false
  stopButton.hidden = true
  startButton.disabled = !surface
  startButton.querySelector('span')!.textContent = '카메라 켜고 시작하기'
  sessionLabel.textContent = 'READY TO FLOW'
  light.classList.remove('live')
  message.textContent = ''
  hint.textContent = '카메라를 켜고 두 손을 펼쳐보세요.'
  guide.textContent = '마우스를 움직이거나 터치해 물결을 미리 만나보세요.'
}

function render(now: number) {
  if (disposed || !surface) return
  const delta = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 1 / 60
  lastFrame = now
  if (running) {
    try { tracking.update(video, now, width, height) }
    catch (error) {
      console.error('WaterTouch tracking:', error)
      stopCamera(); tracking.dispose()
      message.textContent = '손 트래킹이 중단되었어요. 카메라를 다시 켜주세요.'
    }
  }
  const blend = 1 - Math.exp(-delta * 32)
  tracking.fingers.forEach((finger, index) => {
    const marker = markers[index]
    marker.hidden = !running || !finger.active || !visibleMarkers
    if (!finger.active) return
    const from = { ...finger.position }
    if (finger.fresh) {
      finger.position = { ...finger.target }
      from.x = finger.target.x; from.y = finger.target.y
      finger.fresh = false
    } else {
      finger.position.x += (finger.target.x - finger.position.x) * blend
      finger.position.y += (finger.target.y - finger.position.y) * blend
    }
    const distance = Math.hypot((finger.position.x - from.x) * width, (finger.position.y - from.y) * height)
    const speed = distance / Math.max(delta, .001)
    // Gentle contact when still; stronger pressure and a continuous wake in motion.
    const force = (.018 + Math.min(speed / 1600, .44)) * delta * 60
    surface!.stroke(index, from, finger.position, force)
    marker.style.transform = `translate(${finger.position.x * width}px, ${(1 - finger.position.y) * height}px)`
  })
  if (pointer && now - pointerSeen < 90) surface.stroke(10, pointer, pointer, .025 * delta * 60)
  surface.render(reducedMotion.matches && !running ? 0 : now, delta)
  if (now - lastReadout > 150) {
    lastReadout = now
    const count = tracking.fingers.filter(finger => finger.active).length
    handCount.textContent = String(tracking.handCount).padStart(2, '0')
    fingerCount.textContent = String(count).padStart(2, '0')
    dots.forEach((dot, index) => dot.classList.toggle('detected', tracking.fingers[index].active))
    if (running) {
      hint.textContent = count ? '손끝이 닿은 자리마다 물결이 흐릅니다.' : '손 전체가 화면에 보이도록 펼쳐주세요.'
      sessionLabel.textContent = count ? 'HANDS IN THE WATER' : 'CAMERA LIVE'
    }
  }
  frameId = requestAnimationFrame(render)
}

function disturb(event: PointerEvent) {
  if (!surface || (event.pointerType !== 'mouse' && pointerId !== event.pointerId)) return
  const rect = canvas.getBoundingClientRect()
  const next = { x: (event.clientX - rect.left) / rect.width, y: 1 - (event.clientY - rect.top) / rect.height }
  const from = pointer ?? next
  const distance = Math.hypot((next.x - from.x) * width, (next.y - from.y) * height)
  surface.stroke(10, from, next, Math.min(.55, .15 + distance / 90))
  pointer = next; pointerSeen = performance.now()
}

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || pointerId !== null) return
  pointerId = event.pointerId; pointer = null
  canvas.setPointerCapture(event.pointerId)
  disturb(event)
})
canvas.addEventListener('pointermove', disturb)
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(name, event => {
  if (pointerId !== event.pointerId) return
  pointerId = null; pointer = null
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
})
canvas.addEventListener('pointerleave', () => { if (pointerId === null) pointer = null })
startButton.addEventListener('click', () => { void startCamera() })
stopButton.addEventListener('click', () => { stopCamera(); announce('카메라를 껐습니다.') })
element('clear-water').addEventListener('click', () => { surface?.clear(); announce('물결을 초기화했습니다.') })
element<HTMLInputElement>('water-strength').addEventListener('input', event => {
  const value = Number((event.target as HTMLInputElement).value)
  if (surface) surface.strength = value
  element<HTMLOutputElement>('strength-value').value = value.toFixed(1)
})
element('marker-toggle').addEventListener('click', event => {
  visibleMarkers = !visibleMarkers
  ;(event.currentTarget as HTMLButtonElement).setAttribute('aria-pressed', String(visibleMarkers))
})
const fullscreenButton = element<HTMLButtonElement>('fullscreen-toggle')
if (!document.fullscreenEnabled) fullscreenButton.hidden = true
fullscreenButton.addEventListener('click', () => {
  const action = document.fullscreenElement ? document.exitFullscreen() : page.requestFullscreen()
  void action.catch(() => announce('이 브라우저에서는 전체 화면을 사용할 수 없습니다.'))
})
document.addEventListener('fullscreenchange', () => {
  fullscreenButton.setAttribute('aria-pressed', String(!!document.fullscreenElement))
  fullscreenButton.setAttribute('aria-label', document.fullscreenElement ? '전체 화면 종료' : '전체 화면')
})
window.addEventListener('resize', resize)
document.addEventListener('visibilitychange', () => {
  cancelAnimationFrame(frameId)
  resetTracking(); lastFrame = 0
  stream?.getVideoTracks().forEach(track => { track.enabled = !document.hidden })
  if (!document.hidden && !disposed && surface) { surface.clear(); frameId = requestAnimationFrame(render) }
})
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault(); cancelAnimationFrame(frameId)
  stopCamera()
  startButton.disabled = true
  message.textContent = '그래픽 연결이 끊어졌어요. 페이지를 새로고침해주세요.'
})
window.addEventListener('pagehide', () => {
  disposed = true
  cancelAnimationFrame(frameId)
  stopCamera(); tracking.dispose(); surface?.dispose(); surface = null
})
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload() })

try {
  surface = new WaterSurface(canvas)
  resize()
  frameId = requestAnimationFrame(render)
} catch (error) {
  startButton.disabled = true
  message.textContent = error instanceof Error ? error.message : 'WebGL을 사용할 수 있는 브라우저에서 다시 열어주세요.'
  sessionLabel.textContent = 'WEBGL UNAVAILABLE'
}
