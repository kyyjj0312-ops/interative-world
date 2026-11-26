import * as T from 'three'
import { clamp, dock, level, planeZ, type Point, type Transfer } from './model.ts'
import { makeDrafting } from './cad.ts'

const vector = (p: Point) => new T.Vector3(p.x, p.y, p.z)
const up = new T.Vector3(0, 1, 0)
const plane = new T.Plane(new T.Vector3(0, 0, 1), -planeZ)
const lateralLimit = 2.75

export function createCell(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
  renderer.setClearColor('#10191b')
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap

  const scene = new T.Scene()
  scene.fog = new T.Fog('#10191b', 10, 24)
  const camera = new T.OrthographicCamera(-6, 6, 3.65, -3.65, .1, 45)
  camera.position.set(4.1, 5.2, 11)
  camera.lookAt(0, 1.28, -.12)
  const ray = new T.Raycaster()

  const material = (color: string, metalness: number, roughness = .48) => new T.MeshStandardMaterial({ color, metalness, roughness })
  const orange = material('#f4a237', .38, .35)
  const darkOrange = material('#a55422', .48)
  const armDark = material('#263238', .66, .36)
  const steel = material('#8a9da1', .74, .3)
  const rubber = material('#121e21', .1, .82)
  const table = material('#29393a', .38, .65)
  const floor = material('#1a2828', .26, .65)
  const panel = material('#233132', .40)
  const cargoMat = material('#cbd4bf', .22, .44)
  const cargoStripe = material('#c28641', .37)
  const glow = new T.MeshBasicMaterial({ color: '#71f0c6' })
  const gold = new T.MeshBasicMaterial({ color: '#ffbb64' })
  const softGlow = new T.MeshBasicMaterial({ color: '#76e0c1', transparent: true, opacity: .19, depthWrite: false })
  const mesh = (geometry: T.BufferGeometry, mat: T.Material, parent: T.Object3D, x: number, y: number, z: number) => {
    const obj = new T.Mesh(geometry, mat)
    obj.position.set(x, y, z); obj.castShadow = true; obj.receiveShadow = true
    parent.add(obj)
    return obj
  }
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: T.Material, parent = scene as T.Object3D) =>
    mesh(new T.BoxGeometry(w, h, d), mat, parent, x, y, z)
  const cylinder = (x: number, y: number, z: number, r: number, h: number, mat: T.Material, parent = scene as T.Object3D) =>
    mesh(new T.CylinderGeometry(r, r, h, 32), mat, parent, x, y, z)
  const ring = (x: number, y: number, z: number, inner: number, outer: number, mat: T.Material) => {
    const obj = mesh(new T.RingGeometry(inner, outer, 64), mat, scene, x, y, z)
    obj.rotation.x = -Math.PI / 2
    obj.castShadow = false
    return obj
  }

  scene.add(new T.HemisphereLight('#d6f4e5', '#485651', 2.05))
  const key = new T.DirectionalLight('#ffe3bc', 3.15)
  key.position.set(-4, 8, 5)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, far: 23 })
  key.shadow.normalBias = .029
  key.shadow.bias = -.00023
  scene.add(key)
  const rim = new T.DirectionalLight('#78dcd8', 2.05)
  rim.position.set(3, 4, -6)
  scene.add(rim)

  box(0,-.75,0, 39,.2,32,floor)
  const floorGrid = new T.GridHelper(32, 48, 0x3c5450, 0x2c403e)
  floorGrid.position.y = -.637
  scene.add(floorGrid)
  box(0,-.12,-.6, 7.7,.24,4.22,table)
  box(0,-.29,-.6, 7.4,.18,4.08,armDark)
  box(0,-.32,1.445, 6.9,.038,.02,steel)
  for (const x of [-3.4,3.4]) {
    box(x,-.49,-.6,.26,.47,3.75,armDark)
    box(x,.012,1.44,.48,.026,.05,gold)
  }
  for (let i = -14; i <= 14; i++) {
    box(i * .235,.009,1.34,.018,.014,i % 4 ? .062 : .126,steel)
  }
  const deckGrid = new T.GridHelper(6.8, 24, 0x52726a, 0x3b5550)
  deckGrid.scale.z = .5
  deckGrid.position.set(0,.008,-.55)
  scene.add(deckGrid)
  const outline = new T.LineLoop(new T.BufferGeometry().setFromPoints([
    new T.Vector3(-2.75,.016,-.06), new T.Vector3(2.75,.016,-.06),
    new T.Vector3(2.75,.016,1.29), new T.Vector3(-2.75,.016,1.29),
  ]), new T.LineBasicMaterial({ color: '#68ae98', transparent: true, opacity: .7 }))
  scene.add(outline)
  // Rear wall and meter-wide light strips.
  box(0,2.5,-5.5, 24,6,.28,panel)
  for (let i = -5; i <= 5; i++) {
    box(i * 2.45,2.4,-5.29,.085,5.5,.16,armDark)
    box(i * 2.45 + .25,3.95,-5.18,.055,.86,.022,i % 3 === 0 ? glow : steel)
  }
  box(0,3.34,-5.19,21,.035,.04, steel)
  box(0,.65,-5.19,21,.085,.055, armDark)

  const yaw = new T.Group()
  yaw.position.set(0,0,-1.58)
  scene.add(yaw)
  const pedestal = [
    cylinder(0,.105,-1.58,.77,.21,armDark),
    cylinder(0,.223,-1.58,.67,.055,steel),
  ]
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    cylinder(Math.cos(a) * .64,.245,-1.58 + Math.sin(a) * .64,.036,.028,rubber)
  }
  cylinder(0,.41,0,.56,.34,armDark,yaw)
  cylinder(0,.58,0,.46,.23,orange,yaw)
  box(0,.86,0,.68,.63,.57,orange,yaw)
  box(0,.38,.535,.31,.055,.025,glow,yaw)

  function joint(radius: number) {
    const node = new T.Group()
    scene.add(node)
    const center = cylinder(0,0,0,radius,.74,armDark,node)
    center.rotation.z = Math.PI / 2
    for (const side of [-1,1]) {
      const cap = cylinder(side * .39,0,0,radius * .80,.12,orange,node)
      cap.rotation.z = Math.PI / 2
      const hub = cylinder(side * .46,0,0,radius * .34,.025,steel,node)
      hub.rotation.z = Math.PI / 2
    }
    return node
  }
  function link(length: number, width: number) {
    const node = new T.Group()
    scene.add(node)
    box(0,0,0,width,length * .83,.43,orange,node)
    box(0,0,.228,width * .65,length * .72,.065,darkOrange,node)
    box(0,.03,.27,width * .45,length * .52,.031,armDark,node)
    for (const x of [-.30,.30]) {
      cylinder(x,0,-.12,.052,length * .84,steel,node)
      cylinder(x,-length * .17,-.12,.082,length * .43,armDark,node)
    }
    return node
  }
  const upperLength = 2.43, foreLength = 2.28
  const shoulder = joint(.38), elbow = joint(.32)
  const upper = link(upperLength,.63), fore = link(foreLength,.48)
  const gripper = new T.Group()
  scene.add(gripper)
  cylinder(0,.72,0,.23,.15,steel,gripper)
  cylinder(0,.58,0,.24,.17,armDark,gripper)
  box(0,.4,0,1.03,.23,.47,armDark,gripper)
  box(0,.425,.244,.21,.056,.015,glow,gripper)
  const jaws = [-1,1].map(side => {
    const group = new T.Group()
    gripper.add(group)
    box(0,.05,0,.13,.58,.245,steel,group)
    box(-side * .06,-.20,0,.22,.139,.245,rubber,group)
    box(0,.14,.127,.09,.27,.018,orange,group)
    return group
  })

  const cargo = new T.Group()
  scene.add(cargo)
  box(0,0,0,.62,.64,.62,cargoMat,cargo)
  box(0,.285,0,.635,.065,.635,armDark,cargo)
  box(0,-.292,0,.64,.035,.64,armDark,cargo)
  for (const x of [-.18,.18]) {
    box(x,0,.315,.082,.51,.014,cargoStripe,cargo)
    box(x,0,-.315,.082,.51,.014,cargoStripe,cargo)
  }
  box(0,.073,.324,.13,.11,.015,armDark,cargo)
  box(0,.075,.335,.064,.044,.013,glow,cargo)
  ring(-1.9,.014,planeZ,.47,.49,gold)
  cylinder(dock.x,.019,dock.z,.55,.036,armDark)
  ring(dock.x,.044,dock.z,.49,.548,glow)
  ring(dock.x,.041,dock.z,.24,.48,softGlow)
  const reachMark = ring(0,.04,planeZ,.15,.175,softGlow)
  const pulseMat = new T.MeshBasicMaterial({ color: '#9affdc', transparent: true, opacity: 0, depthWrite: false })
  const pulse = ring(dock.x,.053,dock.z,.52,.58,pulseMat)
  const flare = new T.Group()
  flare.position.set(dock.x,0,dock.z)
  scene.add(flare)
  const sparks = Array.from({length: 14}, (_, i) => box(0,0,0,.044,.11,.044,i % 4 === 0 ? gold : glow,flare))

  const a = new T.Vector3(0,1.09,-1.58), b = new T.Vector3(), c = new T.Vector3()
  const drafting = makeDrafting(scene, [...pedestal, yaw, shoulder, elbow, upper, fore, gripper])
  const axis = new T.Vector3(), bend = new T.Vector3(), linkDirection = new T.Vector3()
  let jawOpen = .57
  function align(obj: T.Object3D, from: T.Vector3, to: T.Vector3) {
    obj.position.copy(from).lerp(to,.5)
    obj.quaternion.setFromUnitVectors(up, linkDirection.subVectors(to,from).normalize())
  }
  function draw(grip: Point, closed: boolean, state: Transfer, time: number, dt: number, reduced: boolean) {
    c.set(grip.x,grip.y + .79,grip.z)
    const distance = c.distanceTo(a)
    axis.subVectors(c,a).multiplyScalar(1 / Math.max(distance,.01))
    bend.copy(up).addScaledVector(axis, -axis.dot(up)).normalize()
    const projection = (upperLength ** 2 - foreLength ** 2 + distance ** 2) / (2 * distance)
    b.copy(a).addScaledVector(axis, projection).addScaledVector(bend, Math.sqrt(Math.max(0, upperLength ** 2 - projection ** 2)))
    const bearing = Math.atan2(grip.x - a.x, grip.z - a.z)
    yaw.rotation.y = bearing
    shoulder.position.copy(a); elbow.position.copy(b)
    shoulder.rotation.y = bearing; elbow.rotation.y = bearing
    align(upper,a,b); align(fore,b,c)
    gripper.position.copy(grip)
    jawOpen += ((closed ? .395 : .57) - jawOpen) * (1 - Math.exp(-dt * 22))
    jaws[0].position.x = -jawOpen; jaws[1].position.x = jawOpen
    cargo.position.copy(state.cargo)
    reachMark.position.x = grip.x
    reachMark.position.y = .051
    const t = (time - state.effectAt) / 1400
    pulse.visible = t >= 0 && t < 1
    flare.visible = pulse.visible && !reduced
    if (pulse.visible) {
      pulse.scale.setScalar(1 + (reduced ? 0 : t) * 2.3)
      pulseMat.opacity = (1 - t) * .85
      if (flare.visible) sparks.forEach((spark,i) => {
        const angle = i * 2.39996
        spark.position.set(Math.cos(angle) * (.36 + t), .25 + Math.sin(Math.PI * t) * (1.1 + i % 4 * .21), Math.sin(angle) * (.36 + t))
        spark.scale.setScalar(1 - t)
      })
    }
    drafting.update(yaw.position,a,b,c,gripper.position,bearing,lateralLimit,state.phase)
    renderer.render(scene,camera)
    return Math.abs(jawOpen - (closed ? .395 : .57)) > .002
  }
  function resize(w: number, h: number) {
    const ratio = w / Math.max(h,1)
    const half = Math.max(3.0, 4.67 / ratio)
    camera.left = -half * ratio; camera.right = half * ratio
    camera.top = half; camera.bottom = -half
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.45))
    renderer.setSize(w,h,false)
  }
  function aim(x: number, y: number) {
    ray.setFromCamera(new T.Vector2(x * 2 - 1,1 - y * 2), camera)
    const hit = ray.ray.intersectPlane(plane,new T.Vector3())
    return hit ? { x: clamp(hit.x,-lateralLimit,lateralLimit), y: clamp(hit.y,level,2.70), z: planeZ } : null
  }
  function project(point: Point) {
    const p = vector(point).project(camera)
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 }
  }
  function dispose() {
    drafting.dispose()
    scene.traverse(obj => {
      if (obj instanceof T.Mesh || obj instanceof T.Line) {
        obj.geometry.dispose()
        if (Array.isArray(obj.material)) obj.material.forEach((mat: T.Material) => mat.dispose())
        else obj.material.dispose()
      }
    })
    renderer.dispose()
  }
  return { draw, resize, aim, project, drafting, dispose }
}
