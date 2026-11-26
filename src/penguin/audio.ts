export class HonkAudio {
  enabled = true
  private context: AudioContext | null = null
  private master: GainNode | null = null

  prepare() {
    if (!this.enabled) return
    try {
      if (!this.context) {
        this.context = new AudioContext()
        this.master = this.context.createGain()
        this.master.gain.value = 1
        this.master.connect(this.context.destination)
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    } catch { /* The character remains fully interactive without audio. */ }
  }

  play() {
    if (!this.enabled || !this.context || !this.master) return
    try {
      const ctx = this.context, now = ctx.currentTime
      const tone = ctx.createBiquadFilter()
      tone.type = 'lowpass'; tone.frequency.value = 1050; tone.Q.value = 1.15
      const volume = ctx.createGain()
      volume.gain.setValueAtTime(0, now)
      volume.gain.linearRampToValueAtTime(.14, now + .025)
      volume.gain.linearRampToValueAtTime(.105, now + .17)
      volume.gain.linearRampToValueAtTime(.15, now + .22)
      volume.gain.exponentialRampToValueAtTime(.001, now + .37)
      tone.connect(volume); volume.connect(this.master)
      let remaining = 3
      for (const [multiplier, gain] of [[1, 1], [2, .2], [3, .11]]) {
        const oscillator = ctx.createOscillator(), level = ctx.createGain()
        oscillator.type = multiplier === 1 ? 'triangle' : 'sine'
        oscillator.frequency.setValueAtTime(175 * multiplier, now)
        oscillator.frequency.linearRampToValueAtTime(205 * multiplier, now + .07)
        oscillator.frequency.exponentialRampToValueAtTime(150 * multiplier, now + .36)
        level.gain.value = gain; oscillator.connect(level); level.connect(tone)
        oscillator.onended = () => {
          oscillator.disconnect(); level.disconnect()
          if (--remaining === 0) { tone.disconnect(); volume.disconnect() }
        }
        oscillator.start(now); oscillator.stop(now + .4)
      }
    } catch { /* A sound device change must not interrupt the animation. */ }
  }

  toggle() {
    this.enabled = !this.enabled
    if (this.enabled) this.prepare()
    if (this.context && this.master) this.master.gain.setTargetAtTime(this.enabled ? 1 : 0, this.context.currentTime, .01)
  }
  suspend() { if (this.context?.state === 'running') void this.context.suspend().catch(() => {}) }
  dispose() { if (this.context) void this.context.close().catch(() => {}) }
}
