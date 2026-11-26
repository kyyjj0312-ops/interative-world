import './style.css'
import { CameraTracking } from './camera.ts'
import { clamp, dock, Grip, home, level, mapHand, Transfer, type Point, type Signal } from './model.ts'
import { createCell } from './scene.ts'

document.title = 'VISION-BASED ROBOT ARM CONTROL — Vibe Coding Workshop'
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#10191b')
const draftingIds = ['J1', 'J2', 'J3', 'L1', 'L2', 'TCP', 'X', 'Y', 'Z', 'R']
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="robot">
    <header class="robot-header">
      <a href="./" aria-label="워크숍 홈"><span aria-hidden="true">↖</span> VIBE WORKSHOP</a>
      <span class="robot-online"><i></i> <b id="robot-online">MANUAL CONTROL</b></span>
    </header>
    <section class="robot-title">
      <div><h1>VISION-BASED<br><em>ROBOT ARM CONTROL</em></h1><p>웹캠에서 추정한 손목 위치와 그립 상태를 로봇팔의 말단 좌표로 변환해 실시간으로 화물 이송을 시연합니다.</p></div>
    </section>
    <div class="robot-layout">
      <section class="robot-work" aria-label="로봇 작업대">
        <div class="robot-workhead">
          <span><i></i> WORK CELL <span class="robot-workhead-detail">/ SIMULATION</span></span>
          <div class="robot-worktools">
            <div class="robot-view" role="group" aria-label="로봇팔 렌더링 모드">
              <button type="button" id="robot-solid" aria-pressed="true">SOLID</button>
              <button type="button" id="robot-wireframe" aria-pressed="false">WIREFRAME</button>
            </div>
            <button type="button" id="robot-reset">화물 초기화 <span aria-hidden="true">↻</span></button>
          </div>
        </div>
        <div class="robot-stage" id="robot-stage" tabindex="0" aria-label="3D 로봇팔 조작 영역" aria-describedby="robot-manual">
          <canvas id="robot-canvas" aria-hidden="true"></canvas>
          <div class="robot-stage-label" id="robot-cargo-label"><i></i> OBJ-01</div>
          <div class="robot-stage-label dock" id="robot-dock-label"><i></i> DOCK-A</div>
          ${draftingIds.map(id => `<span class="robot-node" id="robot-node-${id}" aria-hidden="true" hidden></span>`).join('')}
          <span class="robot-axis">CAD <b>·</b> WORLD XYZ <b>·</b> MODEL UNITS</span>
          <div class="robot-toast" id="robot-toast" hidden><span aria-hidden="true">✓</span> TRANSFER COMPLETE</div>
          <div class="robot-unsupported" id="robot-unsupported" hidden>3D 작업대를 열 수 없어요. WebGL 2를 지원하는 브라우저에서 다시 열어주세요.</div>
        </div>
        <div class="robot-joints"><span>JOINT ANGLES</span><output id="robot-joints">—</output></div>
        <div class="robot-readout"><div><span>GRIPPER</span><strong id="robot-grip">OPEN</strong></div><div><span>TASK</span><strong id="robot-phase">READY</strong></div><div><span>POSITION XYZ</span><strong id="robot-coords">−1.25 / 1.85 / 0.65</strong></div><div><span>MODE</span><strong id="robot-mode">MANUAL</strong></div></div>
      </section>
      <aside class="robot-side">
        <section class="robot-feed">
          <header><h2>CAMERA INPUT</h2><span id="robot-feed-status">꺼짐</span></header>
          <div class="robot-preview" id="robot-preview">
            <video id="robot-video" muted playsinline hidden aria-label="웹캠 미리보기"></video>
            <div class="robot-preview-empty" id="robot-empty"><i aria-hidden="true"></i><span>카메라를 켜면 손을 추적합니다</span></div>
            <span id="robot-wrist" aria-hidden="true" hidden></span>
          </div>
          <button id="robot-camera" type="button" aria-pressed="false">웹캠 켜기 <span aria-hidden="true">↗</span></button>
          <dl class="robot-data"><div><dt>손 분류 신뢰도</dt><dd id="robot-confidence">—</dd></div><div><dt>추론 왕복 시간</dt><dd id="robot-latency">—</dd></div></dl>
          <p id="robot-feedback" class="robot-feedback" role="status">카메라 없이도 작업대를 조작할 수 있어요.</p>
        </section>
        <section class="robot-panel"><h2>TASK METRICS</h2>
          <dl class="robot-data"><div><dt>성공 / 내려놓기</dt><dd><output id="robot-score">00</output> / <output id="robot-attempts">00</output></dd></div><div><dt>도크 배치 성공률</dt><dd id="robot-rate">—</dd></div></dl>
        </section>
        <section class="robot-panel"><h2>CONTROL MAPPING</h2>
          <dl class="robot-data"><div><dt>손목 이동</dt><dd>X / Y · Z 고정</dd></div><div><dt>주먹 / 손 펴기</dt><dd>그리퍼 닫기 / 열기</dd></div></dl>
        </section>
        <section class="robot-panel"><h2>SYSTEM INFO</h2>
          <dl class="robot-data"><div><dt>비전</dt><dd>MediaPipe Hand</dd></div><div><dt>시뮬레이션</dt><dd>Three.js · 역기구학</dd></div></dl>
        </section>
      </aside>
    </div>
    <p class="robot-manual" id="robot-manual">수동 조작 <span>클릭·터치를 누른 채 이동하고 놓기</span><span>방향키로 이동 · Space로 집기</span></p>
    <p class="robot-sr" id="robot-announce" aria-live="polite"></p>
  </main>
`

const get = <T extends HTMLElement>(id: string) => document.getElementById(id)! as T
const stage = get('robot-stage')
const canvas = get<HTMLCanvasElement>('robot-canvas')
const video = get<HTMLVideoElement>('robot-video')
const start = get<HTMLButtonElement>('robot-camera')
const reset = get<HTMLButtonElement>('robot-reset')
const solid = get<HTMLButtonElement>('robot-solid')
const wireframe = get<HTMLButtonElement>('robot-wireframe')
const feedback = get('robot-feedback')
const marker = get('robot-wrist')
const preview = get('robot-preview')
const feedStatus = get('robot-feed-status')
const online = get('robot-online')
const score = get('robot-score')
const phase = get('robot-phase')
const gripStatus = get('robot-grip')
const coords = get('robot-coords')
const toast = get('robot-toast')
const cargoLabel = get('robot-cargo-label')
const dockLabel = get('robot-dock-label')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const transfer = new Transfer()
const gesture = new Grip()
let cell: ReturnType<typeof createCell> | null = null
let desired = { ...home }, grip: Point = { ...home }
let tracking: CameraTracking | null = null, stream: MediaStream | null = null
let ready = false, starting = false, generation = 0, frame = 0, last = 0, lastReport = 0
let sample = -Infinity, cameraLocked = false
let manualClosed = false, pointer: number | null = null
let disposed = false
const set = (element: HTMLElement, text: string) => { if (element.textContent !== text) element.textContent = text }

function label(element: HTMLElement, point: Point) {
  const position = cell?.project(point)
  if (!position) return
  element.style.left = `${position.x * 100}%`
  element.style.top = `${position.y * 100}%`
}

function resize() {
  const rect = stage.getBoundingClientRect()
  cell?.resize(rect.width, rect.height)
  label(dockLabel, { ...dock, y: .05, z: dock.z + .62 })
  paintedDrafting = undefined
  lastReport = -Infinity
  queue()
}

function queue() {
  if (!frame && cell && !document.hidden && !disposed) frame = requestAnimationFrame(render)
}

function prepareMarker(signal: Signal) {
  const w = preview.clientWidth, h = preview.clientHeight
  const scale = Math.min(w / video.videoWidth, h / video.videoHeight)
  const vw = video.videoWidth * scale, vh = video.videoHeight * scale
  marker.style.left = `${(w - vw) * .5 + signal.x * vw}px`
  marker.style.top = `${(h - vh) * .5 + signal.y * vh}px`
  marker.classList.toggle('closed', gesture.closed)
  marker.hidden = false
}

function updateControl(now: number) {
  if (!ready || !tracking) return
  try {
    if (tracking.error) throw new Error(tracking.error)
    tracking.update(video, now)
  } catch (error) {
    console.error('Robot hand tracking:', error)
    stopCamera('손 추적을 시작할 수 없어요. 카메라를 다시 켜거나 수동 조작을 이용하세요.')
    return
  }
  const signal = tracking.signal
  const visible = signal && now - tracking.received < 650
  if (visible && signal) {
    if (tracking.received !== sample) {
      sample = tracking.received
      gesture.update(signal.curl)
      desired = mapHand(signal)
    }
    prepareMarker(signal)
    if (!cameraLocked) {
      set(feedStatus, '손 인식 중')
      set(online, 'HAND CONTROL')
      set(feedback, '손을 내려 화물을 잡고, 도크 위에서 펴세요.')
    }
    cameraLocked = true
  } else {
    marker.hidden = true
    if (now - tracking.received < 420) return
    cameraLocked = false
    set(feedStatus, '손 찾는 중')
    set(online, 'WAITING FOR HAND')
    set(feedback, '손바닥과 손목이 웹캠에 들어오도록 보여주세요.')
  }
}

const phases = { ready: 'READY', holding: 'HOLDING', falling: 'RELEASING', success: 'COMPLETE' }
const nodes = draftingIds.map(id => get(`robot-node-${id}`))
let paintedDrafting: ReturnType<ReturnType<typeof createCell>['drafting']['labels']> | undefined
function render(now: number) {
  frame = 0
  if (!cell || disposed) return
  const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60
  last = now
  updateControl(now)
  const closed = ready ? gesture.closed : manualClosed
  const k = 1 - Math.exp(-dt * 15)
  grip.x += (desired.x - grip.x) * k
  grip.y += (desired.y - grip.y) * k
  grip.z += (desired.z - grip.z) * k
  const previous = transfer.score
  transfer.tick(grip, closed, dt, now)
  if (previous !== transfer.score) {
    set(score, String(transfer.score).padStart(2, '0'))
    set(get('robot-announce'), `배치 성공. 누적 ${transfer.score}개`)
    lastReport = -Infinity
  }
  const movingJaws = cell.draw(grip, closed, transfer, now, dt, reduced.matches)
  const drawing = cell.drafting.labels()
  if (drawing !== paintedDrafting) {
    paintedDrafting = drawing
    draftingIds.forEach((id, i) => {
      const node = nodes[i]
      set(node, drawing[id].text)
      label(node, drawing[id].point)
      node.hidden = false
    })
    set(get('robot-joints'), [drawing.J1, drawing.J2, drawing.J3].map(joint => joint.text).join('  /  '))
    set(coords, drawing.TCP.text.slice(5))
  }
  if (now - lastReport > 60) {
    lastReport = now
    set(phase, phases[transfer.phase])
    set(gripStatus, closed ? 'CLOSED' : 'OPEN')
    set(get('robot-mode'), ready ? 'HAND TRACKING' : 'MANUAL')
    set(get('robot-attempts'), String(transfer.attempts).padStart(2, '0'))
    const completed = transfer.attempts
    set(get('robot-rate'), completed ? `${Math.round(100 * transfer.score / completed)}%` : '—')
    const confidence = cameraLocked ? tracking?.signal?.confidence : undefined
    set(get('robot-confidence'), confidence === undefined ? '—' : `${Math.round(confidence * 100)}%`)
    set(get('robot-latency'), tracking?.latency == null ? '—' : `${Math.round(tracking.latency)} ms`)
    cargoLabel.hidden = transfer.phase === 'holding' || transfer.phase === 'falling' || transfer.phase === 'success'
    if (!cargoLabel.hidden) label(cargoLabel, { ...transfer.cargo, y: .05, z: transfer.cargo.z + .62 })
    toast.hidden = transfer.phase !== 'success'
  }
  if (stream || transfer.phase !== 'ready' || Math.hypot(desired.x - grip.x, desired.y - grip.y) > .002 || movingJaws) queue()
  else last = 0
}

function paintCameraButton(on: boolean) {
  start.innerHTML = on ? '웹캠 끄기 <span aria-hidden="true">×</span>' : '웹캠 켜기 <span aria-hidden="true">↗</span>'
  start.setAttribute('aria-pressed', String(on))
}

function stopCamera(note = '카메라 없이도 작업대를 조작할 수 있어요.') {
  generation++
  stream?.getTracks().forEach(track => track.stop())
  stream = null
  tracking?.close(); tracking = null
  starting = false; ready = false; cameraLocked = false; sample = -Infinity
  manualClosed = false; gesture.reset()
  video.pause(); video.srcObject = null; video.hidden = true; marker.hidden = true
  get('robot-empty').hidden = false
  start.disabled = !cell
  paintCameraButton(false)
  set(feedStatus, '꺼짐'); set(online, 'MANUAL CONTROL'); set(feedback, note)
  queue()
}

async function startCamera() {
  if (starting || !cell || disposed) return
  if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    set(feedback, '카메라는 HTTPS 또는 localhost에서 사용할 수 있어요.')
    return
  }
  starting = true
  const session = ++generation
  start.disabled = true
  set(feedStatus, '연결 중')
  try {
    const camera = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } },
    })
    if (session !== generation) { camera.getTracks().forEach(track => track.stop()); return }
    stream = camera
    video.srcObject = camera
    await video.play()
    if (session !== generation) return
    video.hidden = false
    get('robot-empty').hidden = true
    start.disabled = false; paintCameraButton(true)
    set(feedStatus, '모델 준비 중')
    set(feedback, '손 추적을 준비하는 중이에요.')
    camera.getVideoTracks().forEach(track => {
      track.enabled = !document.hidden
      track.addEventListener('ended', () => {
        if (session === generation) stopCamera('카메라 연결이 끊겼어요.')
      }, { once: true })
    })
    const tracker = new CameraTracking()
    tracking = tracker
    await tracker.start()
    if (session !== generation) return
    ready = true
    manualClosed = false
    set(feedStatus, '손 찾는 중')
    queue()
  } catch (error) {
    if (session !== generation) return
    const denied = error instanceof DOMException && error.name === 'NotAllowedError'
    stopCamera(denied ? '브라우저에서 카메라 권한을 허용해 주세요.' : '카메라 또는 손 추적 모델을 열 수 없어요. 수동 조작을 이용할 수 있습니다.')
  } finally {
    if (session === generation) starting = false
  }
}

function aim(event: PointerEvent) {
  const box = stage.getBoundingClientRect()
  const point = cell?.aim((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height)
  if (point) { desired = point; queue() }
}

stage.addEventListener('pointermove', event => {
  if (ready || (pointer !== null && pointer !== event.pointerId) || (event.pointerType !== 'mouse' && pointer === null)) return
  aim(event)
})
stage.addEventListener('pointerdown', event => {
  if (ready || pointer !== null || event.button !== 0) return
  pointer = event.pointerId
  stage.setPointerCapture(event.pointerId)
  aim(event)
  manualClosed = true
  queue()
})
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
  stage.addEventListener(name, event => {
    if (pointer !== event.pointerId) return
    pointer = null; manualClosed = false
    queue()
  })
}
stage.addEventListener('keydown', event => {
  if (ready) return
  const directions: Record<string, [number, number]> = { ArrowUp: [0,.18], ArrowDown: [0,-.18], ArrowLeft: [-.18,0], ArrowRight: [.18,0] }
  const move = directions[event.key]
  if (move) {
    event.preventDefault()
    desired = { ...desired, x: clamp(desired.x + move[0],-2.75,2.75), y: clamp(desired.y + move[1],level,2.70) }
  } else if (event.code === 'Space') {
    event.preventDefault(); manualClosed = true
  } else if (event.key === 'Escape') manualClosed = false
  queue()
})
stage.addEventListener('keyup', event => { if (event.code === 'Space') { manualClosed = false; queue() } })
stage.addEventListener('blur', () => { manualClosed = false; queue() })
start.addEventListener('click', () => { if (stream) stopCamera(); else void startCamera() })
function setWireframe(enabled: boolean) {
  if (!cell) return
  cell.drafting.wireframe(enabled)
  solid.setAttribute('aria-pressed', String(!enabled))
  wireframe.setAttribute('aria-pressed', String(enabled))
  queue()
}
solid.addEventListener('click', () => setWireframe(false))
wireframe.addEventListener('click', () => setWireframe(true))
reset.addEventListener('click', () => {
  manualClosed = false
  gesture.reset()
  transfer.reset()
  cell?.drafting.clear()
  if (!ready) desired = { ...home }
  queue()
})

const observer = new ResizeObserver(resize)
document.addEventListener('visibilitychange', () => {
  cancelAnimationFrame(frame); frame = 0; last = 0
  manualClosed = false; pointer = null
  stream?.getVideoTracks().forEach(track => { track.enabled = !document.hidden })
  if (!document.hidden) queue()
})
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault()
  cell = null
  stopCamera()
  get('robot-unsupported').hidden = false
  solid.disabled = wireframe.disabled = reset.disabled = true
})
window.addEventListener('pagehide', () => {
  disposed = true
  cancelAnimationFrame(frame)
  stopCamera()
  observer.disconnect()
  cell?.dispose(); cell = null
})
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })

try {
  cell = createCell(canvas)
  observer.observe(stage)
  resize()
} catch (error) {
  console.error('Robot work cell:', error)
  get('robot-unsupported').hidden = false
  solid.disabled = wireframe.disabled = start.disabled = reset.disabled = true
}
