import * as THREE from 'three'
import { vertexShader, simulationShader, surfaceShader } from './shaders.ts'
import type { WaterPoint } from './tracking.ts'

export class WaterSurface {
  readonly renderer: THREE.WebGLRenderer
  strength = 1.2
  private camera = new THREE.Camera()
  private scene = new THREE.Scene()
  private geometry = new THREE.PlaneGeometry(2, 2)
  private simulation: THREE.ShaderMaterial
  private surface: THREE.ShaderMaterial
  private plane: THREE.Mesh
  private targets: THREE.WebGLRenderTarget[] = []
  private videoTexture: THREE.VideoTexture | null = null
  private strokes = Array.from({ length: 11 }, () => new THREE.Vector4(-1, -1, -1, -1))
  private forces = new Float32Array(11)
  private width = 1
  private height = 1
  private accumulator = 0

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!this.renderer.extensions.has('EXT_color_buffer_float')) {
      this.renderer.dispose()
      throw new Error('이 기기는 물결 렌더링에 필요한 WebGL 부동소수점 텍스처를 지원하지 않습니다.')
    }
    this.renderer.setClearColor(0x000000)
    this.simulation = new THREE.ShaderMaterial({
      vertexShader, fragmentShader: simulationShader,
      uniforms: {
        uState: { value: null }, uTexel: { value: new THREE.Vector2() },
        uSize: { value: new THREE.Vector2() }, uStrokes: { value: this.strokes },
        uForces: { value: this.forces }, uInject: { value: 0 },
      },
      depthTest: false, depthWrite: false,
    })
    this.surface = new THREE.ShaderMaterial({
      vertexShader, fragmentShader: surfaceShader,
      uniforms: {
        uState: { value: null }, uVideo: { value: null },
        uTexel: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() },
        uVideoScale: { value: new THREE.Vector2(1, 1) },
        uCamera: { value: 0 }, uTime: { value: 0 }, uStrength: { value: this.strength },
      },
      depthTest: false, depthWrite: false,
    })
    this.plane = new THREE.Mesh(this.geometry, this.surface)
    this.plane.frustumCulled = false
    this.scene.add(this.plane)
  }

  resize(width: number, height: number) {
    this.width = width; this.height = height
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, width < 700 ? 1.5 : 1.75))
    this.renderer.setSize(width, height, false)
    const longest = width < 700 ? 384 : 512
    const w = Math.max(64, Math.round(longest * width / Math.max(width, height)))
    const h = Math.max(64, Math.round(longest * height / Math.max(width, height)))
    this.targets.forEach(target => target.dispose())
    this.targets = Array.from({ length: 2 }, () => new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      depthBuffer: false, stencilBuffer: false,
    }))
    for (const material of [this.simulation, this.surface]) {
      material.uniforms.uTexel.value.set(1 / w, 1 / h)
      material.uniforms.uSize.value.set(width, height)
    }
    this.clear()
    this.updateVideoScale()
  }

  setVideo(video: HTMLVideoElement | null) {
    this.videoTexture?.dispose()
    this.videoTexture = video ? new THREE.VideoTexture(video) : null
    // The custom surface shader explicitly decodes video sRGB before output.
    if (this.videoTexture) this.videoTexture.colorSpace = THREE.SRGBColorSpace
    this.surface.uniforms.uVideo.value = this.videoTexture
    this.surface.uniforms.uCamera.value = video ? 1 : 0
    this.updateVideoScale()
  }

  private updateVideoScale() {
    const video = this.videoTexture?.image as HTMLVideoElement | undefined
    if (!video?.videoWidth) return
    const scale = Math.max(this.width / video.videoWidth, this.height / video.videoHeight)
    this.surface.uniforms.uVideoScale.value.set(this.width / (video.videoWidth * scale), this.height / (video.videoHeight * scale))
  }

  stroke(index: number, from: WaterPoint, to: WaterPoint, force: number) {
    // Multiple input events before the next frame retain the beginning of the path.
    if (this.forces[index] > 0) this.strokes[index].setZ(to.x).setW(to.y)
    else this.strokes[index].set(from.x, from.y, to.x, to.y)
    this.forces[index] = Math.min(Math.max(this.forces[index], force), .8)
  }

  clear() {
    this.forces.fill(0)
    this.accumulator = 0
    this.targets.forEach(target => { this.renderer.setRenderTarget(target); this.renderer.clear() })
    this.renderer.setRenderTarget(null)
  }

  render(now: number, delta: number) {
    // Fixed 120 Hz wave integration; cap catch-up after a long or hidden frame.
    this.accumulator = Math.min(this.accumulator + delta, .05)
    let inject = true
    this.plane.material = this.simulation
    while (this.accumulator >= 1 / 120) {
      this.simulation.uniforms.uState.value = this.targets[0].texture
      this.simulation.uniforms.uInject.value = inject ? 1 : 0
      this.renderer.setRenderTarget(this.targets[1])
      this.renderer.render(this.scene, this.camera)
      this.targets.reverse()
      this.accumulator -= 1 / 120
      inject = false
    }
    if (!inject) this.forces.fill(0)
    this.plane.material = this.surface
    this.surface.uniforms.uState.value = this.targets[0].texture
    this.surface.uniforms.uTime.value = now / 1000
    this.surface.uniforms.uStrength.value = this.strength
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.videoTexture?.dispose()
    this.targets.forEach(target => target.dispose())
    this.simulation.dispose(); this.surface.dispose(); this.geometry.dispose(); this.renderer.dispose()
  }
}
