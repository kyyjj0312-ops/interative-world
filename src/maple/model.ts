export const skills = [
  { name: '매직클로', english: 'MAGIC CLAW', color: '#bd7cff', light: '#f5dcff', mana: 0, power: 184, spread: 1.65 },
  { name: '서리 가르기', english: 'FROST ARC', color: '#65cfff', light: '#c5f6ff', mana: 12, power: 265, spread: 1.8 },
  { name: '황혼 가르기', english: 'DUSK EDGE', color: '#ad85ff', light: '#e9c7ff', mana: 18, power: 346, spread: 2.05 },
  { name: '태양 파쇄', english: 'SOLAR BREAK', color: '#ffd368', light: '#fff0ac', mana: 25, power: 480, spread: 2.3 },
] as const

export type Skill = typeof skills[number]
export type Point = { x: number; y: number }
export type Mask = { pixels: Uint8Array; width: number; height: number }
export type View = { x: number; y: number; width: number; height: number }
export type Hand = { grip: Point; thumbSide: Point; pinkySide: Point; fingers: Point[]; closedFingers: number }
export type CameraResult = { mask: Mask | null; hands: Hand[] }

export function mirrorPoint(point: Point, view: View): Point {
  return { x: view.x + (1 - point.x) * view.width, y: view.y + point.y * view.height }
}

export function cameraCover(width: number, height: number, videoWidth: number, videoHeight: number): View {
  const scale = Math.max(width / videoWidth, height / videoHeight)
  const w = videoWidth * scale, h = videoHeight * scale
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h }
}

export function hitsPerson(mask: Mask, view: View, point: Point) {
  // The selfie feed and mask display are both mirrored.
  const x = (point.x - view.x) / view.width
  const y = (point.y - view.y) / view.height
  if (x < 0 || x >= 1 || y < 0 || y >= 1) return false
  const column = mask.width - 1 - Math.floor(x * mask.width)
  return mask.pixels[Math.floor(y * mask.height) * mask.width + column] === 1
}

type Blade = { grip: Point; angle: number; size: number }

export function bladeTip(blade: Blade): Point {
  return { x: blade.grip.x + Math.cos(blade.angle) * blade.size, y: blade.grip.y + Math.sin(blade.angle) * blade.size }
}

export function sweepHit(mask: Mask, view: View, from: Blade, to: Blade) {
  const rotation = Math.atan2(Math.sin(to.angle - from.angle), Math.cos(to.angle - from.angle))
  const distance = Math.hypot(to.grip.x - from.grip.x, to.grip.y - from.grip.y) + Math.abs(rotation) * to.size
  const steps = Math.min(32, Math.max(2, Math.ceil(distance / 9)))
  for (let step = 1; step <= steps; step++) {
    const t = step / steps
    const x = from.grip.x + (to.grip.x - from.grip.x) * t
    const y = from.grip.y + (to.grip.y - from.grip.y) * t
    const angle = from.angle + rotation * t
    const length = from.size + (to.size - from.size) * t
    for (let part = 1; part >= .45; part -= .1) {
      const point = { x: x + Math.cos(angle) * length * part, y: y + Math.sin(angle) * length * part }
      if (hitsPerson(mask, view, point)) return point
    }
  }
  return null
}
