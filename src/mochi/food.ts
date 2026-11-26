import {
  Group, Mesh, PlaneGeometry, SphereGeometry, CircleGeometry, CylinderGeometry,
  BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, MeshPhysicalMaterial,
  CanvasTexture, TextureLoader, SRGBColorSpace, DoubleSide, Vector3, type Material, type Texture,
} from 'three'
import { clamp, type Point } from './model.ts'

export type FoodPose = {
  time: number; gazeX: number; gazeY: number; poke: number; pokeAt: Point;
  squash: number; surprise: number; bounce: number; coatFill: number;
  sheet: number; folds: number[]; seal: number; cut: number; drag: Point | null; idle: number;
}

function textureCanvas(size: number) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size
  return canvas
}

export function doughGeometry(rings = 24, segments = 80) {
  const positions: number[] = [], uv: number[] = [], indices: number[] = []
  for (let r = 0; r <= rings; r++) for (let i = 0; i <= segments; i++) {
    const a = i / segments * Math.PI * 2, radius = r / rings * 1.88
    positions.push(Math.cos(a) * radius, Math.sin(a) * radius, -.16)
    uv.push(.5 + Math.cos(a) * r / rings * .5, .5 + Math.sin(a) * r / rings * .5)
    if (r < rings && i < segments) {
      const p = r * (segments + 1) + i
      indices.push(p, p + 1, p + segments + 2, p, p + segments + 2, p + segments + 1)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices); geometry.computeVertexNormals()
  return geometry
}

export class MochiFood {
  readonly root = new Group()
  private fruit = new Mesh(new PlaneGeometry(2.5, 2.5, 32, 32), new MeshBasicMaterial({ transparent: true, alphaTest: .025 }))
  private original = this.fruit.geometry.attributes.position.array.slice()
  private mask = textureCanvas(512)
  private maskTexture = new CanvasTexture(this.mask)
  private coating: Mesh<SphereGeometry, MeshPhysicalMaterial>
  private sheet: Mesh<BufferGeometry, MeshPhysicalMaterial>
  private mochi: Mesh<SphereGeometry, MeshPhysicalMaterial>
  private mochiOriginal: Float32Array
  private dollop: Mesh<SphereGeometry, MeshPhysicalMaterial>
  private halves: Group[] = []
  private strings: Mesh<CylinderGeometry, MeshPhysicalMaterial>[] = []
  private dots: { x: number; y: number; at: number; length: number; last: number }[] = []
  private textures: Texture[] = [this.maskTexture]
  private materials: Material[] = []
  private ready = false
  private lastMaskUpdate = 0
  private lastFill = 0
  private readonly axis = new Vector3(0, 1, 0)

  constructor() {
    this.root.name = 'one-continuous-grape-to-mochi'
    const bumpCanvas = textureCanvas(128), context = bumpCanvas.getContext('2d')!, pixels = context.createImageData(128, 128)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const v = 115 + Math.random() * 26
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v; pixels.data[i + 3] = 255
    }
    context.putImageData(pixels, 0, 0)
    const bump = new CanvasTexture(bumpCanvas); this.textures.push(bump)
    const cream = new MeshPhysicalMaterial({ color: '#fffdf5', roughness: .30, metalness: 0, clearcoat: .22, clearcoatRoughness: .45, bumpMap: bump, bumpScale: .009, transparent: true })
    const dough = new MeshPhysicalMaterial({ color: '#f6f1e7', roughness: .54, metalness: 0, clearcoat: .08, bumpMap: bump, bumpScale: .018, transparent: true, depthWrite: false, side: DoubleSide })
    this.materials.push(cream, dough, this.fruit.material)
    this.fruit.material.toneMapped = false
    this.fruit.position.z = .06; this.fruit.name = 'reference-grape-character'; this.root.add(this.fruit)
    const sphere = new SphereGeometry(1.22, 64, 48)
    const vertices = sphere.attributes.position
    const uv = sphere.attributes.uv
    for (let i = 0; i < vertices.count; i++) uv.setXY(i, .5 + vertices.getX(i) / 2.44, .5 + vertices.getY(i) / 2.44)
    const coatMaterial = cream.clone(); coatMaterial.alphaMap = this.maskTexture; coatMaterial.alphaTest = .018; coatMaterial.depthWrite = false
    this.materials.push(coatMaterial)
    this.coating = new Mesh(sphere, coatMaterial); this.coating.renderOrder = 2; this.coating.name = 'painted-yogurt-shell'; this.root.add(this.coating)
    this.sheet = new Mesh(doughGeometry(), dough); this.sheet.name = 'stretchable-mochi-sheet'; this.sheet.renderOrder = 3; this.root.add(this.sheet)
    const mochiMaterial = dough.clone(); mochiMaterial.side = 0; this.materials.push(mochiMaterial)
    this.mochi = new Mesh(new SphereGeometry(1.23, 64, 48), mochiMaterial)
    this.mochi.renderOrder = 4
    this.mochiOriginal = this.mochi.geometry.attributes.position.array.slice() as Float32Array
    this.mochi.scale.set(1.03, .90, .95); this.mochi.name = 'finished-moist-mochi'; this.root.add(this.mochi)
    this.dollop = new Mesh(new SphereGeometry(1, 32, 24), cream)
    this.dollop.scale.set(.16, .25, .17); this.dollop.position.set(0, 1.17, .48); this.root.add(this.dollop)
    this.createHalves(dough, cream)
    this.clear()
  }

  async load() {
    const image = await new TextureLoader().loadAsync(`${import.meta.env.BASE_URL}mochi/grape-character.png`)
    image.colorSpace = SRGBColorSpace
    this.fruit.material.map = image; this.fruit.material.needsUpdate = true
    this.textures.push(image); this.ready = true
  }

  get loaded() { return this.ready }

  clear() {
    const ctx = this.mask.getContext('2d')!
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 512, 512)
    this.maskTexture.needsUpdate = true; this.dots = []; this.lastFill = 0
  }

  paint(from: Point, to: Point, now: number) {
    const ctx = this.mask.getContext('2d')!, distance = Math.hypot(to.x - from.x, to.y - from.y)
    const count = Math.max(1, Math.ceil(distance / .055))
    for (let i = 0; i <= count; i++) {
      const x = (from.x + (to.x - from.x) * i / count + 1) * 256
      const y = (1 - from.y - (to.y - from.y) * i / count) * 256
      const gradient = ctx.createRadialGradient(x, y, 31, x, y, 59)
      gradient.addColorStop(0, '#fff'); gradient.addColorStop(.75, '#fff'); gradient.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = gradient; ctx.fillRect(x - 60, y - 60, 120, 120)
    }
    if (distance > .06 && this.dots.length < 38) this.dots.push({ x: to.x, y: to.y, at: now, length: .07 + Math.random() * .11, last: 0 })
    this.maskTexture.needsUpdate = true
  }

  private createHalves(dough: MeshPhysicalMaterial, cream: MeshPhysicalMaterial) {
    const outer = dough.clone(); outer.transparent = false; outer.depthWrite = true; outer.color.set('#e7e0d2'); this.materials.push(outer)
    const fleshCanvas = textureCanvas(256), ctx = fleshCanvas.getContext('2d')!
    const gradient = ctx.createRadialGradient(115, 105, 10, 128, 128, 128)
    gradient.addColorStop(0, '#e6edb7'); gradient.addColorStop(.45, '#c8dc87'); gradient.addColorStop(.9, '#a6c55d'); gradient.addColorStop(1, '#739e37')
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 140; i++) {
      const a = i / 140 * Math.PI * 2, radius = 118 + Math.random() * 8
      ctx.strokeStyle = `rgba(249,255,216,${.09 + Math.random() * .15})`; ctx.lineWidth = .8 + Math.random()
      ctx.beginPath(); ctx.moveTo(128 + Math.cos(a) * 17, 128 + Math.sin(a) * 17)
      ctx.quadraticCurveTo(128 + Math.cos(a + .1) * 80, 128 + Math.sin(a + .1) * 80, 128 + Math.cos(a) * radius, 128 + Math.sin(a) * radius); ctx.stroke()
    }
    const flesh = new CanvasTexture(fleshCanvas); flesh.colorSpace = SRGBColorSpace; this.textures.push(flesh)
    const grapeMaterial = new MeshPhysicalMaterial({ map: flesh, roughness: .28, clearcoat: .3, clearcoatRoughness: .35 })
    this.materials.push(grapeMaterial)
    for (const side of [-1, 1]) {
      const half = new Group(); half.name = side < 0 ? 'left-mochi-half' : 'right-mochi-half'
      const shell = new Mesh(new SphereGeometry(1.23, 64, 48, side < 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI), outer)
      half.add(shell)
      for (const [radius, material, offset] of [[1.23, outer, .002], [1.13, cream, .006], [.74, grapeMaterial, .012]] as const) {
        const disc = new Mesh(new CircleGeometry(radius, 80), material)
        disc.name = radius < 1 ? 'juicy-grape-cross-section' : radius < 1.2 ? 'thick-yogurt-cross-section' : 'thin-mochi-skin-cross-section'
        disc.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2
        disc.position.x = -side * offset; half.add(disc)
      }
      half.scale.y = .90; this.halves.push(half); this.root.add(half)
    }
    for (let i = 0; i < 7; i++) {
      const strand = new Mesh(new CylinderGeometry(.023, .034, 1, 10), cream)
      strand.name = 'stretching-yogurt-thread'; strand.visible = false
      this.strings.push(strand); this.root.add(strand)
    }
  }

  apply(pose: FoodPose) {
    const { gazeX, gazeY, surprise, pokeAt, poke } = pose
    this.root.position.y = .06 + pose.idle + pose.bounce
    this.root.rotation.set(gazeY * .025, gazeX * .04, -gazeX * .025)
    this.root.scale.set(1 + pose.squash * .2, 1 - pose.squash * .17, 1)
    const positions = this.fruit.geometry.attributes.position
    for (let i = 0; i < positions.count; i++) {
      const x = this.original[i * 3], y = this.original[i * 3 + 1]
      const eye = Math.exp(-((Math.abs(x) - .46) ** 2 + (y - .34) ** 2) / .028)
      const mouth = Math.exp(-(x * x / .18 + (y + .23) ** 2 / .10))
      const dent = Math.exp(-((x - pokeAt.x) ** 2 + (y - pokeAt.y) ** 2) / .23) * poke
      const eyeCenter = x < 0 ? -.46 : .46
      positions.setXYZ(i,
        x + gazeX * (.065 * eye + .075 * mouth) + (x - eyeCenter) * eye * surprise * .35 + x * mouth * surprise * .20 + (pokeAt.x - x) * dent * .24,
        y - gazeY * (.045 * eye + .035 * mouth) + (y - .34) * eye * surprise * .4 + (y + .23) * mouth * surprise * .3 + (pokeAt.y - y) * dent * .2,
        .06 - dent * .16 + mouth * surprise * .16)
    }
    positions.needsUpdate = true
    this.fruit.material.opacity = 1 - pose.seal
    this.fruit.visible = pose.seal < .995
    this.coating.visible = pose.seal < .995
    this.coating.material.opacity = 1 - pose.seal
    if (pose.coatFill > this.lastFill + .008) {
      const ctx = this.mask.getContext('2d')!
      ctx.fillStyle = `rgba(255,255,255,${clamp((pose.coatFill - this.lastFill) * 8, 0, .7)})`; ctx.fillRect(0, 0, 512, 512)
      if (pose.coatFill > .98) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 512, 512) }
      this.maskTexture.needsUpdate = true; this.lastFill = pose.coatFill
    }
    if (pose.time - this.lastMaskUpdate > 65 && pose.coatFill < .99) {
      const ctx = this.mask.getContext('2d')!
      this.dots = this.dots.filter(drop => pose.time - drop.at < 1600)
      for (const drop of this.dots) {
        const progress = clamp((pose.time - drop.at) / 1600)
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 10 * (1 - progress * .55); ctx.lineCap = 'round'
        ctx.beginPath(); ctx.moveTo((drop.x + 1) * 256, (1 - drop.y + drop.last * drop.length) * 256)
        ctx.lineTo((drop.x + 1) * 256, (1 - drop.y + progress * drop.length) * 256); ctx.stroke(); drop.last = progress
      }
      if (this.dots.length) this.maskTexture.needsUpdate = true
      this.lastMaskUpdate = pose.time
    }
    this.dollop.visible = pose.sheet < .2 && pose.seal < .01 && pose.coatFill < .99 && this.dots.length > 0
    this.sheet.visible = pose.sheet > .001 && pose.seal < .995
    this.sheet.material.opacity = pose.sheet * (1 - pose.seal)
    if (this.sheet.visible) {
      const vertices = this.sheet.geometry.attributes.position
      const mean = pose.folds.reduce((a, b) => a + b, 0) / 4
      for (let i = 0; i < vertices.count; i++) {
        const row = Math.floor(i / 81), a = (i % 81) / 80 * Math.PI * 2, t = row / 24
        let folded = 0, weight = 0
        for (let edge = 0; edge < 4; edge++) {
          const w = Math.pow(Math.max(0, Math.cos(a - edge * Math.PI / 2)), 8)
          folded += pose.folds[edge] * w; weight += w
        }
        const f = mean * (1 - t) + folded / Math.max(.001, weight) * t
        const radius = 1.88 * t * (1 - f * .40)
        let x = Math.cos(a) * radius, y = Math.sin(a) * radius
        let z = -.16 + f * (.34 + 1.24 * Math.sqrt(Math.max(0, 1 - (radius / 1.24) ** 2))) + Math.pow(t, 5) * f * .17
        const press = Math.exp(-((x - pokeAt.x) ** 2 + (y - pokeAt.y) ** 2) / .28) * poke
        z -= press * .28
        if (pose.drag) {
          const influence = Math.exp(-((x - pose.drag.x) ** 2 + (y - pose.drag.y) ** 2) / .45) * .13
          x += (pose.drag.x - x) * influence; y += (pose.drag.y - y) * influence
        }
        vertices.setXYZ(i, x, y * .95, z)
      }
      vertices.needsUpdate = true; this.sheet.geometry.computeVertexNormals()
    }
    this.mochi.visible = pose.seal > .001 && pose.cut < .025
    this.mochi.material.opacity = pose.seal
    if (this.mochi.visible) {
      const vertices = this.mochi.geometry.attributes.position
      for (let i = 0; i < vertices.count; i++) {
        const x = this.mochiOriginal[i * 3], y = this.mochiOriginal[i * 3 + 1], z = this.mochiOriginal[i * 3 + 2]
        const dent = Math.exp(-((x - pokeAt.x) ** 2 + (y - pokeAt.y) ** 2) / .25) * poke * Math.max(0, z / 1.23)
        vertices.setXYZ(i, x + (pokeAt.x - x) * dent * .12, y + (pokeAt.y - y) * dent * .12, z - dent * .4)
      }
      vertices.needsUpdate = true; this.mochi.geometry.computeVertexNormals()
    }
    for (let i = 0; i < this.halves.length; i++) {
      const side = i ? 1 : -1, half = this.halves[i]
      half.visible = pose.cut >= .02
      half.position.x = side * pose.cut * .72
      half.rotation.y = side * pose.cut * .73
      half.rotation.z = -side * pose.cut * .075
    }
    for (let i = 0; i < this.strings.length; i++) {
      const strand = this.strings[i]
      strand.visible = pose.cut > .04 && pose.cut < .94
      if (!strand.visible) continue
      const y = -.7 + i * .21, z = .5 + Math.sin(i * 2) * .17
      const a = this.halves[0].localToWorld(new Vector3(.01, y, z)), b = this.halves[1].localToWorld(new Vector3(-.01, y, z))
      this.root.worldToLocal(a); this.root.worldToLocal(b)
      const direction = b.clone().sub(a), length = direction.length()
      strand.position.copy(a).add(b).multiplyScalar(.5)
      strand.quaternion.setFromUnitVectors(this.axis, direction.normalize())
      strand.scale.set(1 - pose.cut * .7, Math.max(.001, length), 1 - pose.cut * .7)
    }
  }

  dispose() {
    const geometries = new Set<BufferGeometry>()
    this.root.traverse(object => { if (object instanceof Mesh) geometries.add(object.geometry) })
    for (const geometry of geometries) geometry.dispose()
    for (const material of this.materials) material.dispose()
    for (const texture of this.textures) texture.dispose()
  }
}
