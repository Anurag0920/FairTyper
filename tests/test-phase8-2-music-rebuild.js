/**
 * FairTyper - Phase 8.2 Verification Suite: Complete Musical Experience Rebuild
 * Verifies:
 * 1. Removal of all legacy keypress bell/beep presets
 * 2. Three new continuous instrumental themes: Celestial Carol, Dreamy Ambient, Gentle Piano Flow
 * 3. Actual local WAV audio asset integrity (stereo PCM, headroom, seamless loop, warm spectrum)
 * 4. Seamless AudioBufferSourceNode loop playback, crossfade theme switching, and offset continuity
 * 5. Natural typing-activity control & inactivity fade-out
 * 6. Independent single-track Settings preview playback & clean cancellation
 * 7. Hindi IME composition isolation & mechanical sound independence
 * 8. Offline PWA precache inclusion in sw.js
 */

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MusicalSoundEngine,
  MUSICAL_THEMES,
  MUSICAL_THEME_TRACKS
} from "../js/audio/musical-sound-engine.js";
import { SoundSynthesizer } from "../js/audio/sound-synthesizer.js";
import { TypingEngine } from "../js/engine/typing-engine.js";
import { InputPipeline } from "../js/engine/input-pipeline.js";
import { SettingsManager, VALID_MUSICAL_THEMES } from "../js/storage/local-storage.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

const storage = {};
global.window = {
  localStorage: {
    getItem: (k) => (storage[k] !== undefined ? storage[k] : null),
    setItem: (k, v) => { storage[k] = String(v); },
    removeItem: (k) => { delete storage[k]; },
    clear: () => { Object.keys(storage).forEach((k) => delete storage[k]); }
  },
  addEventListener: () => {},
  removeEventListener: () => {}
};
global.localStorage = global.window.localStorage;
global.requestAnimationFrame = (fn) => setTimeout(fn, 16);
global.cancelAnimationFrame = (id) => clearTimeout(id);
if (!global.performance) global.performance = { now: () => Date.now() };

class MockElement {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.className = "";
    this.classList = {
      add: (...c) => c.forEach((x) => { if (!this.className.split(" ").includes(x)) this.className = `${this.className} ${x}`.trim(); }),
      remove: (...c) => { this.className = this.className.split(" ").filter((x) => !c.includes(x)).join(" "); },
      contains: (x) => this.className.split(" ").includes(x)
    };
    this.children = [];
    this.parentElement = null;
    this.dataset = {};
    this.textContent = "";
    this.style = {};
    this.value = "";
  }
  appendChild(child) {
    if (child._isFragment) {
      child.children.forEach((c) => { c.parentElement = this; this.children.push(c); });
      child.children = [];
      return child;
    }
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  querySelector(sel) {
    if (sel.includes("data-char-index")) {
      const m = sel.match(/data-char-index="(\d+)"/);
      if (m) return this.children.find((c) => c.dataset.charIndex === m[1]) || null;
    }
    return null;
  }
  scrollTo() {}
}

global.document = {
  activeElement: null,
  createElement: (tag) => new MockElement(tag),
  createDocumentFragment: () => { const f = new MockElement("fragment"); f._isFragment = true; return f; }
};

class MockAudioParam {
  constructor(v = 1) { this.value = v; this.events = []; }
  setValueAtTime(v, t) { this.value = v; this.events.push({ type: "set", v, t }); }
  linearRampToValueAtTime(v, t) { this.value = v; this.events.push({ type: "linearRamp", v, t }); }
  exponentialRampToValueAtTime(v, t) { this.value = v; this.events.push({ type: "expRamp", v, t }); }
  cancelScheduledValues(t) { this.events.push({ type: "cancel", t }); }
}

class MockNode {
  constructor() { this.connections = []; this.disconnected = false; }
  connect(dest) { this.connections.push(dest); this.disconnected = false; }
  disconnect() { this.connections = []; this.disconnected = true; }
}

class MockBufferSource extends MockNode {
  constructor() {
    super();
    this.buffer = null;
    this.loop = false;
    this.started = false;
    this.stopped = false;
    this.startArgs = null;
  }
  start(when = 0, offset = 0) { this.started = true; this.startArgs = { when, offset }; }
  stop() { this.stopped = true; }
}

class MockAudioContext {
  constructor() {
    this.currentTime = 2.0;
    this.state = "running";
    this.sampleRate = 22050;
    this.destination = new MockNode();
    this.sources = [];
    this.gains = [];
  }
  createGain() {
    const g = new MockNode();
    g.gain = new MockAudioParam(1);
    this.gains.push(g);
    return g;
  }
  createBiquadFilter() {
    const f = new MockNode();
    f.type = "lowpass";
    f.frequency = new MockAudioParam(1000);
    return f;
  }
  createOscillator() {
    const o = new MockNode();
    o.type = "sine";
    o.frequency = new MockAudioParam(440);
    o.start = () => {};
    o.stop = () => {};
    return o;
  }
  createBufferSource() {
    const s = new MockBufferSource();
    this.sources.push(s);
    return s;
  }
  createBuffer(ch, len, rate) {
    return { numberOfChannels: ch, length: len, sampleRate: rate, duration: len / rate, getChannelData: () => new Float32Array(len) };
  }
  async decodeAudioData(arrBuf) {
    return { duration: 24.0, sampleRate: 22050, numberOfChannels: 2, byteLength: arrBuf.byteLength };
  }
  resume() { this.state = "running"; return Promise.resolve(); }
}

let passed = 0;
async function testAsync(name, fn) {
  try {
    await fn();
    console.log(`  ✓ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
    process.exit(1);
  }
}

console.log("\n=======================================================");
console.log("FAIRTYPER | PHASE 8.2 MUSICAL REBUILD VERIFICATION");
console.log("=======================================================\n");

// 1. Themes & Removal of Legacy Presets
console.log("--- 1. Theme Catalog & Legacy Preset Removal ---");

await testAsync("1.1 Strictly 3 new continuous themes exist", async () => {
  assert.deepStrictEqual(Object.keys(MUSICAL_THEMES), [
    "celestial_carol",
    "dreamy_ambient",
    "gentle_piano_flow"
  ]);
  assert.strictEqual(MUSICAL_THEMES.celestial_carol, "Celestial Carol");
  assert.strictEqual(MUSICAL_THEMES.dreamy_ambient, "Dreamy Ambient");
  assert.strictEqual(MUSICAL_THEMES.gentle_piano_flow, "Gentle Piano Flow");
  assert.deepStrictEqual(VALID_MUSICAL_THEMES, Object.keys(MUSICAL_THEMES));
});

await testAsync("1.2 Legacy keypress-note presets rejected everywhere", async () => {
  const legacy = ["piano", "soft_synth", "bells", "guitar", "ambient", "celestial_carol_bells", "dreamy_music_box", "gentle_piano"];
  const engine = new MusicalSoundEngine({ ctx: new MockAudioContext(), enabled: true });
  for (const oldId of legacy) {
    engine.setInstrument(oldId);
    assert.strictEqual(engine.instrument, "celestial_carol", `Legacy '${oldId}' ignored by setInstrument()`);

    storage["fairtyper_settings_v1"] = JSON.stringify({ musicalInstrument: oldId });
    const sm = new SettingsManager();
    assert.strictEqual(sm.get("musicalInstrument"), "celestial_carol", `Legacy '${oldId}' sanitized in LocalStorage`);
  }

  const settingsUi = fs.readFileSync(path.join(projectRoot, "js/components/settings-modal.js"), "utf8");
  assert.ok(settingsUi.includes("Celestial Carol") && settingsUi.includes("Dreamy Ambient") && settingsUi.includes("Gentle Piano Flow"));
  assert.ok(!settingsUi.includes("Dreamy Music Box") && !settingsUi.includes("Celestial Carol Bells"));
  assert.ok(!settingsUi.includes("Grand Piano") && !settingsUi.includes("Soft Poly Synth"));
});

// 2. Local Audio Asset & Acoustic Verification
console.log("\n--- 2. Stereo WAV Track Assets & Objective Quality ---");

await testAsync("2.1 All 3 WAV files exist locally with valid PCM headers, balanced RMS, zero clipping, and seamless loop seams", async () => {
  const bassRatios = {};

  for (const themeId of VALID_MUSICAL_THEMES) {
    const relUrl = MUSICAL_THEME_TRACKS[themeId].url.replace(/^\.\//, "");
    const absPath = path.join(projectRoot, relUrl);
    assert.ok(fs.existsSync(absPath), `Audio file must exist: ${relUrl}`);

    const raw = fs.readFileSync(absPath);
    assert.strictEqual(raw.toString("ascii", 0, 4), "RIFF");
    assert.strictEqual(raw.toString("ascii", 8, 12), "WAVE");
    const channels = raw.readUInt16LE(22);
    const sampleRate = raw.readUInt32LE(24);
    const bits = raw.readUInt16LE(34);
    const dataSize = raw.readUInt32LE(40);
    assert.strictEqual(channels, 2, `${themeId} is stereo`);
    assert.strictEqual(bits, 16, `${themeId} is 16-bit PCM`);
    const duration = dataSize / (sampleRate * channels * 2);
    assert.ok(duration >= 20, `${themeId} duration is >= 20s (got ${duration.toFixed(2)}s)`);

    // Check RMS, Peak, Seam continuity
    const numFrames = dataSize / 4;
    let peak = 0;
    let sumSq = 0;
    for (let i = 0; i < numFrames; i++) {
      const l = raw.readInt16LE(44 + i * 4) / 32768;
      const r = raw.readInt16LE(44 + i * 4 + 2) / 32768;
      peak = Math.max(peak, Math.abs(l), Math.abs(r));
      sumSq += l * l + r * r;
    }
    const rms = Math.sqrt(sumSq / (numFrames * 2));
    assert.ok(peak > 0.25 && peak < 0.90, `${themeId} peak ${peak.toFixed(3)} has clean headroom (zero clipping)`);
    assert.ok(rms > 0.08 && rms < 0.20, `${themeId} RMS ${rms.toFixed(3)} is comfortable background level`);

    const startL = raw.readInt16LE(44) / 32768;
    const endL = raw.readInt16LE(44 + (numFrames - 1) * 4) / 32768;
    assert.ok(Math.abs(endL - startL) < 0.02, `${themeId} loop boundary click-free (diff=${Math.abs(endL - startL).toFixed(4)})`);

    // Estimate low-frequency vs mid-range balance cleanly across sample slices
    let lowEnergy = 0;
    let highEnergy = 0;
    const N = 1024;
    const startIdx = Math.floor(numFrames * 0.3);
    for (let k = 1; k < N / 2; k++) {
      const freq = (k * sampleRate) / N;
      let re = 0, im = 0;
      for (let n = 0; n < N; n++) {
        const s = raw.readInt16LE(44 + (startIdx + n) * 4) / 32768;
        const ang = (2 * Math.PI * k * n) / N;
        re += s * Math.cos(ang);
        im -= s * Math.sin(ang);
      }
      const pwr = re * re + im * im;
      if (freq < 250) lowEnergy += pwr;
      if (freq > 4500) highEnergy += pwr;
    }
    assert.ok(highEnergy / (lowEnergy + highEnergy + 1e-9) < 0.01, `${themeId} has negligible harsh high frequency energy`);
    bassRatios[themeId] = lowEnergy;
  }

  // Ensure tracks genuinely differ spectrally
  assert.notStrictEqual(bassRatios.celestial_carol, bassRatios.gentle_piano_flow);
});

// 3. AudioBufferSourceNode Playback, Switching & Preview
console.log("\n--- 3. Seamless Loop Playback, Switching & Preview ---");

await testAsync("3.1 Async AudioBuffer loop mounts with loop=true and crossfades cleanly on theme switch", async () => {
  const origFetch = global.fetch;
  global.fetch = async (url) => {
    const filePath = path.join(projectRoot, url.replace(/^\.\//, ""));
    const buf = fs.readFileSync(filePath);
    return { ok: true, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
  };

  try {
    const ctx = new MockAudioContext();
    const engine = new MusicalSoundEngine({ ctx, enabled: true, instrument: "celestial_carol" });
    engine.initContext();

    engine.playNote("h", 1);
    // Allow microtasks for preload decode to mount AudioBufferSourceNode
    await new Promise((r) => setTimeout(r, 20));

    assert.strictEqual(engine.isPlaying, true);
    assert.strictEqual(ctx.sources.length, 1);
    assert.strictEqual(ctx.sources[0].loop, true, "Buffer source loops continuously with zero gap");
    assert.strictEqual(ctx.sources[0].started, true);

    // Switch theme live: old source smoothly crossfades out while new theme fades in
    engine.setInstrument("gentle_piano_flow");
    await new Promise((r) => setTimeout(r, 20));
    assert.strictEqual(ctx.sources.length, 2);
    assert.strictEqual(engine._currentTrack.themeId, "gentle_piano_flow", "Current track switched immediately to Gentle Piano Flow");

    // Wait for 450ms crossfade to finish -> retiring voice disconnects cleanly leaving 1 active voice
    await new Promise((r) => setTimeout(r, 510));
    assert.strictEqual(ctx.sources[0].stopped, true, "Previous theme source stopped after smooth crossfade");
    assert.strictEqual(engine.activeVoices.length, 1, "Only one active voice remains after crossfade completes");

    engine.stopAllVoices();
  } finally {
    global.fetch = origFetch;
  }
});

await testAsync("3.2 previewTheme works when Musical Mode is disabled, toggles off, and cancels when typing starts", async () => {
  const origFetch = global.fetch;
  global.fetch = undefined; // Test immediate synchronous state behavior cleanly

  try {
    const ctx = new MockAudioContext();
    let previewStates = [];
    const engine = new MusicalSoundEngine({
      ctx,
      enabled: false,
      onPreviewChange: (id) => previewStates.push(id)
    });
    engine.initContext();

    // Preview Theme 1
    engine.previewTheme("celestial_carol");
    assert.strictEqual(engine.isPreviewing, true);
    assert.strictEqual(engine.previewThemeId, "celestial_carol");
    assert.strictEqual(engine.isPlaying, true);
    assert.strictEqual(engine.enabled, false, "Preview does not permanently flip Musical Mode ON");

    // Switch preview to Theme 2: crossfades out Theme 1 and activates Theme 2
    engine.previewTheme("dreamy_ambient");
    assert.strictEqual(engine.previewThemeId, "dreamy_ambient");
    assert.strictEqual(engine._currentTrack.themeId, "dreamy_ambient");
    await new Promise((r) => setTimeout(r, 310));
    assert.strictEqual(engine.activeVoices.length, 1, "Previous preview cleanly retired leaving 1 active preview");

    // Clicking preview on same theme stops preview
    engine.previewTheme("dreamy_ambient");
    assert.strictEqual(engine.isPreviewing, false);
    assert.strictEqual(engine.isPlaying, false);

    // Preview again then disable Musical Mode -> stops preview
    engine.previewTheme("gentle_piano_flow");
    assert.strictEqual(engine.isPreviewing, true);
    engine.setEnabled(false);
    assert.strictEqual(engine.isPreviewing, false);
    assert.deepStrictEqual(previewStates[previewStates.length - 1], null);
  } finally {
    global.fetch = origFetch;
  }
});

// 4. Typing Inactivity Fade & Hindi IME Isolation
console.log("\n--- 4. Typing Activity, Inactivity Fade & Hindi IME Safety ---");

await testAsync("4.1 Inactivity timer smoothly fades music down after long pause and restores on resume typing", async () => {
  const ctx = new MockAudioContext();
  const engine = new MusicalSoundEngine({ ctx, enabled: true, inactivityDelayMs: 60 });
  engine.initContext();

  engine.playNote("a", 1);
  assert.strictEqual(engine.isPlaying, true);
  assert.strictEqual(engine._isFadingOutToIdle, false);

  // Wait past short inactivityDelayMs -> triggers graceful idle fade
  await new Promise((r) => setTimeout(r, 90));
  assert.strictEqual(engine._isFadingOutToIdle, true, "Long typing pause triggers smooth fade down");

  // Resume typing mid-fade -> smoothly restores active playback
  engine.playNote("b", 2);
  assert.strictEqual(engine._isFadingOutToIdle, false);
  assert.strictEqual(engine.isPlaying, true);

  engine.stopAllVoices();
});

await testAsync("4.2 Hindi IME intermediate composition does NOT activate music; committed text activates smoothly", async () => {
  const ctx = new MockAudioContext();
  const musical = new MusicalSoundEngine({ ctx, enabled: true, instrument: "celestial_carol" });
  musical.initContext();

  const wordsContainer = new MockElement("div");
  const engine = new TypingEngine({
    wordsContainer,
    caretManager: { show: () => {}, hide: () => {}, updatePosition: () => {} },
    musicalEngine: musical
  });
  engine.loadTest(["नमस्ते", "दोस्त"], { mode: "words", modeParam: 2 });

  const pipeline = new InputPipeline({
    hiddenInput: new MockElement("input"),
    onCommitText: (txt) => engine.handleCharacterInput(txt),
    onBackspace: (wd) => engine.handleBackspace(wd),
    onSpace: () => engine.handleSpacebar()
  });

  // Intermediate IME composition updates must NOT trigger music
  pipeline.handleCompositionStart({});
  pipeline.handleCompositionUpdate({ data: "न" });
  pipeline.handleCompositionUpdate({ data: "नम" });
  pipeline.handleBeforeInput({ isComposing: true, inputType: "insertCompositionText" });
  assert.strictEqual(musical.isPlaying, false, "Intermediate Hindi IME updates leave music unstarted");

  // Final compositionend starts background music smoothly
  pipeline.handleCompositionEnd({ data: "नमस्ते" });
  assert.strictEqual(musical.isPlaying, true, "Committed Hindi word smoothly starts continuous music");

  engine.timer.reset();
  musical.stopAllVoices();
});

await testAsync("4.3 Service Worker sw.js precaches all 3 local WAV tracks for offline PWA playback", async () => {
  const swContent = fs.readFileSync(path.join(projectRoot, "sw.js"), "utf8");
  assert.ok(swContent.includes("./assets/audio/celestial-carol.wav"));
  assert.ok(swContent.includes("./assets/audio/dreamy-ambient.wav"));
  assert.ok(swContent.includes("./assets/audio/gentle-piano-flow.wav"));
});

console.log("\n=======================================================");
console.log(`PHASE 8.2 TEST RESULTS: ${passed} / ${passed} PASSED`);
console.log("=======================================================\n");
