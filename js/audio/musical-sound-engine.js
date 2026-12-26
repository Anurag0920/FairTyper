/**
 * FairTyper - Continuous Instrumental Background Music Engine (Phase 8.2)
 *
 * Plays original, seamless multi-instrument stereo background music loops
 * via Web Audio API AudioBufferSourceNode with smooth crossfading, typing-activity
 * tracking, inactivity fade-out, and dedicated single-track Settings previews.
 *
 * Completely independent of the fixed mechanical keyboard SoundSynthesizer.
 * 100% frontend-only, zero external dependencies, full offline PWA support.
 */

export const MUSICAL_THEMES = {
  celestial_carol: "Celestial Carol",
  dreamy_ambient: "Dreamy Ambient",
  gentle_piano_flow: "Gentle Piano Flow"
};

// Exported alias for internal consumers
export const MUSICAL_INSTRUMENTS = MUSICAL_THEMES;

export const MUSICAL_THEME_TRACKS = {
  celestial_carol: {
    id: "celestial_carol",
    name: "Celestial Carol",
    subtitle: "Warm strings, soft piano sway & delicate carol shimmer",
    url: "./assets/audio/celestial-carol.wav",
    fallbackChords: [
      [196.00, 293.66, 392.00, 493.88], // Gmaj9
      [146.83, 220.00, 329.63, 440.00]  // D/F#
    ]
  },
  dreamy_ambient: {
    id: "dreamy_ambient",
    name: "Dreamy Ambient",
    subtitle: "Spacious sustained synth pads, deep warmth & soft piano drops",
    url: "./assets/audio/dreamy-ambient.wav",
    fallbackChords: [
      [146.83, 220.00, 329.63, 369.99], // Dmaj9
      [123.47, 185.00, 277.18, 293.66]  // Bm9
    ]
  },
  gentle_piano_flow: {
    id: "gentle_piano_flow",
    name: "Gentle Piano Flow",
    subtitle: "Mellow felt-piano melody, warm bass & calm cinematic chords",
    url: "./assets/audio/gentle-piano-flow.wav",
    fallbackChords: [
      [174.61, 261.63, 329.63, 440.00], // Fmaj7
      [146.83, 220.00, 293.66, 349.23]  // Dm7
    ]
  }
};

export class MusicalSoundEngine {
  /**
   * @param {Object} options
   * @param {Function} [options.getAudioContext] - provider returning shared AudioContext
   * @param {AudioContext} [options.ctx] - direct AudioContext instance
   * @param {boolean} [options.enabled=false] - OFF by default
   * @param {string} [options.instrument="celestial_carol"]
   * @param {number} [options.volume=0.5] - 0.0 to 1.0
   * @param {number} [options.inactivityDelayMs=5000] - ms before fading down during long typing pause
   * @param {Function} [options.onPreviewChange] - callback(previewThemeId | null)
   */
  constructor(options = {}) {
    this.getAudioContext = options.getAudioContext || null;
    this.ctx = options.ctx || null;
    this.masterGain = null;

    this.enabled = options.enabled !== undefined ? !!options.enabled : false;
    this.instrument = (options.instrument && MUSICAL_THEMES[options.instrument])
      ? options.instrument
      : "celestial_carol";
    this.volume = options.volume !== undefined ? Math.max(0, Math.min(1, options.volume)) : 0.5;
    this.inactivityDelayMs = options.inactivityDelayMs || 5000;
    this.onPreviewChange = options.onPreviewChange || (() => {});

    // Playback & Buffer Cache State
    this._bufferCache = new Map();
    this._loadingPromises = new Map();
    this._trackOffsets = new Map();

    this.isPlaying = false;
    this.isPreviewing = false;
    this.previewThemeId = null;
    this._wasPlayingBeforePause = false;
    this._isFadingOutToIdle = false;

    this._playbackToken = 0;
    this._currentTrack = null; // { themeId, source, trackGain, startedAtCtxTime, startOffset, duration }
    this._retiringNodes = [];
    this.activeVoices = []; // Tracked for node lifecycle safety and testing

    // Timers
    this._inactivityTimer = null;
    this._idleFadeTimer = null;

    // Input identity deduplication
    this._lastEventId = null;
    this.acceptedActivityCount = 0;
  }

  /**
   * Initialize or resume shared Web Audio Context on user gesture.
   * @returns {AudioContext|null}
   */
  initContext() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this._ensureMasterGain();
      return this.ctx;
    }

    if (this.getAudioContext && typeof this.getAudioContext === "function") {
      const sharedCtx = this.getAudioContext();
      if (sharedCtx) {
        this.ctx = sharedCtx;
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        this._ensureMasterGain();
        return this.ctx;
      }
    }

    const AudioCtx = typeof window !== "undefined" ? (window.AudioContext || window.webkitAudioContext) : null;
    if (AudioCtx) {
      try {
        this.ctx = new AudioCtx();
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        this._ensureMasterGain();
      } catch (_) {}
    }

    return this.ctx;
  }

  _ensureMasterGain() {
    if (!this.ctx) return;
    if (!this.masterGain) {
      try {
        this.masterGain = this.ctx.createGain();
        this.masterGain.connect(this.ctx.destination);
      } catch (_) {}
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      const shouldSound = this.enabled || this.isPreviewing;
      const targetGain = shouldSound ? this.volume : 0;
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(targetGain, now);
      } catch (_) {}
    }
  }

  /**
   * Enable or disable Musical Mode independently of the fixed mechanical typing sound.
   * @param {boolean} enabled
   */
  setEnabled(enabled) {
    this.enabled = !!enabled;

    if (this.enabled) {
      this.initContext();
      this.preloadTheme(this.instrument);
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        try {
          this.masterGain.gain.cancelScheduledValues(now);
          this.masterGain.gain.setValueAtTime(this.volume, now);
        } catch (_) {}
      }
    } else {
      this._wasPlayingBeforePause = false;
      this.stopPreview();
      this.stopAllVoices();
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        try {
          this.masterGain.gain.cancelScheduledValues(now);
          this.masterGain.gain.setValueAtTime(0, now);
        } catch (_) {}
      }
    }
  }

  /**
   * Select one of the 3 musical themes cleanly.
   * If music is actively playing during typing, smoothly transitions to the new theme.
   * @param {string} themeId - 'celestial_carol' | 'dreamy_ambient' | 'gentle_piano_flow'
   */
  setInstrument(themeId) {
    if (!MUSICAL_THEMES[themeId]) return;
    const changed = this.instrument !== themeId;
    this.instrument = themeId;

    if (changed) {
      this.preloadTheme(themeId);
      if (this.isPlaying && this.enabled && !this.isPreviewing) {
        this._startThemeTrack(themeId, { isPreview: false, fadeInSec: 0.65, crossfadeOldSec: 0.45 });
      }
    }
  }

  /**
   * Set background music volume [0.0 - 1.0] independently of mechanical keyboard audio.
   * @param {number} vol
   */
  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && (this.enabled || this.isPreviewing)) {
      const now = this.ctx.currentTime;
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.volume, now);
      } catch (_) {}
    }
  }

  /**
   * Preload and decode the local stereo audio track into memory asynchronously.
   * Zero-block operation; caches decoded AudioBuffer for instant gapless playback.
   * @param {string} themeId
   * @returns {Promise<AudioBuffer|null>}
   */
  async preloadTheme(themeId) {
    const track = MUSICAL_THEME_TRACKS[themeId];
    if (!track || !this.ctx) return null;
    if (this._bufferCache.has(themeId)) {
      return this._bufferCache.get(themeId);
    }
    if (this._loadingPromises.has(themeId)) {
      return this._loadingPromises.get(themeId);
    }

    if (typeof fetch !== "function" || typeof this.ctx.decodeAudioData !== "function") {
      return null;
    }

    const promise = (async () => {
      try {
        const res = await fetch(track.url);
        if (!res || !res.ok) return null;
        const arrBuf = await res.arrayBuffer();
        const decoded = await this.ctx.decodeAudioData(arrBuf);
        if (decoded) {
          this._bufferCache.set(themeId, decoded);
        }
        return decoded || null;
      } catch (_) {
        return null;
      } finally {
        this._loadingPromises.delete(themeId);
      }
    })();

    this._loadingPromises.set(themeId, promise);
    return promise;
  }

  /**
   * Called by TypingEngine when an accepted character or spacebar occurs.
   * Does NOT trigger isolated keypress beeps/bells; instead initiates and sustains
   * continuous instrumental background music while the user is actively typing.
   * @param {string} _char
   * @param {string|number|null} [eventId=null]
   */
  playNote(_char, eventId = null) {
    if (!this.enabled || this.volume <= 0) return;

    if (eventId !== null && eventId !== undefined) {
      if (this._lastEventId === eventId) {
        return;
      }
      this._lastEventId = eventId;
    }

    this.acceptedActivityCount++;
    this.notifyTypingActivity();
  }

  /**
   * Activate or extend continuous background music in response to typing activity.
   */
  notifyTypingActivity() {
    if (this.isPreviewing) {
      this.stopPreview();
    }
    if (!this.enabled || this.volume <= 0) return;

    this.initContext();
    if (!this.ctx || !this.masterGain) return;

    this._clearInactivityTimers();
    this._scheduleInactivityFade();

    // If fading down from idle or stopped, smoothly bring the active track up
    if (!this.isPlaying || this._isFadingOutToIdle) {
      this._isFadingOutToIdle = false;
      this._startThemeTrack(this.instrument, {
        isPreview: false,
        fadeInSec: 0.75,
        crossfadeOldSec: 0.25
      });
    }
  }

  /**
   * Keep music flowing quietly on backspace without adding jarring audio cues
   */
  playBackspace(_wordDelete = false) {
    if (this.isPlaying && this.enabled && !this._isFadingOutToIdle) {
      this._clearInactivityTimers();
      this._scheduleInactivityFade();
    }
  }

  /**
   * Do not disrupt background music with dissonant musical error buzzers;
   * tactile error feedback is handled purely by SoundSynthesizer.
   */
  playError(_char) {
    // Deliberately quiet so background music remains calm and relaxing
  }

  /**
   * Graceful fade out on test completion
   */
  playCompletionChord() {
    if (!this.enabled) return;
    this._wasPlayingBeforePause = false;
    this._fadeOutAndRetireCurrent(0.95);
    this.isPlaying = false;
  }

  /**
   * Preview any of the 3 musical themes directly from Settings (without needing a typing test).
   * Ensures strictly one preview plays at a time and toggling the same theme stops preview.
   * @param {string} themeId
   */
  previewTheme(themeId) {
    if (!MUSICAL_THEMES[themeId]) return;

    if (this.isPreviewing && this.previewThemeId === themeId) {
      this.stopPreview();
      return;
    }

    this._clearInactivityTimers();
    this.initContext();
    if (!this.ctx || !this.masterGain) return;

    // Ensure masterGain is audible during preview even if Musical Mode toggle is currently off
    const now = this.ctx.currentTime;
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.volume, now);
    } catch (_) {}

    this.isPreviewing = true;
    this.previewThemeId = themeId;
    this.onPreviewChange(themeId);

    this._startThemeTrack(themeId, {
      isPreview: true,
      fadeInSec: 0.4,
      crossfadeOldSec: 0.25
    });
  }

  /**
   * Stop any active Settings preview and restore master gain policy cleanly.
   */
  stopPreview() {
    const wasPreviewing = this.isPreviewing;
    this.isPreviewing = false;
    this.previewThemeId = null;

    if (wasPreviewing) {
      this._fadeOutAndRetireCurrent(0.3);
      this.isPlaying = false;
      if (this.ctx && this.masterGain && !this.enabled) {
        const now = this.ctx.currentTime;
        try {
          this.masterGain.gain.cancelScheduledValues(now);
          this.masterGain.gain.setValueAtTime(0, now);
        } catch (_) {}
      }
      this.onPreviewChange(null);
    }
  }

  _scheduleInactivityFade() {
    this._inactivityTimer = setTimeout(() => {
      if (!this.isPlaying || this.isPreviewing || !this.enabled) return;
      this._fadeDownToIdle();
    }, this.inactivityDelayMs);
  }

  _fadeDownToIdle() {
    this._isFadingOutToIdle = true;
    const fadeSec = 2.0;
    this._saveCurrentTrackOffset();

    if (this._currentTrack && this._currentTrack.trackGain && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        this._currentTrack.trackGain.gain.cancelScheduledValues(now);
        this._currentTrack.trackGain.gain.setValueAtTime(
          Math.max(0.0001, this._currentTrack.trackGain.gain.value || 1.0),
          now
        );
        this._currentTrack.trackGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      } catch (_) {}
    }

    this._idleFadeTimer = setTimeout(() => {
      if (this._isFadingOutToIdle) {
        this._isFadingOutToIdle = false;
        this._fadeOutAndRetireCurrent(0.05);
        this.isPlaying = false;
      }
    }, Math.ceil(fadeSec * 1000) + 50);
  }

  _clearInactivityTimers() {
    if (this._inactivityTimer) {
      clearTimeout(this._inactivityTimer);
      this._inactivityTimer = null;
    }
    if (this._idleFadeTimer) {
      clearTimeout(this._idleFadeTimer);
      this._idleFadeTimer = null;
    }
  }

  _saveCurrentTrackOffset() {
    if (!this._currentTrack || !this.ctx || !this._currentTrack.duration) return;
    const elapsed = Math.max(0, this.ctx.currentTime - this._currentTrack.startedAtCtxTime);
    const offset = (this._currentTrack.startOffset + elapsed) % this._currentTrack.duration;
    this._trackOffsets.set(this._currentTrack.themeId, offset);
  }

  /**
   * Core seamless track starter: crossfades out any previous source and starts the requested theme
   */
  _startThemeTrack(themeId, { isPreview = false, fadeInSec = 0.7, crossfadeOldSec = 0.35 } = {}) {
    if (!this.ctx || !this.masterGain) return;

    this._fadeOutAndRetireCurrent(crossfadeOldSec);
    const token = ++this._playbackToken;
    this.isPlaying = true;

    const cachedBuffer = this._bufferCache.get(themeId);
    if (cachedBuffer) {
      this._mountAudioBufferSource(themeId, cachedBuffer, fadeInSec, isPreview);
      return;
    }

    // If Web Audio fetch/decode is available, load local WAV loop asynchronously
    if (typeof fetch === "function" && typeof this.ctx.decodeAudioData === "function") {
      this.preloadTheme(themeId).then((decoded) => {
        if (token !== this._playbackToken || !this.isPlaying) return;
        if (isPreview && (!this.isPreviewing || this.previewThemeId !== themeId)) return;
        if (!isPreview && !this.enabled) return;

        if (decoded) {
          this._mountAudioBufferSource(themeId, decoded, fadeInSec, isPreview);
        } else {
          this._mountWarmPadFallback(themeId, fadeInSec);
        }
      });
    } else {
      // Minimal test/fallback environment: mount warm sustained chord pad (zero bell pings)
      this._mountWarmPadFallback(themeId, fadeInSec);
    }
  }

  _mountAudioBufferSource(themeId, audioBuffer, fadeInSec, isPreview) {
    if (!this.ctx || !this.masterGain || typeof this.ctx.createBufferSource !== "function") {
      this._mountWarmPadFallback(themeId, fadeInSec);
      return;
    }

    const now = this.ctx.currentTime;
    const trackGain = this.ctx.createGain();
    trackGain.gain.setValueAtTime(0.0001, now);
    trackGain.gain.linearRampToValueAtTime(1.0, now + fadeInSec);
    trackGain.connect(this.masterGain);

    const source = this.ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.loop = true;
    source.connect(trackGain);

    const startOffset = isPreview ? 0 : (this._trackOffsets.get(themeId) || 0) % audioBuffer.duration;
    try {
      source.start(now, startOffset);
    } catch (_) {
      source.start(now);
    }

    const voice = {
      oscillators: [source],
      nodes: [trackGain],
      cleanedUp: false,
      cleanup: () => {
        if (voice.cleanedUp) return;
        voice.cleanedUp = true;
        try { source.stop(); } catch (_) {}
        try { source.disconnect(); } catch (_) {}
        try { trackGain.disconnect(); } catch (_) {}
        const idx = this.activeVoices.indexOf(voice);
        if (idx !== -1) this.activeVoices.splice(idx, 1);
      }
    };

    this.activeVoices.push(voice);
    this._currentTrack = {
      themeId,
      source,
      trackGain,
      voice,
      startedAtCtxTime: now,
      startOffset,
      duration: audioBuffer.duration
    };
  }

  /**
   * Warm sustained chord pad fallback used only when fetch/decodeAudioData is unavailable
   */
  _mountWarmPadFallback(themeId, fadeInSec) {
    if (!this.ctx || !this.masterGain) return;
    const track = MUSICAL_THEME_TRACKS[themeId] || MUSICAL_THEME_TRACKS.celestial_carol;
    const chord = track.fallbackChords[0];
    const now = this.ctx.currentTime;

    const trackGain = this.ctx.createGain();
    trackGain.gain.setValueAtTime(0.0001, now);
    trackGain.gain.linearRampToValueAtTime(0.32, now + fadeInSec);
    trackGain.connect(this.masterGain);

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(750, now);
    filter.connect(trackGain);

    const oscs = [];
    chord.forEach((freq) => {
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(filter);
      osc.start(now);
      oscs.push(osc);
    });

    const voice = {
      oscillators: oscs,
      nodes: [filter, trackGain],
      cleanedUp: false,
      cleanup: () => {
        if (voice.cleanedUp) return;
        voice.cleanedUp = true;
        oscs.forEach(o => {
          try { o.stop(); } catch (_) {}
          try { o.disconnect(); } catch (_) {}
        });
        try { filter.disconnect(); } catch (_) {}
        try { trackGain.disconnect(); } catch (_) {}
        const idx = this.activeVoices.indexOf(voice);
        if (idx !== -1) this.activeVoices.splice(idx, 1);
      }
    };

    this.activeVoices.push(voice);
    this._currentTrack = {
      themeId,
      source: null,
      trackGain,
      voice,
      startedAtCtxTime: now,
      startOffset: 0,
      duration: 24.0
    };
  }

  _fadeOutAndRetireCurrent(fadeSec = 0.35) {
    this._playbackToken++;
    if (!this._currentTrack) return;

    const retiring = this._currentTrack;
    this._currentTrack = null;
    this._saveOffsetFromRecord(retiring);

    if (fadeSec <= 0.02 || !this.ctx || !retiring.trackGain) {
      if (retiring.voice) retiring.voice.cleanup();
      return;
    }

    const now = this.ctx.currentTime;
    try {
      retiring.trackGain.gain.cancelScheduledValues(now);
      retiring.trackGain.gain.setValueAtTime(Math.max(0.0001, retiring.trackGain.gain.value || 1.0), now);
      retiring.trackGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    } catch (_) {}

    const timer = setTimeout(() => {
      if (retiring.voice) retiring.voice.cleanup();
      this._retiringNodes = this._retiringNodes.filter(id => id !== timer);
    }, Math.ceil(fadeSec * 1000) + 40);
    this._retiringNodes.push(timer);
  }

  _saveOffsetFromRecord(rec) {
    if (!rec || !this.ctx || !rec.duration) return;
    const elapsed = Math.max(0, this.ctx.currentTime - rec.startedAtCtxTime);
    const offset = (rec.startOffset + elapsed) % rec.duration;
    this._trackOffsets.set(rec.themeId, offset);
  }

  /**
   * Immediately stop and disconnect all active voices and timers safely.
   */
  stopAllVoices() {
    this._playbackToken++;
    this._clearInactivityTimers();
    this._isFadingOutToIdle = false;

    if (this._retiringNodes.length > 0) {
      this._retiringNodes.forEach(t => clearTimeout(t));
      this._retiringNodes = [];
    }

    if (this._currentTrack) {
      this._saveOffsetFromRecord(this._currentTrack);
      this._currentTrack = null;
    }

    const voices = [...this.activeVoices];
    this.activeVoices = [];
    voices.forEach(v => {
      try { v.cleanup(); } catch (_) {}
    });

    this.isPlaying = false;
  }

  /**
   * Pause background music cleanly when typing test is paused.
   */
  pause() {
    this._wasPlayingBeforePause = this.isPlaying && this.enabled && !this.isPreviewing;
    this.stopAllVoices();
  }

  /**
   * Resume AudioContext when typing test resumes; restores music smoothly if previously active.
   */
  resume() {
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (this._wasPlayingBeforePause && this.enabled && this.volume > 0) {
      this._wasPlayingBeforePause = false;
      this.notifyTypingActivity();
    }
  }
}
