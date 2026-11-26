import type { Attack } from './art.ts'
import type { Point } from './model.ts'

export type SwordPose = { grip: Point; angle: number; size: number; fingers: Point[] }

export async function loadSword() {
  const image = new Image()
  image.src = `${import.meta.env.BASE_URL}maple/sword.png`
  await image.decode()
  return image
}

export function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

export function drawSword(ctx: CanvasRenderingContext2D, pose: SwordPose, blade: HTMLImageElement | null,
  attack: Attack | undefined, now: number, width: number, height: number) {
  let angle = pose.angle
  if (attack && !attack.byHand) {
    const t = (now - attack.at) / 350
    const progress = t < .16 ? -.58 * t / .16 : t < .48 ? -.58 + (t - .16) / .32 * 1.35 : .77 * Math.max(0, (1 - t) / .52)
    const blend = Math.sin(Math.PI * Math.max(0, Math.min(1, t))) ** .65
    angle += angleDelta(angle, attack.angle) * blend + progress
  }
  ctx.save()
  if (pose.fingers.length > 2) {
    // Cut the fingers out of the blade layer so they sit in front of the grip.
    const foreground = new Path2D()
    foreground.rect(0, 0, width, height)
    foreground.moveTo(pose.fingers[0].x, pose.fingers[0].y)
    pose.fingers.slice(1).forEach(point => foreground.lineTo(point.x, point.y))
    foreground.closePath()
    ctx.clip(foreground, 'evenodd')
  }
  ctx.translate(Math.round(pose.grip.x), Math.round(pose.grip.y))
  ctx.rotate(angle)
  const scale = pose.size / 137
  ctx.scale(scale, scale)
  if (blade) {
    // The supplied artwork points up and right from its grip at (47, 116).
    ctx.rotate(Math.atan2(106, 89))
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(blade, -47, -116)
  } else {
    ctx.fillStyle = '#11172c'; ctx.fillRect(-26, -7, 40, 14)
    ctx.fillStyle = '#7e645b'; ctx.fillRect(-22, -4, 35, 8)
    ctx.fillStyle = '#dab45e'; ctx.fillRect(12, -15, 6, 30)
    ctx.beginPath(); ctx.moveTo(18, -6); ctx.lineTo(139, -6); ctx.lineTo(155, 0)
    ctx.lineTo(139, 6); ctx.lineTo(18, 6); ctx.closePath()
    ctx.fillStyle = '#b9dbeb'; ctx.fill()
  }
  ctx.restore()
}
