/**
 * FairTyper - Web Audio API Mechanical Sound Synthesizer
 * 100% Procedural synthesis of a realistic mechanical keyboard switch.
 * Single fixed mechanical sound. Zero external audio files required. Instant low-latency response (<5ms).
 */

export class SoundSynthesizer {
  constructor(options = {}) {
    this.ctx = options.ctx || null;
    this.masterGain = null;
    this.volume = options.volume !== undefined ? options.volume : 0.5; // 0.0 to 1.0
    this.playErrorSound = true;
    this.isMuted = false;
    this.profile = "mechanical";
    this.keyCount = 0;
    this.noiseBuffer = null;
    if (this.ctx) {
      this.initContext();
    }
  }

  /**
   * Get or initialize the shared Web Audio Context
   * @returns {AudioContext|null}
   */
  getAudioContext() {
    this.initContext();
    return this.ctx;
  }

  /**
   * Initialize or resume the Web Audio Context (must be triggered by user gesture)
   */
  initContext() {
    if (!this.ctx) {
      const AudioCtx = typeof window !== "undefined" ? (window.AudioContext || window.webkitAudioContext) : null;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (!this.masterGain && this.ctx) {
      try {
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
        this.createNoiseBuffer();
      } catch (_) {}
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  /**
   * Pre-generate a white noise buffer for mechanical friction and stem impact synthesis
   */
  createNoiseBuffer() {
    if (!this.ctx || typeof this.ctx.createBuffer !== "function") return;
    try {
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.5);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    } catch (_) {}
  }

  /**
   * Clean up and disconnect audio graph nodes when source playback ends
   * @param {AudioNode} source
   * @param {...AudioNode} intermediateNodes
   */
  safeDisconnect(source, ...intermediateNodes) {
    if (!source) return;
    source.onended = () => {
      try { source.disconnect(); } catch (_) {}
      for (const node of intermediateNodes) {
        if (node) {
          try { node.disconnect(); } catch (_) {}
        }
      }
    };
  }

  /**
   * Safe no-op kept for backward compatibility with existing tests.
   * Single fixed mechanical switch is used everywhere.
   * @param {string} [_profile]
   */
  setProfile(_profile) {
    // Single fixed mechanical sound; multiple switch options removed per specification
  }

  /**
   * Set volume [0.0 - 1.0]
   * @param {number} vol
   */
  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  /**
   * Toggle mute
   * @param {boolean} [mute]
   */
  toggleMute(mute) {
    if (typeof mute === "boolean") {
      this.isMuted = mute;
    } else {
      this.isMuted = !this.isMuted;
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  /**
   * Play single fixed realistic mechanical keyboard switch sound.
   * Naturally handles standard letter keys, stabilized spacebar/enter, and backspace.
   * @param {string} key
   */
  playKey(key = "") {
    if (this.isMuted || this.volume <= 0) return;
    this.initContext();
    if (!this.ctx || !this.masterGain) return;

    const isSpace = key === " ";
    const isEnter = key === "Enter";
    const isBackspace = key === "Backspace";

    this.keyCount++;
    this.synthMechanicalSwitch(isSpace || isEnter, isBackspace);
  }

  /**
   * Single Fixed High-Quality Mechanical Switch Synthesis:
   * 1. Low bottom-out thump & plate resonance
   * 2. Bandpass-filtered plastic housing/stem clack
   * 3. Micro-transient tactile leaf snap
   * 4. Natural anti-robotic frequency jitter
   */
  synthMechanicalSwitch(heavy = false, isBackspace = false) {
    const t = this.ctx.currentTime;
    const voiceGain = this.ctx.createGain();
    const gainLevel = heavy ? 0.75 : (isBackspace ? 0.62 : 0.60);
    voiceGain.gain.setValueAtTime(gainLevel, t);
    voiceGain.connect(this.masterGain);

    // Natural micro-jitter (+-3%) so rapid typing sounds organic and realistic
    const jitter = (Math.random() * 12 - 6);

    // 1. Low frequency bottom-out thump & plate resonance
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    const baseFreq = heavy ? (105 + jitter) : (isBackspace ? 145 + jitter : 135 + jitter);
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.055);

    oscGain.gain.setValueAtTime(0.9, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(oscGain);
    oscGain.connect(voiceGain);
    osc.start(t);
    osc.stop(t + 0.065);
    this.safeDisconnect(osc, oscGain, voiceGain);

    // 2. Plastic stem impact clack (bandpass-filtered noise)
    if (this.noiseBuffer && typeof this.ctx.createBufferSource === "function") {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      const filterFreq = heavy ? (720 + jitter * 4) : (isBackspace ? 920 + jitter * 5 : 820 + jitter * 5);
      filter.frequency.setValueAtTime(filterFreq, t);
      filter.Q.setValueAtTime(4.2, t);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.85, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.038);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(voiceGain);
      noise.start(t);
      noise.stop(t + 0.045);
      this.safeDisconnect(noise, filter, noiseGain);
    }

    // 3. Crisp tactile leaf snap transient
    const snapOsc = this.ctx.createOscillator();
    const snapGain = this.ctx.createGain();
    snapOsc.type = "triangle";
    snapOsc.frequency.setValueAtTime(heavy ? 1600 : 2100 + jitter * 10, t);
    snapOsc.frequency.exponentialRampToValueAtTime(700, t + 0.015);
    snapGain.gain.setValueAtTime(0.18, t);
    snapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.018);

    snapOsc.connect(snapGain);
    snapGain.connect(voiceGain);
    snapOsc.start(t);
    snapOsc.stop(t + 0.022);
    this.safeDisconnect(snapOsc, snapGain);
  }

  /**
   * Gentle error thud/buzz
   */
  playError() {
    if (this.isMuted || !this.playErrorSound || this.volume <= 0) return;
    this.initContext();
    if (!this.ctx || !this.masterGain) return;

    const t = this.ctx.currentTime;
    const voiceGain = this.ctx.createGain();
    voiceGain.gain.setValueAtTime(0.5, t);
    voiceGain.connect(this.masterGain);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.12);

    gain.gain.setValueAtTime(0.8, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

    osc.connect(gain);
    gain.connect(voiceGain);
    osc.start(t);
    osc.stop(t + 0.14);
    this.safeDisconnect(osc, gain, voiceGain);
  }

  /**
   * Test Finished Victory Chime (Ascending arpeggio)
   */
  playVictory() {
    if (this.isMuted || this.volume <= 0) return;
    this.initContext();
    if (!this.ctx || !this.masterGain) return;

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, index) => {
      setTimeout(() => {
        this.playChime(freq, 0.45);
      }, index * 90);
    });
  }

  playChime(freq, duration = 0.5) {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.05);
    this.safeDisconnect(osc, gain);
  }
}
