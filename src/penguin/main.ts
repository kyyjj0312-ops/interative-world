import './style.css'
import { PenguinMotion } from './motion.ts'
import { PenguinScene } from './scene.ts'
import { HonkAudio } from './audio.ts'

document.title = '삐포, 뿌우—! — Vibe Clay Playroom'
document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', '#f3eee5')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="penguin-page" id="penguin-page">
    <header class="penguin-header"><a href="./" class="penguin-brand" aria-label="Vibe Coding Workshop으로 돌아가기">vibe<span>®</span></a><span class="playroom-index">A LITTLE CLAY, A LOT OF PERSONALITY.<br><b>PLAYROOM / 003</b></span><button id="honk-sound" type="button" aria-pressed="true" aria-label="펭귄 소리 끄기"><span class="sound-dot"></span><span id="honk-sound-label">SOUND ON</span></button></header>
    <div class="clay-stage">
      <p class="character-eyebrow">MEET PIPO <span>—</span> YOUR LITTLE CLAY FRIEND</p>
      <div class="clay-orb" id="clay-orb">
        <canvas id="penguin-canvas" tabindex="0" role="application" aria-label="빨간 나팔형 부리를 가진 오리지널 점토 펭귄 삐포. 마우스나 손가락을 움직이면 고개와 눈과 부리가 함께 따라갑니다. 클릭하거나 터치하면 먼저 그 방향을 보고 부리가 앞으로 길게 뻗으며 뿌우 액션을 합니다. 방향키로 시선을 옮기고 스페이스 또는 엔터로 액션을 실행할 수 있습니다." aria-describedby="penguin-guide"></canvas>
        <span class="clay-speech" id="clay-speech" aria-hidden="true">뿌우—!</span>
        <p class="scene-error" id="scene-error" role="alert" hidden>3D 화면을 불러오지 못했어요. WebGL을 지원하는 브라우저에서 다시 열어주세요.</p>
      </div>
      <div class="character-caption"><h1>눈이 마주치면, <em>뿌우—.</em></h1><p id="penguin-guide">마우스로 시선을 이끌고, 클릭하거나 터치해 보세요.</p></div>
    </div>
    <footer class="penguin-footer"><span>HAND-SHAPED. A LITTLE WONKY. FULL OF LIFE.</span><span id="penguin-state">JUST LOOKING AROUND ↗</span></footer>
    <p class="sr-only" id="penguin-announcement" role="status" aria-live="polite"></p>
  </main>
`

const page = document.querySelector<HTMLElement>('#penguin-page')!
const orb = document.querySelector<HTMLDivElement>('#clay-orb')!
const canvas = document.querySelector<HTMLCanvasElement>('#penguin-canvas')!
const speech = document.querySelector<HTMLSpanElement>('#clay-speech')!
const status = document.querySelector<HTMLSpanElement>('#penguin-state')!
const announcement = document.querySelector<HTMLParagraphElement>('#penguin-announcement')!
const soundButton = document.querySelector<HTMLButtonElement>('#honk-sound')!
const soundLabel = document.querySelector<HTMLSpanElement>('#honk-sound-label')!
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const motion = new PenguinMotion(), sound = new HonkAudio()
motion.reducedMotion = reducedMotion.matches
let scene: PenguinScene | null = null, frameId = 0, lastFrame = 0
let lastAnnounce = -Infinity, look = { x: -.48, y: -.06 }, phase = 'idle'

function normalize(x: number, y: number) {
  const rect = orb.getBoundingClientRect()
  return { x: Math.max(-1, Math.min(1, (x - rect.left - rect.width / 2) / (rect.width * .65))), y: Math.max(-1, Math.min(1, (y - rect.top - rect.height / 2) / (rect.height * .65))) }
}

function press(x: number, y: number) {
  look = { x, y }; sound.prepare(); motion.press(x, y, performance.now())
}

page.addEventListener('pointermove', event => {
  look = normalize(event.clientX, event.clientY); motion.look(look.x, look.y)
})
page.addEventListener('pointerdown', event => {
  if (event.button !== 0 || (event.target as Element).closest('button, a')) return
  event.preventDefault()
  const point = normalize(event.clientX, event.clientY); press(point.x, point.y)
})
page.addEventListener('pointerleave', () => { motion.look(-.48, -.06) })
canvas.addEventListener('keydown', event => {
  const directions: Record<string, [number, number]> = { ArrowLeft: [-.2, 0], ArrowRight: [.2, 0], ArrowUp: [0, -.2], ArrowDown: [0, .2] }
  if (directions[event.key]) {
    event.preventDefault()
    const [x, y] = directions[event.key]
    look = { x: Math.max(-1, Math.min(1, look.x + x)), y: Math.max(-1, Math.min(1, look.y + y)) }
    motion.look(look.x, look.y)
  } else if (event.code === 'Space' || event.key === 'Enter') {
    event.preventDefault(); if (!event.repeat) press(look.x, look.y)
  } else if (event.key === 'Escape') motion.rest()
})
soundButton.addEventListener('click', () => {
  sound.toggle(); soundButton.setAttribute('aria-pressed', String(sound.enabled))
  soundButton.setAttribute('aria-label', sound.enabled ? '펭귄 소리 끄기' : '펭귄 소리 켜기')
  soundLabel.textContent = sound.enabled ? 'SOUND ON' : 'SOUND OFF'
})
reducedMotion.addEventListener('change', () => { motion.reducedMotion = reducedMotion.matches })

function resize() { scene?.resize(orb.getBoundingClientRect().width) }
function render(now: number) {
  const delta = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 1 / 60
  lastFrame = now
  const pose = motion.tick(now, delta)
  scene?.draw(pose, now)
  if (pose.phase !== phase) {
    phase = pose.phase
    speech.classList.toggle('is-blowing', phase === 'blow')
    status.textContent = { idle: 'JUST LOOKING AROUND ↗', aim: 'WAIT, OVER THERE?', blow: 'A VERY IMPORTANT POOO—!', settle: 'WHO, ME? NOTHING HAPPENED.' }[phase] ?? ''
  }
  if (pose.playSound) {
    sound.play()
    if (now - lastAnnounce > 900) { announcement.textContent = '삐포가 그 방향을 바라보고 부리를 길게 내밀며 뿌우—! 하고 윙크합니다.'; lastAnnounce = now }
  }
  frameId = requestAnimationFrame(render)
}

try {
  scene = new PenguinScene(canvas); resize(); frameId = requestAnimationFrame(render)
} catch {
  document.querySelector<HTMLParagraphElement>('#scene-error')!.hidden = false
  status.textContent = 'PLEASE TRY A WEBGL BROWSER'
}
const observer = new ResizeObserver(resize); observer.observe(orb)
document.addEventListener('visibilitychange', () => {
  cancelAnimationFrame(frameId); motion.rest(); lastFrame = 0
  if (document.hidden) sound.suspend()
  else if (scene) frameId = requestAnimationFrame(render)
})
window.addEventListener('pagehide', event => {
  cancelAnimationFrame(frameId); sound.suspend()
  if (!event.persisted) { observer.disconnect(); scene?.dispose(); sound.dispose() }
})
window.addEventListener('pageshow', event => { if (event.persisted && scene) { lastFrame = 0; frameId = requestAnimationFrame(render) } })
