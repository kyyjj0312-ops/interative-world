import * as THREE from 'three'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { FACE_OVAL, RubberMotion, flowPoint, insidePolygon, clamp, type Point, type Bounds } from './model.ts'
import { screenVertex, backgroundFragment, faceVertex, faceFragment } from './shaders.ts'

export class RubberSurface {
  readonly motion = new RubberMotion()
  softness = .47
  faceReady = false
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.Camera()
  private background: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private face: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private videoTexture: THREE.VideoTexture | null = null
  private maskCanvas = document.createElement('canvas')
  private maskContext: CanvasRenderingContext2D
  private mask: THREE.CanvasTexture
  private sampleCanvas = document.createElement('canvas')
  private sampleContext: CanvasRenderingContext2D
  private bounds: Bounds = { x: .25, y: .2, width: .5, height: .6 }
  private polygon: Point[] = []
  private size = new THREE.Vector2(1, 1)
  private drawn = new THREE.Vector2(1, 1)
  private grabs = [new THREE.Vector4(), new THREE.Vector4()]
  private lastFace = -Infinity
  private lastColor = -Infinity
  private faceOpacity = 0
  private maskDirty = false
  private needsPaint = true
  private paintedVideoFrame = -1

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setClearColor('#29262c')
    this.maskCanvas.width = this.maskCanvas.height = 512
    this.maskContext = this.maskCanvas.getContext('2d')!
    this.mask = new THREE.CanvasTexture(this.maskCanvas)
    this.mask.generateMipmaps = false; this.mask.minFilter = THREE.LinearFilter
    this.sampleCanvas.width = 16; this.sampleCanvas.height = 8
    this.sampleContext = this.sampleCanvas.getContext('2d', { willReadFrequently: true })!
    const shared = {
      uVideo: { value: null as THREE.Texture | null }, uMask: { value: this.mask },
      uBounds: { value: new THREE.Vector4() }, uFace: { value: 0 },
    }
    const backgroundMaterial = new THREE.ShaderMaterial({
      vertexShader: screenVertex, fragmentShader: backgroundFragment,
      uniforms: {
        ...shared, uVideoScale: { value: new THREE.Vector2(1, 1) },
        uCamera: { value: 0 }, uCheekLeft: { value: new THREE.Color('#c9a18a') },
        uCheekRight: { value: new THREE.Color('#c9a18a') },
      }, depthTest: false, depthWrite: false,
    })
    const faceMaterial = new THREE.ShaderMaterial({
      vertexShader: faceVertex, fragmentShader: faceFragment,
      uniforms: {
        ...shared,
        uDrawnSize: { value: this.drawn }, uScreen: { value: this.size },
        uGrabs: { value: this.grabs }, uRadius: { value: 100 },
      }, transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    })
    this.background = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backgroundMaterial)
    // 18,705 vertices keep even long silhouettes continuously curved.
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 128, 144), faceMaterial)
    this.face.frustumCulled = false; this.face.renderOrder = 1
    this.face.visible = false
    this.scene.add(this.background, this.face)
  }

  resize(width: number, height: number) {
    this.size.set(Math.max(1, width), Math.max(1, height))
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, width < 700 ? 1.35 : 1.6))
    this.renderer.setSize(width, height, false)
    this.updateMapping()
    this.motion.reset()
    this.needsPaint = true
  }

  get videoFrame() {
    const texture = this.videoTexture
    if (!texture) return -1
    const video = texture.image as HTMLVideoElement
    return typeof video.requestVideoFrameCallback === 'function' ? texture.version : video.currentTime
  }

  setVideo(video: HTMLVideoElement | null) {
    this.videoTexture?.dispose()
    this.videoTexture = video ? new THREE.VideoTexture(video) : null
    if (this.videoTexture) this.videoTexture.colorSpace = THREE.SRGBColorSpace
    this.background.material.uniforms.uVideo.value = this.videoTexture
    this.background.material.uniforms.uCamera.value = video ? 1 : 0
    this.reset()
    this.updateMapping()
  }

  private updateMapping() {
    const video = this.videoTexture?.image as HTMLVideoElement | undefined
    if (!video?.videoWidth) return
    const scale = Math.max(this.size.x / video.videoWidth, this.size.y / video.videoHeight)
    this.drawn.set(video.videoWidth * scale, video.videoHeight * scale)
    this.background.material.uniforms.uVideoScale.value.set(this.size.x / this.drawn.x, this.size.y / this.drawn.y)
  }

  cameraToScreen(point: Point): Point {
    return { x: (point.x - .5) * this.drawn.x + this.size.x / 2, y: (point.y - .5) * this.drawn.y + this.size.y / 2 }
  }

  private screenToCamera(point: Point): Point {
    return { x: (point.x - this.size.x / 2) / this.drawn.x + .5, y: (point.y - this.size.y / 2) / this.drawn.y + .5 }
  }

  private anchorToScreen = (anchor: Point): Point => this.cameraToScreen({
    x: this.bounds.x + anchor.x * this.bounds.width, y: this.bounds.y + anchor.y * this.bounds.height,
  })

  get radius() { return Math.max(32, this.bounds.width * this.drawn.x * this.softness) }

  private fieldAnchors() {
    const centers: Point[] = []
    this.motion.handles.forEach((handle, index) => {
      let center = this.anchorToScreen(handle.anchor)
      for (let i = 0; i < index; i++) {
        if (this.motion.handles[i].active) center = flowPoint(center, centers[i], this.motion.handles[i].offset, this.radius)
      }
      centers.push(center)
    })
    return centers
  }

  updateFace(landmarks: NormalizedLandmark[], video: HTMLVideoElement, now: number, handsClear: boolean) {
    const polygon = FACE_OVAL.map(id => ({ x: 1 - landmarks[id].x, y: 1 - landmarks[id].y }))
    const minX = Math.min(...polygon.map(p => p.x)), maxX = Math.max(...polygon.map(p => p.x))
    const minY = Math.min(...polygon.map(p => p.y)), maxY = Math.max(...polygon.map(p => p.y))
    if (maxX - minX < .035 || maxY - minY < .035) return
    const paddingX = (maxX - minX) * .075, paddingY = (maxY - minY) * .075
    const left = clamp(minX - paddingX, 0, .98), bottom = clamp(minY - paddingY, 0, .98)
    const bounds = { x: left, y: bottom, width: clamp(maxX + paddingX, left + .01, 1) - left, height: clamp(maxY + paddingY, bottom + .01, 1) - bottom }
    if (now - this.lastFace > 850 || Math.hypot(bounds.x - this.bounds.x, bounds.y - this.bounds.y) > .3) {
      this.motion.reset()
    }
    this.bounds = bounds; this.polygon = polygon
    this.faceReady = true; this.lastFace = now; this.faceOpacity = 1
    this.background.material.uniforms.uBounds.value.set(bounds.x, bounds.y, bounds.width, bounds.height)
    this.maskDirty = true
    if (now - this.lastColor > 120 && (handsClear || this.lastColor === -Infinity)) {
      this.sampleCheeks(landmarks, video, this.lastColor === -Infinity)
      this.lastColor = now
    }
  }

  private drawMask() {
    const ctx = this.maskContext, size = this.maskCanvas.width
    const points = this.polygon.map(p => ({ x: (p.x - this.bounds.x) / this.bounds.width * size, y: (1 - (p.y - this.bounds.y) / this.bounds.height) * size }))
    ctx.fillStyle = 'black'; ctx.fillRect(0, 0, size, size)
    ctx.save()
    // Draw only the softened shadow, with the solid path outside the canvas.
    ctx.shadowColor = 'white'; ctx.shadowBlur = size * .055; ctx.shadowOffsetX = size * 2
    ctx.translate(-size * 2, 0)
    ctx.fillStyle = 'white'; ctx.beginPath()
    const last = points.at(-1)!, first = points[0]
    ctx.moveTo((last.x + first.x) / 2, (last.y + first.y) / 2)
    points.forEach((p, i) => {
      const next = points[(i + 1) % points.length]
      ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2)
    })
    ctx.closePath(); ctx.fill(); ctx.restore(); this.mask.needsUpdate = true
  }

  private sampleCheeks(landmarks: NormalizedLandmark[], video: HTMLVideoElement, immediate: boolean) {
    const cheeks = [landmarks[50], landmarks[280]].sort((a, b) => b.x - a.x)
    const radius = Math.max(3, this.bounds.width * video.videoWidth * .025)
    cheeks.forEach((p, i) => {
      this.sampleContext.drawImage(video, clamp(p.x * video.videoWidth - radius, 0, video.videoWidth - radius * 2),
        clamp(p.y * video.videoHeight - radius, 0, video.videoHeight - radius * 2), radius * 2, radius * 2, i * 8, 0, 8, 8)
    })
    const data = this.sampleContext.getImageData(0, 0, 16, 8).data
    for (let cheek = 0; cheek < 2; cheek++) {
      const channels: number[][] = [[], [], []]
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const index = (y * 16 + cheek * 8 + x) * 4
        for (let channel = 0; channel < 3; channel++) channels[channel].push(data[index + channel])
      }
      const rgb = channels.map(channel => channel.sort((a, b) => a - b)[32] / 255)
      const color = new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace)
      const current = this.background.material.uniforms[cheek ? 'uCheekRight' : 'uCheekLeft'].value as THREE.Color
      current.lerp(color, immediate ? 1 : .22)
    }
  }

  hitTest(screenPoint: Point): Point | null {
    if (!this.faceReady || this.faceOpacity < .95) return null
    let point = { ...screenPoint }
    const centers = this.fieldAnchors()
    for (let index = this.motion.handles.length - 1; index >= 0; index--) {
      const handle = this.motion.handles[index]
      if (handle.active) point = flowPoint(point, centers[index], handle.offset, this.radius, true)
    }
    const camera = this.screenToCamera(point)
    if (!insidePolygon(camera, this.polygon)) return null
    return { x: (camera.x - this.bounds.x) / this.bounds.width, y: (camera.y - this.bounds.y) / this.bounds.height }
  }

  grab(owner: number, point: Point) {
    const anchor = this.hitTest(point)
    return anchor ? this.motion.begin(owner, anchor, point) : false
  }

  render(now: number, delta: number) {
    if (now - this.lastFace > 420) {
      this.faceReady = false; this.motion.release()
      this.faceOpacity *= Math.exp(-delta * 9)
      if (this.faceOpacity < .002) this.faceOpacity = 0
    }
    if (this.motion.active) {
      // Solve each held point against the other field, so a second grab does not
      // drag the first one away from its fingers or jump during a re-grab.
      const previousCenters = this.fieldAnchors()
      this.motion.tick(delta, this.anchorToScreen, Math.min(Math.max(this.size.x, this.size.y) * 1.1, this.radius * 6), handle => {
        const index = this.motion.handles.indexOf(handle)
        let target = { ...handle.target }
        for (let i = this.motion.handles.length - 1; i > index; i--) {
          const other = this.motion.handles[i]
          if (other.active) target = flowPoint(target, previousCenters[i], other.offset, this.radius, true)
        }
        return { x: target.x - previousCenters[index].x, y: target.y - previousCenters[index].y }
      })
    }
    // Bypass both masks at rest. A small ramp prevents a seam from flashing
    // when the grip starts or the spring crosses its rest position.
    const effect = Math.fround(this.faceOpacity * THREE.MathUtils.smoothstep(this.motion.stretch, 0, 12))
    const showingFace = effect > .001 && !!this.videoTexture
    const videoFrame = this.videoFrame
    const uniforms = this.face.material.uniforms
    let changed = this.needsPaint || this.paintedVideoFrame !== videoFrame || this.face.visible !== showingFace

    if (showingFace) {
      const radius = Math.fround(this.radius)
      changed ||= this.maskDirty || uniforms.uFace.value !== effect || uniforms.uRadius.value !== radius
      uniforms.uRadius.value = radius
      const centers = this.fieldAnchors()
      this.motion.handles.forEach((handle, index) => {
        const anchor = centers[index]
        // Compare at shader precision to skip identical draws after a grip settles.
        const x = Math.fround(anchor.x), y = Math.fround(anchor.y)
        const dx = handle.active ? Math.fround(handle.offset.x) : 0
        const dy = handle.active ? Math.fround(handle.offset.y) : 0
        const grab = this.grabs[index]
        if (grab.x !== x || grab.y !== y || grab.z !== dx || grab.w !== dy) {
          grab.set(x, y, dx, dy)
          changed = true
        }
      })
    }
    if (!changed) return

    if (showingFace && this.maskDirty) { this.drawMask(); this.maskDirty = false }
    uniforms.uFace.value = effect
    this.face.visible = showingFace
    this.renderer.render(this.scene, this.camera)
    this.paintedVideoFrame = videoFrame
    this.needsPaint = false
  }

  reset() {
    this.motion.reset(); this.faceReady = false; this.faceOpacity = 0
    this.lastFace = this.lastColor = -Infinity
    this.polygon = []
    this.maskDirty = false; this.needsPaint = true
    this.background.material.uniforms.uFace.value = 0
    this.face.visible = false
  }

  dispose() {
    this.videoTexture?.dispose(); this.mask.dispose()
    this.background.geometry.dispose(); this.background.material.dispose()
    this.face.geometry.dispose(); this.face.material.dispose(); this.renderer.dispose()
  }
}
