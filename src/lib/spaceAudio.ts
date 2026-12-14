class SpaceAudioEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private humGain: GainNode | null = null
  private windGain: GainNode | null = null

  private osc1: OscillatorNode | null = null
  private osc2: OscillatorNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private windLfo: OscillatorNode | null = null

  private isRunning = false
  private currentVolume = 0.45

  private init() {
    if (this.ctx) return

    const AudioContextClass =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioContextClass) return

    this.ctx = new AudioContextClass()

    this.masterGain = this.ctx.createGain()
    this.masterGain.gain.setValueAtTime(this.currentVolume, this.ctx.currentTime)
    this.masterGain.connect(this.ctx.destination)

    // Warm sub-bass drone
    this.humGain = this.ctx.createGain()
    this.humGain.gain.setValueAtTime(0.6, this.ctx.currentTime)
    this.humGain.connect(this.masterGain)

    const filter = this.ctx.createBiquadFilter()
    filter.type = "lowpass"
    filter.frequency.setValueAtTime(95, this.ctx.currentTime)
    filter.connect(this.humGain)

    this.osc1 = this.ctx.createOscillator()
    this.osc1.type = "sawtooth"
    this.osc1.frequency.setValueAtTime(55, this.ctx.currentTime)
    this.osc1.connect(filter)

    this.osc2 = this.ctx.createOscillator()
    this.osc2.type = "sine"
    this.osc2.frequency.setValueAtTime(55.35, this.ctx.currentTime)
    this.osc2.connect(filter)

    // Filtered solar wind bed
    this.windGain = this.ctx.createGain()
    this.windGain.gain.setValueAtTime(0.16, this.ctx.currentTime)
    this.windGain.connect(this.masterGain)

    this.windFilter = this.ctx.createBiquadFilter()
    this.windFilter.type = "bandpass"
    this.windFilter.Q.setValueAtTime(1.5, this.ctx.currentTime)
    this.windFilter.connect(this.windGain)

    const bufferSize = 2 * this.ctx.sampleRate
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate)
    const output = noiseBuffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1
    }

    const whiteNoise = this.ctx.createBufferSource()
    whiteNoise.buffer = noiseBuffer
    whiteNoise.loop = true
    whiteNoise.connect(this.windFilter)
    whiteNoise.start(0)

    this.windLfo = this.ctx.createOscillator()
    this.windLfo.type = "sine"
    this.windLfo.frequency.setValueAtTime(0.08, this.ctx.currentTime)

    const lfoGain = this.ctx.createGain()
    lfoGain.gain.setValueAtTime(220, this.ctx.currentTime)

    this.windLfo.connect(lfoGain)
    this.windFilter.frequency.setValueAtTime(420, this.ctx.currentTime)
    lfoGain.connect(this.windFilter.frequency)

    this.windLfo.start(0)
    this.osc1.start(0)
    this.osc2.start(0)
  }

  public start() {
    if (this.isRunning) return
    this.init()
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume()
    }
    this.isRunning = true
  }

  public stop() {
    if (!this.isRunning) return
    if (this.ctx && this.ctx.state === "running") {
      void this.ctx.suspend()
    }
    this.isRunning = false
  }

  public setVolume(vol: number) {
    this.currentVolume = Math.max(0, Math.min(1, vol))
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.currentVolume, this.ctx.currentTime, 0.05)
    }
  }

  public getVolume() {
    return this.currentVolume
  }

  public playCompletionChime() {
    if (!this.isRunning || !this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const notes = [440, 554.37, 659.25] // A major triad
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = "sine"
      osc.frequency.setValueAtTime(freq, now + idx * 0.14)
      gain.gain.setValueAtTime(0.001, now + idx * 0.14)
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.05)
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 1.4)
      osc.connect(gain)
      gain.connect(this.masterGain)
      osc.start(now + idx * 0.14)
      osc.stop(now + idx * 0.14 + 1.45)
    })
  }
}

export const spaceAudio = new SpaceAudioEngine()
