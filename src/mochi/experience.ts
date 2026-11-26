import {
  Scene, OrthographicCamera, WebGLRenderer, HemisphereLight, DirectionalLight,
  Mesh, PlaneGeometry, MeshBasicMaterial, CanvasTexture, SRGBColorSpace, ACESFilmicToneMapping,
} from 'three'
import { gsap } from 'gsap'
import { MochiFood } from './food.ts'
import { MochiGame, Spring, clamp, edgeFor, type Point, type Step } from './model.ts'

export type ExperienceState = { step: Step; progress: number; automatic: boolean; ready: boolean; finishClicks: number; folds: number[] }
type Gesture = { id: number; previous: Point; start: Point; edge: number | null; base: number }

export class MochiExperience {
  readonly game = new MochiGame()
  private food = new MochiFood()
  private scene = new Scene()
  private camera = new OrthographicCamera(-3, 3, 3, -3, .1, 30)
  private renderer: WebGLRenderer
  private canvas: HTMLCanvasElement
  private notify: (state: ExperienceState) => void
  private abort = new AbortController()
  private frame = 0
  private lastTime = 0
  private lastPublish = 0
  private transition: gsap.core.Timeline | null = null
  private automatic = false
  private autoAge = 0
  private autoStep: Step = 'idle'
  private autoPrevious: Point | null = null
  private autoRoute: Point[] = []
  private active: Gesture | null = null
  private disposed = false
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  private gazeX = new Spring()
  private gazeY = new Spring()
  private squash = new Spring()
  private poke = new Spring()
  private bounce = new Spring()
  private wrap = [new Spring(), new Spring(), new Spring(), new Spring()]
  private dragX = new Spring()
  private dragY = new Spring()
  private pokeAt: Point = { x: 0, y: 0 }
  private visual = { surprise: 0, coatFill: 0, sheet: 0, seal: 0, cut: 0 }
  private shadow: Mesh<PlaneGeometry, MeshBasicMaterial>
  private observer: ResizeObserver

  constructor(canvas: HTMLCanvasElement, notify: (state: ExperienceState) => void) {
    this.canvas = canvas; this.notify = notify
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
    this.renderer.setClearColor(0, 0); this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.toneMapping = ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05
    this.camera.position.set(0, 0, 7); this.camera.lookAt(0, 0, 0)
    this.scene.add(this.food.root, new HemisphereLight('#fffcee', '#c3c4b3', 2.4))
    const key = new DirectionalLight('#fff5df', 3.0); key.position.set(-3, 4, 5); this.scene.add(key)
    const fill = new DirectionalLight('#e7f0ff', .9); fill.position.set(4, 1, 3); this.scene.add(fill)
    const rim = new DirectionalLight('#fffbe8', 1.6); rim.position.set(1, 3, -2); this.scene.add(rim)
    const shadow = document.createElement('canvas'); shadow.width = 128; shadow.height = 64
    const ctx = shadow.getContext('2d')!, gradient = ctx.createRadialGradient(64, 32, 0, 64, 32, 61)
    gradient.addColorStop(0, 'rgba(65,67,34,.25)'); gradient.addColorStop(1, 'rgba(65,67,34,0)')
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 64)
    this.shadow = new Mesh(new PlaneGeometry(3.1, .38), new MeshBasicMaterial({ map: new CanvasTexture(shadow), transparent: true, depthWrite: false }))
    this.shadow.position.set(0, -1.47, -.7); this.scene.add(this.shadow)
    for (let y = -.85; y <= .86; y += .19) {
      const x = Math.sqrt(Math.max(0, .96 * .96 - y * y)), reverse = this.autoRoute.length % 4 === 2
      this.autoRoute.push({ x: reverse ? x : -x, y }, { x: reverse ? -x : x, y })
    }
    this.bind()
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(canvas)
    this.resize()
  }

  async initialize() {
    await this.food.load()
    if (this.disposed) { this.food.dispose(); return }
    this.renderer.compile(this.scene, this.camera)
    this.publish(); this.frame = requestAnimationFrame(this.render)
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect(), aspect = rect.width / Math.max(1, rect.height)
    const span = Math.max(5.6, 4.35 / aspect)
    this.camera.left = -span * aspect / 2; this.camera.right = span * aspect / 2
    this.camera.top = span / 2; this.camera.bottom = -span / 2; this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, rect.width < 700 ? 1.35 : 1.75))
    this.renderer.setSize(rect.width, rect.height, false)
    this.release()
  }

  private point(event: PointerEvent): Point {
    const rect = this.canvas.getBoundingClientRect()
    return { x: (event.clientX - rect.left) / rect.width * (this.camera.right - this.camera.left) + this.camera.left, y: this.camera.top - (event.clientY - rect.top) / rect.height * (this.camera.top - this.camera.bottom) - this.food.root.position.y }
  }

  private bind() {
    const options = { signal: this.abort.signal }
    this.canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || this.active || this.automatic || !this.food.loaded) return
      const p = this.point(event), radius = Math.hypot(p.x, p.y)
      if (radius > (this.game.step === 'wrap' ? 2.2 : this.game.step === 'cut' ? 2 : 1.25)) return
      event.preventDefault(); this.canvas.setPointerCapture(event.pointerId)
      const edge = this.game.step === 'wrap' && radius > .8 ? edgeFor(p) : null
      this.active = { id: event.pointerId, previous: p, start: p, edge, base: edge === null ? 0 : this.game.folds[edge] }
      this.pokeAt = p; this.poke.target = .6; this.squash.target = .28
      this.dragX.reset(p.x); this.dragY.reset(p.y)
      if (this.game.step === 'idle') this.start()
      else if (this.game.step === 'coat' && !this.transition) this.coat(p, p)
      else if (this.game.tapFinished()) {
        this.bounce.velocity = 4.2
        if (this.game.step === 'cut' && this.visual.cut < .01) this.transition = gsap.timeline({ onComplete: () => { this.transition = null } }).to(this.visual, { cut: 1, duration: 1.7, ease: 'power2.inOut' })
        this.publish()
      }
    }, options)
    this.canvas.addEventListener('pointermove', event => {
      if (this.active && this.active.id !== event.pointerId) return
      const p = this.point(event)
      this.gazeX.target = clamp(p.x / 2.3, -1, 1); this.gazeY.target = clamp(-p.y / 2.3, -1, 1)
      if (!this.active) { this.squash.target = Math.hypot(p.x, p.y) < 1.2 ? .08 : 0; this.poke.target = this.squash.target; this.pokeAt = p; return }
      const samples = event.getCoalescedEvents?.() ?? []
      for (const sample of (samples.length ? samples.slice(-12) : [event])) this.move(this.point(sample))
    }, options)
    this.canvas.addEventListener('pointerup', event => { if (this.active?.id === event.pointerId) { this.move(this.point(event)); this.release() } }, options)
    for (const name of ['pointercancel', 'lostpointercapture'] as const) this.canvas.addEventListener(name, event => { if (this.active?.id === event.pointerId) this.release() }, options)
    this.canvas.addEventListener('pointerleave', () => { if (!this.active) { this.squash.target = 0; this.poke.target = 0; this.gazeX.target = this.gazeY.target = 0 } }, options)
    this.canvas.addEventListener('contextmenu', event => event.preventDefault(), options)
    this.canvas.addEventListener('keydown', event => {
      if (event.code === 'Space' || event.key === 'Enter') {
        event.preventDefault(); if (event.repeat) return
        if (this.game.step === 'idle') this.start()
        else if (this.game.tapFinished()) {
          this.bounce.velocity = 4.2
          if (this.game.step === 'cut') gsap.to(this.visual, { cut: 1, duration: 1.7, ease: 'power2.inOut' })
          this.publish()
        }
      } else if (event.key === 'Escape') this.release()
    }, options)
    window.addEventListener('blur', this.release, options)
    document.addEventListener('visibilitychange', () => {
      this.release(); cancelAnimationFrame(this.frame)
      if (document.hidden) this.transition?.pause()
      else { this.lastTime = 0; this.transition?.resume(); if (this.food.loaded) this.frame = requestAnimationFrame(this.render) }
    }, options)
  }

  private move(p: Point) {
    if (!this.active) return
    if (this.game.step === 'coat' && !this.transition) this.coat(this.active.previous, p)
    if (this.game.step === 'wrap' && this.active.edge !== null) {
      const angle = this.active.edge * Math.PI / 2
      const inward = (this.active.start.x - p.x) * Math.cos(angle) + (this.active.start.y - p.y) * Math.sin(angle)
      this.game.pull(this.active.edge, this.active.base + Math.max(0, inward) / 1.28)
      this.dragX.target = p.x; this.dragY.target = p.y
      this.checkWrap()
    }
    this.pokeAt = p; this.active.previous = p
  }

  private release = () => {
    const id = this.active?.id; this.active = null; this.poke.target = 0; this.squash.target = 0
    if (id !== undefined && this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id)
  }

  start() {
    if (!this.food.loaded || !this.game.start()) return
    this.bounce.velocity = 3.5; this.publish()
    this.transition = gsap.timeline({ onComplete: () => { this.transition = null } })
      .to(this.visual, { surprise: 1, duration: .19, ease: 'back.out(1.6)' })
      .to(this.visual, { surprise: .55, duration: .45 })
      .to(this.visual, { surprise: 0, duration: .4, ease: 'power2.inOut' })
      .call(() => { this.game.prepared(); this.food.paint({ x: 0, y: .98 }, { x: 0, y: .90 }, performance.now()); this.publish() })
  }

  private coat(from: Point, to: Point) {
    const a = { x: from.x / 1.17, y: from.y / 1.17 }, b = { x: to.x / 1.17, y: to.y / 1.17 }
    this.game.coat(a, b); this.food.paint(a, b, performance.now())
    if (this.game.coatProgress >= 1 && !this.transition) {
      this.transition = gsap.timeline({ onComplete: () => { this.transition = null } })
        .to(this.visual, { coatFill: 1, duration: .8, ease: 'power2.inOut' })
        .call(() => { this.game.coated(); this.release(); this.publish() })
        .to(this.visual, { sheet: 1, duration: .8, ease: 'power2.out' })
    }
  }

  private checkWrap() {
    if (this.transition || !this.game.seal()) return
    this.release(); this.publish()
    this.transition = gsap.timeline({ onComplete: () => { this.transition = null; this.game.finished(); this.automatic = false; this.bounce.velocity = 2.1; this.publish() } })
      .to(this.visual, { seal: 1, duration: 1.3, ease: 'power2.inOut' }, .25)
  }

  automaticFinish() {
    if (!this.food.loaded || this.automatic || ['finish', 'cut'].includes(this.game.step)) return
    this.automatic = true; this.autoAge = 0; this.autoPrevious = null; this.autoStep = this.game.step
    if (this.game.step === 'idle') this.start()
    this.publish()
  }

  reset() {
    this.transition?.kill(); this.transition = null; gsap.killTweensOf(this.visual)
    this.automatic = false; this.autoAge = 0; this.autoPrevious = null; this.release()
    this.game.reset(); this.food.clear()
    for (const spring of [this.gazeX, this.gazeY, this.poke, this.squash, this.bounce, ...this.wrap]) spring.reset()
    Object.assign(this.visual, { surprise: 0, coatFill: 0, sheet: 0, seal: 0, cut: 0 })
    this.publish()
  }

  private auto(dt: number) {
    if (this.autoStep !== this.game.step) { this.autoStep = this.game.step; this.autoAge = 0; this.autoPrevious = null }
    if (this.transition) return
    this.autoAge += dt
    if (this.game.step === 'coat') {
      const position = this.autoAge / .28, i = Math.floor(position) % (this.autoRoute.length - 1), t = position % 1
      const a = this.autoRoute[i], b = this.autoRoute[i + 1]
      const p = { x: (a.x + (b.x - a.x) * t) * 1.17, y: (a.y + (b.y - a.y) * t) * 1.17 }
      this.coat(this.autoPrevious ?? p, p); this.autoPrevious = p
    } else if (this.game.step === 'wrap') {
      const edge = Math.min(3, Math.floor(this.autoAge / .85)), progress = clamp((this.autoAge - edge * .85) / .7)
      this.game.pull(edge, progress); this.checkWrap()
    }
  }

  private publish() {
    this.notify({ step: this.game.step, progress: this.game.step === 'coat' ? this.game.coatProgress : this.game.step === 'wrap' ? this.game.wrapProgress : 0, automatic: this.automatic, ready: this.food.loaded, finishClicks: this.game.finishClicks, folds: this.game.folds.slice() })
  }

  private render = (now: number) => {
    if (this.disposed) return
    const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, .04) : 1 / 60; this.lastTime = now
    if (this.automatic) this.auto(dt)
    if (this.game.step === 'wrap' && !this.transition && this.game.wrapped) this.checkWrap()
    const folds = this.wrap.map((spring, i) => { spring.target = this.game.folds[i]; return clamp(spring.tick(dt)) })
    const bounce = this.bounce.tick(dt, 120, 10)
    this.food.apply({ ...this.visual, time: now, gazeX: this.gazeX.tick(dt), gazeY: this.gazeY.tick(dt),
      poke: Math.max(0, this.poke.tick(dt)), pokeAt: this.pokeAt, squash: this.squash.tick(dt),
      bounce, folds, drag: this.active?.edge !== null && this.active ? { x: this.dragX.tick(dt), y: this.dragY.tick(dt) } : null,
      idle: this.reducedMotion.matches || ['finish', 'cut', 'finishing'].includes(this.game.step) ? 0 : Math.sin(now / 1100) * .045 })
    this.shadow.material.opacity = clamp(1 - bounce * .9, .35, 1)
    this.renderer.render(this.scene, this.camera)
    if (now - this.lastPublish > 100) { this.publish(); this.lastPublish = now }
    this.frame = requestAnimationFrame(this.render)
  }

  dispose() {
    this.disposed = true; cancelAnimationFrame(this.frame); this.release(); this.abort.abort(); this.observer.disconnect()
    this.transition?.kill(); gsap.killTweensOf(this.visual); this.food.dispose()
    this.shadow.geometry.dispose(); this.shadow.material.map?.dispose(); this.shadow.material.dispose(); this.renderer.dispose()
  }
}
