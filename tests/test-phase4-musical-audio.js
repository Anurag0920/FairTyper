/**
 * FairTyper - Phase 4 Audio Verification Test Suite (Updated for Phase 8.2 Architecture)
 * Verifies:
 * 1. Musical engine is disabled by default
 * 2. Musical engine can be enabled and disabled independently of mechanical audio
 * 3. Mechanical and musical engines operate simultaneously sharing AudioContext
 * 4. Continuous instrumental themes catalog (celestial_carol, dreamy_ambient, gentle_piano_flow)
 * 5. Every accepted typing character notifies continuous playback without duplicate suppression of repeated keys
 * 6. Duplicate input event identities (same eventId) are filtered cleanly
 * 7. Volume, theme switching, and node cleanup work with zero leaks
 * 8. Timed and Zen practice pause/resume/restart/finish lifecycles work seamlessly
 */

import { MusicalSoundEngine, MUSICAL_THEMES, MUSICAL_THEME_TRACKS } from "../js/audio/musical-sound-engine.js";
import { SoundSynthesizer } from "../js/audio/sound-synthesizer.js";
import { TypingEngine } from "../js/engine/typing-engine.js";
import { DEFAULT_SETTINGS } from "../js/storage/local-storage.js";

global.requestAnimationFrame = (fn) => setTimeout(fn, 16);
global.cancelAnimationFrame = (id) => clearTimeout(id);
if (!global.performance) {
  global.performance = { now: () => Date.now() };
}

class MockAudioParam {
  constructor(initialVal = 1) {
    this.value = initialVal;
    this.events = [];
  }
  setValueAtTime(val, t) {
    this.value = val;
    this.events.push({ type: "setValueAtTime", val, t });
  }
  linearRampToValueAtTime(val, t) {
    this.value = val;
    this.events.push({ type: "linearRampToValueAtTime", val, t });
  }
  exponentialRampToValueAtTime(val, t) {
    this.value = val;
    this.events.push({ type: "exponentialRampToValueAtTime", val, t });
  }
  cancelScheduledValues(t) {
    this.events.push({ type: "cancelScheduledValues", t });
  }
}

class MockAudioNode {
  constructor() {
    this.connections = [];
    this.isDisconnected = false;
  }
  connect(dest) {
    this.connections.push(dest);
    this.isDisconnected = false;
  }
  disconnect() {
    this.connections = [];
    this.isDisconnected = true;
  }
}

class MockGainNode extends MockAudioNode {
  constructor(initialGain = 1) {
    super();
    this.gain = new MockAudioParam(initialGain);
  }
}

class MockBiquadFilterNode extends MockAudioNode {
  constructor() {
    super();
    this.frequency = new MockAudioParam(1000);
    this.Q = new MockAudioParam(1);
    this.type = "lowpass";
  }
}

class MockOscillatorNode extends MockAudioNode {
  constructor() {
    super();
    this.type = "sine";
    this.frequency = new MockAudioParam(440);
    this.started = false;
    this.stopped = false;
    this.onended = null;
  }
  start(t = 0) {
    this.started = true;
    this.startTime = t;
  }
  stop(t = 0) {
    this.stopped = true;
    this.stopTime = t;
    if (typeof this.onended === "function") this.onended();
  }
}

class MockAudioContext {
  constructor() {
    this.currentTime = 0;
    this.sampleRate = 44100;
    this.state = "running";
    this.destination = new MockAudioNode();
    this.createdNodes = [];
  }
  createGain() {
    const node = new MockGainNode();
    this.createdNodes.push(node);
    return node;
  }
  createOscillator() {
    const node = new MockOscillatorNode();
    this.createdNodes.push(node);
    return node;
  }
  createBiquadFilter() {
    const node = new MockBiquadFilterNode();
    this.createdNodes.push(node);
    return node;
  }
  createBuffer(channels, length, rate) {
    return {
      numberOfChannels: channels,
      length,
      sampleRate: rate,
      getChannelData: () => new Float32Array(length)
    };
  }
  async resume() {
    this.state = "running";
  }
}

global.AudioContext = MockAudioContext;
global.window = { AudioContext: MockAudioContext };

class MockClassList {
  constructor() { this.classes = new Set(); }
  add(...c) { c.forEach(x => this.classes.add(x)); }
  remove(...c) { c.forEach(x => this.classes.delete(x)); }
  contains(c) { return this.classes.has(c); }
}

class MockElement {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.classList = new MockClassList();
    this.children = [];
    this.parentElement = null;
    this.dataset = {};
    this.textContent = "";
    this.style = {};
  }
  appendChild(child) {
    if (child._isFragment) {
      child.children.forEach(c => {
        c.parentElement = this;
        this.children.push(c);
      });
      child.children = [];
      return child;
    }
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) {
      child.parentElement = null;
      this.children.splice(idx, 1);
    }
    return child;
  }
  querySelector(sel) {
    if (sel.startsWith(".")) {
      const cls = sel.slice(1);
      return this.children.find(c => c.classList.contains(cls)) || null;
    }
    if (sel.includes("data-char-index")) {
      const match = sel.match(/data-char-index="(\d+)"/);
      if (match) return this.children.find(c => c.dataset.charIndex === match[1]) || null;
    }
    return null;
  }
  scrollTo() {}
}

global.document = {
  createElement: (tag) => new MockElement(tag),
  createDocumentFragment: () => {
    const f = new MockElement("fragment");
    f._isFragment = true;
    return f;
  }
};

let passed = 0;
let failed = 0;

function assert(cond, msg, details = "") {
  if (cond) {
    console.log(`  ✓ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${msg} ${details}`);
    failed++;
  }
}

console.log("\n=== FAIRTYPER PHASE 4 VERIFICATION TESTS ===\n");

// TEST 1: Musical Engine Disabled by Default
console.log("--- TEST 1: Musical Engine is Disabled by Default ---");
{
  const engine = new MusicalSoundEngine();
  assert(engine.enabled === false, "MusicalSoundEngine.enabled is strictly false by default");
  assert(DEFAULT_SETTINGS.musicalTyping === false, "LocalStorage DEFAULT_SETTINGS.musicalTyping is false");
  assert(engine.volume === 0.5, `Default volume is 0.5 (got ${engine.volume})`);
  assert(engine.instrument === "celestial_carol", `Default instrument is 'celestial_carol' (got '${engine.instrument}')`);

  const sharedCtx = new MockAudioContext();
  engine.ctx = sharedCtx;
  engine.playNote("a");
  assert(engine.isPlaying === false, "Music does not play while engine is disabled");
  assert(engine.activeVoices.length === 0, "Zero active voices while engine is disabled");
}

// TEST 2: Independent Enable / Disable Controls
console.log("\n--- TEST 2: Independent Enable and Disable Controls ---");
{
  const sharedCtx = new MockAudioContext();
  const synth = new SoundSynthesizer({ ctx: sharedCtx });
  const musical = new MusicalSoundEngine({ ctx: sharedCtx });

  synth.initContext();
  musical.initContext();

  assert(!synth.isMuted, "Mechanical sound synth is unmuted");
  assert(!musical.enabled, "Musical typing is disabled");

  musical.setEnabled(true);
  assert(musical.enabled === true, "Musical typing enabled");
  assert(musical.masterGain.gain.value === musical.volume, `Musical master gain set to volume (${musical.volume})`);
  assert(!synth.isMuted, "Mechanical synth remains unmuted when musical typing is enabled");

  synth.toggleMute(true);
  assert(synth.isMuted === true, "Mechanical synth is now muted");
  assert(musical.enabled === true, "Musical typing remains enabled when mechanical synth is muted");
  assert(musical.masterGain.gain.value === musical.volume, "Musical gain unchanged by mechanical mute");

  musical.setEnabled(false);
  assert(musical.enabled === false, "Musical typing disabled");
  assert(musical.masterGain.gain.value === 0, "Musical master gain clamped to 0");
  assert(synth.isMuted === true, "Mechanical synth remains unchanged when musical typing is toggled");

  synth.toggleMute(false);
  musical.setEnabled(true);
  assert(!synth.isMuted, "Mechanical synth unmuted");
  assert(musical.enabled, "Musical typing enabled");
  musical.stopAllVoices();
}

// TEST 3: Simultaneous Playback of Both Engines
console.log("\n--- TEST 3: Simultaneous Playback of Both Engines ---");
{
  const sharedCtx = new MockAudioContext();
  const synth = new SoundSynthesizer({ ctx: sharedCtx });
  const musical = new MusicalSoundEngine({ ctx: sharedCtx, enabled: true });

  synth.initContext();
  musical.initContext();

  const wordsContainer = new MockElement("div");
  const engine = new TypingEngine({
    wordsContainer,
    caretManager: { show: () => {}, hide: () => {}, updatePosition: () => {} },
    soundSynth: synth,
    musicalEngine: musical
  });

  engine.loadTest(["simultaneous"], { mode: "words", modeParam: 1 });

  let mechanicalPlayed = 0;
  let musicalActivity = 0;

  const origSynthPlay = synth.playKey.bind(synth);
  synth.playKey = (k) => { mechanicalPlayed++; origSynthPlay(k); };

  const origMusicPlay = musical.playNote.bind(musical);
  musical.playNote = (c, id) => { musicalActivity++; origMusicPlay(c, id); };

  engine.handleCharacterInput("s");
  engine.handleCharacterInput("i");
  engine.handleCharacterInput("m");

  assert(mechanicalPlayed === 3, `Mechanical synth received 3 key triggers (got ${mechanicalPlayed})`);
  assert(musicalActivity === 3, `Musical engine received 3 typing activity calls (got ${musicalActivity})`);
  assert(musical.isPlaying === true, "Musical engine actively playing continuous background music");
  assert(musical.activeVoices.length > 0, "Audio nodes created and active in shared AudioContext");

  musical.stopAllVoices();
  engine.timer.reset();
}

// TEST 4: Themes & Tracks Catalog
console.log("\n--- TEST 4: Musical Themes Catalog Integrity ---");
{
  const themeKeys = Object.keys(MUSICAL_THEMES);
  assert(themeKeys.length === 3, `Exactly 3 musical themes defined (got ${themeKeys.length})`);
  themeKeys.forEach(k => {
    const track = MUSICAL_THEME_TRACKS[k];
    assert(Boolean(track && track.url && Array.isArray(track.fallbackChords)),
      `Theme '${k}' has valid track configuration`);
  });
}

// TEST 5: Duplicate Event Prevention & Repeated Character Activity
console.log("\n--- TEST 5: Duplicate Event Prevention & Repeated Characters ---");
{
  const sharedCtx = new MockAudioContext();
  const musical = new MusicalSoundEngine({ ctx: sharedCtx, enabled: true });
  musical.initContext();

  musical.playNote("k", 101);
  musical.playNote("k", 101); // Duplicate eventId
  assert(musical.acceptedActivityCount === 1, `Exact duplicate eventId 101 rejected (count: ${musical.acceptedActivityCount})`);

  // Consecutive identical characters must each register typing activity
  const wordsContainer = new MockElement("div");
  const engine = new TypingEngine({
    wordsContainer,
    caretManager: { show: () => {}, hide: () => {}, updatePosition: () => {} },
    musicalEngine: musical
  });

  engine.loadTest(["ball", "look", "end"], { mode: "words", modeParam: 3 });
  const before = musical.acceptedActivityCount;
  "ball".split("").forEach(ch => engine.handleCharacterInput(ch));
  assert(musical.acceptedActivityCount === before + 4, "Word 'ball' with double 'll' registered all 4 typing events");

  engine.handleSpacebar();
  "look".split("").forEach(ch => engine.handleCharacterInput(ch));
  assert(musical.acceptedActivityCount === before + 9, "Space + 'look' with double 'oo' registered all events");

  musical.stopAllVoices();
  engine.timer.reset();
}

// TEST 6: Volume & Theme Switching
console.log("\n--- TEST 6: Volume and Theme Switching ---");
{
  const sharedCtx = new MockAudioContext();
  const musical = new MusicalSoundEngine({ ctx: sharedCtx, enabled: true });
  musical.initContext();

  musical.setVolume(0.8);
  assert(musical.volume === 0.8, `Volume updated to 0.8 (got ${musical.volume})`);
  assert(musical.masterGain.gain.value === 0.8, `Master gain updated to 0.8`);

  musical.setVolume(1.5);
  assert(musical.volume === 1.0, "Volume clamped to 1.0 max");

  musical.setVolume(-0.2);
  assert(musical.volume === 0.0, "Volume clamped to 0.0 min");

  musical.setVolume(0.7);
  ["celestial_carol", "dreamy_ambient", "gentle_piano_flow"].forEach(themeId => {
    musical.setInstrument(themeId);
    assert(musical.instrument === themeId, `Theme switched cleanly to '${themeId}'`);
  });

  musical.stopAllVoices();
}

// TEST 7: AudioContext Reuse & Clean Node Teardown
console.log("\n--- TEST 7: AudioContext Reuse & Node Cleanup ---");
{
  const sharedCtx = new MockAudioContext();
  const synth = new SoundSynthesizer({ ctx: sharedCtx });
  const musical = new MusicalSoundEngine({ getAudioContext: () => synth.getAudioContext(), enabled: true });

  const ctxFromSynth = synth.getAudioContext();
  const ctxFromMusical = musical.initContext();
  assert(ctxFromSynth === ctxFromMusical, "Both engines share exact same AudioContext instance");

  musical.playNote("a", 1);
  assert(musical.activeVoices.length === 1, "Background music voice active");
  const voiceRef = musical.activeVoices[0];

  musical.stopAllVoices();
  assert(musical.activeVoices.length === 0, "stopAllVoices() cleared active voices");
  assert(voiceRef.cleanedUp === true, "Audio nodes cleanly disconnected on stop");

  voiceRef.cleanup();
  assert(true, "Idempotent second cleanup() call executed safely");
}

// TEST 8: Timed & Zen Practice Pause / Resume / Finish Lifecycle
console.log("\n--- TEST 8: Timed & Zen Practice Lifecycle ---");
{
  const sharedCtx = new MockAudioContext();
  const synth = new SoundSynthesizer({ ctx: sharedCtx });
  const musical = new MusicalSoundEngine({ ctx: sharedCtx, enabled: true });
  synth.initContext();
  musical.initContext();

  let victoryCount = 0;
  let completionCallCount = 0;
  synth.playVictory = () => victoryCount++;
  const origComplete = musical.playCompletionChord.bind(musical);
  musical.playCompletionChord = () => {
    completionCallCount++;
    origComplete();
  };

  const wordsContainer = new MockElement("div");
  const engine = new TypingEngine({
    wordsContainer,
    caretManager: { show: () => {}, hide: () => {}, updatePosition: () => {} },
    soundSynth: synth,
    musicalEngine: musical
  });

  engine.loadTest(["zen", "peace"], { mode: "zen" });
  engine.handleCharacterInput("z");
  assert(musical.isPlaying === true, "Music started playing on first keystroke");

  engine.pause();
  assert(engine.state === "paused", "Session paused");
  assert(musical.isPlaying === false && musical.activeVoices.length === 0, "Music paused cleanly on session pause");

  engine.resume();
  assert(engine.state === "running", "Session resumed");
  assert(musical.isPlaying === true, "Music resumed naturally upon session resume");

  engine.finishTest();
  assert(victoryCount === 1, "Mechanical victory cue played once");
  assert(completionCallCount === 1, "Musical completion fade triggered once");
  assert(musical.isPlaying === false, "Music fades down on test completion");

  engine.finishTest();
  assert(completionCallCount === 1, "Duplicate finishTest() is idempotent");

  musical.stopAllVoices();
  engine.timer.reset();
}

console.log("\n========================================");
console.log(`TOTAL PHASE 4 TESTS: ${passed + failed}`);
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${failed}`);
console.log("========================================\n");

process.exit(failed > 0 ? 1 : 0);
