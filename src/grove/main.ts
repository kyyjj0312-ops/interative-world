import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createTerrain } from './terrain'
import { createFigurine } from './figurine'
import { setupEnrollment, residents, save, type Resident } from './enroll'
import { createSnowfall } from './snowfall'
import './style.css'

document.title = '작은 숲별 · Little Grove'
const leaf =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M4 7c11-2 15 3 14 13C8 22 4 16 4 7Zm15 8C18 7 22 3 29 3c1 8-3 13-10 12Z"/><path d="M9 12q9 8 10 16m-3-9 8-10" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
document.querySelector('#app')!.innerHTML =
  `<main class="grove"><div class="stage"></div><header><a href="./">${leaf} Little Grove</a><button class="reset" title="처음 시점으로">⌖ <span>전체 보기</span></button></header><section class="identity"><small>WINTER IN LITTLE GROVE</small><h1>작은 숲별<span>.</span></h1><p>눈 내리는 크리스마스 마을</p></section><div class="census"><i></i> 주민 <b>0</b>명</div><div class="dock"><button class="join">${leaf} 입주하기 <span>＋</span></button><p>드래그로 회전 · 스크롤로 확대</p></div><div class="announcement" role="status"></div>
<dialog><form><button type="button" class="close" aria-label="닫기">×</button><small>LITTLE GROVE</small><h2>숲별에 입주하기</h2><label>주민 이름<input required maxlength="16" name="name" placeholder="이름을 입력해 주세요"></label><label>캐릭터 이미지<img class="sample" hidden alt="선택한 캐릭터"><input type="file" accept="image/*" required></label><div class="capture"><video hidden muted playsinline></video><img class="portrait" hidden alt="촬영한 얼굴"><button type="button" class="shutter">카메라 켜고 촬영</button></div><p>얼굴을 중앙에 맞추면 5초 후 촬영해요. 사진과 주민은 이 브라우저에 저장돼요.</p><div role="status" aria-live="polite"></div><button class="complete" type="submit" disabled>입주 완료</button></form></dialog></main>`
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
  world.add(createTerrain())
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
    model: T.Group
    label: HTMLButtonElement
    angle: number
    lat: number
    node: T.Group
  }
  const walkers: Walker[] = []
  let selected: Walker | null = null,
    idleSince = 0,
    homeDistance = 13,
    last = 0
  const east = new T.Vector3(),
    tangent = new T.Vector3(),
    basis = new T.Matrix4(),
    normal = new T.Vector3(),
    point = new T.Vector3()
  function focus(w: Walker) {
    selected = w
    idleSince = performance.now()
    controls.autoRotate = false
  }
  controls.addEventListener('start', () => {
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
      model,
      node,
      label,
      angle: persist
        ? Math.atan2(camera.position.x, camera.position.z)
        : walkers.length * 1.7,
      lat: 0.19 + 0.17 * Math.sin(walkers.length * 2),
    }
    walkers.push(w)
    label.onclick = () => focus(w)
    document.querySelector('.census b')!.textContent = String(walkers.length)
    if (persist) focus(w)
  }
  function reset() {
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
    reset()
  }
  new ResizeObserver(resize).observe(stage)
  resize()
  const ray = new T.Raycaster()
  let downX = 0,
    downY = 0
  renderer.domElement.addEventListener('pointerdown', (e) => {
    downX = e.clientX
    downY = e.clientY
  })
  renderer.domElement.addEventListener('click', (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return
    const rect = renderer.domElement.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      ),
      camera,
    )
    const hit = ray.intersectObjects(world.children, true)[0]
    if (hit) {
      let obj: T.Object3D | null = hit.object
      while (obj) {
        const w = walkers.find((w) => w.node === obj)
        if (w) {
          focus(w)
          break
        }
        obj = obj.parent
      }
    }
  })
  const open = setupEnrollment((p) => add(p, true))
  document.querySelector<HTMLButtonElement>('.join')!.onclick = open
  renderer.setAnimationLoop((time) => {
    const dt = Math.min(0.05, (time - last) / 1000)
    last = time
    controls.autoRotate =
      !selected &&
      time - idleSince > 3200 &&
      !document.querySelector('dialog')!.open
    for (const w of walkers) {
      w.angle += dt * 0.017
      const lat = w.lat + 0.07 * Math.sin(w.angle * 3)
      normal.set(
        Math.cos(lat) * Math.sin(w.angle),
        Math.sin(lat),
        Math.cos(lat) * Math.cos(w.angle),
      )
      w.node.position.copy(normal).multiplyScalar(3.015)
      east.set(Math.cos(w.angle), 0, -Math.sin(w.angle))
      tangent.crossVectors(east, normal)
      w.node.quaternion.setFromRotationMatrix(
        basis.makeBasis(east, normal, tangent),
      )
      w.model.rotation.y = 0.9 + Math.sin(w.angle) * 0.25
      for (const limb of w.model.children) {
        if (limb.name === 'boot' || limb.name === 'leg')
          limb.position.z =
            (limb.name === 'boot' ? 0.022 : 0) +
            Math.sign(limb.position.x) * Math.sin(time * 0.005 + w.lat) * 0.022
      }
      w.model.rotation.z = Math.sin(time * 0.0035 + w.lat) * 0.026
    }
    if (selected) {
      point.copy(selected.node.position).normalize()
      const k = 1 - Math.exp(-dt * 2.3)
      controls.target.lerp(point.clone().multiplyScalar(2.1), k)
      camera.position.lerp(point.multiplyScalar(8.1), k)
    }
    controls.update(dt)
    if (!reducedMotion.matches) snowfall.update(time, dt)
    renderer.render(scene, camera)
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
