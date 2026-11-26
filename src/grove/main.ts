import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {
  createTerrain,
  pit,
  pitDirection,
  plaza,
  radius,
  surfaceDirection,
} from './terrain'
import { createFigurine } from './figurine'
import {
  setupEnrollment,
  residents,
  save,
  removeResident,
  type Resident,
} from './enroll'
import { createSnowfall } from './snowfall'
import { createReactions } from './reactions'
import './style.css'

document.title = '작은 숲별 · Little Grove'
const leaf =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M4 7c11-2 15 3 14 13C8 22 4 16 4 7Zm15 8C18 7 22 3 29 3c1 8-3 13-10 12Z"/><path d="M9 12q9 8 10 16m-3-9 8-10" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
document.querySelector('#app')!.innerHTML =
  `<main class="grove"><div class="stage"></div><header><a href="./">${leaf} Little Grove</a><button class="reset" title="처음 시점으로">⌖ <span>전체 보기</span></button></header><section class="identity"><small>WINTER IN LITTLE GROVE</small><h1>작은 숲별<span>.</span></h1><p>눈 내리는 크리스마스 마을</p></section><div class="census"><i></i> 주민 <b>0</b>명</div><div class="dock"><div class="dock-actions"><button class="meeting" aria-pressed="false">주민 회의</button><button class="join">${leaf} 입주하기 <span>＋</span></button></div><p>배경 드래그로 회전 · 주민 드래그로 이동</p></div><aside class="conversation" hidden aria-label="주민 대화"><strong></strong> <span class="reaction-status" role="status"></span><p aria-live="polite"></p><div><button type="button" data-topic="snow">눈 이야기</button><button type="button" data-topic="christmas">크리스마스 이야기</button><button type="button" data-topic="close">대화 끝내기</button></div></aside><div class="pit-label" hidden>방출 구덩이</div><div class="announcement" role="status"></div>
<dialog><form><button type="button" class="close" aria-label="닫기">×</button><small>LITTLE GROVE</small><h2>숲별에 입주하기</h2><label>주민 이름<input required maxlength="16" name="name" placeholder="이름을 입력해 주세요"></label><label>캐릭터 이미지<input type="file" accept="image/*" required></label><div class="texture-editor" hidden><p>이미지 위를 문질러 색을 입혀 보세요.</p><canvas aria-label="캐릭터 텍스처 편집"></canvas><div><label>붓 색 <input type="color" value="#bd555d"></label><button type="button">원본으로</button></div></div><div class="capture"><video hidden muted playsinline></video><img class="portrait" hidden alt="촬영한 얼굴"><button type="button" class="shutter">카메라 켜고 촬영</button></div><p>얼굴을 중앙에 맞추면 5초 후 촬영해요. 사진과 주민은 이 브라우저에 저장돼요.</p><div role="status" aria-live="polite"></div><button class="complete" type="submit" disabled>입주 완료</button></form></dialog></main>`
const stage = document.querySelector<HTMLDivElement>('.stage')!
const announcement = document.querySelector<HTMLElement>('.announcement')!
async function start() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.setClearColor(0, 0)
  stage.append(renderer.domElement)
  const scene = new T.Scene(),
    world = new T.Group()
  scene.add(world)
  const snowfall = createSnowfall()
  scene.add(snowfall.points)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const terrain = createTerrain()
  world.add(terrain)
  const camera = new T.PerspectiveCamera(39, 1, 0.1, 100)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enablePan = false
  controls.enableDamping = true
  controls.minDistance = 5
  controls.maxDistance = 22
  controls.rotateSpeed = 0.65
  controls.autoRotateSpeed = 0.35
  scene.add(new T.HemisphereLight(0xeaf3ff, 0x9eb2c0, 1.9))
  const sun = new T.DirectionalLight(0xffefd7, 2.1)
  sun.position.set(-5, 8, 6)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 })
  sun.shadow.normalBias = 0.014
  scene.add(sun)
  type Walker = {
    person: Resident
    model: T.Group
    label: HTMLButtonElement
    angle: number
    lat: number
    node: T.Group
  }
  const walkers: Walker[] = []
  const grove = document.querySelector<HTMLElement>('.grove')!
  const reactions = createReactions()
  const viewStart = new T.Vector3()
  const viewStartRotation = new T.Quaternion()
  const conversationPosition = new T.Vector3()
  const conversationRotation = new T.Quaternion()
  const viewTarget = new T.Vector3()
  const surfaceUp = new T.Vector3()
  const forward = new T.Vector3()
  const cameraEnd = new T.Vector3()
  const cameraEndRotation = new T.Quaternion()
  const surfaceMatrix = new T.Matrix4()
  const flatProjection = new T.OrthographicCamera()
  const flatNear = new T.Vector3()
  const flatFar = new T.Vector3()
  const sightline = new T.Raycaster()
  const sight = new T.Vector3()
  const checkEye = new T.Vector3()
  const eyeOffset = new T.Vector3()
  const localUp = new T.Vector3(0, 1, 0)
  let heading = 0
  let lastPointer: { x: number; y: number } | undefined

  function chooseHeading() {
    surfaceUp.copy(conversationPosition).normalize()
    viewTarget.copy(conversationPosition).addScaledVector(surfaceUp, 0.43)
    eyeOffset.set(1, 0, 0).applyQuaternion(conversationRotation)
    let best = Infinity
    for (const turn of [0, -0.42, 0.42, -0.83, 0.83, -1.25, 1.25, Math.PI]) {
      forward
        .set(Math.sin(turn), 0, Math.cos(turn))
        .applyQuaternion(conversationRotation)
      cameraEnd
        .copy(viewTarget)
        .addScaledVector(forward, 3.15)
        .addScaledVector(surfaceUp, 0.35)
      let score = Math.abs(turn) * 0.13
      for (const side of [0, -0.17, 0.17]) {
        checkEye.copy(viewTarget).addScaledVector(eyeOffset, side)
        sight.subVectors(checkEye, cameraEnd)
        sightline.far = sight.length() - 0.08
        sightline.set(cameraEnd, sight.normalize())
        if (sightline.intersectObject(terrain, true).length) score += 1
      }
      if (score < best) {
        best = score
        heading = turn
      }
      if (best === 0) break
    }
  }
  let startFov = 39,
    openedAt = 0,
    fleeing = false,
    runSide = 1
  let talkingTo: Walker | undefined
  let reactionTimer: number | undefined
  let lastTap = -Infinity

  function openConversation(walker: Walker) {
    viewStart.copy(camera.position)
    viewStartRotation.copy(camera.quaternion)
    startFov = camera.fov
    talkingTo = walker
    conversationPosition.copy(walker.node.position)
    conversationRotation.copy(walker.node.quaternion)
    chooseHeading()
    openedAt = performance.now()
    lastTap = openedAt
    controls.enabled = false
    grove.classList.add('courtyard-open')
    dialogue.textContent = '안녕! 만나서 반가워.'
    reactionStatus.textContent = reactions.next(walker.model, openedAt, true)
  }

  function clickResident(walker: Walker, event: PointerEvent) {
    lastPointer = { x: event.clientX, y: event.clientY }
    if (talkingTo !== walker) {
      focus(walker, true)
      return
    }
    if (fleeing) return
    const time = performance.now()
    if (time - lastTap < 300) {
      window.clearTimeout(reactionTimer)
      lastTap = -Infinity
      fleeing = true
      dialogue.textContent = '앗, 잡아 봐!'
      reactionStatus.textContent = '도망치기'
      const candidate = surfaceDirection(
        walker.angle + runSide * 0.42,
        walker.lat,
      )
      if (candidate.dot(pitDirection) > Math.cos(pit.width + 0.13))
        runSide *= -1
      reactions.flee(walker.angle, runSide, time)
      runSide *= -1
      return
    }
    lastTap = time
    reactionTimer = window.setTimeout(() => {
      lastTap = -Infinity
      if (talkingTo === walker)
        reactionStatus.textContent = reactions.next(
          walker.model,
          performance.now(),
          false,
        )
    }, 300)
  }

  const conversation = document.querySelector<HTMLElement>('.conversation')!
  const dialogue = conversation.querySelector('p')!
  const reactionStatus =
    conversation.querySelector<HTMLElement>('.reaction-status')!
  const meetingButton = document.querySelector<HTMLButtonElement>('.meeting')!
  const pitLabel = document.querySelector<HTMLElement>('.pit-label')!
  let meeting = false
  let drag: {
    walker: Walker
    id: number
    x: number
    y: number
    angle: number
    lat: number
    moved: boolean
  } | null = null
  let releasing = false
  function stopConversation(restoreFocus = false) {
    conversation.hidden = true
    if (!talkingTo) return
    const returnLabel = talkingTo.label
    talkingTo = undefined
    window.clearTimeout(reactionTimer)
    reactions.clear()
    fleeing = false
    camera.position.copy(viewStart)
    camera.up.set(0, 1, 0)
    camera.fov = startFov
    camera.updateProjectionMatrix()
    controls.update()
    controls.enabled = true
    selected = null
    idleSince = performance.now()
    grove.classList.remove('courtyard-open')
    if (restoreFocus) returnLabel.focus({ preventScroll: true })
  }
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && talkingTo) stopConversation(true)
  })
  conversation.addEventListener('click', (event) => {
    const topic = (event.target as HTMLElement).dataset.topic
    if (topic === 'close') stopConversation(true)
    if (topic === 'snow')
      dialogue.textContent =
        '눈이 그치면 공터에 새 발자국을 남기고 싶어. 같이 걸을래?'
    if (topic === 'christmas')
      dialogue.textContent =
        '트리에 별을 달았어. 오늘 저녁엔 다 같이 불빛을 보러 가자!'
  })
  function setMeeting(active: boolean) {
    meeting = active
    meetingButton.setAttribute('aria-pressed', String(active))
    meetingButton.textContent = active ? '회의 마치기' : '주민 회의'
  }
  meetingButton.onclick = () => {
    if (meeting) {
      announcement.textContent = ''
      setMeeting(false)
      return
    }
    reset()
    setMeeting(true)
    idleSince = performance.now()
    announcement.textContent = '주민들이 공터로 모이고 있어요.'
  }
  let selected: Walker | null = null,
    idleSince = 0,
    homeDistance = 13,
    last = 0
  const east = new T.Vector3(),
    tangent = new T.Vector3(),
    basis = new T.Matrix4(),
    normal = new T.Vector3(),
    point = new T.Vector3()
  function focus(w: Walker, talk = false) {
    selected = w
    idleSince = performance.now()
    controls.autoRotate = false
    announcement.textContent = ''
    if (talk) {
      conversation.querySelector('strong')!.textContent = w.person.name
      openConversation(w)
      conversation.hidden = false
      conversation.querySelector('button')!.focus({ preventScroll: true })
    }
  }
  controls.addEventListener('start', () => {
    stopConversation()
    selected = null
    idleSince = performance.now()
    controls.autoRotate = false
  })
  controls.addEventListener('end', () => (idleSince = performance.now()))
  async function add(p: Resident, persist = false) {
    const model = await createFigurine(p.character, p.face)
    if (persist) await save(p)
    const node = new T.Group()
    world.add(node)
    node.add(model)
    const label = document.createElement('button')
    label.className = 'nameplate'
    label.textContent = p.name
    stage.append(label)
    const w = {
      person: p,
      model,
      node,
      label,
      angle:
        p.angle ??
        (persist
          ? Math.atan2(camera.position.x, camera.position.z)
          : walkers.length * 1.7),
      lat: p.lat ?? 0.19 + 0.17 * Math.sin(walkers.length * 2),
    }
    walkers.push(w)
    label.onclick = (event) => {
      if (event.detail === 0) focus(w, true)
    }
    document.querySelector('.census b')!.textContent = String(walkers.length)
    if (persist) focus(w)
  }
  function reset() {
    stopConversation()
    selected = null
    controls.target.set(0, 0, 0)
    camera.position.set(0, homeDistance * 0.12, homeDistance)
    controls.update()
  }
  document.querySelector<HTMLButtonElement>('.reset')!.onclick = reset
  function resize() {
    const { clientWidth: w, clientHeight: h } = stage
    camera.aspect = w / h
    homeDistance = Math.max(14.8, 13.5 / camera.aspect)
    controls.maxDistance = Math.max(22, homeDistance * 1.25)
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
    if (!talkingTo) reset()
  }
  new ResizeObserver(resize).observe(stage)
  resize()
  const ray = new T.Raycaster()
  const globe = new T.Sphere(new T.Vector3(), radius)
  const plazaDirection = surfaceDirection(plaza.angle, plaza.lat)
  const drop = new T.Vector3()
  const canvas = renderer.domElement
  function aim(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1
    const y = 1 - ((e.clientY - rect.top) / rect.height) * 2
    if (talkingTo) {
      flatNear.set(x, y, -1).unproject(camera)
      flatFar.set(x, y, 1).unproject(camera)
      ray.set(flatNear, flatFar.sub(flatNear).normalize())
    } else ray.setFromCamera(new T.Vector2(x, y), camera)
  }
  stage.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || drag || releasing) return
      let walker = walkers.find((w) => w.label === e.target)
      if (!walker && e.target === canvas) {
        aim(e)
        const hit = ray.intersectObjects(world.children, true)[0]
        let object: T.Object3D | null | undefined = hit?.object
        while (object && !walkers.some((w) => w.node === object))
          object = object.parent
        walker = walkers.find((w) => w.node === object)
      }
      if (
        !walker &&
        talkingTo &&
        lastPointer &&
        performance.now() - lastTap < 300 &&
        Math.hypot(e.clientX - lastPointer.x, e.clientY - lastPointer.y) < 24
      )
        walker = talkingTo
      if (!walker || (talkingTo && walker !== talkingTo)) return
      e.stopImmediatePropagation()
      canvas.setPointerCapture(e.pointerId)
      controls.enabled = false
      drag = {
        walker,
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        angle: walker.angle,
        lat: walker.lat,
        moved: false,
      }
    },
    true,
  )
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5)
      return
    if (talkingTo) {
      drag.moved = true
      return
    }
    if (!drag.moved) {
      drag.moved = true
      selected = null
      stopConversation()
      setMeeting(false)
    }
    aim(e)
    if (ray.ray.intersectSphere(globe, drop)) {
      drop.normalize()
      drag.walker.angle = Math.atan2(drop.x, drop.z)
      drag.walker.lat = Math.asin(drop.y)
      pitLabel.classList.toggle(
        'active',
        drop.dot(pitDirection) > Math.cos(pit.width),
      )
    }
  })
  async function finishDrag(e: PointerEvent, cancelled: boolean) {
    if (!drag || e.pointerId !== drag.id) return
    const { walker, moved, angle, lat } = drag
    drag = null
    controls.enabled = !talkingTo
    idleSince = performance.now()
    if (talkingTo) {
      if (!moved && !cancelled) clickResident(walker, e)
      return
    }
    pitLabel.classList.remove('active')
    if (!moved) {
      if (!cancelled) clickResident(walker, e)
      return
    }
    const inPit =
      surfaceDirection(walker.angle, walker.lat).dot(pitDirection) >
      Math.cos(pit.width)
    function restore() {
      walker.angle = angle
      walker.lat = lat
    }
    if (cancelled || (inPit && walker.person.id === 'guide')) {
      restore()
      if (!cancelled)
        announcement.textContent = '도토리는 마을 안내 주민이에요.'
      return
    }
    releasing = true
    try {
      if (inPit) {
        if (
          !window.confirm(
            `${walker.person.name} 주민을 방출할까요? 저장된 주민도 삭제돼요.`,
          )
        ) {
          restore()
          return
        }
        await removeResident(walker.person.id)
        world.remove(walker.node)
        walker.label.remove()
        walkers.splice(walkers.indexOf(walker), 1)
        document.querySelector('.census b')!.textContent = String(
          walkers.length,
        )
        announcement.textContent = `${walker.person.name} 주민을 방출했어요.`
      } else if (walker.person.id !== 'guide') {
        const person = {
          ...walker.person,
          angle: walker.angle,
          lat: walker.lat,
        }
        await save(person)
        walker.person = person
      }
    } catch {
      restore()
      announcement.textContent =
        '변경을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.'
    } finally {
      releasing = false
    }
  }
  canvas.addEventListener('pointerup', (e) => void finishDrag(e, false))
  canvas.addEventListener('lostpointercapture', (e) => void finishDrag(e, true))
  const open = setupEnrollment((p) => add(p, true))
  document.querySelector<HTMLButtonElement>('.join')!.onclick = open
  renderer.setAnimationLoop((time) => {
    const dt = Math.min(0.05, (time - last) / 1000)
    last = time
    controls.autoRotate =
      !selected &&
      !drag &&
      !meeting &&
      time - idleSince > 3200 &&
      !document.querySelector('dialog')!.open
    for (const [index, w] of walkers.entries()) {
      if (w === talkingTo) {
        // Keep the conversation at the spot where the resident was clicked.
      } else if (meeting) {
        const ring = 0.105 * Math.sqrt(index)
        const bearing = index * 2.39996
        const angle = plaza.angle + ring * Math.cos(bearing)
        const lat = plaza.lat + ring * Math.sin(bearing)
        const angularStep = Math.atan2(
          Math.sin(angle - w.angle),
          Math.cos(angle - w.angle),
        )
        const step = 1 - Math.exp(-dt * 1.5)
        w.angle += angularStep * step
        w.lat += (lat - w.lat) * step
      } else if (drag?.walker !== w && !releasing) {
        const next = w.angle + dt * 0.017
        if (
          surfaceDirection(next, w.lat).dot(pitDirection) >
          Math.cos(pit.width + 0.04)
        )
          w.lat += dt * 0.09
        w.angle = next
      }
      const lat = w.lat
      normal.set(
        Math.cos(lat) * Math.sin(w.angle),
        Math.sin(lat),
        Math.cos(lat) * Math.cos(w.angle),
      )
      w.node.position
        .copy(normal)
        .multiplyScalar(drag?.walker === w && drag.moved ? 3.17 : 3.015)
      east.set(Math.cos(w.angle), 0, -Math.sin(w.angle))
      tangent.crossVectors(east, normal)
      w.node.quaternion.setFromRotationMatrix(
        basis.makeBasis(east, normal, tangent),
      )
      w.model.rotation.y =
        selected === w ? 0.08 : 0.9 + Math.sin(w.angle) * 0.25
      for (const limb of w.model.children) {
        if (limb.name === 'boot' || limb.name === 'leg')
          limb.position.z =
            (limb.name === 'boot' ? 0.022 : 0) +
            Math.sign(limb.position.x) * Math.sin(time * 0.005 + w.lat) * 0.022
      }
      w.model.rotation.z = Math.sin(time * 0.0035 + w.lat) * 0.026
      if (w === talkingTo) {
        const escape = reactions.update(w.model, time, reducedMotion.matches)
        if (!escape) w.model.rotateOnWorldAxis(localUp, heading)
        if (escape) {
          w.angle = escape.angle
          if (escape.done) stopConversation(true)
        }
      }
    }
    if (
      meeting &&
      announcement.textContent === '주민들이 공터로 모이고 있어요.' &&
      walkers.every(
        (w) =>
          surfaceDirection(w.angle, w.lat).dot(plazaDirection) >
          Math.cos(0.23 + 0.105 * Math.sqrt(walkers.length)),
      )
    ) {
      announcement.textContent = '공터에 주민들이 모였어요.'
    }
    if (talkingTo) {
      const opening = reducedMotion.matches
        ? 1
        : T.MathUtils.smoothstep(time - openedAt, 0, 660)
      surfaceUp.copy(conversationPosition).normalize()
      forward
        .set(Math.sin(heading), 0, Math.cos(heading))
        .applyQuaternion(conversationRotation)
      viewTarget.copy(conversationPosition).addScaledVector(surfaceUp, 0.43)
      cameraEnd
        .copy(viewTarget)
        .addScaledVector(forward, 3.15)
        .addScaledVector(surfaceUp, 0.35)
      surfaceMatrix.lookAt(cameraEnd, viewTarget, surfaceUp)
      cameraEndRotation.setFromRotationMatrix(surfaceMatrix)
      camera.position.lerpVectors(viewStart, cameraEnd, opening)
      camera.quaternion.slerpQuaternions(
        viewStartRotation,
        cameraEndRotation,
        opening,
      )
      camera.fov = T.MathUtils.lerp(
        startFov,
        Math.max(25, 16 / camera.aspect),
        opening,
      )
      camera.updateProjectionMatrix()
      // Match both projections at the resident's depth during the transition.
      const distance = cameraEnd.distanceTo(viewTarget)
      const halfHeight =
        distance * Math.tan(T.MathUtils.degToRad(camera.fov / 2))
      const halfWidth = halfHeight * camera.aspect
      flatProjection.left = -halfWidth
      flatProjection.right = halfWidth
      flatProjection.top = halfHeight
      flatProjection.bottom = -halfHeight
      flatProjection.near = camera.near
      flatProjection.far = camera.far
      flatProjection.updateProjectionMatrix()
      const matrix = camera.projectionMatrix.elements
      for (let i = 0; i < 16; i++) {
        matrix[i] = T.MathUtils.lerp(
          matrix[i] / distance,
          flatProjection.projectionMatrix.elements[i],
          opening,
        )
      }
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    } else if (selected) {
      point.copy(selected.node.position).normalize()
      const k = 1 - Math.exp(-dt * 2.3)
      controls.target.lerp(point.clone().multiplyScalar(2.1), k)
      camera.position.lerp(point.multiplyScalar(8.1), k)
    }
    if (!talkingTo) controls.update(dt)
    if (!reducedMotion.matches) snowfall.update(time, dt)
    renderer.render(scene, camera)
    point.copy(pitDirection).multiplyScalar(radius).project(camera)
    pitLabel.hidden = !drag?.moved || pitDirection.dot(camera.position) < radius
    pitLabel.style.left = (point.x * 0.5 + 0.5) * 100 + '%'
    pitLabel.style.top = (0.5 - point.y * 0.5) * 100 + '%'
    for (const w of walkers) {
      normal.copy(w.node.position).normalize()
      point.copy(normal).multiplyScalar(3.81)
      w.label.hidden =
        normal.dot(point.clone().subVectors(camera.position, w.node.position)) <
        0.15
      point.copy(normal).multiplyScalar(3.81).project(camera)
      w.label.style.left = (point.x * 0.5 + 0.5) * 100 + '%'
      w.label.style.top = (0.5 - point.y * 0.5) * 100 + '%'
    }
  })
  await add({ id: 'guide', name: '도토리', character: '', face: '' })
  walkers[0].angle = 0.31
  try {
    for (const p of await residents()) await add(p)
  } catch {
    announcement.textContent = '저장된 주민을 불러오지 못했어요.'
  }
}
void start().catch(() => {
  announcement.textContent =
    '3D 화면을 열 수 없어요. WebGL을 지원하는 브라우저에서 열어 주세요.'
})
