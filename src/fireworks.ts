import { drawPlanet } from './space.ts'
import { TAU, HUES, magneticForce, random, type MagneticPointer } from './art.ts'

export type Point = { x: number; y: number }
type Shape = 'bloom' | 'ring' | 'heart' | 'star' | 'spiral' | 'willow'
const shapes: Shape[] = ['bloom', 'ring', 'heart', 'star', 'spiral', 'willow']
type Launch = Point & { power: number; hue: number; at: number; shape: Shape }
type Particle = Point & {
  vx: number; vy: number; originX: number; originY: number; hue: number;
  life: number; age: number; size: number; depth: number; phase: number; spin: number;
}
type Wave = Point & { power: number; hue: number; age: number; phase: number }
export type FlightPlan = { from: Point; to: Point; duration: number }
type Flight = FlightPlan & { power: number; hue: number; start: number; shape: Shape }

export function chargeAt(milliseconds: number) { return .65 + Math.min(1, Math.max(0, milliseconds) / 2800) * 2.35 }

export function dragDirection(start: Point, end: Point, travel: number): Point | null {
  const dx = end.x - start.x, dy = end.y - start.y, distance = Math.hypot(dx, dy)
  if (distance < 24 || distance / Math.max(travel, distance) < .86) return null
  return { x: dx / distance, y: dy / distance }
}

export function planFlight(origin: Point, direction: Point, dragDistance: number, power: number, width: number, height: number): FlightPlan {
  const margin = Math.min(22 + power * 9, width / 4, height / 4)
  const from = { x: Math.max(margin, Math.min(width - margin, origin.x)), y: Math.max(margin, Math.min(height - margin, origin.y)) }
  const desired = 140 + Math.min(dragDistance, 450) * .85 + power * 35
  const limitX = direction.x > 0 ? (width - margin - from.x) / direction.x : direction.x < 0 ? (margin - from.x) / direction.x : Infinity
  const limitY = direction.y > 0 ? (height - margin - from.y) / direction.y : direction.y < 0 ? (margin - from.y) / direction.y : Infinity
  const distance = Math.max(0, Math.min(desired, limitX, limitY))
  return { from, to: { x: from.x + direction.x * distance, y: from.y + direction.y * distance }, duration: Math.max(450, Math.min(950, distance / .62)) }
}

export function samplePath(points: Point[], spacing = 36, maxPoints = 64): Point[] {
  if (points.length < 2) return points.slice()
  const lengths = [0]
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y))
  const total = lengths.at(-1)!
  if (!total) return [points[0]]
  const count = Math.max(2, Math.min(maxPoints, Math.ceil(total / spacing) + 1)), result: Point[] = []
  let segment = 1
  for (let i = 0; i < count; i++) {
    const distance = total * i / (count - 1)
    while (segment < lengths.length - 1 && lengths[segment] < distance) segment++
    const length = lengths[segment] - lengths[segment - 1]
    const t = length > 0 ? (distance - lengths[segment - 1]) / length : 0
    result.push({ x: points[segment - 1].x + (points[segment].x - points[segment - 1].x) * t, y: points[segment - 1].y + (points[segment].y - points[segment - 1].y) * t })
  }
  return result
}

export class Fireworks {
  reducedMotion: boolean
  private launches: Launch[] = []
  private particles: Particle[] = []
  private waves: Wave[] = []
  private flights: Flight[] = []
  private budget = 4800
  private pointer: MagneticPointer = { x: 0, y: 0, active: 0, vx: 0, vy: 0 }

  constructor(reducedMotion = false) { this.reducedMotion = reducedMotion }
  setPointer(pointer: MagneticPointer) { this.pointer = pointer }
  get particleCount() { return this.particles.length }

  elapse(seconds: number) {
    this.particles = this.particles.filter(p => { p.age += seconds; return p.age < p.life })
    this.waves = this.waves.filter(wave => { wave.age += seconds; return wave.age < 3.6 })
  }

  shoot(origin: Point, direction: Point, dragDistance: number, power: number, hue: number, now: number, width: number, height: number) {
    this.flights.push({ ...planFlight(origin, direction, dragDistance, power, width, height), power, hue, start: now, shape: shapes[Math.floor(Math.random() * shapes.length)] })
    if (this.flights.length > 12) this.flights.shift()
  }

  launch(point: Point, power: number, hue: number, now: number, delay = 0) {
    this.launches.push({ ...point, power: Math.min(3.2, Math.max(.4, power)), hue, at: now + delay + 110, shape: shapes[Math.floor(Math.random() * shapes.length)] })
    if (this.launches.length > 100) this.launches.splice(0, this.launches.length - 100)
  }

  trail(points: Point[], power: number, now: number) {
    const route = samplePath(points, 48, this.reducedMotion ? 16 : 42)
    const offset = Math.floor(Math.random() * 4)
    route.forEach((point, i) => this.launch(point, power * (i === route.length - 1 ? 1 : .42), HUES[(offset + i) % 4], now, i * 68))
  }

  // Live gestures leave advected filaments before any release-triggered explosion.
  trace(from: Point, to: Point, hue: number) {
    if (this.reducedMotion) return
    const distance = Math.hypot(to.x - from.x, to.y - from.y)
    if (distance < 2) return
    const count = Math.min(24, Math.ceil(distance / 7))
    const nx = -(to.y - from.y) / distance, ny = (to.x - from.x) / distance
    for (let i = 0; i < count; i++) {
      const t = i / count, x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t
      const speed = random(-25, 25)
      this.particles.push({ x, y, originX: x, originY: y, vx: nx * speed, vy: ny * speed, hue, age: 0, life: random(2.8, 4.8), size: random(.45, 1), depth: random(.45, 1), phase: random(0, TAU), spin: 1 })
    }
    if (this.particles.length > this.budget) this.particles.splice(0, this.particles.length - this.budget)
  }

  private explode(launch: Launch) {
    const { x, y, power, hue, shape } = launch
    const count = Math.min(this.budget, Math.round((420 + power * 230) * (this.reducedMotion ? .22 : 1)))
    if (this.particles.length + count > this.budget) this.particles.splice(0, this.particles.length + count - this.budget)
    const speed = 45 + power * 58
    const phase = random(0, TAU)
    for (let i = 0; i < count; i++) {
      const a = i / count * TAU, layer = i % 7
      let vx = 0, vy = 0
      if (shape === 'heart') {
        vx = Math.pow(Math.sin(a), 3)
        vy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17
      } else if (shape === 'star') {
        const radius = .66 + .3 * Math.cos(a * 5)
        vx = Math.cos(a) * radius; vy = Math.sin(a) * radius
      } else {
        const angle = shape === 'spiral' ? a * 3 + layer * .11 : a
        const radius = shape === 'ring' ? .85 + layer * .025 : shape === 'spiral' ? .2 + (i % 75) / 75 * .8 : .25 + layer / 7 * .75
        vx = Math.cos(angle) * radius
        vy = Math.sin(angle) * radius * (shape === 'ring' ? .58 : 1)
      }
      const modulation = 1 + .09 * Math.sin(a * 11 + phase) + random(-.025, .025)
      const px = x + Math.cos(a) * 3, py = y + Math.sin(a) * 3
      this.particles.push({
        x: px, y: py, originX: x, originY: y,
        vx: vx * speed * modulation, vy: vy * speed * modulation,
        hue: layer % 3 === 0 ? HUES[(Math.floor(i / 7) + layer) % 4] : hue,
        life: random(3.5, 6.2) + power * .45, age: 0, size: random(.4, 1.15), depth: random(.35, 1),
        phase: a + phase, spin: (shape === 'willow' ? -.5 : 1) * (layer % 2 ? 1 : -1),
      })
    }
    this.waves.push({ x, y, power, hue, age: 0, phase })
    if (this.waves.length > 24) this.waves.shift()
  }

  private drawFlights(ctx: CanvasRenderingContext2D, now: number) {
    const active: Flight[] = []
    for (const flight of this.flights) {
      const elapsed = now - flight.start
      if (elapsed > flight.duration + 1500) continue
      const progress = Math.min(1, Math.max(0, elapsed / flight.duration))
      if (progress >= 1) { this.explode({ ...flight.to, power: flight.power, hue: flight.hue, shape: flight.shape, at: now }); continue }
      active.push(flight)
      const angle = Math.atan2(flight.to.y - flight.from.y, flight.to.x - flight.from.x)
      const eased = progress * (.65 + .35 * progress)
      const x = flight.from.x + (flight.to.x - flight.from.x) * eased, y = flight.from.y + (flight.to.y - flight.from.y) * eased
      const tailLength = Math.min(Math.hypot(x - flight.from.x, y - flight.from.y), this.reducedMotion ? 35 : 160)
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle)
      for (let line = -2; line <= 2; line++) {
        const gradient = ctx.createLinearGradient(-tailLength, 0, 0, 0)
        gradient.addColorStop(0, `hsla(${flight.hue + line * 8}, 80%, 65%, 0)`)
        gradient.addColorStop(1, `hsla(${flight.hue + line * 8}, 80%, 75%, .55)`)
        ctx.strokeStyle = gradient; ctx.lineWidth = .7
        ctx.beginPath(); ctx.moveTo(-tailLength, line * 2)
        ctx.quadraticCurveTo(-tailLength * .45, line * 6, 0, 0); ctx.stroke()
      }
      ctx.restore()
      drawPlanet(ctx, x, y, (13 + flight.power * 11) * (1 - progress * .2), flight.hue, angle + progress, 1, true)
    }
    this.flights = active
  }

  draw(ctx: CanvasRenderingContext2D, now: number, delta: number, budget = 4800) {
    this.budget = Math.max(200, Math.round(budget))
    this.drawFlights(ctx, now)
    const pending: Launch[] = []
    for (const launch of this.launches) {
      if (now - launch.at > 1500) continue
      if (now >= launch.at) { this.explode(launch); continue }
      pending.push(launch)
      const until = launch.at - now
      if (until < 150) drawPlanet(ctx, launch.x, launch.y, (10 + launch.power * 10) * Math.min(1, (150 - until) / 40), launch.hue, -.3, .8)
    }
    this.launches = pending
    if (this.particles.length > this.budget) this.particles.splice(0, this.particles.length - this.budget)

    ctx.save(); ctx.globalCompositeOperation = 'screen'
    const waves: Wave[] = []
    for (const wave of this.waves) {
      wave.age += delta
      if (wave.age > 3.6) continue
      waves.push(wave)
      const progress = wave.age / 3.6, radius = (30 + wave.power * 95) * Math.pow(progress, .55)
      ctx.lineWidth = .65
      for (let ring = 0; ring < (this.reducedMotion ? 1 : 3); ring++) {
        ctx.strokeStyle = `hsla(${wave.hue + ring * 8}, 75%, 65%, ${Math.pow(1 - progress, 2) * .25})`
        ctx.beginPath()
        for (let j = 0; j <= 96; j++) {
          const a = j / 96 * TAU
          const r = radius * (1 - ring * .08) * (1 + Math.sin(a * 7 + wave.phase + progress * 4) * .035 + Math.cos(a * 11 - progress * 2) * .018)
          const x = wave.x + Math.cos(a) * r, y = wave.y + Math.sin(a) * r
          if (!j) ctx.moveTo(x, y); else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    }
    this.waves = waves

    let alive = 0
    for (const p of this.particles) {
      p.age += delta
      if (p.age >= p.life) continue
      this.particles[alive++] = p
      const oldX = p.x, oldY = p.y, progress = p.age / p.life
      const dx = p.x - p.originX, dy = p.y - p.originY, distance = Math.max(20, Math.hypot(dx, dy))
      const curl = p.spin * (1 - progress) * 24
      const field = this.reducedMotion ? { x: 0, y: 0 } : magneticForce(p.x, p.y, this.pointer, 210)
      p.vx += (-dy / distance * curl + Math.sin(p.phase + p.age * .9 + dy * .008) * 9 + field.x * 1.6) * delta
      p.vy += (dx / distance * curl + Math.cos(p.phase - p.age * .7 + dx * .008) * 9 + field.y * 1.6) * delta
      const damping = Math.exp(-delta * .28)
      p.vx *= damping; p.vy *= damping
      p.x += p.vx * delta; p.y += p.vy * delta
      const alpha = Math.pow(1 - progress, 1.4) * (.3 + p.depth * .5)
      ctx.strokeStyle = `hsla(${p.hue + Math.sin(p.age * .5 + p.phase) * 9}, 78%, ${53 + p.depth * 17}%, ${alpha})`
      ctx.lineWidth = p.size * (.5 + p.depth * .6)
      ctx.beginPath(); ctx.moveTo(oldX, oldY); ctx.lineTo(p.x, p.y); ctx.stroke()
      if (p.depth > .9 && Math.sin(p.phase + p.age * 3) > .6) {
        ctx.fillStyle = `hsla(${p.hue}, 70%, 83%, ${alpha * .5})`
        ctx.fillRect(p.x, p.y, 1, 1)
      }
    }
    this.particles.length = alive
    ctx.restore()
  }

  drawGesture(ctx: CanvasRenderingContext2D, points: Point[], position: Point, power: number, hue: number, now: number, aim?: FlightPlan) {
    ctx.save(); ctx.lineWidth = .75
    if (points.length > 1) {
      for (let line = -1; line <= 1; line++) {
        ctx.strokeStyle = `hsla(${hue + line * 12}, 75%, 70%, ${line === 0 ? .5 : .2})`
        ctx.beginPath()
        points.forEach((p, i) => {
          const offset = line * Math.sin(i * .2 + now / 1200) * 4
          if (!i) ctx.moveTo(p.x, p.y + offset); else ctx.lineTo(p.x, p.y + offset)
        })
        ctx.lineTo(position.x, position.y); ctx.stroke()
      }
    }
    if (aim) {
      const angle = Math.atan2(aim.to.y - aim.from.y, aim.to.x - aim.from.x)
      ctx.strokeStyle = 'rgba(207, 235, 128, .65)'; ctx.setLineDash([3, 8])
      ctx.beginPath(); ctx.moveTo(aim.from.x, aim.from.y); ctx.lineTo(aim.to.x, aim.to.y); ctx.stroke(); ctx.setLineDash([])
      ctx.save(); ctx.translate(aim.to.x, aim.to.y); ctx.rotate(angle)
      ctx.beginPath(); ctx.moveTo(-9, -4); ctx.lineTo(0, 0); ctx.lineTo(-9, 4); ctx.stroke(); ctx.restore()
    }
    ctx.strokeStyle = `hsla(${hue}, 65%, 75%, .6)`
    ctx.beginPath(); ctx.arc(position.x, position.y, 28 + power * 14, -Math.PI / 2, -Math.PI / 2 + TAU * (power - .65) / 2.35); ctx.stroke()
    ctx.restore()
  }
}
