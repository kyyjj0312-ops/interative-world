export type Point = { x: number; y: number }
export type Bubble = {
  id: string; x: number; y: number; radius: number; seed: number;
  poppedAt: number | null; delay: number; refill: number;
}

export function inflation(bubble: Bubble, now: number) {
  if (bubble.poppedAt === null) return 1
  const age = Math.max(0, now - bubble.poppedAt)
  if (age < 100) return .08 + .92 * Math.pow(1 - age / 100, 3)
  const progress = Math.min(1, Math.max(0, (age - bubble.delay) / bubble.refill))
  return .08 + .92 * progress * progress * (3 - 2 * progress)
}

export function ready(bubble: Bubble, now: number) {
  return bubble.poppedAt === null || now - bubble.poppedAt >= bubble.delay + bubble.refill
}

function distanceToSegment(point: Point, from: Point, to: Point) {
  const dx = to.x - from.x, dy = to.y - from.y, squared = dx * dx + dy * dy
  const t = squared ? Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / squared)) : 0
  return { distance: Math.hypot(point.x - from.x - dx * t, point.y - from.y - dy * t), t }
}

export class BubbleGrid {
  bubbles: Bubble[] = []
  spacing = 78

  resize(width: number, height: number) {
    const previous = new Map(this.bubbles.map(b => [b.id, b]))
    this.spacing = width < 600 ? 66 : 82
    const columns = Math.ceil(width / this.spacing) + 1
    const rows = Math.ceil(height / (this.spacing * .866)) + 1
    const bubbles: Bubble[] = []
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const id = `${row}:${column}`, old = previous.get(id)
        bubbles.push({
          id, x: column * this.spacing + (row % 2 ? this.spacing / 2 : 0),
          y: row * this.spacing * .866, radius: this.spacing * .416,
          seed: old?.seed ?? Math.random(), poppedAt: old?.poppedAt ?? null,
          delay: old?.delay ?? 2600 + Math.random() * 1500,
          refill: old?.refill ?? 3600 + Math.random() * 1800,
        })
      }
    }
    this.bubbles = bubbles
  }

  along(from: Point, to: Point): Bubble[] {
    const padding = this.spacing * .43
    const minX = Math.min(from.x, to.x) - padding, maxX = Math.max(from.x, to.x) + padding
    const minY = Math.min(from.y, to.y) - padding, maxY = Math.max(from.y, to.y) + padding
    return this.bubbles
      .filter(b => b.x >= minX && b.x <= maxX && b.y >= minY && b.y <= maxY)
      .map(bubble => ({ bubble, ...distanceToSegment(bubble, from, to) }))
      .filter(hit => hit.distance <= hit.bubble.radius)
      .sort((a, b) => a.t - b.t)
      .map(hit => hit.bubble)
  }

  pop(bubble: Bubble, now: number) {
    if (!ready(bubble, now)) return false
    bubble.poppedAt = now
    // Different cells refill at slightly different rates, like a breathing sheet.
    bubble.delay = 2600 + Math.random() * 1500
    bubble.refill = 3600 + Math.random() * 1800
    return true
  }
}
