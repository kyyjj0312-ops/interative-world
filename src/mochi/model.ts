export type Point = { x: number; y: number }
export type Step = 'idle' | 'prepare' | 'coat' | 'wrap' | 'finishing' | 'finish' | 'cut'
export const COAT_TARGET = .89
export const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value))

export class Spring {
  value: number
  velocity = 0
  target: number
  constructor(value = 0) { this.value = this.target = value }
  tick(dt: number, stiffness = 110, damping = 15) {
    const steps = Math.max(1, Math.ceil(Math.min(dt, .05) / .008))
    const delta = Math.min(dt, .05) / steps
    for (let i = 0; i < steps; i++) {
      this.velocity += ((this.target - this.value) * stiffness - this.velocity * damping) * delta
      this.value += this.velocity * delta
    }
    return this.value
  }
  reset(value = 0) { this.value = this.target = value; this.velocity = 0 }
}

// Coverage measures unique painted area; repeatedly rubbing one point cannot finish.
export class CoatingField {
  private size = 52
  private cells = new Uint8Array(this.size * this.size)
  private eligible = 0
  private covered = 0
  constructor() {
    for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) {
      if (Math.hypot((x + .5) / this.size * 2 - 1, (y + .5) / this.size * 2 - 1) < .94) this.eligible++
    }
  }
  get coverage() { return this.covered / this.eligible }
  clear() { this.cells.fill(0); this.covered = 0 }
  stroke(from: Point, to: Point, brush = .22) {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    const count = Math.max(1, Math.ceil(length / (brush * .35)))
    for (let i = 0; i <= count; i++) {
      const px = from.x + (to.x - from.x) * i / count, py = from.y + (to.y - from.y) * i / count
      if (Math.hypot(px, py) > 1.2) continue
      const minX = Math.max(0, Math.floor((px - brush + 1) / 2 * this.size)), maxX = Math.min(this.size - 1, Math.ceil((px + brush + 1) / 2 * this.size))
      const minY = Math.max(0, Math.floor((py - brush + 1) / 2 * this.size)), maxY = Math.min(this.size - 1, Math.ceil((py + brush + 1) / 2 * this.size))
      for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
        const cx = (x + .5) / this.size * 2 - 1, cy = (y + .5) / this.size * 2 - 1, index = y * this.size + x
        if (this.cells[index] || Math.hypot(cx, cy) >= .94 || Math.hypot(cx - px, cy - py) > brush) continue
        this.cells[index] = 1; this.covered++
      }
    }
    return this.coverage
  }
}

export class MochiGame {
  step: Step = 'idle'
  coating = new CoatingField()
  folds = [0, 0, 0, 0]
  finishClicks = 0
  get coatProgress() { return clamp(this.coating.coverage / COAT_TARGET) }
  get wrapProgress() { return this.folds.reduce((a, b) => a + b, 0) / 4 }
  get wrapped() { return this.folds.every(value => value >= .94) }
  start() { if (this.step !== 'idle') return false; this.step = 'prepare'; return true }
  prepared() { if (this.step === 'prepare') this.step = 'coat' }
  coat(from: Point, to: Point) { if (this.step === 'coat') this.coating.stroke(from, to); return this.coatProgress }
  coated() { if (this.step === 'coat' && this.coatProgress >= 1) { this.step = 'wrap'; return true } return false }
  pull(edge: number, value: number) {
    if (this.step !== 'wrap' || edge < 0 || edge > 3) return
    this.folds[edge] = Math.max(this.folds[edge], clamp(value))
  }
  seal() { if (this.step === 'wrap' && this.wrapped) { this.step = 'finishing'; return true } return false }
  finished() { if (this.step === 'finishing') this.step = 'finish' }
  tapFinished() { if (this.step !== 'finish' && this.step !== 'cut') return false; this.finishClicks++; if (this.finishClicks >= 2) this.step = 'cut'; return true }
  reset() { this.step = 'idle'; this.coating.clear(); this.folds.fill(0); this.finishClicks = 0 }
}

export function edgeFor(point: Point) {
  if (Math.abs(point.x) >= Math.abs(point.y)) return point.x > 0 ? 0 : 2
  return point.y > 0 ? 1 : 3
}
