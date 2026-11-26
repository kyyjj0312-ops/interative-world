import {
  Scene, PerspectiveCamera, WebGLRenderer, HemisphereLight, DirectionalLight,
  Mesh, CircleGeometry, PlaneGeometry, MeshStandardMaterial, MeshBasicMaterial,
  CanvasTexture, PCFSoftShadowMap, SRGBColorSpace, ACESFilmicToneMapping,
} from 'three'
import { ClayPenguin } from './character.ts'
import type { PenguinPose } from './motion.ts'

export class PenguinScene {
  readonly character = new ClayPenguin()
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(38, 1, .1, 50)
  private floor: Mesh
  private contact: Mesh
  private contactTexture: CanvasTexture

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
    this.renderer.setClearColor(0, 0)
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.15
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFSoftShadowMap
    this.camera.position.set(1.688, 1.12, 8.2)
    this.camera.lookAt(0, .12, 0)
    this.scene.add(this.character.root)
    this.scene.add(new HemisphereLight('#fff4df', '#9997ae', 2.25))
    const key = new DirectionalLight('#fff0d6', 3.3)
    key.position.set(-3.5, 6, 5); key.castShadow = true
    const compact = innerWidth < 640 || (navigator.hardwareConcurrency || 4) <= 4
    key.shadow.mapSize.set(compact ? 512 : 1024, compact ? 512 : 1024)
    key.shadow.camera.left = key.shadow.camera.bottom = -3
    key.shadow.camera.right = key.shadow.camera.top = 3
    key.shadow.camera.near = .5; key.shadow.camera.far = 16
    key.shadow.normalBias = .025; key.shadow.bias = -.0002; key.shadow.radius = 4
    this.scene.add(key)
    const fill = new DirectionalLight('#d9ddff', .85)
    fill.position.set(4, 2, 1); this.scene.add(fill)
    const rim = new DirectionalLight('#ffdcbd', 1.3)
    rim.position.set(1, 4, -4); this.scene.add(rim)
    this.floor = new Mesh(new CircleGeometry(5, 80), new MeshStandardMaterial({ color: '#dcc2a8', roughness: .95 }))
    this.floor.rotation.x = -Math.PI / 2; this.floor.position.y = -1.395
    this.floor.receiveShadow = true; this.scene.add(this.floor)

    const shadow = document.createElement('canvas'); shadow.width = shadow.height = 128
    const ctx = shadow.getContext('2d')!
    const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
    gradient.addColorStop(0, 'rgba(39,27,30,.3)'); gradient.addColorStop(.5, 'rgba(39,27,30,.14)'); gradient.addColorStop(1, 'rgba(39,27,30,0)')
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128)
    this.contactTexture = new CanvasTexture(shadow)
    this.contact = new Mesh(new PlaneGeometry(2.7, 2.1), new MeshBasicMaterial({ map: this.contactTexture, transparent: true, depthWrite: false }))
    this.contact.rotation.x = -Math.PI / 2; this.contact.position.set(0, -1.387, .1)
    this.scene.add(this.contact)
  }

  resize(size: number) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 640 ? 1.5 : 1.75))
    this.renderer.setSize(size, size, false)
    this.camera.aspect = 1; this.camera.updateProjectionMatrix()
  }

  draw(pose: PenguinPose, now: number) {
    this.character.apply(pose, now)
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.character.dispose()
    for (const mesh of [this.floor, this.contact]) {
      mesh.geometry.dispose()
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const material of materials) material.dispose()
    }
    this.contactTexture.dispose(); this.renderer.dispose()
  }
}
