import './style.css'
import { drawImpact, drawSlash, paintScenery, type Attack } from './art.ts'
import { HumanSegmentation } from './human.ts'
import { bladeTip, cameraCover, hitsPerson, mirrorPoint, skills, sweepHit, type Mask, type Point } from './model.ts'
import { angleDelta, drawSword, loadSword, type SwordPose } from './sword.ts'
import { Collection } from './collection.ts'

document.title = '칼싸움 — Vibe Coding Workshop'
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#141d34')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="maple" aria-label="칼싸움 워크숍 예제">
    <div class="maple-field" id="maple-field" tabindex="0" aria-label="공격 영역" aria-describedby="maple-instructions">
      <canvas id="maple-scenery" aria-hidden="true"></canvas>
      <video id="maple-video" muted playsinline aria-hidden="true" hidden></video>
      <div class="maple-wash" aria-hidden="true"></div>
      <canvas id="maple-action" aria-hidden="true"></canvas>
      <div class="maple-sword-standby" aria-hidden="true"><img src="${import.meta.env.BASE_URL}maple/sword.png" alt="">검 대기</div>
    </div>
    <header class="maple-header">
      <a href="./" aria-label="워크숍 홈"><span aria-hidden="true">↖</span> WORKSHOP</a>
      <div class="maple-camera"><span id="maple-signal" class="maple-signal"></span><span id="maple-status">연습 화면</span><button type="button" id="maple-camera" aria-pressed="false">카메라 켜기</button></div>
    </header>
    <section class="maple-intro" id="maple-intro" aria-labelledby="maple-title">
      <div class="maple-kicker"><span aria-hidden="true"></span> CAMERA COMBAT</div>
      <h1 id="maple-title">칼싸움<span aria-hidden="true">✦</span></h1>
      <p>카메라 앞에서 주먹을 쥐어 픽셀 검을 잡으세요.<br>손을 움직여 검날이 지나가는 곳을 공격해보세요.</p>
    </section>
    <div class="maple-fight" aria-label="전투 현황">
      <span>HITS <strong id="maple-hits">00</strong></span>
      <span id="maple-feedback">공격할 곳을 눌러보세요</span>
    </div>
    <footer class="maple-bottom">
      <div class="maple-inventory"><span>수집한 개체</span><div id="maple-inventory" class="maple-inventory-slots" aria-label="수집한 개체"><small>12회 명중하면 수집</small></div></div>
      <p id="maple-instructions"><span class="maple-practice-help">클릭 · 터치로 연습</span><span class="maple-live-help">주먹 쥐기 · 손 휘두르기</span> <span>1–4</span> 스킬 선택</p>
      <div class="maple-hud">
        <div class="maple-class"><div class="maple-crest" aria-hidden="true"><i></i></div><div><b>잿빛 전사</b><small>ASH GUARD</small></div></div>
        <div class="maple-vitals">
          <div class="maple-vital"><span>HP</span><div class="maple-meter maple-hp" role="meter" aria-label="체력" aria-valuemin="0" aria-valuemax="840" aria-valuenow="840"><i></i><b>840 / 840</b></div></div>
          <div class="maple-vital"><span>MP</span><div class="maple-meter maple-mp" id="maple-mp" role="meter" aria-label="마나" aria-valuemin="0" aria-valuemax="120" aria-valuenow="120"><i></i><b id="maple-mp-value">120 / 120</b></div></div>
        </div>
        <div class="maple-skills">
          <span id="maple-skill-label">${skills[0].name}</span>
          <div class="maple-slots" aria-label="스킬 퀵슬롯">
            ${skills.map((skill, i) => `<button type="button" data-skill="${i}" aria-pressed="${i === 0}" title="${skill.name} · MP ${skill.mana}" aria-label="${i + 1}번 ${skill.name}, 마나 ${skill.mana}" style="--skill:${skill.color};--spark:${skill.light}">
              <i class="maple-skill-icon icon-${i}" aria-hidden="true"></i><kbd>${i + 1}</kbd>
            </button>`).join('')}
          </div>
        </div>
      </div>
    </footer>
    <p id="maple-message" class="maple-message" role="status"></p>
    <p id="maple-announcement" class="sr-only" aria-live="polite"></p>
  </main>
`

const get = <T extends HTMLElement>(id: string) => document.getElementById(id)! as T
const page = document.querySelector<HTMLElement>('.maple')!
const field = get('maple-field')
const canvas = get<HTMLCanvasElement>('maple-action')
const canvasContext = canvas.getContext('2d')!
const scenery = get<HTMLCanvasElement>('maple-scenery')
const video = get<HTMLVideoElement>('maple-video')
const cameraButton = get<HTMLButtonElement>('maple-camera')
const status = get('maple-status')
const message = get('maple-message')
const feedback = get('maple-feedback')
const inventory = new Collection(get('maple-inventory'), text => {
  feedback.textContent = text
  get('maple-announcement').textContent = text
})
const slots = [...page.querySelectorAll<HTMLButtonElement>('[data-skill]')]
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const maskCanvas = document.createElement('canvas')
const maskContext = maskCanvas.getContext('2d')!
let paintedMask: Mask | null = null
let maskImage: ImageData | null = null

let width = 0, height = 0, density = 1
let frame = 0, selected = 0, hits = 0, mana = 120
let lastSwing = -Infinity, verifiedThrough = -Infinity, lastTick = 0
let attacks: Attack[] = []
let lastTarget: Point | null = null
let stream: MediaStream | null = null
let segmentation: HumanSegmentation | null = null
let session = 0, starting = false
paintScenery(scenery)
const bottom = page.querySelector<HTMLElement>('.maple-bottom')!
let footY = 0
let swordSprite: HTMLImageElement | null = null
let handPose: SwordPose | null = null
let waitingForHand = false
const handPrompt = '손바닥을 화면 가운데에 보여주세요'
let gripped = false
let lastBlade: { pose: SwordPose; time: number } | null = null
void loadSword().then(blade => { swordSprite = blade; queue() }).catch(error => console.error('칼싸움 sword:', error))

function queue() {
  if (!frame && !document.hidden) frame = requestAnimationFrame(render)
}

function resize() {
  width = field.clientWidth; height = field.clientHeight
  density = Math.min(devicePixelRatio || 1, 1.5)
  canvas.width = Math.round(width * density)
  canvas.height = Math.round(height * density)
  footY = Math.round(Math.max(height * .54, bottom.offsetTop - 26))
  lastBlade = null
  queue()
}

function practicePose(): SwordPose {
  return { grip: { x: Math.round(width * .26), y: footY - 54 }, angle: -.65, size: width < 660 ? 86 : 136, fingers: [] }
}

function followHand(now: number, delta: number) {
  if (!segmentation || now - segmentation.handAt > 600 || !video.videoWidth) {
    handPose = null
    gripped = false
    lastBlade = null
    return
  }
  const view = cameraCover(width, height, video.videoWidth, video.videoHeight)
  const previousGrip = handPose?.grip
  const candidates = segmentation.hands.map(hand => ({ hand, grip: mirrorPoint(hand.grip, view) }))
    .filter(({ grip }) => grip.x >= 0 && grip.x < width && grip.y >= 0 && grip.y < height)
  if (!candidates.length) {
    handPose = null
    gripped = false
    lastBlade = null
    return
  }
  if (previousGrip && candidates.length > 1) {
    const distance = ({ grip }: { grip: Point }) => Math.hypot(grip.x - previousGrip.x, grip.y - previousGrip.y)
    candidates.sort((a, b) => distance(a) - distance(b))
  }
  const { hand, grip } = candidates[0]
  const wasGripped = gripped
  gripped = hand.closedFingers >= (wasGripped ? 2 : 3)
  const thumb = mirrorPoint(hand.thumbSide, view), pinky = mirrorPoint(hand.pinkySide, view)
  const angle = Math.atan2(thumb.y - pinky.y, thumb.x - pinky.x)
  const palm = Math.hypot(thumb.x - pinky.x, thumb.y - pinky.y)
  const size = gripped ? Math.max(96, Math.min(245, palm * 3.3)) : Math.max(42, Math.min(110, palm * 1.35))
  const pose = { grip: { ...grip }, angle, size, fingers: hand.fingers.map(point => mirrorPoint(point, view)) }
  if (!gripped) lastBlade = null
  else if (lastBlade?.time !== segmentation.handAt) {
    const before = lastBlade
    lastBlade = { pose, time: segmentation.handAt }
    if (before && wasGripped) {
      const elapsed = segmentation.handAt - before.time
      if (elapsed > 0 && elapsed < 550) {
        // Use the same length for both samples so moving closer to the camera
        // or growing the sword when grabbing cannot register as a swing.
        const from = { ...before.pose, size }
        const tip = bladeTip(pose), previousTip = bladeTip(from)
        const travel = Math.hypot(tip.x - previousTip.x, tip.y - previousTip.y)
        if (travel >= Math.max(12, palm * .18) && travel / Math.min(elapsed, 180) > .32 && now - lastSwing >= 350) {
          const mask = segmentation.mask
          const contact = mask && now - segmentation.maskAt < 300 ? sweepHit(mask, view, from, pose) : null
          swingAt(pose, contact ?? tip, now, {
            mask: contact ? mask ?? undefined : undefined,
            angle: Math.atan2(tip.y - previousTip.y, tip.x - previousTip.x),
          })
        }
      }
    }
  }
  if (handPose) {
    const blend = 1 - Math.exp(-delta * 34)
    grip.x = handPose.grip.x + (grip.x - handPose.grip.x) * blend
    grip.y = handPose.grip.y + (grip.y - handPose.grip.y) * blend
    const original = mirrorPoint(hand.grip, view)
    handPose = {
      grip, angle: handPose.angle + angleDelta(handPose.angle, angle) * blend,
      size: handPose.size + (size - handPose.size) * blend,
      fingers: hand.fingers.map(point => {
        const p = mirrorPoint(point, view)
        return { x: p.x + grip.x - original.x, y: p.y + grip.y - original.y }
      }),
    }
  } else {
    handPose = pose
  }
}

function updateMana() {
  const points = Math.floor(mana)
  const meter = get('maple-mp')
  if (meter.getAttribute('aria-valuenow') === String(points)) return
  meter.setAttribute('aria-valuenow', String(points))
  meter.style.setProperty('--fill', `${points / 120 * 100}%`)
  get('maple-mp-value').textContent = `${points} / 120`
}

function select(index: number) {
  selected = index
  slots.forEach((slot, i) => slot.setAttribute('aria-pressed', String(i === index)))
  get('maple-skill-label').textContent = skills[index].name
}

function attackAt(target: Point) {
  if (!video.hidden && (!handPose || !gripped)) {
    feedback.textContent = handPose ? '주먹을 쥐어 검을 잡으세요' : handPrompt
    return
  }
  swingAt(handPose ?? practicePose(), target, performance.now())
}

function swingAt(pose: SwordPose, target: Point, now: number, motion?: { mask?: Mask; angle: number }) {
  if (inventory.placing || now - lastSwing < 350) return
  const skill = skills[selected]
  if (mana < skill.mana) {
    feedback.textContent = '마나 회복 중'
    return
  }
  const source = { ...pose.grip }
  const dx = target.x - source.x, dy = target.y - source.y
  lastTarget = target
  lastSwing = now
  mana -= skill.mana
  updateMana()
  const angle = motion?.angle ?? (Math.hypot(dx, dy) < 4 ? pose.angle : Math.atan2(dy, dx))
  for (const delay of selected === 0 ? [0, 125] : [0]) {
    attacks.push({
      source, target, angle, at: now + delay, followUp: delay > 0, skill, byHand: !!motion,
      hit: false, contactMask: motion?.mask, damage: 0, sparks: Array.from({ length: 21 }, () => Math.random()),
    })
  }
  queue()
}

function classifyImpacts(now: number) {
  const tracker = segmentation
  const mask = tracker && now - tracker.maskAt < 300 ? tracker.mask : null
  const view = video.videoWidth ? cameraCover(width, height, video.videoWidth, video.videoHeight) : null
  for (const attack of attacks) {
    if (attack.at <= verifiedThrough || now < attack.at + 93) continue
    verifiedThrough = attack.at
    const contactMask = attack.byHand ? attack.contactMask : mask
    attack.contactMask = undefined
    attack.hit = !!(contactMask && view && hitsPerson(contactMask, view, attack.target))
    if (attack.hit) {
      const health = inventory.hit(contactMask!, view!, attack.target, video, now)
      if (health?.health === 0 && !health.collected) {
        attack.hit = false
        feedback.textContent = '이미 수집한 개체예요'
        continue
      }
      hits++
      attack.damage = attack.skill.power + Math.floor(attack.sparks[0] * attack.skill.power * .34)
      get('maple-hits').textContent = String(hits).padStart(2, '0')
      feedback.textContent = health?.collected ? '개체 수집 완료 · 아래에서 선택해 배치하세요' : `${attack.damage} 데미지${health ? ` · 체력 ${health.health}/12` : ''}`
      get('maple-announcement').textContent = health?.collected ? '개체를 수집했습니다' : `${hits}번째 명중, ${attack.damage} 데미지`
    } else {
      feedback.textContent = mask ? '빗나감' : '연습 공격'
    }
  }
}

function paintMask(mask: Mask) {
  if (paintedMask === mask) return
  if (!maskImage || maskCanvas.width !== mask.width || maskCanvas.height !== mask.height) {
    maskCanvas.width = mask.width; maskCanvas.height = mask.height
    maskImage = maskContext.createImageData(mask.width, mask.height)
  }
  const data = maskImage.data
  for (let i = 0; i < mask.pixels.length; i++) {
    data[i * 4] = 255
    data[i * 4 + 1] = 35
    data[i * 4 + 2] = 49
    data[i * 4 + 3] = mask.pixels[i] === 1 ? 255 : 0
  }
  maskContext.putImageData(maskImage, 0, 0)
  paintedMask = mask
}

function render(now: number) {
  frame = 0
  const delta = lastTick ? Math.min(.05, (now - lastTick) / 1000) : 0
  lastTick = now
  if (mana < 120) { mana = Math.min(120, mana + 15 * delta); updateMana() }
  if (segmentation && !video.hidden) {
    try { segmentation.update(video, now) }
    catch (error) {
      console.error('칼싸움 segmentation:', error)
      segmentation.close(); segmentation = null
      status.textContent = '카메라 · 연습 모드'
      message.textContent = '사람 인식이 중단됐어요. 카메라를 껐다가 다시 켜면 재시도할 수 있어요.'
    }
  }
  const hadHand = !!handPose, hadGrip = gripped
  followHand(now, delta)
  if ((!!handPose !== hadHand || gripped !== hadGrip) && segmentation) {
    if (!inventory.placing) feedback.textContent = !handPose ? handPrompt : gripped ? '검을 쥐었어요 · 손을 휘둘러보세요' : '주먹을 쥐어 검을 잡으세요'
  }
  classifyImpacts(now)
  attacks = attacks.filter(attack => now - attack.at < 925)
  const ctx = canvasContext
  ctx.setTransform(density, 0, 0, density, 0, 0)
  ctx.clearRect(0, 0, width, height)
  const view = video.videoWidth && !video.hidden ? cameraCover(width, height, video.videoWidth, video.videoHeight) : null
  const flash = attacks.findLast(attack => attack.hit && now - attack.at >= 93 && now - attack.at < 250)
  const mask = segmentation?.mask
  if (mask && view) inventory.hideCollected(ctx, video, mask, view)
  if (flash && mask && view) {
    paintMask(mask)
    ctx.save()
    ctx.globalAlpha = (reduced.matches ? .19 : .61) * Math.max(0, 1 - (now - flash.at - 93) / 157)
    ctx.translate(view.x + view.width, view.y); ctx.scale(-1, 1)
    ctx.drawImage(maskCanvas, 0, 0, view.width, view.height)
    ctx.restore()
  }
  inventory.draw(ctx, width, height, view, now)
  const scale = width < 660 ? 1.85 : 2.6
  const current = attacks.findLast(attack => !attack.followUp && now >= attack.at && now - attack.at < 390)
  const showStandby = !video.hidden && !handPose
  if (waitingForHand !== showStandby) {
    waitingForHand = showStandby
    page.classList.toggle('maple-sword-waiting', showStandby)
  }
  if (!showStandby) drawSword(ctx, handPose ?? practicePose(), swordSprite, current, now, width, height)
  attacks.forEach(attack => {
    drawSlash(ctx, attack, now, scale)
    drawImpact(ctx, attack, now, width, reduced.matches)
  })
  if (stream || attacks.length || mana < 120) queue()
  else lastTick = 0
}

function stopCamera() {
  session++
  starting = false
  stream?.getTracks().forEach(track => track.stop())
  stream = null
  segmentation?.close(); segmentation = null
  handPose = null; gripped = false; lastBlade = null; attacks = []
  inventory.resetTargets()
  feedback.textContent = '공격할 곳을 눌러보세요'
  video.pause(); video.srcObject = null; video.hidden = true
  page.classList.remove('maple-live')
  cameraButton.disabled = false; cameraButton.textContent = '카메라 켜기'; cameraButton.setAttribute('aria-pressed', 'false')
  status.textContent = '연습 화면'
  message.textContent = ''
  queue()
}

async function startCamera() {
  if (starting || stream) return
  if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    message.textContent = '카메라는 HTTPS 또는 localhost에서 켤 수 있어요.'
    return
  }
  starting = true
  const request = ++session
  cameraButton.disabled = true
  message.textContent = ''
  status.textContent = '카메라 연결 중'
  try {
    const camera = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } } })
    if (request !== session) { camera.getTracks().forEach(track => track.stop()); return }
    stream = camera
    video.srcObject = camera
    await video.play()
    if (request !== session) return
    video.hidden = false
    page.classList.add('maple-live')
    cameraButton.textContent = '카메라 끄기'; cameraButton.setAttribute('aria-pressed', 'true'); cameraButton.disabled = false
    status.textContent = '손·사람 인식 준비 중'
    camera.getVideoTracks().forEach(track => {
      track.enabled = !document.hidden
      track.addEventListener('ended', () => {
        if (request !== session) return
        stopCamera()
        message.textContent = '카메라 연결이 끊겼어요.'
      }, { once: true })
    })
    const tracker = new HumanSegmentation()
    segmentation = tracker
    queue()
    try {
      await tracker.start()
      if (request === session) {
        status.textContent = '카메라 · 손·사람 인식 켜짐'
        if (!handPose) get('maple-feedback').textContent = handPrompt
      }
    } catch (error) {
      if (request !== session) return
      console.error('칼싸움 segmentation startup:', error)
      tracker.close(); segmentation = null
      status.textContent = '카메라 · 연습 모드'
      message.textContent = '사람 인식 모델을 열 수 없어요. 카메라를 다시 켜면 재시도해요.'
    }
  } catch (error) {
    if (request !== session) return
    stopCamera()
    message.textContent = error instanceof DOMException && error.name === 'NotAllowedError'
      ? '브라우저에서 카메라 접근을 허용한 뒤 다시 시도해주세요.'
      : '카메라를 열 수 없어요. 연결 상태를 확인해주세요.'
  } finally {
    if (request === session) starting = false
  }
}

cameraButton.addEventListener('click', () => { if (stream) stopCamera(); else void startCamera() })
slots.forEach((slot, index) => slot.addEventListener('click', () => select(index)))
field.addEventListener('pointerdown', event => {
  if (event.button !== 0) return
  const rect = field.getBoundingClientRect()
  const point = { x: event.clientX - rect.left, y: event.clientY - rect.top }
  if (inventory.place(point, width, height)) queue()
  else attackAt(point)
})
window.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
  if (event.key === 'Escape' && inventory.placing) { inventory.cancel(); feedback.textContent = '배치를 취소했어요'; return }
  const index = Number(event.key) - 1
  if (index >= 0 && index < skills.length && /^\d$/.test(event.key)) {
    select(index)
  } else if (event.code === 'Space' && !(event.target as HTMLElement).closest('button, a')) {
    event.preventDefault()
    const base = (handPose ?? practicePose()).grip
    attackAt(lastTarget ?? { x: Math.min(width - 15, base.x + 160), y: Math.max(60, base.y - 120) })
  }
})
window.addEventListener('resize', resize)
document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; attacks = []; lastTick = 0; lastBlade = null }
  else queue()
  stream?.getVideoTracks().forEach(track => { track.enabled = !document.hidden })
})
window.addEventListener('pagehide', () => { stopCamera(); cancelAnimationFrame(frame); frame = 0 })
window.addEventListener('pageshow', () => queue())
resize()
