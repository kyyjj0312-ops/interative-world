export type Phase = 'idle' | 'aim' | 'blow' | 'settle'
type Point = { x: number; y: number }
type Spring = { value: number; velocity: number }
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))

function spring(state: Spring, target: number, delta: number, stiffness: number, damping: number) {
  // Small substeps give the same soft response on 30, 60 and 120 Hz screens.
  const count = Math.max(1, Math.ceil(delta / .009)), step = delta / count
  for (let i = 0; i < count; i++) {
    state.velocity += ((target - state.value) * stiffness - state.velocity * damping) * step
    state.value += state.velocity * step
  }
}

export class PenguinMotion {
  phase: Phase = 'idle'
  reducedMotion = false
  private hover: Point = { x: -.48, y: -.06 }
  private aim: Point = { ...this.hover }
  private queued: Point | null = null
  private phaseAt = 0
  private yaw = { value: -.269, velocity: 0 }
  private pitch = { value: -.017, velocity: 0 }
  private pupilX = { value: -.012, velocity: 0 }
  private pupilY = { value: 0, velocity: 0 }
  private stretch = { value: 0, velocity: 0 }

  look(x: number, y: number) { this.hover = { x: clamp(x, -1, 1), y: clamp(y, -1, 1) } }

  press(x: number, y: number, now: number) {
    const point = { x: clamp(x, -1, 1), y: clamp(y, -1, 1) }
    this.hover = point
    if (this.phase !== 'idle') { this.queued = point; return false }
    this.aim = point; this.phase = 'aim'; this.phaseAt = now
    return true
  }

  rest() { this.queued = null; this.phase = 'idle'; this.hover = { x: -.48, y: -.06 } }

  tick(now: number, delta: number) {
    const dt = clamp(delta, 0, .05)
    const target = this.phase === 'idle' ? this.hover : this.aim
    const yawTarget = target.x * .56, pitchTarget = target.y * .28
    spring(this.yaw, yawTarget, dt, 78, this.reducedMotion ? 20 : 14)
    spring(this.pitch, pitchTarget, dt, 85, 15)
    spring(this.pupilX, target.x * .035, dt, 155, 21)
    spring(this.pupilY, -target.y * .035, dt, 155, 21)
    let playSound = false
    if (this.phase === 'aim') {
      const aligned = Math.abs(this.yaw.value - yawTarget) + Math.abs(this.pitch.value - pitchTarget) < .045
      if ((now - this.phaseAt >= 180 && aligned) || now - this.phaseAt >= 550) {
        this.phase = 'blow'; this.phaseAt = now; playSound = true
      }
    } else if (this.phase === 'blow' && now - this.phaseAt >= 470) {
      this.phase = 'settle'; this.phaseAt = now
    } else if (this.phase === 'settle' && now - this.phaseAt >= 480) {
      this.phase = 'idle'
      if (this.queued) { const next = this.queued; this.queued = null; this.press(next.x, next.y, now) }
    }
    const t = this.phase === 'blow' ? clamp((now - this.phaseAt) / 470, 0, 1) : 0
    const burst = this.phase === 'blow' ? Math.pow(Math.sin(Math.PI * t), .65) : 0
    spring(this.stretch, burst, dt, 210, 19)
    const wink = this.phase === 'blow' ? Math.pow(Math.max(0, Math.sin(Math.PI * clamp((t - .12) / .75, 0, 1))), .5) : 0
    const blinkTime = (now / 1000 + 1.2) % 4.6
    const blink = this.phase === 'idle' && blinkTime < .16 ? Math.sin(blinkTime / .16 * Math.PI) : 0
    return {
      phase: this.phase, playSound,
      yaw: clamp(this.yaw.value, -.60, .60), pitch: clamp(this.pitch.value, -.30, .30),
      pupilX: this.pupilX.value, pupilY: this.pupilY.value,
      beakYaw: clamp((yawTarget - this.yaw.value) * .12, -.045, .045),
      beakPitch: clamp((pitchTarget - this.pitch.value) * .1, -.025, .025),
      extension: clamp(this.stretch.value, 0, 1.1), wink, blink,
      flap: this.reducedMotion ? burst * .15 : Math.sin(t * Math.PI * 3) * burst,
      recoil: burst * .045,
      idle: this.reducedMotion ? 0 : Math.sin(Math.floor(now / 1000 * 12) / 12 * 1.7) * .018,
    }
  }
}

export type PenguinPose = ReturnType<PenguinMotion['tick']>
