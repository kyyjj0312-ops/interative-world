import './style.css'
import { RubberSurface } from './surface.ts'
import { RubberTracking } from './tracking.ts'
import type { Point } from './model.ts'

document.title = '고무 인간 — Vibe Experiment 009'
document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', '#29262c')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="rubber-page">
    <canvas id="rubber-canvas" aria-label="고무 인간. 카메라 앞에서 얼굴 위의 엄지와 검지를 맞대어 집고, 움직여 얼굴을 늘려보세요. 손가락을 벌리면 탄성으로 돌아옵니다. 마우스와 터치로도 얼굴을 잡아당길 수 있습니다."></canvas>
    <video id="rubber-video" muted playsinline aria-hidden="true"></video>
    <div class="rubber-shade" aria-hidden="true"></div>
    <header class="rubber-header">
      <a class="rubber-brand" href="./" aria-label="Vibe Coding Workshop 홈">vibe<span>®</span></a>
      <div class="rubber-title"><span class="eyebrow">EXPERIMENT / 009</span><h1>고무 인간<span>↗</span></h1></div>
      <div class="rubber-status"><i id="rubber-light"></i><span id="rubber-status">READY TO STRETCH</span></div>
    </header>

    <section class="rubber-welcome" id="rubber-welcome" aria-labelledby="rubber-intro-title">
      <div class="rubber-intro">
        <span class="eyebrow">A VERY HUMAN STRETCH.</span>
        <h2 id="rubber-intro-title">얼굴도,<br><em>말랑하게.</em></h2>
        <p>볼을 집고, 쭈욱. 놓으면, 탱글.<br>오늘의 얼굴에 조금 다른 탄력을 더해보세요.</p>
        <button id="rubber-start" class="rubber-start" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="3"/><path d="m16 10 5-3v10l-5-3"/></svg><span>카메라 켜고 시작하기</span><span aria-hidden="true">↗</span></button>
        <span class="rubber-privacy">영상은 브라우저 안에서만 처리됩니다.</span>
        <p class="rubber-message" id="rubber-message" role="status" aria-live="polite"></p>
      </div>
      <div class="rubber-portrait" aria-hidden="true">
        <svg viewBox="0 0 460 430" class="rubber-illustration">
          <defs><linearGradient id="rubber-skin" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f5d6a7"/><stop offset=".55" stop-color="#d9ad92"/><stop offset="1" stop-color="#b88075"/></linearGradient><radialGradient id="rubber-blush"><stop stop-color="#da7b71" stop-opacity=".55"/><stop offset="1" stop-color="#da7b71" stop-opacity="0"/></radialGradient></defs>
          <ellipse cx="214" cy="392" rx="103" ry="13" fill="#000" opacity=".13"/>
          <path d="M205 50C135 43 85 95 84 184C80 264 111 350 188 367C244 382 284 332 300 285C315 242 350 230 402 215C350 210 318 198 306 167C287 114 277 57 205 50Z" fill="url(#rubber-skin)"/>
          <ellipse cx="130" cy="226" rx="40" ry="36" fill="url(#rubber-blush)"/><ellipse cx="284" cy="225" rx="51" ry="30" fill="url(#rubber-blush)"/>
          <path d="M134 165Q145 155 153 166M219 163Q231 153 242 164" fill="none" stroke="#493238" stroke-width="5" stroke-linecap="round"/>
          <path d="M186 178Q179 209 192 208" fill="none" stroke="#9f6c62" stroke-width="3.5" stroke-linecap="round"/>
          <path d="M153 264Q180 293 215 264" fill="none" stroke="#754d48" stroke-width="4" stroke-linecap="round"/>
          <path d="M310 180Q349 200 402 215M310 250Q349 228 402 215" fill="none" stroke="#fff0d7" stroke-opacity=".25" stroke-width="1.4"/>
          <circle cx="402" cy="215" r="14" fill="none" stroke="#cbf0be" stroke-width="1.5"/><circle cx="402" cy="215" r="3" fill="#cbf0be"/>
          <path d="m415 229 12 27 5-11 12-3Z" fill="#cbf0be"/><path d="m352 110 13-11m-2 39 17-2m-32-42 4-16" stroke="#cbf0be" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
        <span class="portrait-note"><i></i> 100% YOU. A LITTLE MORE ELASTIC.</span>
      </div>
    </section>

    <div class="rubber-cursors" id="rubber-cursors" aria-hidden="true"><i hidden></i><i hidden></i></div>
    <aside class="rubber-readout" aria-label="얼굴과 집기 인식 상태">
      <span class="eyebrow">LIVE / RUBBER HUMAN</span>
      <div><span>얼굴 인식</span><strong id="rubber-face-state">대기 중</strong></div>
      <div><span>잡은 곳</span><strong id="rubber-grip-count">00</strong></div>
      <div><span>늘어난 길이</span><strong><span id="rubber-stretch">0</span><small> px</small></strong></div>
      <p id="rubber-hint">카메라를 켜고 얼굴을 보여주세요.</p>
    </aside>

    <footer class="rubber-footer">
      <div class="rubber-instructions"><div><span>01 / PINCH</span><p>얼굴 위에서 엄지와 검지를 맞대기</p></div><div><span>02 / PULL</span><p>집은 채로 원하는 방향으로 당기기</p></div><div><span>03 / RELEASE</span><p>손가락을 벌려 탱글하게 놓아주기</p></div></div>
      <div class="rubber-controls" aria-label="고무 인간 설정">
        <label for="rubber-softness"><span>늘어나는 범위</span><input id="rubber-softness" type="range" min="0.32" max="0.7" step="0.01" value="0.47" aria-valuetext="기본"></label>
        <button id="rubber-reset" type="button" title="얼굴 원래대로" aria-label="얼굴 원래대로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/></svg></button>
        <button id="rubber-fullscreen" type="button" aria-label="전체 화면" aria-pressed="false" title="전체 화면"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/></svg></button>
        <button id="rubber-stop" class="rubber-stop" type="button" hidden>카메라 끄기 <i aria-hidden="true"></i></button>
      </div>
      <div class="rubber-colophon"><span>VIBE CODING WORKSHOP © 2026</span><span>PINCH IT. PULL IT. LET IT GO.</span><span>마우스·터치로도 얼굴을 잡아당겨보세요.</span></div>
    </footer>
    <p id="rubber-announcement" class="sr-only" role="status" aria-live="polite"></p>
  </main>
`

const el = <T extends HTMLElement>(id: string) => document.getElementById(id)! as T
const page = document.querySelector<HTMLElement>('.rubber-page')!
const canvas = el<HTMLCanvasElement>('rubber-canvas'), video = el<HTMLVideoElement>('rubber-video')
const start = el<HTMLButtonElement>('rubber-start'), stop = el<HTMLButtonElement>('rubber-stop')
const welcome = el('rubber-welcome'), message = el('rubber-message'), status = el('rubber-status')
const faceState = el('rubber-face-state'), gripCount = el('rubber-grip-count'), stretch = el('rubber-stretch'), hint = el('rubber-hint')
const cursors = [...document.querySelectorAll<HTMLElement>('.rubber-cursors i')]
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const tracker = new RubberTracking()
let surface: RubberSurface | null = null, stream: MediaStream | null = null
let running = false, starting = false, disposed = false, contextLost = false
let generation = 0, frame = 0, lastTime = 0, lastReadout = 0
let pointerId: number | null = null

function announce(text: string) { el('rubber-announcement').textContent = text }
function setText(element: HTMLElement, value: string) {
  if (element.textContent !== value) element.textContent = value
}
function hideCursors() { cursors.forEach(cursor => { cursor.hidden = true }) }
function resize() {
  surface?.resize(innerWidth, innerHeight)
  if (!frame && !document.hidden) surface?.render(performance.now(), 0)
  pointerId = null; hideCursors()
}

function stopCamera() {
  generation++; running = false; starting = false; pointerId = null
  cancelAnimationFrame(frame); frame = 0; lastTime = 0
  stream?.getTracks().forEach(track => track.stop()); stream = null
  video.pause(); video.srcObject = null
  tracker.reset(); surface?.setVideo(null); hideCursors()
  if (!disposed && !contextLost && !document.hidden) surface?.render(performance.now(), 0)
  page.classList.remove('rubber-live'); welcome.hidden = false; stop.hidden = true
  start.disabled = !surface || contextLost
  start.querySelector('span')!.textContent = '카메라 켜고 시작하기'
  status.textContent = 'READY TO STRETCH'; el('rubber-light').classList.remove('live')
  faceState.textContent = '대기 중'; gripCount.textContent = '00'; stretch.textContent = '0'
  hint.textContent = '카메라를 켜고 얼굴을 보여주세요.'; message.textContent = ''
}

function explainCameraError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return '카메라 접근이 허용되지 않았어요. 브라우저의 사이트 설정에서 카메라를 허용한 뒤 다시 시작해주세요.'
    if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') return '연결된 카메라를 찾지 못했어요. 카메라 연결을 확인해주세요.'
    if (error.name === 'NotReadableError' || error.name === 'AbortError') return '카메라를 열지 못했어요. 다른 앱에서 사용 중인지 확인해주세요.'
  }
  return '카메라를 시작하지 못했어요. 연결 상태를 확인하고 다시 시도해주세요.'
}

async function startCamera() {
  if (!surface || starting || running || disposed || contextLost) return
  if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) { message.textContent = '카메라는 HTTPS 또는 localhost에서 사용할 수 있어요.'; return }
  starting = true
  const request = ++generation
  let stage: 'camera' | 'models' = 'camera'
  start.disabled = true; start.querySelector('span')!.textContent = '카메라 연결 중…'
  message.textContent = '카메라 접근을 허용해주세요.'
  try {
    const acquired = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
      facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 },
    } })
    if (request !== generation || disposed) { acquired.getTracks().forEach(track => track.stop()); return }
    stream = acquired; video.srcObject = acquired
    await video.play()
    if (request !== generation || disposed) return
    surface.setVideo(video)
    if (!document.hidden && !frame) frame = requestAnimationFrame(render)
    stage = 'models'; start.querySelector('span')!.textContent = '얼굴과 손 인식 준비 중…'
    message.textContent = '처음 시작할 때는 인식 모델을 준비하는 데 잠시 걸릴 수 있어요.'
    await tracker.initialize()
    if (request !== generation || disposed) { tracker.dispose(); return }
    running = true; tracker.reset()
    page.classList.add('rubber-live'); welcome.hidden = true; stop.hidden = false
    status.textContent = 'CAMERA LIVE'; el('rubber-light').classList.add('live')
    message.textContent = ''
    acquired.getVideoTracks()[0].addEventListener('ended', () => {
      if (running) { stopCamera(); message.textContent = '카메라 연결이 끊어졌어요. 다시 시작할 수 있어요.' }
    }, { once: true })
    acquired.getVideoTracks().forEach(track => { track.enabled = !document.hidden })
    announce('카메라와 얼굴·손 인식을 시작했습니다. 얼굴 위에서 엄지와 검지를 맞대고 당겨보세요.')
  } catch (error) {
    if (request !== generation || disposed) return
    stopCamera()
    message.textContent = stage === 'models' ? '인식 모델을 불러오지 못했어요. 페이지를 새로고침한 뒤 다시 시도해주세요.' : explainCameraError(error)
    console.error('Rubber Human start:', error)
  } finally {
    if (request === generation || !starting) {
      starting = false; start.disabled = !surface || contextLost
      start.querySelector('span')!.textContent = '카메라 켜고 시작하기'
    }
  }
}

function processTracking(now: number) {
  if (!surface) return
  const face = tracker.face
  if (face) {
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity
    for (const { x, y } of face) {
      left = Math.min(left, x); right = Math.max(right, x)
      bottom = Math.min(bottom, y); top = Math.max(top, y)
    }
    const margin = (right - left) * .12
    const handsClear = !tracker.hands.some(hand => hand.visible && hand.landmarks.some(point =>
      point.x > left - margin && point.x < right + margin && point.y > bottom - margin && point.y < top + margin))
    surface.updateFace(face, video, now, handsClear)
  }
  tracker.hands.forEach((hand, index) => {
    const point = surface!.cameraToScreen(hand.point)
    if (hand.visible && hand.pressed && face) surface!.grab(index, point)
    if (hand.visible && hand.pinched) surface!.motion.move(index, point)
    else surface!.motion.release(index)
  })
}

function render(now: number) {
  frame = 0
  if (!surface || disposed || contextLost) return
  const delta = lastTime ? Math.min((now - lastTime) / 1000, .05) : 1 / 60
  lastTime = now
  if (running) {
    try {
      const updated = tracker.update(video, now, surface.videoFrame)
      if (updated) processTracking(now)
      tracker.hands.forEach((hand, index) => {
        const cursor = cursors[index]
        if (!hand.visible) {
          surface!.motion.release(index)
          if (!cursor.hidden) cursor.hidden = true
          return
        }
        if (!updated && !cursor.hidden) return
        if (cursor.hidden) cursor.hidden = false
        const p = surface!.cameraToScreen(hand.point)
        cursor.classList.toggle('pinched', hand.pinched)
        cursor.classList.toggle('grabbing', surface!.motion.handles.some(handle => handle.held && handle.owner === index))
        cursor.style.transform = `translate(${p.x}px, ${innerHeight - p.y}px)`
      })
    } catch (error) {
      console.error('Rubber Human tracking:', error)
      stopCamera(); tracker.dispose(); message.textContent = '트래킹이 중단되었어요. 카메라를 다시 켜주세요.'
    }
  }
  surface.render(now, delta)
  if (now - lastReadout > 120) {
    lastReadout = now
    const ready = surface.faceReady
    const held = surface.motion.heldCount
    setText(faceState, running ? ready ? '인식됨' : '찾는 중' : '대기 중')
    setText(gripCount, String(held).padStart(2, '0'))
    setText(stretch, String(Math.round(surface.motion.stretch)))
    if (running) {
      const returning = surface.motion.active && !held
      setText(status, held ? 'STRETCHING' : returning ? 'BOUNCING BACK' : ready ? 'READY TO PINCH' : 'LOOKING FOR YOU')
      setText(hint, !ready ? '얼굴 전체가 화면에 보이도록 카메라를 바라봐주세요.' : held ? '그대로 당겨보세요. 손가락을 벌리면 돌아옵니다.' : returning ? '탱글. 다시 원래의 얼굴로.' : '얼굴 위에서 엄지와 검지를 맞대어 집어보세요.')
    }
  }
  if (stream) frame = requestAnimationFrame(render)
}

function pointerPoint(event: PointerEvent): Point {
  const rect = canvas.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: rect.height - (event.clientY - rect.top) }
}
canvas.addEventListener('pointerdown', event => {
  if (!running || !surface || pointerId !== null || event.button !== 0) return
  if (surface.grab(-1, pointerPoint(event))) { pointerId = event.pointerId; canvas.setPointerCapture(event.pointerId); canvas.classList.add('grabbing') }
})
canvas.addEventListener('pointermove', event => {
  if (!running || !surface) return
  const point = pointerPoint(event)
  if (pointerId === event.pointerId) surface.motion.move(-1, point)
  else if (pointerId === null) canvas.classList.toggle('over-face', !!surface.hitTest(point))
})
function releasePointer(event?: PointerEvent) {
  if (event && pointerId !== event.pointerId) return
  const id = pointerId; pointerId = null
  surface?.motion.release(-1); canvas.classList.remove('grabbing')
  if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(name, releasePointer)
canvas.addEventListener('pointerleave', () => canvas.classList.remove('over-face'))
window.addEventListener('blur', () => { releasePointer(); surface?.motion.release() })
start.addEventListener('click', () => { void startCamera() })
stop.addEventListener('click', () => { stopCamera(); announce('카메라를 껐습니다.') })
el('rubber-reset').addEventListener('click', () => { surface?.motion.reset(); releasePointer(); announce('얼굴을 원래대로 되돌렸습니다.') })
el<HTMLInputElement>('rubber-softness').addEventListener('input', event => {
  const input = event.target as HTMLInputElement
  if (surface) surface.softness = Number(input.value)
  input.setAttribute('aria-valuetext', Number(input.value) < .42 ? '좁게' : Number(input.value) > .57 ? '넓게' : '기본')
})
const fullscreen = el<HTMLButtonElement>('rubber-fullscreen')
if (!document.fullscreenEnabled) fullscreen.hidden = true
fullscreen.addEventListener('click', () => {
  void (document.fullscreenElement ? document.exitFullscreen() : page.requestFullscreen()).catch(() => announce('전체 화면을 사용할 수 없습니다.'))
})
document.addEventListener('fullscreenchange', () => {
  fullscreen.setAttribute('aria-pressed', String(!!document.fullscreenElement))
  fullscreen.setAttribute('aria-label', document.fullscreenElement ? '전체 화면 종료' : '전체 화면')
})
document.addEventListener('keydown', event => { if (event.key === 'Escape') { releasePointer(); surface?.motion.release() } })
reducedMotion.addEventListener('change', () => { if (surface) surface.motion.reducedMotion = reducedMotion.matches })
window.addEventListener('resize', resize)
document.addEventListener('visibilitychange', () => {
  cancelAnimationFrame(frame); frame = 0
  releasePointer(); surface?.motion.reset(); tracker.reset(); hideCursors(); lastTime = 0
  stream?.getVideoTracks().forEach(track => { track.enabled = !document.hidden })
  if (!document.hidden && !disposed && !contextLost && surface) {
    if (stream) frame = requestAnimationFrame(render)
    else surface.render(performance.now(), 0)
  }
})
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault(); contextLost = true; cancelAnimationFrame(frame); stopCamera()
  message.textContent = '그래픽 연결이 끊어졌어요. 페이지를 새로고침해주세요.'
})
window.addEventListener('pagehide', () => {
  disposed = true; cancelAnimationFrame(frame); stopCamera(); tracker.dispose(); surface?.dispose(); surface = null
})
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })

try {
  surface = new RubberSurface(canvas)
  surface.motion.reducedMotion = reducedMotion.matches
  resize()
} catch (error) {
  start.disabled = true; status.textContent = 'WEBGL UNAVAILABLE'
  message.textContent = '그래픽 기능을 시작하지 못했어요. WebGL을 지원하는 브라우저에서 다시 열어주세요.'
  console.error('Rubber Human renderer:', error)
}
