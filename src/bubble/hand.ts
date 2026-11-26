import type { Point } from './model.ts'

const smooth = (t: number) => t * t * (3 - 2 * t)
type Pose = { x: number; y: number; angle: number; distance: number; opacity: number; scale: number }

export class InterferingHand {
  private start = -Infinity
  private target: Point = { x: 0, y: 0 }
  private source: Point = { x: 0, y: 0 }
  private nextAllowed = 0
  private blockedUntil = 0
  reducedMotion = false

  reset() { this.start = -Infinity; this.nextAllowed = 0; this.blockedUntil = 0 }

  trigger(point: Point, now: number, width: number, height: number) {
    if (now < this.nextAllowed) return
    this.start = now + 85
    this.nextAllowed = now + 2100 + Math.random() * 600
    const fromRight = point.x > width * .5
    this.target = { x: point.x, y: point.y }
    this.source = { x: fromRight ? width + 210 : -210, y: Math.max(50, Math.min(height - 50, point.y + 110)) }
  }

  private pose(now: number, width: number): Pose | null {
    const t = (now - this.start) / 1320
    if (t < 0 || t >= 1) return null
    const amount = t < .27 ? 1 - Math.pow(1 - t / .27, 3) : t < .62 ? 1 : 1 - smooth((t - .62) / .38)
    const x = this.source.x + (this.target.x - this.source.x) * (this.reducedMotion ? 1 : amount)
    const y = this.source.y + (this.target.y - this.source.y) * (this.reducedMotion ? 1 : amount)
    return { x, y, angle: Math.atan2(this.target.y - this.source.y, this.target.x - this.source.x), distance: Math.hypot(x - this.source.x, y - this.source.y), opacity: this.reducedMotion ? amount : 1, scale: width < 600 ? .78 : 1 }
  }

  blocks(point: Point, now: number, width: number) {
    if (now - this.start < 290 || now - this.start > 850) return false
    const pose = this.pose(now, width)
    if (!pose) return false
    const dx = point.x - pose.x, dy = point.y - pose.y
    const x = (dx * Math.cos(pose.angle) + dy * Math.sin(pose.angle)) / pose.scale
    const y = (-dx * Math.sin(pose.angle) + dy * Math.cos(pose.angle)) / pose.scale
    const palm = Math.pow((x + 103) / 60, 2) + Math.pow((y - 14) / 51, 2) <= 1
    const finger = x > -95 && x < 8 && y > -39 && y < -8
    if (palm || finger) { this.blockedUntil = now + 450; return true }
    return false
  }

  draw(ctx: CanvasRenderingContext2D, now: number, width: number) {
    const pose = this.pose(now, width)
    if (!pose) return
    ctx.save(); ctx.translate(pose.x, pose.y); ctx.rotate(pose.angle); ctx.scale(pose.scale, pose.scale)
    ctx.globalAlpha = pose.opacity
    ctx.shadowColor = 'rgba(38,51,63,.2)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 12
    const sleeve = ctx.createLinearGradient(0, -36, 0, 55)
    sleeve.addColorStop(0, '#5776e4'); sleeve.addColorStop(.5, '#3454c4'); sleeve.addColorStop(1, '#21388f')
    ctx.strokeStyle = sleeve; ctx.lineWidth = 73; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(-pose.distance / pose.scale - 120, 16); ctx.lineTo(-149, 16); ctx.stroke()
    const skin = ctx.createLinearGradient(0, -40, 0, 70)
    skin.addColorStop(0, '#ffe6ce'); skin.addColorStop(.55, '#efc4a5'); skin.addColorStop(1, '#d7a17f')
    ctx.fillStyle = skin; ctx.strokeStyle = '#be8d72'; ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(-155, -22)
    ctx.bezierCurveTo(-132, -26, -121, -35, -96, -35)
    ctx.lineTo(-15, -35); ctx.bezierCurveTo(2, -35, 4, -13, -13, -11)
    ctx.lineTo(-60, -9); ctx.bezierCurveTo(-46, -11, -36, -2, -39, 10)
    ctx.bezierCurveTo(-26, 13, -30, 32, -43, 35)
    ctx.bezierCurveTo(-32, 44, -43, 61, -58, 60)
    ctx.lineTo(-100, 65); ctx.bezierCurveTo(-117, 65, -129, 51, -148, 49)
    ctx.closePath(); ctx.fill(); ctx.stroke()
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0
    // Curled fingers, a thumb fold, and a nail keep the silhouette unmistakably a hand.
    ctx.strokeStyle = '#bf9076'; ctx.lineWidth = 1.2
    for (const [x, y] of [[-73, 6], [-69, 30], [-79, 48]]) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 14, y - 5, x + 29, y + 2); ctx.stroke()
    }
    ctx.beginPath(); ctx.moveTo(-127, 40); ctx.bezierCurveTo(-115, 16, -96, 17, -89, 39); ctx.stroke()
    ctx.fillStyle = '#fae0cb'; ctx.strokeStyle = '#d8ad91'; ctx.lineWidth = .8
    ctx.beginPath(); ctx.roundRect(-24, -31, 17, 13, 5); ctx.fill(); ctx.stroke()
    ctx.fillStyle = '#7390f1'; ctx.fillRect(-158, -23, 11, 77)
    ctx.restore()
    const blocked = now < this.blockedUntil
    const captionX = Math.max(85, Math.min(width - 85, pose.x))
    const captionY = Math.max(125, pose.y - 70)
    ctx.save(); ctx.globalAlpha = pose.opacity
    ctx.font = '600 12px sans-serif'; ctx.textAlign = 'center'
    const text = blocked ? '앗, 내가 먼저!' : '잠깐, 내 차례!'
    ctx.fillStyle = 'rgba(248,250,247,.94)'
    ctx.beginPath(); ctx.roundRect(captionX - 65, captionY - 21, 130, 33, 17); ctx.fill()
    ctx.fillStyle = '#27364b'; ctx.fillText(text, captionX, captionY)
    ctx.restore()
  }
}
