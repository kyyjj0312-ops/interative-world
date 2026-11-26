import * as T from 'three'
import { createRig } from './rig.ts'
import { solvePose, type Joint } from './motion.ts'
import type { Pose } from './vision.ts'

export function createStage(canvas: HTMLCanvasElement) {
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-2.5, 2.5, 2, -2, .1, 30)
  function orbit(angle: number) {
    camera.position.set(Math.sin(angle) * 7, 2.34, Math.cos(angle) * 7)
    camera.lookAt(0, 1.73, 0)
  }
  orbit(0)
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.33
  const rig = createRig()
  const joints = Object.keys(rig.joints) as Joint[]
  scene.add(rig.root)
  scene.add(new T.HemisphereLight(0xe2edff, 0x3c2c29, 2.1))
  function light(color: number, intensity: number, x: number, y: number, z: number) {
    const lamp = new T.DirectionalLight(color, intensity)
    lamp.position.set(x, y, z)
    scene.add(lamp)
  }
  light(0xe5efff, 3.1, -3, 5, 4)
  light(0xff9864, 2.7, 2, 4, -3)
  light(0x9daeff, 1.4, 3, 2, 3)

  const podium = new T.Mesh(new T.CylinderGeometry(1.39, 1.49, .071, 80),
    new T.MeshStandardMaterial({ color: 0x222937, metalness: .3, roughness: .64 }))
  podium.position.y = -.047
  scene.add(podium)

  function ring(radius: number, color: number, opacity: number) {
    const points = Array.from({ length: 96 }, (_, i) => {
      const a = 2 * Math.PI * i / 96
      return new T.Vector3(Math.cos(a) * radius, -.007, Math.sin(a) * radius)
    })
    scene.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(points),
      new T.LineBasicMaterial({ color, transparent: true, opacity })))
  }
  ring(1.32, 0x8493aa, .47)
  ring(1.20, 0xa9b6ca, .24)
  ring(1.66, 0x8493aa, .21)

  const ticks: T.Vector3[] = []
  for (let i = 0; i < 48; i++) {
    const a = 2 * Math.PI * i / 48
    const radius = i % 6 ? 1.26 : 1.22
    ticks.push(new T.Vector3(Math.cos(a) * radius, -.004, Math.sin(a) * radius),
      new T.Vector3(Math.cos(a) * 1.30, -.004, Math.sin(a) * 1.30))
  }
  scene.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(ticks),
    new T.LineBasicMaterial({ color: 0xd4906a, transparent: true, opacity: .56 })))

  const bitmap = document.createElement('canvas')
  bitmap.width = bitmap.height = 64
  const ctx = bitmap.getContext('2d')!
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, '#05070dd9')
  gradient.addColorStop(.48, '#05070d84')
  gradient.addColorStop(1, '#05070d00')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  const shade = new T.CanvasTexture(bitmap)
  const shadow = new T.Mesh(new T.PlaneGeometry(1.55, 1.07),
    new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  scene.add(shadow)

  let pose = solvePose(null, rig.rest)
  function setPose(input: Pose | null) {
    const update = solvePose(input, rig.rest)
    if (!input || update.coverage !== 'idle') pose = update
    return update.coverage
  }
  function render(dt: number) {
    let moving = false
    const tracking = 1 - Math.exp(-dt * 16)
    const returnToRest = 1 - Math.exp(-dt * 6.5)
    for (const name of joints) {
      const joint = rig.joints[name]
      const target = pose.targets[name]
      const desired = target ?? rig.rest[name]
      if (joint.quaternion.angleTo(desired) > .0015) moving = true
      joint.quaternion.slerp(desired, target ? tracking : returnToRest)
    }
    const y = pose.ground ? .018 - rig.floor() : rig.baseHeight
    const root = rig.root.position
    if (Math.abs(root.x - pose.offset) > .001 || Math.abs(root.y - y) > .001) moving = true
    root.x = T.MathUtils.lerp(root.x, pose.offset, returnToRest)
    root.y = T.MathUtils.lerp(root.y, y, pose.ground ? tracking : returnToRest)
    shadow.position.x = root.x
    renderer.render(scene, camera)
    return moving
  }

  function resize(width: number, height: number) {
    const aspect = width / Math.max(height, 1)
    const half = Math.max(2.03, 1.92 / aspect)
    const lift = T.MathUtils.clamp((1.08 - aspect) * 1.45, 0, .7)
    camera.left = -half * aspect
    camera.right = half * aspect
    camera.bottom = -half - lift
    camera.top = half - lift
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5))
    renderer.setSize(width, height, false)
  }

  function dispose() {
    const geometry = new Set<T.BufferGeometry>()
    const materials = new Set<T.Material>()
    scene.traverse(node => {
      if (node instanceof T.Mesh || node instanceof T.Line) {
        geometry.add(node.geometry)
        if (Array.isArray(node.material)) node.material.forEach(material => materials.add(material))
        else materials.add(node.material)
      }
    })
    geometry.forEach(value => value.dispose())
    materials.forEach(value => value.dispose())
    shade.dispose()
    renderer.dispose()
  }
  return { resize, render, setPose, orbit, dispose }
}
