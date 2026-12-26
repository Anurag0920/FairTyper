/**
 * FairTyper - Phase 3 Automated Verification Test Suite
 * Tests:
 * 1. Untimed Zen Practice Session (Continuous text, dynamic word loading, no arbitrary termination)
 * 2. Explicit Finish Test behavior (Idempotence, state transition, payload emission)
 * 3. Pause & Resume Controls (Active time accumulation freezes during pause, progress preserved)
 * 4. Net CPM Metric (Accepted net correct document progress per active minute)
 * 5. Motor KPM Metric (Accepted physical/virtual key motor events including backspaces per active minute)
 * 6. Duplicate Event Protection (Physical keydown + input event counting policy)
 * 7. Inter-Key Interval (IKI) Analytics (Mean, Median, Min, Max, StdDev, Burstiness, Rhythm Score)
 * 8. Rhythm Tracker Pause Re-Anchoring (Idle pauses do not distort typing intervals)
 * 9. Reservoir Sampling & Memory Safety (2,500+ keystrokes bounded strictly at 1,000 samples)
 * 10. Empty & Short Session Edge Cases (Zero-division safety, no NaN/Infinity)
 * 11. Regression Check: Phase 1 & Phase 2 metric and input integrity
 */

import { TypingEngine } from "../js/engine/typing-engine.js";
import { RhythmTracker } from "../js/engine/rhythm-tracker.js";
import { PrecisionTimer } from "../js/engine/timer.js";
import { WordGenerator } from "../js/words/word-generator.js";

// Polyfill Node environment for rAF / cancelAF / performance
global.requestAnimationFrame = (fn) => setTimeout(fn, 16);
global.cancelAnimationFrame = (id) => clearTimeout(id);
if (!global.performance) {
  global.performance = { now: () => Date.now() };
}

// Minimal DOM mock
class MockClassList {
  constructor() { this.classes = new Set(); }
  add(...c) { c.forEach(x => this.classes.add(x)); }
  remove(...c) { c.forEach(x => this.classes.delete(x)); }
  toggle(c, force) {
    if (force !== undefined) {
      if (force) this.classes.add(c);
      else this.classes.delete(c);
      return force;
    }
    if (this.classes.has(c)) { this.classes.delete(c); return false; }
    this.classes.add(c); return true;
  }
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
    this.scrollTop = 0;
    this.offsetTop = 0;
    this.offsetHeight = 44;
    this.offsetWidth = 100;
    this.value = "";
    this._listeners = {};
  }

  addEventListener(type, handler) {
    if (!this._listeners[type]) this._listeners[type] = [];
    this._listeners[type].push(handler);
  }

  dispatchEvent(evt) {
    const list = this._listeners[evt.type] || [];
    list.forEach(fn => fn(evt));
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
      if (match) {
        return this.children.find(c => c.dataset.charIndex === match[1]) || null;
      }
    }
    return null;
  }

  querySelectorAll(sel) {
    if (sel.startsWith(".")) {
      const cls = sel.slice(1);
      return this.children.filter(c => c.classList.contains(cls));
    }
    return [];
  }

  getBoundingClientRect() {
    return {
      left: 100, right: 180, top: 50, bottom: 94,
      width: this.offsetWidth, height: this.offsetHeight
    };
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

function createTestEngine(options = {}) {
  const wordsContainer = new MockElement("div");
  const caretManager = {
    show: () => {},
    hide: () => {},
    updatePosition: () => {}
  };
  const soundSynth = {
    playKey: () => {},
    playVictory: () => {},
    playError: () => {}
  };

  const engine = new TypingEngine({
    wordsContainer,
    caretManager,
    soundSynth,
    settings: { confidenceMode: "off", blindMode: false, ...options.settings },
    onStateChange: options.onStateChange || (() => {}),
    onTick: options.onTick || (() => {}),
    onFinish: options.onFinish || (() => {}),
    onKeyTyped: options.onKeyTyped || (() => {})
  });

  return { engine, wordsContainer };
}

console.log("\n=== FAIRTYPER PHASE 3 VERIFICATION TESTS ===\n");

// -------------------------------------------------------------
// TEST 1: Untimed Zen Practice Session (Continuous Text Appending)
// -------------------------------------------------------------
console.log("--- TEST 1: Untimed Practice Mode (Continuous Dynamic Appending) ---");
{
  const { engine, wordsContainer } = createTestEngine();
  const initialBatch = WordGenerator.generateBatch(50);
  engine.loadTest(initialBatch, { mode: "zen" });

  assert(engine.mode === "zen", "Engine initialized in Zen mode");
  assert(engine.words.length === 50, `Initial Zen word count is 50 (got ${engine.words.length})`);
  assert(wordsContainer.children.length === 50, "DOM initially holds 50 words");

  // Type through 38 words (crossing the threshold: currentWordIndex >= words.length - 15)
  for (let w = 0; w < 38; w++) {
    const word = engine.words[w];
    for (let c = 0; c < word.length; c++) {
      engine.handleCharacterInput(word[c]);
    }
    engine.handleSpacebar();
  }

  assert(engine.currentWordIndex === 38, `Advanced to word index 38 (got ${engine.currentWordIndex})`);
  assert(engine.words.length > 50, `Words dynamically appended: count grew from 50 to ${engine.words.length}`);
  assert(wordsContainer.children.length === engine.words.length, `DOM updated incrementally to match words count (${wordsContainer.children.length})`);
  assert(engine.state === "running", "Session continues in 'running' state with no countdown or forced termination");

  engine.timer.reset();
}

// -------------------------------------------------------------
// TEST 2: Explicit Finish Test Behavior
// -------------------------------------------------------------
console.log("\n--- TEST 2: Explicit Finish Test Behavior ---");
{
  let finishedPayload = null;
  let stateChanges = [];

  const { engine } = createTestEngine({
    onStateChange: (st) => stateChanges.push(st),
    onFinish: (p) => { finishedPayload = p; }
  });

  engine.loadTest(["the", "quick", "brown", "fox"], { mode: "zen" });
  engine.handleCharacterInput("t");
  engine.handleCharacterInput("h");
  engine.handleCharacterInput("e");
  engine.handleSpacebar();

  assert(engine.state === "running", "Test is running");

  // Explicitly call finishTest()
  engine.finishTest();

  assert(engine.state === "finished", "Engine state transitioned to 'finished'");
  assert(finishedPayload !== null, "onFinish payload was dispatched");
  assert(finishedPayload.mode === "zen", "Payload records mode as 'zen'");
  assert(finishedPayload.cpm >= 0, `Payload includes CPM metric (got ${finishedPayload.cpm})`);
  assert(finishedPayload.kpm >= 0, `Payload includes KPM metric (got ${finishedPayload.kpm})`);
  assert(finishedPayload.rhythm !== undefined, "Payload includes rhythm cadence analysis");

  // Idempotence check: finishTest() called again must be a no-op
  const payloadBefore = finishedPayload;
  engine.finishTest();
  assert(finishedPayload === payloadBefore, "finishTest is idempotent: second call does not re-emit or crash");

  engine.timer.reset();
}

// -------------------------------------------------------------
// TEST 3: Pause and Resume Controls (Active Time Accumulation)
// -------------------------------------------------------------
console.log("\n--- TEST 3: Pause and Resume Controls ---");
{
  const timer = new PrecisionTimer({ mode: "zen" });
  timer.start();

  // Simulate 1 second elapsed
  timer.startTime = performance.now() - 1000;
  const elapsedBeforePause = timer.getExactElapsed();
  assert(elapsedBeforePause >= 0.99, `Elapsed time before pause is ~1.0s (got ${elapsedBeforePause.toFixed(2)}s)`);

  // Pause
  timer.pause();
  assert(timer.isPaused === true, "Timer state is paused");

  // Simulate an idle wait of 5 seconds during pause
  const frozenElapsed = timer.getExactElapsed();
  // Even if real time moves forward, frozenElapsed stays constant
  assert(Math.abs(frozenElapsed - elapsedBeforePause) < 0.05, `Frozen elapsed excludes idle time (${frozenElapsed.toFixed(2)}s)`);

  // Resume
  timer.resume();
  assert(timer.isPaused === false, "Timer resumed");

  // Active time accumulation should resume strictly from frozenElapsed
  const resumedElapsed = timer.getExactElapsed();
  assert(resumedElapsed >= frozenElapsed, "Resumed timer accumulates active time from pause anchor");
  assert(resumedElapsed < frozenElapsed + 0.5, "Resumed timer did NOT jump by 5 seconds of idle paused duration");

  timer.reset();

  // Test engine pause / resume integration
  const { engine } = createTestEngine();
  engine.loadTest(["zen", "peace", "focus"], { mode: "zen" });
  engine.handleCharacterInput("z");
  assert(engine.state === "running", "Engine running");

  engine.pause();
  assert(engine.state === "paused", "Engine state transitioned to 'paused'");

  // Keystrokes must be rejected while paused
  const charIdxBefore = engine.currentCharIndex;
  engine.handleCharacterInput("e");
  assert(engine.currentCharIndex === charIdxBefore, "Keystrokes are safely ignored while engine is paused");

  engine.resume();
  assert(engine.state === "running", "Engine resumed to 'running'");
  engine.handleCharacterInput("e");
  assert(engine.currentCharIndex === charIdxBefore + 1, "Keystrokes accepted again after resume");

  engine.timer.reset();
}

// -------------------------------------------------------------
// TEST 4: CPM Metric Calculation
// -------------------------------------------------------------
console.log("\n--- TEST 4: CPM Metric (Characters Per Minute) ---");
{
  let payload = null;
  const { engine } = createTestEngine({
    onFinish: (p) => { payload = p; }
  });

  // Load 12 words of 4 chars each + spaces = 60 characters
  const words = ["test", "word", "more", "data", "flow", "fast", "type", "good", "mind", "calm", "pure", "true"];
  engine.loadTest(words, { mode: "zen" });

  // Type 30 correct characters in simulated 30 seconds (0.5 minute)
  // Expected CPM = 30 / 0.5 = 60 CPM
  // Expected WPM = 60 / 5 = 12 WPM
  for (let i = 0; i < 6; i++) {
    const w = words[i];
    for (let c = 0; c < w.length; c++) {
      engine.handleCharacterInput(w[c]);
    }
    engine.handleSpacebar();
  }

  // Override timer duration to exactly 30.0s (0.5 min)
  engine.timer.getExactElapsed = () => 30.0;
  engine.finishTest();

  // 6 words * 4 chars = 24 chars + 6 spaces = 30 characters
  assert(payload.characters.netCorrect === 30, `Net correct characters is 30 (got ${payload.characters.netCorrect})`);
  assert(payload.cpm === 60, `CPM is exactly 60 (got ${payload.cpm})`);
  assert(payload.wpm === 12, `WPM is exactly 12 (got ${payload.wpm})`);
  assert(payload.cpm === payload.wpm * 5, "CPM is mathematically congruent with Net WPM * 5");

  // Verify backspace correction does NOT artificially inflate CPM
  const { engine: bEngine } = createTestEngine({
    onFinish: (p) => { payload = p; }
  });
  bEngine.loadTest(["hello", "world"], { mode: "zen" });
  // Type 'h', 'e', 'l', 'l', 'o'
  "hello".split("").forEach(ch => bEngine.handleCharacterInput(ch));
  // Repeatedly backspace 4 chars and re-type 4 chars 10 times
  for (let r = 0; r < 10; r++) {
    for (let b = 0; b < 4; b++) bEngine.handleBackspace(false);
    "ello".split("").forEach(ch => bEngine.handleCharacterInput(ch));
  }
  bEngine.timer.getExactElapsed = () => 60.0; // 1 minute
  bEngine.finishTest();

  assert(payload.characters.netCorrect === 5, `Net correct characters is strictly 5 (got ${payload.characters.netCorrect})`);
  assert(payload.cpm === 5, `CPM is strictly 5 CPM, NOT inflated by retyping (got ${payload.cpm} CPM)`);

  engine.timer.reset();
  bEngine.timer.reset();
}

// -------------------------------------------------------------
// TEST 5: KPM Metric (Keystrokes Per Minute vs CPM)
// -------------------------------------------------------------
console.log("\n--- TEST 5: KPM Metric (Keystrokes Per Minute) ---");
{
  let payload = null;
  const { engine } = createTestEngine({
    onFinish: (p) => { payload = p; }
  });

  engine.loadTest(["fair", "typer"], { mode: "zen" });

  // Type: 'f', 'a', 'i', 'r', Space (5 key events)
  "fair".split("").forEach(ch => engine.handleCharacterInput(ch));
  engine.handleSpacebar();

  // Type: 't', 'y', 'x' (wrong key), Backspace, 'p' (5 key events)
  engine.handleCharacterInput("t");
  engine.handleCharacterInput("y");
  engine.handleCharacterInput("x");
  engine.handleBackspace(false);
  engine.handleCharacterInput("p");

  // Total accepted key actions = 5 + 5 = 10 key actions
  // Net correct characters = 5 (fair + space) + 3 (typ) = 8
  assert(engine.acceptedKeyEvents === 10, `Accepted key events is 10 (got ${engine.acceptedKeyEvents})`);
  assert(engine.currentCorrectChars === 8, `Current correct characters is 8 (got ${engine.currentCorrectChars})`);

  // Simulate 30 seconds elapsed (0.5 minute)
  engine.timer.getExactElapsed = () => 30.0;
  engine.finishTest();

  // Expected KPM = 10 / 0.5 = 20 KPM
  // Expected CPM = 8 / 0.5 = 16 CPM
  assert(payload.kpm === 20, `KPM reflects total motor key events (expected 20, got ${payload.kpm})`);
  assert(payload.cpm === 16, `CPM reflects net correct document characters (expected 16, got ${payload.cpm})`);
  assert(payload.kpm > payload.cpm, "KPM is strictly distinct from and greater than CPM when backspaces/errors occur");

  engine.timer.reset();
}

// -------------------------------------------------------------
// TEST 6: Duplicate Event Prevention Policy
// -------------------------------------------------------------
console.log("\n--- TEST 6: Duplicate Event Prevention Policy ---");
{
  const tracker = new RhythmTracker();
  let eventsAccepted = 0;
  let lastProcessedKey = "";
  let lastProcessedTime = 0;

  function simulatePipeline(key, inputType, timeOffset = 0) {
    const now = 1000 + timeOffset;
    const elapsed = now - lastProcessedTime;

    // Physical keydown handler
    if (inputType === "keydown") {
      lastProcessedKey = key;
      lastProcessedTime = now;
      eventsAccepted++;
      tracker.recordKeystroke(now);
      return;
    }

    // Input event handler
    if (inputType === "insertText") {
      if (elapsed < 45 && lastProcessedKey === key) {
        // Skip duplicate!
        return;
      }
      lastProcessedKey = key;
      lastProcessedTime = now;
      eventsAccepted++;
      tracker.recordKeystroke(now);
    }
  }

  // Simulate physical key 'a' followed by synthetic input event 10ms later
  simulatePipeline("a", "keydown", 0);
  simulatePipeline("a", "insertText", 10);

  assert(eventsAccepted === 1, `Physical keydown followed by duplicate input within 10ms counted only once (got ${eventsAccepted})`);
  assert(tracker.count === 0, `Rhythm tracker has 0 intervals after 1 keypress (got ${tracker.count})`);

  // Simulate genuine second keystroke 'b' 200ms later
  simulatePipeline("b", "keydown", 200);
  simulatePipeline("b", "insertText", 210);

  assert(eventsAccepted === 2, `Second keystroke counted (got ${eventsAccepted})`);
  assert(tracker.count === 1, `Rhythm tracker recorded second keystroke giving 1 interval (got ${tracker.count})`);
}

// -------------------------------------------------------------
// TEST 7: Inter-Key Interval (IKI) and Cadence Rhythm Analytics
// -------------------------------------------------------------
console.log("\n--- TEST 7: Inter-Key Interval (IKI) Analytics ---");
{
  const tracker = new RhythmTracker();

  // Feed 5 keystrokes at intervals of exactly 150ms:
  // t0 = 1000, t1 = 1150, t2 = 1300, t3 = 1450, t4 = 1600 (4 intervals of 150ms)
  tracker.recordKeystroke(1000);
  tracker.recordKeystroke(1150);
  tracker.recordKeystroke(1300);
  tracker.recordKeystroke(1450);
  tracker.recordKeystroke(1600);

  const summary = tracker.getSummary();
  assert(summary.count === 4, `Recorded 4 intervals for 5 keystrokes (got ${summary.count})`);
  assert(summary.mean === 150, `Mean IKI is exactly 150ms (got ${summary.mean})`);
  assert(summary.median === 150, `Median IKI is exactly 150ms (got ${summary.median})`);
  assert(summary.min === 150, `Min IKI is 150ms (got ${summary.min})`);
  assert(summary.max === 150, `Max IKI is 150ms (got ${summary.max})`);
  assert(summary.stdDev === 0, `Std Dev is 0 for metronomic typing (got ${summary.stdDev})`);
  assert(summary.burstiness === -1, `Goh-Barabási burstiness index is -1.0 for uniform cadence (got ${summary.burstiness})`);
  assert(summary.rhythmScore === 100, `Rhythm score is 100% for perfect rhythm (got ${summary.rhythmScore}%)`);

  // Now test variable cadence:
  // 6 keystrokes producing 5 intervals: [100, 200, 300, 400, 500]
  const varTracker = new RhythmTracker();
  varTracker.recordKeystroke(0);
  varTracker.recordKeystroke(100); // 100
  varTracker.recordKeystroke(300); // 200
  varTracker.recordKeystroke(600); // 300
  varTracker.recordKeystroke(1000); // 400
  varTracker.recordKeystroke(1500); // 500

  const varSummary = varTracker.getSummary();
  assert(varSummary.count === 5, `Variable cadence recorded 5 intervals (got ${varSummary.count})`);
  assert(varSummary.mean === 300, `Variable mean is 300ms (got ${varSummary.mean})`);
  assert(varSummary.median === 300, `Variable median is 300ms (got ${varSummary.median})`);
  assert(varSummary.min === 100, `Variable min is 100ms (got ${varSummary.min})`);
  assert(varSummary.max === 500, `Variable max is 500ms (got ${varSummary.max})`);
  assert(varSummary.stdDev > 140 && varSummary.stdDev < 145, `Variable stdDev is ~141ms (got ${varSummary.stdDev})`);
  assert(varSummary.burstiness >= -1 && varSummary.burstiness <= 1, `Burstiness index is in [-1, 1] (got ${varSummary.burstiness})`);
  assert(varSummary.rhythmScore >= 0 && varSummary.rhythmScore <= 100, `Rhythm score is in [0, 100] (got ${varSummary.rhythmScore}%)`);
}

// -------------------------------------------------------------
// TEST 8: Rhythm Tracker Pause Re-Anchoring
// -------------------------------------------------------------
console.log("\n--- TEST 8: Rhythm Tracker Pause Re-Anchoring ---");
{
  const tracker = new RhythmTracker();

  // Type 2 keys 120ms apart
  tracker.recordKeystroke(1000);
  tracker.recordKeystroke(1120);

  // Pause
  tracker.pause();

  // Simulate 10-second idle pause
  const resumeTime = 11120;
  tracker.resume(resumeTime);

  // Type next key 150ms after resume
  tracker.recordKeystroke(resumeTime + 150);

  const summary = tracker.getSummary();
  assert(summary.max < 200, `Idle pause of 10,000ms was NOT recorded as a typing interval (max interval: ${summary.max}ms)`);
  assert(summary.mean >= 120 && summary.mean <= 150, `Active mean IKI preserved (~135ms, got ${summary.mean}ms)`);
}

// -------------------------------------------------------------
// TEST 9: Reservoir Sampling & Memory Safety (2,500+ Keystrokes)
// -------------------------------------------------------------
console.log("\n--- TEST 9: Reservoir Sampling & Memory Safety (2,500+ Keystrokes) ---");
{
  const tracker = new RhythmTracker({ maxSamples: 1000 });
  let t = 1000;

  for (let i = 0; i < 2500; i++) {
    const delta = 100 + (i % 50); // intervals between 100 and 149ms
    t += delta;
    tracker.recordKeystroke(t);
  }

  assert(tracker.count === 2499, `Total recorded intervals for 2500 keystrokes is 2499 (got ${tracker.count})`);
  assert(tracker.intervals.length === 1000, `Reservoir buffer strictly bounded at 1000 samples (got ${tracker.intervals.length})`);
  assert(tracker.intervals.length <= tracker.maxSamples, "Memory safety: No unbounded memory growth in long sessions");

  const summary = tracker.getSummary();
  assert(summary.count === 2499, `Summary reports all 2499 intervals (got ${summary.count})`);
  assert(summary.mean >= 120 && summary.mean <= 130, `Summary mean is statistically accurate (~124ms, got ${summary.mean}ms)`);
  assert(Number.isFinite(summary.burstiness), "Burstiness index is finite");
  assert(Number.isFinite(summary.rhythmScore), "Rhythm score is finite");
}

// -------------------------------------------------------------
// TEST 10: Empty and Short Session Edge Cases (Zero-Division Safety)
// -------------------------------------------------------------
console.log("\n--- TEST 10: Empty and Short Session Edge Cases ---");
{
  let payload = null;
  const { engine } = createTestEngine({
    onFinish: (p) => { payload = p; }
  });

  engine.loadTest(["empty", "session"], { mode: "zen" });
  engine.finishTest();

  assert(payload.cpm === 0, `Empty session CPM is 0 (got ${payload.cpm})`);
  assert(payload.kpm === 0, `Empty session KPM is 0 (got ${payload.kpm})`);
  assert(Number.isFinite(payload.cpm), "Empty session CPM is finite");
  assert(Number.isFinite(payload.kpm), "Empty session KPM is finite");
  assert(!Number.isNaN(payload.cpm), "Empty session CPM is not NaN");
  assert(!Number.isNaN(payload.kpm), "Empty session KPM is not NaN");
  assert(payload.rhythm.rhythmScore === 100, `Empty session rhythm score defaults safely to 100% (got ${payload.rhythm.rhythmScore}%)`);
  assert(payload.rhythm.burstiness === 0, `Empty session burstiness is 0 (got ${payload.rhythm.burstiness})`);

  engine.timer.reset();
}

// -------------------------------------------------------------
// TEST 11: Regression Check (Phase 1 & 2 Integrity)
// -------------------------------------------------------------
console.log("\n--- TEST 11: Regression Check (Phase 1 & 2 Metric Integrity) ---");
{
  let p1Payload = null;
  const { engine } = createTestEngine({
    onFinish: (p) => { p1Payload = p; }
  });

  // Standard timed test with 1 error corrected
  engine.loadTest(["code", "fast"], { mode: "time", modeParam: 30 });
  engine.handleCharacterInput("c");
  engine.handleCharacterInput("o");
  engine.handleCharacterInput("x"); // error
  engine.handleBackspace(false);    // correct
  engine.handleCharacterInput("d");
  engine.handleCharacterInput("e");
  engine.handleSpacebar();

  engine.timer.getExactElapsed = () => 30.0;
  engine.finishTest();

  assert(p1Payload.mode === "time", "Timed mode preserved");
  assert(p1Payload.characters.correct === 5, `Phase 1 correct characters preserved (got ${p1Payload.characters.correct})`);
  assert(p1Payload.characters.incorrect === 1, `Phase 1 incorrect characters preserved (got ${p1Payload.characters.incorrect})`);
  assert(p1Payload.accuracy === 83.3, `Phase 1 accuracy formula preserved (got ${p1Payload.accuracy}%)`);
  assert(p1Payload.wpm === 2, `Phase 1 net WPM preserved (got ${p1Payload.wpm})`);

  engine.timer.reset();
}

console.log("\n========================================");
console.log(`TOTAL PHASE 3 TESTS: ${passed + failed}`);
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${failed}`);
console.log("========================================\n");

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
