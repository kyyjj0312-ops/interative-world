export type Point = { x: number; y: number }
export type Bounds = { x: number; y: number; width: number; height: number }
export type RubberHandle = {
  active: boolean; held: boolean; owner: number
  anchor: Point; target: Point; offset: Point; velocity: Point
}

export const FLOW_STEPS = 24
export const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109] as const
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export function insidePolygon(point: Point, polygon: Point[]) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j]
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Advect the surface through a moving, smooth Gaussian field, rather than
 * pulling one triangle or applying a single displacement that can fold over. */
export function flowPoint(point: Point, anchor: Point, offset: Point, radius: number, inverse = false): Point {
  const p = { ...point }
  const stepX = offset.x / FLOW_STEPS, stepY = offset.y / FLOW_STEPS
  if (inverse) {
    // Each inverse step lies on destination - movement * weight. A scalar
    // Newton solve stays precise even after a long, highly compressed pull.
    for (let i = FLOW_STEPS - 1; i >= 0; i--) {
      const centerX = anchor.x + stepX * i, centerY = anchor.y + stepY * i
      const destination = { ...p }
      let amount = Math.exp(-((p.x - centerX) ** 2 + (p.y - centerY) ** 2) / (radius * radius))
      for (let solve = 0; solve < 5; solve++) {
        const dx = destination.x - stepX * amount - centerX, dy = destination.y - stepY * amount - centerY
        const weight = Math.exp(-(dx * dx + dy * dy) / (radius * radius))
        const derivative = 1 - 2 * weight * (dx * stepX + dy * stepY) / (radius * radius)
        amount = clamp(amount - (amount - weight) / derivative, 0, 1)
      }
      p.x = destination.x - stepX * amount; p.y = destination.y - stepY * amount
    }
  } else {
    for (let i = 0; i < FLOW_STEPS; i++) {
      const dx = p.x - anchor.x - stepX * i, dy = p.y - anchor.y - stepY * i
      const weight = Math.exp(-(dx * dx + dy * dy) / (radius * radius))
      p.x += stepX * weight; p.y += stepY * weight
    }
  }
  return p
}

export class RubberMotion {
  readonly handles: RubberHandle[] = Array.from({ length: 2 }, () => ({
    active: false, held: false, owner: -99,
    anchor: { x: .5, y: .5 }, target: { x: 0, y: 0 },
    offset: { x: 0, y: 0 }, velocity: { x: 0, y: 0 },
  }))
  reducedMotion = false

  get active() { return this.handles.some(handle => handle.active) }
  get heldCount() { return this.handles.filter(handle => handle.held).length }
  get stretch() { return Math.max(...this.handles.map(handle => Math.hypot(handle.offset.x, handle.offset.y))) }

  begin(owner: number, anchor: Point, target: Point) {
    if (this.handles.some(handle => handle.held && handle.owner === owner)) return false
    const handle = this.handles.find(item => !item.active)
    if (!handle) return false
    Object.assign(handle, { active: true, held: true, owner, anchor: { ...anchor }, target: { ...target }, offset: { x: 0, y: 0 }, velocity: { x: 0, y: 0 } })
    return true
  }

  move(owner: number, target: Point) {
    const handle = this.handles.find(item => item.held && item.owner === owner)
    if (handle) handle.target = { ...target }
  }

  release(owner?: number) {
    this.handles.forEach(handle => { if (owner === undefined || owner === handle.owner) handle.held = false })
  }

  reset() {
    this.handles.forEach(handle => {
      handle.active = false; handle.held = false
      handle.offset.x = handle.offset.y = handle.velocity.x = handle.velocity.y = 0
    })
  }

  tick(delta: number, anchorToScreen: (anchor: Point) => Point, maxPull: number,
    solveTarget?: (handle: RubberHandle, base: Point) => Point) {
    const dt = clamp(delta, 0, .05), count = Math.max(1, Math.ceil(dt * 240)), step = dt / count
    for (const handle of this.handles) {
      if (!handle.active) continue
      const base = anchorToScreen(handle.anchor)
      const target = handle.held ? solveTarget?.(handle, base) ?? { x: handle.target.x - base.x, y: handle.target.y - base.y } : { x: 0, y: 0 }
      const distance = Math.hypot(target.x, target.y)
      if (distance > maxPull) { target.x *= maxPull / distance; target.y *= maxPull / distance }
      const stiffness = handle.held ? 1150 : 175
      const damping = handle.held ? 57 : this.reducedMotion ? 28 : 12.5
      for (let i = 0; i < count; i++) {
        for (const axis of ['x', 'y'] as const) {
          handle.velocity[axis] += ((target[axis] - handle.offset[axis]) * stiffness - handle.velocity[axis] * damping) * step
          handle.offset[axis] += handle.velocity[axis] * step
        }
      }
      if (!handle.held && Math.hypot(handle.offset.x, handle.offset.y) < .18 && Math.hypot(handle.velocity.x, handle.velocity.y) < 1.2) {
        handle.active = false; handle.offset.x = handle.offset.y = handle.velocity.x = handle.velocity.y = 0
      }
    }
  }
}
