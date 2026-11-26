import './style.css'
import { BubbleGrid, ready, type Point, type Bubble } from './model.ts'
import { BubbleRenderer } from './render.ts'
import { InterferingHand } from './hand.ts'
import { PopAudio } from './audio.ts'

document.title = '뽁뽁이 — Vibe Playroom'
document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', '#e5ebea')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="bubble-page">
    <canvas id="bubble-canvas" tabindex="0" role="application" aria-label="뽁뽁이 놀이터. 클릭, 터치하거나 누른 채 드래그해서 터뜨리세요. 옆에서 들어오는 손이 잠시 방해합니다. 터진 뽁뽁이는 다시 부풀어 오릅니다. 키보드는 방향키로 이동하고 스페이스나 엔터로 터뜨리세요." aria-describedby="bubble-guide"></canvas>
    <div class="sheet-shade" aria-hidden="true"></div>
    <header class="bubble-header">
      <div class="room-title"><span class="room-eyebrow">VIBE® / PLAYROOM 002</span><h1>잠깐, 뽁뽁이.</h1><p>손보다 빠르게, 뽁.</p></div>
      <div class="room-tools">
        <div class="pop-meter"><span>POPPED</span><strong id="pop-count">000000</strong></div>
        <button id="sound-toggle" class="sound-button" type="button" aria-pressed="true" aria-label="뽁뽁이 소리 끄기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4ZM17 8c2 2 2 6 0 8M20 5c4 4 4 10 0 14"/></svg><span id="sound-label">소리 켜짐</span></button>
      </div>
    </header>
    <footer class="bubble-footer" id="bubble-guide"><span>CLICK / TOUCH / DRAG</span><p>누르거나 쓸어보세요. 터진 뽁뽁이는 잠시 후 다시 부풀어요.</p><span class="hand-warning">옆에서 들어오는 손을 조심하세요 ↗</span></footer>
    <p class="sr-only" id="bubble-announcement" role="status" aria-live="polite"></p>
  </main>
`

const canvas = document.querySelector<HTMLCanvasElement>('#bubble-canvas')!
const ctx = canvas.getContext('2d')!
const countLabel = document.querySelector<HTMLElement>('#pop-count')!
const soundButton = document.querySelector<HTMLButtonElement>('#sound-toggle')!
const soundLabel = document.querySelector<HTMLSpanElement>('#sound-label')!
const announcement = document.querySelector<HTMLParagraphElement>('#bubble-announcement')!
const grid = new BubbleGrid()
const renderer = new BubbleRenderer(canvas)
const hand = new InterferingHand()
const sound = new PopAudio()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
hand.reducedMotion = reducedMotion.matches
let width = innerWidth, height = innerHeight, total = 0
let active: { id: number; previous: Point } | null = null
let hovered: Bubble | null = null, focused: Bubble | null = null
let keyboardVisible = false, frameId = 0, lastAnnouncement = -Infinity
const visited = new Set<string>()

function nearest(point: Point) {
  return grid.bubbles.reduce<Bubble | null>((best, b) => {
    if (b.x < b.radius || b.x > width - b.radius || b.y < b.radius || b.y > height - b.radius) return best
    return !best || Math.hypot(b.x - point.x, b.y - point.y) < Math.hypot(best.x - point.x, best.y - point.y) ? b : best
  }, null)
}

function resize() {
  cancel()
  hand.reset()
  width = innerWidth; height = Math.max(360, innerHeight)
  grid.resize(width, height)
  const ratio = Math.min(devicePixelRatio || 1, width < 600 ? 1.5 : 1.75)
  renderer.resize(width, height, ratio, grid.spacing * .416)
  focused = nearest(focused ?? { x: width / 2, y: height / 2 })
  hovered = null
}

function point(event: PointerEvent): Point {
  const rect = canvas.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function updateSoundLabel() {
  const on = sound.enabled && !sound.unavailable
  soundButton.setAttribute('aria-pressed', String(on))
  soundButton.setAttribute('aria-label', on ? '뽁뽁이 소리 끄기' : '뽁뽁이 소리 켜기')
  soundLabel.textContent = sound.unavailable ? '소리 지원 안 됨' : on ? '소리 켜짐' : '소리 꺼짐'
}

function popAlong(from: Point, to: Point) {
  const now = performance.now(), before = total
  for (const bubble of grid.along(from, to)) {
    if (visited.has(bubble.id) || !ready(bubble, now)) continue
    if (hand.blocks(bubble, now, width)) {
      if (now - lastAnnouncement > 700) { announcement.textContent = '손이 가로막았어요! 다른 뽁뽁이를 눌러보세요.'; lastAnnouncement = now }
      continue
    }
    if (!grid.pop(bubble, now)) continue
    visited.add(bubble.id); total++
    sound.play(bubble.x, width)
    hand.trigger(bubble, now, width, height)
  }
  if (before !== total) {
    countLabel.textContent = String(total).padStart(6, '0')
    if (now - lastAnnouncement > 700) { announcement.textContent = `뽁! 지금까지 ${total}개를 터뜨렸어요.`; lastAnnouncement = now }
    updateSoundLabel()
  }
}

function cancel() {
  const id = active?.id
  active = null; visited.clear()
  if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
}

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || active) return
  event.preventDefault(); keyboardVisible = false
  const p = point(event)
  active = { id: event.pointerId, previous: p }; visited.clear()
  canvas.setPointerCapture(event.pointerId)
  sound.unlock(); popAlong(p, p)
})
canvas.addEventListener('pointermove', event => {
  if (active && active.id !== event.pointerId) return
  const p = point(event)
  hovered = grid.along(p, p)[0] ?? null
  if (!active) return
  const samples = event.getCoalescedEvents?.() ?? []
  for (const sample of (samples.length ? samples.slice(-16) : [event])) {
    const next = point(sample)
    popAlong(active.previous, next); active.previous = next
  }
})
canvas.addEventListener('pointerup', event => {
  if (active?.id !== event.pointerId) return
  popAlong(active.previous, point(event)); cancel()
  if (event.pointerType !== 'mouse') hovered = null
})
for (const name of ['pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(name, event => { if (active?.id === event.pointerId) cancel() })
canvas.addEventListener('pointerleave', () => { hovered = null })
canvas.addEventListener('contextmenu', event => event.preventDefault())
canvas.addEventListener('focus', () => { keyboardVisible = true })
canvas.addEventListener('blur', () => { cancel(); keyboardVisible = false })
canvas.addEventListener('keydown', event => {
  const directions: Record<string, Point> = {
    ArrowLeft: { x: -grid.spacing, y: 0 }, ArrowRight: { x: grid.spacing, y: 0 },
    ArrowUp: { x: 0, y: -grid.spacing * .866 }, ArrowDown: { x: 0, y: grid.spacing * .866 },
  }
  if (directions[event.key]) {
    event.preventDefault(); keyboardVisible = true
    const current = focused ?? { x: width / 2, y: height / 2 }, delta = directions[event.key]
    focused = nearest({ x: current.x + delta.x, y: current.y + delta.y })
  } else if (event.code === 'Space' || event.key === 'Enter') {
    event.preventDefault()
    if (event.repeat || !focused) return
    keyboardVisible = true; visited.clear(); sound.unlock(); popAlong(focused, focused)
  } else if (event.key === 'Escape') cancel()
})
soundButton.addEventListener('click', () => { sound.toggle(); updateSoundLabel() })
window.addEventListener('resize', resize)
window.addEventListener('blur', cancel)
reducedMotion.addEventListener('change', () => { hand.reducedMotion = reducedMotion.matches })

function render(now: number) {
  renderer.draw(grid, now, hovered, keyboardVisible ? focused : null)
  hand.draw(ctx, now, width)
  frameId = requestAnimationFrame(render)
}

document.addEventListener('visibilitychange', () => {
  cancel(); cancelAnimationFrame(frameId)
  if (document.hidden) sound.suspend()
  else frameId = requestAnimationFrame(render)
})
window.addEventListener('pagehide', () => { cancelAnimationFrame(frameId); sound.suspend() })
resize()
frameId = requestAnimationFrame(render)
