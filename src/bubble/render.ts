import { inflation, type BubbleGrid, type Bubble } from './model.ts'

const TAU = Math.PI * 2

export class BubbleRenderer {
  private ctx: CanvasRenderingContext2D
  private background = document.createElement('canvas')
  private sprites: HTMLCanvasElement[] = []
  private width = 0
  private height = 0
  private spriteSize = 0

  constructor(canvas: HTMLCanvasElement) { this.ctx = canvas.getContext('2d')! }

  resize(width: number, height: number, ratio: number, radius: number) {
    this.width = width; this.height = height
    this.ctx.canvas.width = Math.round(width * ratio); this.ctx.canvas.height = Math.round(height * ratio)
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    this.background.width = Math.round(width * ratio); this.background.height = Math.round(height * ratio)
    const bg = this.background.getContext('2d')!
    bg.setTransform(ratio, 0, 0, ratio, 0, 0)
    const paper = bg.createLinearGradient(0, 0, width, height)
    paper.addColorStop(0, '#eff2ee'); paper.addColorStop(.45, '#dbe3e5'); paper.addColorStop(1, '#cbd6dc')
    bg.fillStyle = paper; bg.fillRect(0, 0, width, height)
    // The sheet's fine diagonal weave is cached, rather than recomputed per frame.
    bg.strokeStyle = 'rgba(255,255,255,.12)'; bg.lineWidth = .6
    for (let x = -height; x < width; x += 7) {
      bg.beginPath(); bg.moveTo(x, 0); bg.lineTo(x + height, height); bg.stroke()
    }
    this.spriteSize = Math.ceil(radius * 2.6)
    this.sprites = Array.from({ length: 25 }, (_, level) => this.sprite(radius, .08 + level / 24 * .92, ratio))
  }

  private sprite(radius: number, volume: number, ratio: number) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = Math.ceil(this.spriteSize * ratio)
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.translate(this.spriteSize / 2, this.spriteSize / 2)
    const r = radius
    // An embossed rim remains after the air pocket collapses.
    ctx.strokeStyle = 'rgba(83,110,123,.15)'; ctx.lineWidth = 1.4
    ctx.beginPath(); ctx.arc(0, 1, r + 1.3, 0, TAU); ctx.stroke()
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1
    ctx.beginPath(); ctx.arc(-.3, -.6, r + 1, 0, TAU); ctx.stroke()
    const pocket = ctx.createRadialGradient(-r * .25, -r * .32, r * .02, 0, r * .08, r)
    pocket.addColorStop(0, `rgba(255,255,255,${.08 + volume * .75})`)
    pocket.addColorStop(.4, `rgba(245,251,252,${.08 + volume * .22})`)
    pocket.addColorStop(.72, `rgba(181,203,215,${.07 + volume * .16})`)
    pocket.addColorStop(.92, `rgba(120,148,165,${.04 + volume * .29})`)
    pocket.addColorStop(1, `rgba(248,253,255,${.1 + volume * .64})`)
    ctx.fillStyle = pocket
    ctx.beginPath(); ctx.ellipse(0, (1 - volume) * 1.5, r * .98, r * (.92 + volume * .06), 0, 0, TAU); ctx.fill()
    ctx.strokeStyle = `rgba(255,255,255,${volume * .9})`; ctx.lineWidth = 2.3
    ctx.beginPath(); ctx.ellipse(-r * .08, -r * .08, r * .75, r * .73, -.2, Math.PI * 1.02, Math.PI * 1.62); ctx.stroke()
    ctx.strokeStyle = `rgba(255,255,255,${volume * .56})`; ctx.lineWidth = 1.1
    ctx.beginPath(); ctx.ellipse(0, 0, r * .85, r * .84, 0, .25, 1.2); ctx.stroke()
    ctx.fillStyle = `rgba(255,255,255,${volume * .7})`
    ctx.beginPath(); ctx.ellipse(-r * .27, -r * .4, r * .2, r * .09, -.5, 0, TAU); ctx.fill()
    // A collapsed pocket has a soft dent and little creases in the plastic.
    ctx.globalAlpha = Math.pow(1 - volume, .7)
    const dent = ctx.createRadialGradient(0, 1, 0, 0, 1, r * .75)
    dent.addColorStop(0, 'rgba(99,127,140,.19)'); dent.addColorStop(1, 'rgba(99,127,140,0)')
    ctx.fillStyle = dent; ctx.fillRect(-r, -r, r * 2, r * 2)
    for (let line = 0; line < 7; line++) {
      const a = line / 7 * TAU + .25
      ctx.strokeStyle = line % 2 ? 'rgba(255,255,255,.85)' : 'rgba(98,129,145,.2)'; ctx.lineWidth = .8
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * .2, Math.sin(a) * r * .2)
      ctx.quadraticCurveTo(Math.cos(a + .15) * r * .5, Math.sin(a + .15) * r * .5, Math.cos(a) * r * .86, Math.sin(a) * r * .86)
      ctx.stroke()
    }
    return canvas
  }

  draw(grid: BubbleGrid, now: number, hovered: Bubble | null, focused: Bubble | null) {
    const ctx = this.ctx
    ctx.drawImage(this.background, 0, 0, this.width, this.height)
    const size = this.spriteSize
    for (const bubble of grid.bubbles) {
      if (bubble.x < -bubble.radius || bubble.x > this.width + bubble.radius || bubble.y > this.height + bubble.radius) continue
      const level = Math.max(0, Math.min(24, Math.round((inflation(bubble, now) - .08) / .92 * 24)))
      ctx.drawImage(this.sprites[level], bubble.x - size / 2, bubble.y - size / 2, size, size)
      if (bubble.poppedAt !== null) {
        const age = now - bubble.poppedAt
        if (age < 210 && age >= 0) {
          ctx.strokeStyle = `rgba(255,255,255,${(1 - age / 210) * .9})`; ctx.lineWidth = 1.4
          ctx.beginPath(); ctx.arc(bubble.x, bubble.y, bubble.radius * (.45 + age / 210 * .9), 0, TAU); ctx.stroke()
        }
      }
    }
    for (const [bubble, color] of [[hovered, 'rgba(53,76,90,.25)'], [focused, '#283b50']] as const) {
      if (!bubble) continue
      ctx.strokeStyle = color; ctx.lineWidth = 1
      ctx.beginPath(); ctx.arc(bubble.x, bubble.y, bubble.radius + 4, 0, TAU); ctx.stroke()
    }
  }
}
