export function popSamples(variant: number, sampleRate: number, random = Math.random) {
  const duration = [.115, .20, .165][variant] ?? .115
  const samples = new Float32Array(Math.ceil(duration * sampleRate))
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate, noise = random() * 2 - 1
    let value: number
    if (variant === 0) {
      // A tight, bright plastic snap.
      value = noise * Math.exp(-t * 105) * .68 + Math.sin(2 * Math.PI * (1200 * t - 2600 * t * t)) * Math.exp(-t * 85) * .24
    } else if (variant === 1) {
      // A round, lower-pitched pocket of air.
      value = Math.sin(2 * Math.PI * (190 * t - 350 * t * t)) * Math.exp(-t * 28) * .7 + noise * Math.exp(-t * 110) * .32
    } else {
      // A double crackle with a short secondary transient.
      const second = Math.max(0, t - .026)
      value = noise * (Math.exp(-t * 115) * .5 + (t >= .026 ? Math.exp(-second * 135) * .42 : 0))
        + Math.sin(2 * Math.PI * (480 * t - 950 * t * t)) * Math.exp(-t * 55) * .25
    }
    const attack = Math.min(1, t / .0007)
    const end = Math.min(1, (duration - t) / .009)
    samples[i] = value * attack * end
  }
  return samples
}

export class PopAudio {
  enabled = true
  unavailable = false
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private buffers: AudioBuffer[] = []
  private voices = new Set<AudioBufferSourceNode>()

  unlock() {
    if (!this.enabled || this.unavailable) return
    try {
      if (!this.context) {
        this.context = new AudioContext()
        this.master = this.context.createGain()
        this.master.gain.value = .35
        const compressor = this.context.createDynamicsCompressor()
        compressor.threshold.value = -18; compressor.ratio.value = 5
        compressor.attack.value = .001; compressor.release.value = .07
        this.master.connect(compressor); compressor.connect(this.context.destination)
        this.buffers = [0, 1, 2].map(variant => {
          const data = popSamples(variant, this.context!.sampleRate)
          const buffer = this.context!.createBuffer(1, data.length, this.context!.sampleRate)
          buffer.copyToChannel(data, 0)
          return buffer
        })
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    } catch {
      this.unavailable = true
    }
  }

  toggle() {
    this.enabled = !this.enabled
    if (!this.enabled) {
      for (const source of this.voices) { try { source.stop() } catch { /* Already ended. */ } }
      this.voices.clear()
    } else this.unlock()
  }

  play(x: number, width: number) {
    if (!this.enabled) return
    this.unlock()
    if (!this.context || !this.master || this.unavailable) return
    try {
      if (this.voices.size >= 12) {
        const oldest = this.voices.values().next().value
        if (oldest) { oldest.stop(); this.voices.delete(oldest) }
      }
      const source = this.context.createBufferSource()
      source.buffer = this.buffers[Math.floor(Math.random() * 3)]
      source.playbackRate.value = .95 + Math.random() * .1
      const pan = this.context.createStereoPanner()
      pan.pan.value = Math.max(-.7, Math.min(.7, x / Math.max(1, width) * 1.4 - .7))
      source.connect(pan); pan.connect(this.master)
      source.onended = () => { this.voices.delete(source); source.disconnect(); pan.disconnect() }
      this.voices.add(source)
      source.start()
    } catch { /* Audio failure must never interrupt a gesture. */ }
  }

  suspend() { if (this.context?.state === 'running') void this.context.suspend().catch(() => {}) }
}
