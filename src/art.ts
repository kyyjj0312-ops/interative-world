export const TAU = Math.PI * 2
export const HUES = [268, 79, 226, 321] as const
export const INKS = ['#9560ff', '#cbef57', '#4667ff', '#e04baf'] as const
export const random = (min: number, max: number) => min + Math.random() * (max - min)
export const chooseHue = () => HUES[Math.floor(Math.random() * HUES.length)]
export type MagneticPointer = { x: number; y: number; active: number; vx: number; vy: number }

export function magneticForce(x: number, y: number, pointer: MagneticPointer, reach = 230) {
  const dx = x - pointer.x, dy = y - pointer.y
  const distanceSquared = dx * dx + dy * dy
  if (!pointer.active || distanceSquared > reach * reach) return { x: 0, y: 0 }
  const distance = Math.sqrt(distanceSquared) || 1
  const falloff = Math.pow(1 - distance / reach, 2) * pointer.active
  return {
    x: (-dy / distance * 72 + dx / distance * 20 + Math.max(-100, Math.min(100, pointer.vx)) * .12) * falloff,
    y: (dx / distance * 72 + dy / distance * 20 + Math.max(-100, Math.min(100, pointer.vy)) * .12) * falloff,
  }
}

export class FrameQuality {
  value: number
  private ceiling: number
  private average = 16.7
  private frames = 0

  constructor(compact: boolean, cores: number) {
    this.ceiling = compact || cores <= 4 ? .65 : 1
    this.value = this.ceiling
  }

  configure(compact: boolean, cores: number) {
    this.ceiling = compact || cores <= 4 ? .65 : 1
    this.value = Math.min(this.value, this.ceiling)
  }

  sample(milliseconds: number) {
    if (milliseconds <= 0 || milliseconds > 150) return
    this.average += (milliseconds - this.average) * .05
    if (++this.frames % 90 !== 0) return
    if (this.average > 23) this.value = Math.max(.32, this.value - .12)
    else if (this.average < 18) this.value = Math.min(this.ceiling, this.value + .04)
  }
}
