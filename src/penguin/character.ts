import {
  Group, Mesh, SphereGeometry, MeshStandardMaterial, LatheGeometry,
  TorusGeometry, CircleGeometry, Vector2, CanvasTexture, RepeatWrapping,
  type BufferGeometry, type Material,
} from 'three'
import type { PenguinPose } from './motion.ts'

export function clayTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(128, 128)
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const index = (y * 128 + x) * 4
    const grain = Math.sin(x * 32.7 + y * 79.3) * 43758.5453
    const value = 128 + (grain - Math.floor(grain) - .5) * 52 + Math.sin(x * .7 + Math.sin(y * .08) * 2) * 7
    image.data[index] = image.data[index + 1] = image.data[index + 2] = value
    image.data[index + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(2.5, 2.5)
  return texture
}

// A thick-walled, open bell is part of the face, not a held instrument.
export function trumpetGeometry() {
  const profile = [
    [.133, 0], [.13, .06], [.118, .18], [.112, .34], [.12, .49],
    [.15, .62], [.21, .74], [.285, .82], [.316, .85], [.323, .875],
    [.31, .895], [.286, .89], [.265, .85], [.194, .76], [.132, .64],
    [.086, .49], [.07, .30], [.075, .12], [.087, 0], [.133, 0],
  ]
  const geometry = new LatheGeometry(profile.map(([r, z]) => new Vector2(r, z)), 64)
  geometry.rotateX(Math.PI / 2)
  return geometry
}

function handmadeSphere() {
  const geometry = new SphereGeometry(1, 48, 32)
  const positions = geometry.getAttribute('position')
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i)
    const amount = 1 + Math.sin(x * 8 + y * 3) * Math.sin(z * 7 - y * 5) * .006
    positions.setXYZ(i, x * amount, y * amount, z * amount)
  }
  geometry.computeVertexNormals()
  return geometry
}

export class ClayPenguin {
  readonly root = new Group()
  readonly head = new Group()
  readonly beak = new Group()
  readonly leftWing = new Group()
  readonly rightWing = new Group()
  private body = new Group()
  private eyes: Group[] = []
  private pupils: Group[] = []
  private shaft: Mesh
  private lip: Mesh
  private bubbleRings: Mesh[] = []
  private readonly sphere = handmadeSphere()
  private readonly bump = clayTexture()
  private materials: Material[] = []

  constructor() {
    this.root.name = 'Pipo-original-clay-penguin'
    this.head.name = 'head-and-eyes'; this.beak.name = 'attached-trumpet-beak'
    const material = (color: string, roughness = .76) => {
      const m = new MeshStandardMaterial({ color, roughness, metalness: 0, bumpMap: this.bump, bumpScale: .014 })
      this.materials.push(m); return m
    }
    const black = material('#29282d', .73), white = material('#f5eedc', .83)
    const orange = material('#eb852f', .78), red = material('#c7363f', .69)
    const pupil = material('#141720', .43), glint = material('#fff9ec', .4)
    const inner = material('#4f111c', .95)
    const ball = (parent: Group, name: string, m: Material, position: number[], scale: number[]) => {
      const mesh = new Mesh(this.sphere, m)
      mesh.name = name; mesh.position.set(position[0], position[1], position[2]); mesh.scale.set(scale[0], scale[1], scale[2])
      mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh)
      return mesh
    }
    this.root.add(this.body)
    ball(this.body, 'black-clay-body', black, [0, -.24, 0], [.81, 1.05, .64])
    ball(this.body, 'cream-belly', white, [0, -.34, .49], [.61, .81, .235])
    for (const side of [-1, 1]) {
      const foot = ball(this.root, 'orange-foot', orange, [side * .37, -1.25, .25], [.31, .14, .46])
      foot.rotation.y = side * -.16
      const wing = side < 0 ? this.leftWing : this.rightWing
      wing.name = side < 0 ? 'left-orange-wing' : 'right-orange-wing'
      wing.position.set(side * .73, .13, -.015)
      this.body.add(wing)
      const flipper = ball(wing, 'orange-clay-flipper', orange, [side * .11, -.37, .02], [.20, .52, .19])
      flipper.rotation.z = side * .25
    }
    this.head.position.set(0, .91, .04); this.root.add(this.head)
    ball(this.head, 'hand-shaped-head', black, [0, .025, 0], [.77, .70, .67])
    // A little swept clay tuft makes this character its own.
    const tuft = ball(this.head, 'tiny-clay-tuft', black, [.08, .69, -.08], [.15, .12, .11])
    tuft.rotation.z = -.35
    for (const side of [-1, 1]) {
      const eye = new Group(); eye.position.set(side * .27, .16, .585); eye.rotation.y = side * .21
      this.head.add(eye); this.eyes.push(eye)
      ball(eye, 'cream-eye', white, [0, 0, 0], [.17, .205, .081])
      const gaze = new Group(); gaze.position.z = .073; eye.add(gaze); this.pupils.push(gaze)
      ball(gaze, 'dark-pupil', pupil, [0, -.005, 0], [.081, .112, .034])
      ball(gaze, 'eye-highlight', glint, [-.022, .033, .029], [.022, .029, .01])
      ball(gaze, 'small-eye-highlight', glint, [.024, -.033, .028], [.009, .012, .008])
    }
    this.beak.position.set(0, -.14, .586)
    this.head.add(this.beak)
    this.shaft = new Mesh(trumpetGeometry(), red); this.shaft.name = 'hollow-red-beak'
    this.shaft.castShadow = true; this.shaft.receiveShadow = true; this.beak.add(this.shaft)
    this.lip = new Mesh(new TorusGeometry(.304, .022, 12, 64), red)
    this.lip.name = 'rolled-clay-beak-lip'; this.lip.position.z = .873; this.beak.add(this.lip)
    const mouth = new Mesh(new CircleGeometry(.077, 40), inner)
    mouth.position.z = .14; mouth.name = 'deep-mouth-interior'; this.beak.add(mouth)

    const waveMaterial = new MeshStandardMaterial({ color: '#e8ae79', roughness: .95, transparent: true, opacity: 0, depthWrite: false })
    this.materials.push(waveMaterial)
    for (let i = 0; i < 3; i++) {
      const ring = new Mesh(new TorusGeometry(.28, .008, 6, 48), waveMaterial.clone())
      ring.name = 'comic-air-ring'; ring.visible = false; this.beak.add(ring); this.bubbleRings.push(ring)
      this.materials.push(ring.material)
    }
  }

  apply(pose: PenguinPose, now: number) {
    this.body.position.y = pose.idle
    this.body.rotation.y = pose.yaw * .10
    this.body.rotation.z = pose.idle * .45
    this.body.scale.set(1 + pose.recoil * .8, 1 - pose.recoil * .55, 1 + pose.recoil * .4)
    this.head.position.y = .91 + pose.idle * .65 - pose.recoil * .3
    this.head.position.z = .04 - pose.recoil
    this.head.rotation.set(pose.pitch, pose.yaw, -pose.yaw * .065 + pose.flap * .025, 'YXZ')
    this.beak.rotation.set(pose.beakPitch, pose.beakYaw, 0)
    // Only the forward axis stretches; its base stays fixed to the face.
    const length = 1 + pose.extension * .95
    this.shaft.scale.z = length
    this.lip.position.z = .873 * length
    this.lip.scale.setScalar(1 + pose.extension * .045)
    this.leftWing.rotation.z = -.12 - pose.flap * .45 - pose.extension * .17
    this.rightWing.rotation.z = .12 + pose.flap * .45 + pose.extension * .17
    this.eyes[0].scale.y = Math.max(.07, 1 - Math.max(pose.wink, pose.blink) * .94)
    this.eyes[1].scale.y = Math.max(.07, 1 - pose.blink * .94)
    for (const pupil of this.pupils) { pupil.position.x = pose.pupilX; pupil.position.y = pose.pupilY }
    for (let i = 0; i < this.bubbleRings.length; i++) {
      const ring = this.bubbleRings[i]
      const phase = (now / 340 + i * .31) % 1
      ring.visible = pose.phase === 'blow' && pose.extension > .25 && !pose.blink
      ring.position.z = this.lip.position.z + .12 + phase * .55
      ring.scale.setScalar(.8 + phase * .9)
      ;(ring.material as MeshStandardMaterial).opacity = (1 - phase) * pose.extension * .24
    }
  }

  dispose() {
    const geometries = new Set<BufferGeometry>()
    this.root.traverse(object => { if (object instanceof Mesh) geometries.add(object.geometry) })
    for (const geometry of geometries) geometry.dispose()
    for (const material of this.materials) material.dispose()
    this.bump.dispose()
  }
}
