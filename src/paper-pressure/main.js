import * as T from 'three'
import { Paper } from './paper.js'
import markup from './studio.html?raw'
import './style.css'

document.title = 'Paper Pressure — 얼굴을 구기는 실험'
document.querySelector('#app').innerHTML = markup

const $ = (selector) => document.querySelector(selector)
const stage = $('#stage'),
  message = $('#message')
const cameraButton = $('#camera'),
  reset = $('#reset'),
  squeeze = $('#squeeze')
const dialog = $('#capture'),
  video = $('video'),
  photo = $('#photo'),
  cameraMessage = $('#camera-message')
let stream
let cameraAttempt = 0

function closeCamera() {
  cameraAttempt++
  stream?.getTracks().forEach((track) => track.stop())
  stream = undefined
  video.srcObject = null
  photo.disabled = true
}

function samplePrint() {
  const canvas = document.createElement('canvas')
  canvas.width = 750
  canvas.height = 960
  const ctx = canvas.getContext('2d')
  ctx.scale(7.5, 9.6)
  ctx.fillStyle = '#c7b29a'
  ctx.fillRect(0, 0, 100, 100)
  function oval(x, y, w, h, color) {
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
  oval(50, 94, 55, 19, '#344043')
  oval(16, 53, 9, 12, '#b77457')
  oval(84, 53, 9, 12, '#b77457')
  const skin = ctx.createLinearGradient(12, 30, 85, 73)
  skin.addColorStop(0, '#ad694e')
  skin.addColorStop(0.43, '#edbc92')
  skin.addColorStop(1, '#bd7d61')
  oval(50, 49, 36, 43, skin)
  ctx.fillStyle = '#272827'
  ctx.beginPath()
  ctx.moveTo(12, 48)
  ctx.bezierCurveTo(2, 3, 27, -5, 51, 2)
  ctx.bezierCurveTo(78, -1, 99, 12, 87, 49)
  ctx.lineTo(79, 36)
  ctx.lineTo(64, 25)
  ctx.lineTo(38, 35)
  ctx.lineTo(43, 23)
  ctx.lineTo(22, 38)
  ctx.closePath()
  ctx.fill()
  for (const x of [33, 67]) {
    oval(x, 42, 11, 1.5, '#54392f')
    oval(x, 48, 9, 3.25, '#f7dfc4')
    oval(x + 0.9, 48, 3.15, 3.1, '#42342d')
    oval(x + 1.35, 47, 0.8, 0.8, '#fff2d6')
  }
  oval(50, 62, 7.4, 3, '#bb7c5c')
  oval(50, 73, 9.1, 2.65, '#a2574d')
  oval(50, 73.7, 6.4, 0.62, '#6f4038')
  ctx.fillStyle = '#f5e7d1'
  ctx.font = '2.1px monospace'
  ctx.fillText('PAPER PRESSURE / SAMPLE', 4, 96)
  const outline = [
    [50, 0],
    [28, 2],
    [13, 11],
    [8, 26],
    [8, 43],
    [10, 59],
    [15, 69],
    [24, 78],
    [39, 89],
    [50, 93],
    [62, 89],
    [78, 78],
    [86, 67],
    [92, 57],
    [93, 43],
    [93, 25],
    [88, 13],
    [73, 3],
  ].map(([x, y]) => ({ x: x / 100, y: y / 93 }))
  const cropped = document.createElement('canvas')
  cropped.width = canvas.width
  cropped.height = Math.round(canvas.height * 0.93)
  cropped.getContext('2d').drawImage(canvas, 0, 0)
  return { image: cropped, outline }
}

function captureFrame() {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight))
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
  const ctx = canvas.getContext('2d')
  ctx.translate(canvas.width, 0)
  ctx.scale(-1, 1)
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  return canvas
}

function start() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(1.8, devicePixelRatio))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.setClearColor(0, 0)
  stage.append(renderer.domElement)
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-3, 3, 2.5, -2.5, 0.1, 35)
  camera.position.set(0, 0, 8)

  const paper = new Paper()
  paper.setPortrait(samplePrint())
  scene.add(paper.mesh)
  paper.mesh.rotation.z = -0.105
  const back = new T.Mesh(
    new T.PlaneGeometry(38, 38),
    new T.ShadowMaterial({ opacity: 0.43 }),
  )
  back.position.z = -0.85
  back.receiveShadow = true
  scene.add(back)
  const key = new T.DirectionalLight('#fff7e7', 2.15)
  key.position.set(-3.7, 4.2, 5.4)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, {
    left: -4,
    right: 4,
    top: 4,
    bottom: -4,
    near: 0.25,
    far: 15,
  })
  key.shadow.bias = -0.0003
  key.shadow.normalBias = 0.009
  key.shadow.radius = 3
  scene.add(key, new T.HemisphereLight('#f0f4ff', '#aaa9c6', 1.1))

  function resize() {
    const { clientWidth: w, clientHeight: h } = stage
    if (!w || !h) return
    const halfHeight = Math.max(2.32, (1.72 * h) / w)
    const halfWidth = (halfHeight * w) / h
    Object.assign(camera, {
      left: -halfWidth,
      right: halfWidth,
      top: halfHeight,
      bottom: -halfHeight,
    })
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
  }
  new ResizeObserver(resize).observe(stage)
  resize()

  const ray = new T.Raycaster()
  const pointer = new T.Vector2()
  const plane = new T.Plane(new T.Vector3(0, 0, 1), 0)
  const intersection = new T.Vector3()
  const zAxis = new T.Vector3(0, 0, 1)
  let pointerId = null
  const canvas = renderer.domElement
  function aim(e) {
    const rect = canvas.getBoundingClientRect()
    pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2,
    )
    ray.setFromCamera(pointer, camera)
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || pointerId !== null) return
    aim(e)
    const hit = ray.intersectObject(paper.mesh)[0]
    if (
      !hit ||
      !paper.begin(
        hit.face,
        paper.mesh.worldToLocal(hit.point.clone()),
        performance.now(),
      )
    )
      return
    plane.setFromNormalAndCoplanarPoint(zAxis, hit.point)
    pointerId = e.pointerId
    canvas.setPointerCapture(pointerId)
    message.textContent =
      '종이를 잡았어요. 안쪽으로 밀어 접거나 바깥쪽으로 당겨 보세요.'
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointerId || !paper.grab) return
    aim(e)
    if (!ray.ray.intersectPlane(plane, intersection)) return
    const target = paper.mesh.worldToLocal(intersection)
    const grab = paper.grab
    const distance = target.distanceTo(grab.start)
    target.z += Math.min(0.75, distance * 0.72)
    grab.target.copy(target)
  })
  canvas.addEventListener('lostpointercapture', () => {
    if (pointerId === null) return
    pointerId = null
    if (paper.grab) paper.release(performance.now())
    message.textContent =
      '접힌 종이를 다시 잡거나, 다시 펴기를 눌러 처음으로 돌아가세요.'
  })

  squeeze.onclick = () => {
    const action = paper.squeeze(performance.now())
    if (action === 'fold')
      message.textContent = '삼각 면을 따라 사진을 접고 있어요.'
    if (action === 'crumple')
      message.textContent = '가장자리를 안쪽으로 눌러 종이를 구기는 중이에요.'
  }
  reset.onclick = () => {
    paper.reset()
    message.textContent = '얼굴 종이를 처음 모양으로 되돌렸어요.'
  }

  cameraButton.onclick = async () => {
    const attempt = ++cameraAttempt
    dialog.showModal()
    cameraMessage.textContent = '카메라 연결 중…'
    void import('./portrait.js')
      .then(({ preparePortrait }) => preparePortrait())
      .catch(() => {})
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error('secure context required')
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 } },
        audio: false,
      })
      if (attempt !== cameraAttempt) {
        media.getTracks().forEach((track) => track.stop())
        return
      }
      stream = media
      video.srcObject = stream
      await video.play()
      if (attempt !== cameraAttempt) return
      photo.disabled = false
      cameraMessage.textContent = ''
    } catch {
      if (attempt !== cameraAttempt) return
      closeCamera()
      cameraMessage.textContent =
        '카메라를 열 수 없어요. 이 사이트에 카메라 권한이 있는지 확인해 주세요.'
    }
  }
  $('#close').onclick = () => dialog.close()
  dialog.addEventListener('close', closeCamera)
  window.addEventListener('pagehide', closeCamera)
  let printedAt = -Infinity
  photo.onclick = async () => {
    if (!video.videoWidth || !stream) return
    const attempt = cameraAttempt
    const frame = captureFrame()
    photo.disabled = true
    cameraMessage.textContent = '얼굴 윤곽을 오리고 있어요…'
    try {
      const { extractPortrait } = await import('./portrait.js')
      const portrait = await extractPortrait(frame)
      if (attempt !== cameraAttempt) return
      if (!portrait) {
        cameraMessage.textContent =
          '얼굴 전체가 가이드 안에 들어오도록 정면을 보고 다시 찍어 주세요.'
        return
      }
      paper.setPortrait(portrait)
      paper.mesh.rotation.z = 0
      printedAt = performance.now()
      dialog.close()
      cameraButton.firstChild.textContent = '다시 촬영하기 '
      $('#mode').textContent = '촬영한 얼굴'
      message.textContent =
        '얼굴 윤곽만 종이로 만들었어요. 드래그하거나 접기를 눌러 보세요.'
    } catch (error) {
      console.error(error)
      if (attempt === cameraAttempt)
        cameraMessage.textContent =
          '얼굴 인식 도구를 불러오지 못했어요. 다시 시도해 주세요.'
    } finally {
      if (attempt === cameraAttempt && stream) photo.disabled = false
    }
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let last = performance.now(),
    wasPressing = false
  renderer.setAnimationLoop((time) => {
    paper.update(time, Math.min(0.045, Math.max(0, (time - last) / 1000)))
    last = time
    const intro = T.MathUtils.smoothstep(time - printedAt, 0, 420)
    paper.mesh.position.z = reducedMotion.matches ? 0 : -0.38 * (1 - intro)
    const pressing = Boolean(paper.press || paper.fold)
    squeeze.disabled = pressing
    const label = paper.pose === 'flat' ? '접기 ' : '구기기 '
    if (squeeze.firstChild.textContent !== label)
      squeeze.firstChild.textContent = label
    if (wasPressing && !pressing && paper.pose === 'folded')
      message.textContent =
        '접힌 사진을 드래그하거나 구기기를 눌러 더 작게 구겨 보세요.'
    if (wasPressing && !pressing && paper.pose === 'crumpled')
      message.textContent = '구겨진 종이를 잡고 주름을 더 만들어 보세요.'
    wasPressing = pressing
    renderer.render(scene, camera)
  })
}
try {
  start()
} catch (error) {
  console.error(error)
  message.textContent =
    '3D 화면을 시작할 수 없어요. WebGL을 지원하는 브라우저에서 열어 주세요.'
  for (const button of [cameraButton, squeeze, reset]) button.disabled = true
}
