import { TAU, INKS, magneticForce, random, type MagneticPointer } from './art.ts'

// An orbital wire sculpture replaces the illustrated planet, including in flight.
export function drawPlanet(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, hue: number, rotation = 0, opacity = 1, rings = false) {
  if (radius <= 0) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)
  ctx.globalAlpha = opacity
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
  core.addColorStop(0, `hsla(${hue}, 65%, 35%, .12)`)
  core.addColorStop(.8, `hsla(${hue}, 70%, 45%, .04)`)
  core.addColorStop(1, `hsla(${hue}, 80%, 70%, .2)`)
  ctx.fillStyle = core
  ctx.beginPath(); ctx.arc(0, 0, radius, 0, TAU); ctx.fill()
  ctx.lineWidth = .65
  for (let band = 0; band < 7; band++) {
    ctx.strokeStyle = `hsla(${hue + band * 2}, 77%, ${58 + band * 3}%, ${.26 + band * .035})`
    ctx.beginPath()
    ctx.ellipse(0, 0, radius * (.2 + band * .13), radius, band * .18, 0, TAU)
    ctx.stroke()
  }
  ctx.strokeStyle = `hsla(${hue}, 85%, 80%, .7)`
  ctx.beginPath(); ctx.arc(0, 0, radius, -.6, 1.8); ctx.stroke()
  if (rings) {
    ctx.strokeStyle = `hsla(${hue + 25}, 80%, 75%, .4)`
    ctx.beginPath(); ctx.ellipse(0, 0, radius * 1.4, radius * .28, -.3, 0, TAU); ctx.stroke()
  }
  ctx.restore()
}

type Mote = { angle: number; band: number; layer: number; phase: number; depth: number; ox: number; oy: number; vx: number; vy: number; px: number; py: number }
type Node = { nx: number; ny: number; hue: number; hiddenAt: number }

export class Space {
  private ctx: CanvasRenderingContext2D
  private width = 1
  private height = 1
  private motes: Mote[] = []
  private grain = document.createElement('canvas')
  private frame = 0
  private pointer: MagneticPointer = { x: 0, y: 0, active: 0, vx: 0, vy: 0 }
  private nodes: Node[] = [
    { nx: .87, ny: .28, hue: 79, hiddenAt: -Infinity },
    { nx: .16, ny: .78, hue: 268, hiddenAt: -Infinity },
  ]

  constructor(canvas: HTMLCanvasElement) { this.ctx = canvas.getContext('2d')! }

  setPointer(pointer: MagneticPointer) { this.pointer = pointer }

  resize(width: number, height: number, ratio: number) {
    this.width = width; this.height = height
    this.ctx.canvas.width = Math.round(width * ratio)
    this.ctx.canvas.height = Math.round(height * ratio)
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    this.ctx.fillStyle = '#04050a'; this.ctx.fillRect(0, 0, width, height)
    this.frame = 0
    this.motes = Array.from({ length: 2600 }, (_, i) => ({
      angle: Math.random() * TAU, band: random(-1, 1), layer: i % 4,
      phase: random(0, TAU), depth: random(.4, 1), ox: 0, oy: 0, vx: 0, vy: 0, px: NaN, py: NaN,
    }))
    this.grain.width = 160; this.grain.height = 160
    const ctx = this.grain.getContext('2d')!
    const pixels = ctx.createImageData(160, 160)
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
    for (let i = 0; i < pixels.data.length; i += 4) {
      const pixel = i / 4, x = pixel % 160, y = Math.floor(pixel / 160)
      const value = Math.random() > (bayer[(y % 4) * 4 + x % 4] + .5) / 16 ? 192 : 32
      pixels.data[i] = value; pixels.data[i + 1] = value; pixels.data[i + 2] = value
      pixels.data[i + 3] = 12
    }
    ctx.putImageData(pixels, 0, 0)
  }

  hit(x: number, y: number, now: number) {
    for (const node of this.nodes) {
      if (now - node.hiddenAt < 11000 || Math.hypot(node.nx * this.width - x, node.ny * this.height - y) > 22) continue
      node.hiddenAt = now
      return { radius: 24, hue: node.hue }
    }
    return null
  }

  // Interleaved harmonic ribbons: a folded torus with a slowly moving phase field.
  private field(angle: number, band: number, layer: number, time: number) {
    const a = angle + time * (.026 + layer * .003) * (layer % 2 ? -1 : 1)
    const phase = time * .12 + layer * .6
    const radius = .84 + band * .17 + Math.sin(a * 3 + phase + band * 2) * .075
    const compact = this.width < 640
    const sx = this.width * (compact ? .68 : .40)
    const sy = this.height * (compact ? .25 : .38)
    return {
      x: this.width * (compact ? .62 : .68) + sx * (Math.cos(a) + .22 * Math.cos(a * 3 + phase + band)) * radius,
      y: this.height * .50 + sy * (Math.sin(a) * .82 + .26 * Math.sin(2 * a + phase + band * 3)) * radius,
    }
  }

  draw(now: number, still: boolean, delta = 1 / 60, quality = 1) {
    const ctx = this.ctx
    const time = still ? 14 : now / 1000
    ctx.fillStyle = `rgba(4, 5, 10, ${still ? 1 : 1 - Math.exp(-delta * 7)})`
    ctx.fillRect(0, 0, this.width, this.height)
    const count = Math.round((still ? 700 : 2600) * quality)
    const bands = Math.round((still ? 30 : 58) * quality)
    const segments = this.width < 640 ? 68 : 96
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.lineWidth = .65
    for (let line = 0; line < bands; line++) {
      const band = line / Math.max(1, bands - 1) * 2 - 1
      const layer = line % 4
      ctx.strokeStyle = INKS[layer]
      ctx.globalAlpha = (layer === 1 ? .12 : .17) * (1 - Math.abs(band) * .5)
      ctx.beginPath()
      for (let i = 0; i <= segments; i++) {
        const p = this.field(i / segments * TAU, band, layer, time)
        const force = magneticForce(p.x, p.y, this.pointer)
        const x = p.x + force.x * .6, y = p.y + force.y * .6
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }

    // Grouping strokes by palette keeps thousands of motes inexpensive to draw.
    for (let color = 0; color < 4; color++) {
      ctx.strokeStyle = INKS[color]
      ctx.lineWidth = color === 1 ? .75 : 1.05
      ctx.globalAlpha = color === 1 ? .52 : .65
      ctx.beginPath()
      for (let i = color; i < count; i += 4) {
        const mote = this.motes[i]
        const p = this.field(mote.angle + Math.sin(time * .09 + mote.phase) * .035, mote.band, mote.layer, time)
        const force = magneticForce(p.x + mote.ox, p.y + mote.oy, this.pointer)
        if (!still) {
          mote.vx += (force.x - mote.ox) * delta * 9
          mote.vy += (force.y - mote.oy) * delta * 9
          const damping = Math.exp(-delta * 4.5)
          mote.vx *= damping; mote.vy *= damping
          mote.ox += mote.vx * delta; mote.oy += mote.vy * delta
        }
        const x = p.x + mote.ox, y = p.y + mote.oy
        if (Number.isFinite(mote.px) && Math.hypot(x - mote.px, y - mote.py) < 35) ctx.moveTo(mote.px, mote.py)
        else ctx.moveTo(x - mote.depth, y)
        ctx.lineTo(x + mote.depth * .5, y)
        mote.px = x; mote.py = y
      }
      ctx.stroke()
    }
    ctx.restore()

    // Static, subtle digital grain. There is no animated full-screen noise filter.
    if (this.frame++ % 3 === 0 || still) {
      ctx.save(); ctx.globalAlpha = .11
      const pattern = ctx.createPattern(this.grain, 'repeat')
      if (pattern) { ctx.fillStyle = pattern; ctx.fillRect(0, 0, this.width, this.height) }
      ctx.restore()
    }
    for (const node of this.nodes) {
      const elapsed = now - node.hiddenAt
      if (elapsed < 11000) continue
      const x = node.nx * this.width, y = node.ny * this.height
      ctx.save(); ctx.globalAlpha = Math.min(1, (elapsed - 11000) / 1800) * .55
      ctx.strokeStyle = `hsl(${node.hue}, 65%, 70%)`; ctx.lineWidth = .65
      ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU)
      ctx.moveTo(x - 11, y); ctx.lineTo(x - 8, y)
      ctx.moveTo(x + 8, y); ctx.lineTo(x + 11, y)
      ctx.stroke(); ctx.restore()
    }
  }
}
