import './style.css'
import { Space, drawPlanet } from './space.ts'
import { Fireworks, chargeAt, dragDirection, planFlight, type Point } from './fireworks.ts'
import { FrameQuality, chooseHue, type MagneticPointer } from './art.ts'

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="universe" aria-label="Vibe Coding Workshop, 참여형 디지털 아트">
    <canvas id="sky" aria-hidden="true"></canvas>
    <canvas id="playground" tabindex="0" role="application"
      aria-label="디지털 아트 캔버스. 마우스를 움직이면 입자가 반응합니다. 클릭하거나 터치하면 에너지 파동이 퍼집니다. 길게 누르면 더 커집니다. 한 방향으로 드래그하고 놓으면 행성이 날아가 터지고, 곡선을 그리면 경로를 따라 연쇄적으로 터집니다. 키보드는 방향키로 이동하고 스페이스로 충전 후 발사합니다. Escape로 취소합니다."
      aria-describedby="instructions"></canvas>
    <div class="art-vignette" aria-hidden="true"></div>

    <header class="masthead">
      <a class="wordmark" href="./" aria-label="Vibe Coding Workshop 홈">vibe<span>®</span></a>
      <div class="edition"><span>INDEPENDENT CREATIVE CODING</span><span>ART / CODE / HUMAN INPUT</span></div>
      <div class="header-actions">
        <div class="live-mark"><i></i><span>LIVE EXPERIMENT<br><b>VOL. 001 — UNREPEATABLE</b></span></div>
        <a class="bubble-launch penguin-launch" href="?room=paper-pressure" target="_blank" rel="noopener noreferrer">종이 구기기 ↗</a>
        <a class="bubble-launch penguin-launch" href="?room=little-grove" target="_blank" rel="noopener noreferrer">작은 숲별 ↗</a>
        <button class="bubble-launch" id="open-bubble" type="button" aria-label="뽁뽁이 놀이터를 새 창에서 열기">뽁뽁이 열기 <span aria-hidden="true">↗</span></button>
        <a class="bubble-launch penguin-launch mochi-launch" id="open-mochi" href="?room=mochi" target="_blank" rel="noopener noreferrer" aria-label="모찌 만들기를 새 탭에서 열기">모찌 만들기 <span aria-hidden="true">↗</span></a>
        <a class="bubble-launch penguin-launch" id="open-penguin" href="?room=clay-penguin" target="_blank" rel="noopener noreferrer" aria-label="클레이 펭귄을 새 탭에서 열기">펭귄 열기 <span aria-hidden="true">↗</span></a>
        <a class="bubble-launch penguin-launch" id="open-water" href="?room=water-touch" target="_blank" rel="noopener noreferrer" aria-label="여덟 번째 예제 WaterTouch를 새 탭에서 열기">WaterTouch <span aria-hidden="true">↗</span></a>
        <a class="bubble-launch penguin-launch" id="open-rubber" href="?room=rubber-human" target="_blank" rel="noopener noreferrer" aria-label="고무 인간을 새 탭에서 열기">고무 인간 <span aria-hidden="true">↗</span></a>
        <a class="bubble-launch penguin-launch" href="?room=maplestory" target="_blank" rel="noopener noreferrer" aria-label="칼싸움 워크숍 예제를 새 탭에서 열기">칼싸움 <span aria-hidden="true">↗</span></a>
        <a class="bubble-launch penguin-launch" href="?room=robot-arm" target="_blank" rel="noopener noreferrer" aria-label="VISION-BASED ROBOT ARM CONTROL을 새 탭에서 열기">ROBOT ARM <span aria-hidden="true">↗</span></a>
        <a class="bubble-launch penguin-launch" href="?room=humanoid-dance" target="_blank" rel="noopener noreferrer" aria-label="HUMANOID DANCE를 새 탭에서 열기">HUMANOID DANCE <span aria-hidden="true">↗</span></a>
        <a class="bubble-launch penguin-launch" href="?room=moth-attack" target="_blank" rel="noopener noreferrer">FACE BURST <span aria-hidden="true">↗</span></a>
      </div>
    </header>

    <div class="exhibit-label" aria-hidden="true"><span>(001)</span> A LITTLE SPACE FOR WONDER <span class="label-rule"></span> PARTICIPATORY DIGITAL ART</div>
    <section class="intro" aria-labelledby="title">
      <h1 id="title" aria-label="Vibe Coding Workshop">
        <span class="title-line title-first"><span>VIBE</span> <span>CODING</span><span class="title-arrow" aria-hidden="true">↗</span></span>
        <span class="title-line title-second">WORKSHOP<span class="title-registration" aria-hidden="true">®</span></span>
      </h1>
      <div class="hero-bottom">
        <div class="hero-copy"><p>작은 터치 하나로, 당신만의 우주를 깨워보세요.</p><span>NO TWO GESTURES. NO TWO WORLDS.</span></div>
        <p class="hero-manifesto">질서와 우연 사이.<br>당신의 움직임이 작품이 됩니다.</p>
      </div>
    </section>

    <aside class="field-readout" aria-hidden="true"><span class="readout-cross">+</span><span id="field-status">FIELD / FREEFLOW</span><span id="coordinates">X ——— &nbsp; Y ———</span></aside>
    <span class="side-caption" aria-hidden="true">AN OPEN SYSTEM FOR UNEXPECTED THINGS</span>

    <footer class="bottom-bar">
      <div class="interaction-heading"><span>YOUR INPUT IS THE ARTWORK.</span><span class="input-prompt">MOVE TO DISTURB THE FIELD ↙</span></div>
      <div class="instructions" id="instructions">
        <div class="instruction"><span class="instruction-number">01 /</span><div><b>CLICK <span>↗</span></b><span>클릭·터치로 에너지 파동</span></div></div>
        <div class="instruction"><span class="instruction-number">02 /</span><div><b>HOLD <span>+</span></b><span>길게 누를수록 더 크게</span></div></div>
        <div class="instruction"><span class="instruction-number">03 /</span><div><b>SWIPE <span>→</span></b><span>한 방향으로 드래그 후 발사</span></div></div>
        <div class="instruction"><span class="instruction-number">04 /</span><div><b>DRAW <span>~</span></b><span>곡선을 따라 이어지는 폭발</span></div></div>
      </div>
      <div class="colophon"><span>VIBE CODING WORKSHOP © 2026</span><span>SOME IDEAS START WITH A SPARK.</span><span>MADE OF STARDUST & CURIOSITY <i>↗</i></span></div>
    </footer>
    <div class="charge-label" aria-hidden="true"><span id="charge-text">CHARGE / 000</span></div>
    <p class="sr-only" id="announcement" role="status" aria-live="polite"></p>
  </main>
`

const sky = document.querySelector<HTMLCanvasElement>('#sky')!
const canvas = document.querySelector<HTMLCanvasElement>('#playground')!
const context = canvas.getContext('2d')!
const chargeLabel = document.querySelector<HTMLDivElement>('.charge-label')!
const chargeText = document.querySelector<HTMLSpanElement>('#charge-text')!
const fieldStatus = document.querySelector<HTMLSpanElement>('#field-status')!
const coordinates = document.querySelector<HTMLSpanElement>('#coordinates')!
const announcement = document.querySelector<HTMLParagraphElement>('#announcement')!
document.querySelector<HTMLButtonElement>('#open-bubble')!.addEventListener('click', () => {
  const url = new URL(window.location.href)
  url.search = ''; url.hash = ''; url.searchParams.set('room', 'bubble-wrap')
  window.open(url.href, '_blank', 'popup=yes,width=1200,height=820,noopener,noreferrer')
})
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const space = new Space(sky)
const fireworks = new Fireworks(reducedMotion.matches)
const quality = new FrameQuality(innerWidth < 700, navigator.hardwareConcurrency || 4)
const pointer: MagneticPointer = { x: innerWidth * .65, y: innerHeight * .5, active: 0, vx: 0, vy: 0 }
const target = { x: pointer.x, y: pointer.y, active: 0 }
space.setPointer(pointer); fireworks.setPointer(pointer)

type Gesture = { id: number; start: number; hue: number; points: Point[]; position: Point; travel: number }
let gesture: Gesture | null = null
let keyboardPosition: Point = { x: innerWidth / 2, y: innerHeight * .64 }
let keyboardVisible = false
let width = innerWidth, height = innerHeight
let lastFrame = 0, animationId = 0, lastReadout = 0
let lastAnnouncement = -Infinity
let ambientNeedsDraw = true
let hiddenAt = 0

function resize() {
  width = innerWidth; height = Math.max(360, innerHeight)
  quality.configure(width < 700, navigator.hardwareConcurrency || 4)
  const ratio = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : 1.75)
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio)
  canvas.style.width = `${width}px`; canvas.style.height = `${height}px`
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  space.resize(width, height, ratio)
  keyboardPosition.x = Math.min(keyboardPosition.x, width - 20); keyboardPosition.y = Math.min(keyboardPosition.y, height - 20)
  ambientNeedsDraw = true
  cancelGesture()
}

function localPoint(event: PointerEvent): Point {
  const rect = canvas.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function follow(point: Point) { target.x = point.x; target.y = point.y; target.active = 1 }

function begin(id: number, point: Point) {
  if (gesture) return
  gesture = { id, start: performance.now(), hue: chooseHue(), points: [point], position: point, travel: 0 }
  follow(point)
  fieldStatus.textContent = 'FIELD / CHARGING'
  chargeLabel.classList.add('visible')
}

function move(point: Point) {
  follow(point)
  if (!gesture) return
  const previous = gesture.position
  gesture.travel += Math.hypot(point.x - previous.x, point.y - previous.y)
  fireworks.trace(previous, point, gesture.hue)
  gesture.position = point
  if (Math.hypot(point.x - gesture.points.at(-1)!.x, point.y - gesture.points.at(-1)!.y) >= 5) {
    gesture.points.push(point)
    if (gesture.points.length > 700) gesture.points = gesture.points.filter((_, i) => i % 2 === 0)
  }
}

function release() {
  if (!gesture) return
  const active = gesture, now = performance.now(), power = chargeAt(now - active.start)
  const isTrail = active.travel > 24
  const direction = dragDirection(active.points[0], active.position, active.travel)
  active.points.push(active.position)
  if (direction) fireworks.shoot(active.position, direction, active.travel, power, active.hue, now, width, height)
  else if (isTrail) fireworks.trail(active.points, power, now)
  else {
    const node = space.hit(active.position.x, active.position.y, now)
    fireworks.launch(active.position, node ? Math.max(power, node.radius / 27) : power, node?.hue ?? active.hue, now)
  }
  if (now - lastAnnouncement > 1200) {
    announcement.textContent = direction ? '드래그한 방향으로 행성이 날아가 에너지 구조로 분해됩니다.' : isTrail ? '그린 경로를 따라 에너지 파동이 이어집니다.' : `에너지 파동이 생성되었습니다. 충전량 ${Math.round((power - .65) / 2.35 * 100)}%.`
    lastAnnouncement = now
  }
  fieldStatus.textContent = direction ? 'FIELD / PROJECTILE' : isTrail ? 'FIELD / SEQUENCE' : 'FIELD / RESONANCE'
  gesture = null; chargeLabel.classList.remove('visible')
}

function cancelGesture() {
  const id = gesture?.id
  gesture = null; chargeLabel.classList.remove('visible')
  fieldStatus.textContent = 'FIELD / FREEFLOW'
  if (id !== undefined && id >= 0 && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
}

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || gesture) return
  event.preventDefault(); keyboardVisible = false
  canvas.setPointerCapture(event.pointerId)
  begin(event.pointerId, localPoint(event))
})
canvas.addEventListener('pointermove', event => {
  if (gesture && gesture.id !== event.pointerId) return
  if (event.pointerType === 'touch' && !gesture) return
  const samples = event.getCoalescedEvents?.() ?? []
  for (const sample of (samples.length ? samples.slice(-12) : [event])) move(localPoint(sample))
})
canvas.addEventListener('pointerup', event => {
  if (gesture?.id !== event.pointerId) return
  move(localPoint(event)); release()
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
  if (event.pointerType !== 'mouse') target.active = 0
})
for (const name of ['pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(name, event => {
  if (gesture?.id === event.pointerId) { cancelGesture(); target.active = 0 }
})
canvas.addEventListener('pointerleave', () => { if (!gesture) target.active = 0 })
canvas.addEventListener('contextmenu', event => event.preventDefault())
canvas.addEventListener('keydown', event => {
  const step = event.shiftKey ? 40 : 15
  const directions: Record<string, Point> = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } }
  if (directions[event.key]) {
    event.preventDefault(); keyboardVisible = true
    keyboardPosition = { x: Math.max(20, Math.min(width - 20, keyboardPosition.x + directions[event.key].x)), y: Math.max(20, Math.min(height - 20, keyboardPosition.y + directions[event.key].y)) }
    follow(keyboardPosition)
    if (gesture?.id === -1) move({ ...keyboardPosition })
  } else if (event.code === 'Space') {
    event.preventDefault(); keyboardVisible = true
    if (!event.repeat) begin(-1, { ...keyboardPosition })
  } else if (event.key === 'Escape') cancelGesture()
})
canvas.addEventListener('keyup', event => { if (event.code === 'Space' && gesture?.id === -1) { event.preventDefault(); release() } })
canvas.addEventListener('blur', () => { cancelGesture(); target.active = 0 })
window.addEventListener('blur', () => { cancelGesture(); target.active = 0 })
window.addEventListener('resize', resize)
reducedMotion.addEventListener('change', () => {
  fireworks.reducedMotion = reducedMotion.matches; ambientNeedsDraw = true
  context.clearRect(0, 0, width, height)
})

function render(now: number) {
  const elapsed = lastFrame ? now - lastFrame : 16.7
  const delta = Math.min(elapsed / 1000, .04)
  lastFrame = now; quality.sample(elapsed)
  const blend = 1 - Math.exp(-delta * 11), previousX = pointer.x, previousY = pointer.y
  pointer.x += (target.x - pointer.x) * blend; pointer.y += (target.y - pointer.y) * blend
  pointer.vx = (pointer.x - previousX) / Math.max(.001, delta); pointer.vy = (pointer.y - previousY) / Math.max(.001, delta)
  pointer.active += (target.active - pointer.active) * blend
  if (!target.active && pointer.active < .002) pointer.active = 0

  // Transparent, time-correct decay preserves trails without darkening the artwork below.
  context.save(); context.globalCompositeOperation = 'destination-out'
  context.fillStyle = `rgba(0, 0, 0, ${1 - Math.exp(-delta * (reducedMotion.matches ? 10 : 3.6))})`
  context.fillRect(0, 0, width, height); context.restore()
  if (!reducedMotion.matches || ambientNeedsDraw) { space.draw(now, reducedMotion.matches, delta, quality.value); ambientNeedsDraw = false }
  fireworks.draw(context, now, delta, Math.round((reducedMotion.matches ? 1500 : 4800) * quality.value))

  if (gesture) {
    const power = chargeAt(now - gesture.start)
    const direction = dragDirection(gesture.points[0], gesture.position, gesture.travel)
    const aim = direction ? planFlight(gesture.position, direction, gesture.travel, power, width, height) : undefined
    fireworks.drawGesture(context, gesture.points, gesture.position, power, gesture.hue, reducedMotion.matches ? 0 : now, aim)
    const radius = 12 + power * 11
    drawPlanet(context, gesture.position.x, gesture.position.y, radius, gesture.hue, reducedMotion.matches ? -.3 : now / 4500, 1, true)
    const percent = String(Math.round((power - .65) / 2.35 * 100)).padStart(3, '0')
    chargeText.textContent = direction ? `RELEASE TO LAUNCH / ${percent}` : gesture.travel > 24 ? `SEQUENCE ARMED / ${percent}` : `CHARGE / ${percent}${power >= 2.9 ? ' — FULL' : ''}`
    chargeLabel.style.left = `${Math.max(115, Math.min(width - 115, gesture.position.x))}px`
    chargeLabel.style.top = `${Math.min(height - 36, gesture.position.y + radius + 30)}px`
  }
  if (keyboardVisible && !gesture) {
    context.strokeStyle = 'rgba(205, 234, 121, .8)'; context.lineWidth = .75
    context.beginPath(); context.arc(keyboardPosition.x, keyboardPosition.y, 10, 0, Math.PI * 2)
    context.moveTo(keyboardPosition.x - 17, keyboardPosition.y); context.lineTo(keyboardPosition.x + 17, keyboardPosition.y)
    context.moveTo(keyboardPosition.x, keyboardPosition.y - 17); context.lineTo(keyboardPosition.x, keyboardPosition.y + 17); context.stroke()
  }
  if (now - lastReadout > 120) {
    coordinates.textContent = target.active ? `X ${Math.round(target.x).toString().padStart(4, '0')}  Y ${Math.round(target.y).toString().padStart(4, '0')}` : 'X ————  Y ————'
    lastReadout = now
  }
  animationId = requestAnimationFrame(render)
}

document.addEventListener('visibilitychange', () => {
  cancelGesture(); target.active = 0
  cancelAnimationFrame(animationId)
  if (document.hidden) hiddenAt = performance.now()
  else {
    fireworks.elapse(Math.max(0, (performance.now() - hiddenAt) / 1000))
    context.clearRect(0, 0, width, height)
    lastFrame = 0; ambientNeedsDraw = true; animationId = requestAnimationFrame(render)
  }
})
resize()
animationId = requestAnimationFrame(render)
