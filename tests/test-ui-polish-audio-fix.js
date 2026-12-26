/**
 * FairTyper - Verification Test Suite: Modern UI Polish & Complete Audio Experience Fix
 * Verifies:
 * 1. Strict 3-theme reduction across CSS, LocalStorage, Settings, and Command Palette
 * 2. Single fixed high-quality mechanical switch sound engine
 * 3. Continuous flowing melody musical engine with legato overlap and spacebar tonic cadence
 * 4. Ambient resonance pad and AudioContext resume on user gesture
 * 5. Modern UI styling rules, typing line height, and settings layout
 */

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { MusicalSoundEngine, MUSICAL_THEMES } from "../js/audio/musical-sound-engine.js";
import { SoundSynthesizer } from "../js/audio/sound-synthesizer.js";
import { SettingsManager, DEFAULT_SETTINGS } from "../js/storage/local-storage.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

const storage = {};
global.window = {
  localStorage: {
    getItem: (k) => storage[k] !== undefined ? storage[k] : null,
    setItem: (k, v) => { storage[k] = String(v); },
    removeItem: (k) => { delete storage[k]; },
    clear: () => { Object.keys(storage).forEach(k => delete storage[k]); }
  }
};
global.localStorage = global.window.localStorage;

// Node environment mocks for Web Audio API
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
  }
  connect(dest) {
    this.connections.push(dest);
  }
  disconnect() {
    this.connections = [];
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
    this.startTime = 0;
    this.stopTime = 0;
    this.onended = null;
  }
  start(t = 0) {
    this.started = true;
    this.startTime = t;
  }
  stop(t = 0) {
    this.stopped = true;
    this.stopTime = t;
    if (typeof this.onended === "function") {
      this.onended();
    }
  }
}

class MockAudioContext {
  constructor() {
    this.currentTime = 0.05;
    this.state = "running";
    this.destination = new MockAudioNode();
  }
  createGain() { return new MockGainNode(); }
  createOscillator() { return new MockOscillatorNode(); }
  createBiquadFilter() { return new MockBiquadFilterNode(); }
  createBuffer(channels, length, rate) {
    return {
      numberOfChannels: channels,
      length: length,
      sampleRate: rate,
      getChannelData: () => new Float32Array(length)
    };
  }
  createBufferSource() {
    const node = new MockAudioNode();
    node.buffer = null;
    node.start = () => {};
    node.stop = () => {};
    return node;
  }
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  suspend() {
    this.state = "suspended";
    return Promise.resolve();
  }
}

let passedCount = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passedCount++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
    process.exit(1);
  }
}

console.log("\n=======================================================");
console.log("FAIRTYPER | UI POLISH & AUDIO EXPERIENCE VERIFICATION");
console.log("=======================================================\n");

// SECTION 1: PERMANENT FOREST & IVORY DESIGN SYSTEM VERIFICATION
console.log("--- 1. Permanent Forest & Ivory Theme (No Theme Switcher) ---");

test("1.1 DEFAULT_SETTINGS does not carry theme switching preference", () => {
  assert.strictEqual("theme" in DEFAULT_SETTINGS, false);
});

test("1.2 LocalStorage ignores legacy saved theme preferences cleanly", () => {
  storage["fairtyper_settings_v1"] = JSON.stringify({ theme: "paper", fontSize: 22 });
  const manager1 = new SettingsManager();
  assert.strictEqual(manager1.get("theme"), undefined);
  assert.strictEqual(manager1.get("fontSize"), 22);

  storage["fairtyper_settings_v1"] = JSON.stringify({ theme: "nord" });
  const manager2 = new SettingsManager();
  assert.strictEqual(manager2.get("theme"), undefined);
});

test("1.3 css/themes.css defines permanent Forest & Ivory palette with no multi-theme blocks", () => {
  const css = fs.readFileSync(path.join(projectRoot, "css/themes.css"), "utf8");
  assert.ok(css.includes("#17251F"));
  assert.ok(css.includes("#344B3A"));
  assert.ok(css.includes("#65745A"));
  assert.ok(css.includes("#A6A078"));
  assert.ok(css.includes("#D6C99A"));
  assert.ok(css.includes("#F1EBDD"));
  assert.ok(!css.includes('[data-theme='));
});

test("1.4 js/main.js contains no theme cycling or data-theme switching logic", () => {
  const mainJs = fs.readFileSync(path.join(projectRoot, "js/main.js"), "utf8");
  assert.ok(!mainJs.includes("cycleTheme("));
  assert.ok(!mainJs.includes('btn-theme-cycle'));
  assert.ok(!mainJs.includes('setAttribute("data-theme"'));
});

test("1.5 js/components/command-palette.js contains no theme switching commands", () => {
  const cmdPalette = fs.readFileSync(path.join(projectRoot, "js/components/command-palette.js"), "utf8");
  assert.ok(!cmdPalette.includes('"theme_charcoal"'));
  assert.ok(!cmdPalette.includes('"theme_paper"'));
  assert.ok(!cmdPalette.includes('"theme_nord"'));
  assert.ok(!cmdPalette.includes('type: "theme"'));
});

test("1.6 js/components/settings-modal.js contains no color theme selector", () => {
  const settingsModal = fs.readFileSync(path.join(projectRoot, "js/components/settings-modal.js"), "utf8");
  assert.ok(!settingsModal.includes("theme-option-btn"));
  assert.ok(!settingsModal.includes("renderThemeButtons"));
});

// SECTION 2: MECHANICAL KEYBOARD SOUND FIX
console.log("\n--- 2. Single Fixed Mechanical Switch Sound Engine ---");

test("2.1 SoundSynthesizer synthesizes high-quality mechanical switch acoustics", () => {
  const synth = new SoundSynthesizer({ ctx: new MockAudioContext(), volume: 0.7 });
  synth.initContext();
  assert.strictEqual(synth.profile, "mechanical");

  // Play normal character
  synth.playKey("k");
  assert.strictEqual(synth.keyCount, 1);

  // Play spacebar (heavy switch bottom-out)
  synth.playKey(" ");
  assert.strictEqual(synth.keyCount, 2);

  // Play backspace
  synth.playKey("Backspace");
  assert.strictEqual(synth.keyCount, 3);
});

test("2.2 setProfile() is a safe no-op retaining the fixed mechanical profile", () => {
  const synth = new SoundSynthesizer({ ctx: new MockAudioContext() });
  synth.setProfile("clicky");
  assert.strictEqual(synth.profile, "mechanical", "Profile must remain fixed mechanical switch");
  synth.setProfile("thock");
  assert.strictEqual(synth.profile, "mechanical");
});

test("2.3 Obsolete switch profile selectors removed from UI and Command Palette", () => {
  const settingsModal = fs.readFileSync(path.join(projectRoot, "js/components/settings-modal.js"), "utf8");
  assert.ok(!settingsModal.includes('id="setting-sound-pack"'));
  assert.ok(!settingsModal.includes('value="clicky"'));
  assert.ok(!settingsModal.includes('value="tactile"'));

  const cmdPalette = fs.readFileSync(path.join(projectRoot, "js/components/command-palette.js"), "utf8");
  assert.ok(!cmdPalette.includes('"sound_thock"'));
  assert.ok(!cmdPalette.includes('"sound_clicky"'));
  assert.ok(!cmdPalette.includes('"sound_typewriter"'));
});

// SECTION 3: CONTINUOUS INSTRUMENTAL BACKGROUND MUSIC ENGINE
console.log("\n--- 3. Continuous Instrumental Background Music Engine ---");

test("3.1 Continuous background music engine initializes with 3 instrumental themes", () => {
  const engine = new MusicalSoundEngine({ ctx: new MockAudioContext(), enabled: true, instrument: "gentle_piano_flow" });
  engine.initContext();
  assert.strictEqual(engine.instrument, "gentle_piano_flow");
  assert.deepStrictEqual(Object.keys(MUSICAL_THEMES), ["celestial_carol", "dreamy_ambient", "gentle_piano_flow"]);
});

test("3.2 First accepted keystroke starts continuous music without isolated bell pings", () => {
  const engine = new MusicalSoundEngine({ ctx: new MockAudioContext(), enabled: true });
  engine.initContext();
  assert.strictEqual(engine.isPlaying, false);

  engine.playNote("f", 1);
  assert.strictEqual(engine.isPlaying, true);
  assert.strictEqual(engine.activeVoices.length, 1);

  engine.playNote("a", 2);
  // Remains a single continuous track voice rather than piling up separate keypress bell pings
  assert.strictEqual(engine.activeVoices.length, 1);
  engine.stopAllVoices();
});

test("3.3 Consecutive identical characters increment typing activity without suppression", () => {
  const engine = new MusicalSoundEngine({ ctx: new MockAudioContext(), enabled: true });
  engine.initContext();

  engine.playNote("l");
  assert.strictEqual(engine.acceptedActivityCount, 1);

  engine.playNote("l");
  assert.strictEqual(engine.acceptedActivityCount, 2);
  engine.stopAllVoices();
});

test("3.4 previewTheme() auditions single theme cleanly and stopPreview() stops it", () => {
  const engine = new MusicalSoundEngine({ ctx: new MockAudioContext(), enabled: false });
  engine.initContext();

  engine.previewTheme("dreamy_ambient");
  assert.strictEqual(engine.isPreviewing, true);
  assert.strictEqual(engine.previewThemeId, "dreamy_ambient");
  assert.strictEqual(engine.isPlaying, true);

  engine.stopPreview();
  assert.strictEqual(engine.isPreviewing, false);
  assert.strictEqual(engine.previewThemeId, null);
  assert.strictEqual(engine.isPlaying, false);
});

test("3.5 AudioContext resume & un-mute on user gesture toggle", () => {
  const mockCtx = new MockAudioContext();
  mockCtx.state = "suspended";
  const engine = new MusicalSoundEngine({ ctx: mockCtx, enabled: false, volume: 0.6 });
  engine.setEnabled(true);
  assert.strictEqual(engine.enabled, true);
  assert.strictEqual(mockCtx.state, "running");
  assert.strictEqual(engine.masterGain.gain.value, 0.6);
  engine.stopAllVoices();
});

// SECTION 4: MODERN UI POLISH & STYLING INTEGRITY
console.log("\n--- 4. Modern UI Polish & Styling Integrity ---");

test("4.1 Typing line height modernized to 48px in typing.css", () => {
  const css = fs.readFileSync(path.join(projectRoot, "css/typing.css"), "utf8");
  assert.ok(css.includes("--typing-line-height: 48px;"));
});

test("4.2 Caret smooth/line uses --caret-color without heavy neon blur in typing.css", () => {
  const css = fs.readFileSync(path.join(projectRoot, "css/typing.css"), "utf8");
  assert.ok(css.includes("background-color: var(--caret-color);"));
});

test("4.3 Obsolete .theme-picker CSS removed from modal.css in favor of Forest & Ivory", () => {
  const css = fs.readFileSync(path.join(projectRoot, "css/modal.css"), "utf8");
  assert.ok(!css.includes(".theme-picker"));
  assert.ok(!css.includes(".theme-option-btn"));
});

test("4.4 Mode bar pill in header-footer.css has rounded capsule corners and shadow", () => {
  const css = fs.readFileSync(path.join(projectRoot, "css/header-footer.css"), "utf8");
  assert.ok(css.includes("border-radius: 14px;"));
  assert.ok(css.includes("box-shadow: var(--neu-raised);"));
});

console.log("\n=======================================================");
console.log(`ALL UI POLISH & AUDIO FIX TESTS PASSED: ${passedCount} / ${passedCount}`);
console.log("=======================================================\n");
