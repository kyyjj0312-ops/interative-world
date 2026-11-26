export type Point = { x: number; y: number; z: number }
export const level = .35
export const planeZ = .65
export const cargoStart = { x: -1.9, y: level, z: planeZ }
export const dock = { x: 1.9, y: level, z: planeZ }
export const home = { x: -1.25, y: 1.85, z: planeZ }
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b))

export type Signal = { x: number; y: number; curl: number; confidence?: number }

export function handSignal(points: Point[], aspect: number): Signal {
  const distance = (a: number, b: number) => {
    const p = points[a], q = points[b]
    return Math.hypot((p.x - q.x) * aspect, p.y - q.y, (p.z - q.z) * aspect)
  }
  let curl = 0
  for (const base of [5, 9, 13, 17]) {
    const length = distance(base, base + 1) + distance(base + 1, base + 2) + distance(base + 2, base + 3)
    curl += 1 - distance(base, base + 3) / Math.max(.001, length)
  }
  // Blend the wrist with the stable palm base, so closing the fingers doesn't move the arm.
  const wrist = points[0], palm = points[9]
  return { x: 1 - (wrist.x * .64 + palm.x * .36), y: wrist.y * .64 + palm.y * .36, curl: curl / 4 }
}

export function mapHand(signal: Signal): Point {
  return {
    x: (clamp((signal.x - .17) / .66, 0, 1) - .5) * 5.5,
    y: level + (1 - clamp((signal.y - .25) / .47, 0, 1)) * 2.35,
    z: planeZ,
  }
}

export class Grip {
  closed = false
  private samples = 0
  update(curl: number) {
    const next = this.closed ? curl > .23 : curl >= .36
    if (next === this.closed) this.samples = 0
    else if (++this.samples >= 2) { this.closed = next; this.samples = 0 }
    return this.closed
  }
  reset() { this.closed = false; this.samples = 0 }
}

export type Phase = 'ready' | 'holding' | 'falling' | 'success'
export class Transfer {
  cargo = { ...cargoStart }
  phase: Phase = 'ready'
  score = 0
  attempts = 0
  effectAt = -Infinity
  private speed = 0
  private landing = false
  private requireOpen = false

  reset() {
    this.cargo = { ...cargoStart }
    this.phase = 'ready'
    this.speed = 0
    this.landing = false
    this.requireOpen = true
    this.effectAt = -Infinity
  }

  tick(grip: Point, closed: boolean, dt: number, now: number) {
    if (!closed) this.requireOpen = false
    if (this.phase === 'success') {
      if (now - this.effectAt > 2200) this.reset()
      return
    }
    if (this.phase === 'holding') {
      this.cargo = { ...grip }
      if (!closed) {
        this.phase = 'falling'
        this.speed = 0
        this.landing = Math.hypot(this.cargo.x - dock.x, this.cargo.z - dock.z) <= .67
      }
    }
    if (this.phase === 'falling') {
      this.speed += dt * 12
      this.cargo.y = Math.max(level, this.cargo.y - this.speed * dt)
      if (this.cargo.y <= level) {
        this.attempts++
        if (this.landing) {
          this.cargo = { ...dock }
          this.phase = 'success'
          this.effectAt = now
          this.score++
        } else this.phase = 'ready'
      }
      return
    }
    if (this.phase === 'ready' && closed && !this.requireOpen &&
      Math.hypot(grip.x - this.cargo.x, grip.y - this.cargo.y, grip.z - this.cargo.z) <= .4) {
      this.phase = 'holding'
    }
  }
}
