/**
 * Phase 1 Calculation & Engine Verification Suite
 * Tests deterministic calculation edge cases, accuracy formulas, backspace accounting,
 * consistency metric, and empty session handling.
 */

import { readFileSync } from "fs";

// Mock minimal DOM structure for headless testing
class MockClassList {
  constructor() {
    this.classes = new Set();
  }
  add(...c) { c.forEach(x => this.classes.add(x)); }
  remove(...c) { c.forEach(x => this.classes.delete(x)); }
  contains(c) { return this.classes.has(c); }
}

class MockElement {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.classList = new MockClassList();
    this.dataset = {};
    this.textContent = "";
    this.offsetTop = 0;
    this.scrollTop = 0;
    this.isFragment = false;
  }
  appendChild(child) {
    if (child.isFragment) {
      child.children.forEach(c => this.children.push(c));
    } else {
      this.children.push(child);
    }
    return child;
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) this.children.splice(idx, 1);
    return child;
  }
  querySelector(selector) {
    if (selector.startsWith("[data-char-index=")) {
      const idx = selector.match(/\d+/)[0];
      return this.children.find(c => c.dataset.charIndex === idx) || null;
    }
    if (selector.includes(".letter-incorrect") || selector.includes(".letter-extra") || selector.includes(".letter-missed")) {
      return this.children.find(c =>
        c.classList.contains("letter-incorrect") ||
        c.classList.contains("letter-extra") ||
        c.classList.contains("letter-missed")
      ) || null;
    }
    return null;
  }
  scrollTo() {}
}

globalThis.document = {
  createElement(tag) { return new MockElement(tag); },
  createDocumentFragment() {
    const f = new MockElement("fragment");
    f.isFragment = true;
    return f;
  }
};

// Import TypingEngine
const { TypingEngine } = await import("../js/engine/typing-engine.js");

function createMockEngine(words, mode = "words", modeParam = words.length, onFinish = null) {
  const container = new MockElement("div");
  let resultRef = null;
  const engine = new TypingEngine({
    wordsContainer: container,
    caretManager: { show() {}, hide() {}, updatePosition() {} },
    soundSynth: { playKey() {}, playError() {}, playVictory() {} },
    onFinish: (r) => { resultRef = r; if (onFinish) onFinish(r); }
  });
  engine.loadTest(words, { mode, modeParam });
  engine.state = "running";
  return { engine, container, getResult: () => resultRef };
}

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

console.log("\n=== FAIRTYPER PHASE 1 VERIFICATION TESTS ===\n");

// -------------------------------------------------------------
// TEST CASE 1: Completely Correct Typing
// -------------------------------------------------------------
console.log("--- TEST 1: Completely Correct Typing ---");
{
  const { engine, getResult } = createMockEngine(["the", "cat"]);
  // Mock 6.0 seconds duration
  engine.timer.getExactElapsed = () => 6.0;

  // Type 't', 'h', 'e', ' '
  engine.handleCharacterInput("t");
  engine.handleCharacterInput("h");
  engine.handleCharacterInput("e");
  engine.handleSpacebar();
  // Type 'c', 'a', 't'
  engine.handleCharacterInput("c");
  engine.handleCharacterInput("a");
  engine.handleCharacterInput("t");

  const result = getResult();

  assert(result !== null, "Result payload produced");
  assert(result.accuracy === 100, `Accuracy is 100% (got: ${result?.accuracy}%)`);
  assert(result.characters.correct === 7, `Correct keystrokes is 7 (got: ${result?.characters.correct})`);
  assert(result.characters.incorrect === 0, `Incorrect keystrokes is 0 (got: ${result?.characters.incorrect})`);
  assert(result.characters.missed === 0, `Missed chars is 0 (got: ${result?.characters.missed})`);
  assert(result.characters.netCorrect === 7, `Net correct characters is 7 (got: ${result?.characters.netCorrect})`);
  // 7 chars / 5 = 1.4 words. 6 seconds = 0.1 min. 1.4 / 0.1 = 14 WPM.
  assert(result.wpm === 14, `Net WPM is 14 (got: ${result?.wpm})`);
  assert(result.rawWpm === 14, `Raw WPM is 14 (got: ${result?.rawWpm})`);
}

// -------------------------------------------------------------
// TEST CASE 2: Incorrect Character Followed by Backspace Correction
// -------------------------------------------------------------
console.log("\n--- TEST 2: Incorrect Character Followed by Correction ---");
{
  const { engine, getResult } = createMockEngine(["hi"]);
  engine.timer.getExactElapsed = () => 5.0;

  // User types 'x' (wrong)
  engine.handleCharacterInput("x");
  assert(engine.incorrectKeystrokes === 1, "Incorrect keystrokes recorded on wrong key");
  assert(engine.currentCorrectChars === 0, "Current correct characters is 0 after wrong key");

  // User hits backspace
  engine.handleBackspace();
  assert(engine.currentCorrectChars === 0, "Current correct chars stays 0 after deleting wrong char");

  // User types 'h' (correct), 'i' (correct)
  engine.handleCharacterInput("h");
  engine.handleCharacterInput("i");

  const result = getResult();

  // Total evaluation points = 3 ('x', 'h', 'i'). Correct = 2 ('h', 'i').
  // Accuracy = 2 / 3 = 66.7%
  assert(result !== null, "Result payload produced");
  assert(result?.accuracy === 66.7, `Accuracy reflects 1 error + 2 correct (expected 66.7%, got: ${result?.accuracy}%)`);
  assert(result?.characters.netCorrect === 2, `Net correct characters is 2 (got: ${result?.characters.netCorrect})`);
  assert(result?.characters.total === 3, `Total keystrokes is 3 (got: ${result?.characters.total})`);
}

// -------------------------------------------------------------
// TEST CASE 3: Skipped Words with Spacebar
// -------------------------------------------------------------
console.log("\n--- TEST 3: Skipped Words with Spacebar ---");
{
  const { engine, getResult } = createMockEngine(["the", "quick", "fox"]);
  engine.timer.getExactElapsed = () => 10.0;

  // Type "the " correctly (3 chars + 1 space = 4 correct points)
  engine.handleCharacterInput("t");
  engine.handleCharacterInput("h");
  engine.handleCharacterInput("e");
  engine.handleSpacebar();

  // Skip "quick" (5 chars) by hitting spacebar immediately
  engine.handleSpacebar();
  assert(engine.missedCharacters === 5, "5 missed characters recorded on skipped word");
  assert(engine.incorrectKeystrokes === 1, "1 incorrect keystroke recorded for invalid space");

  // Type "fox" correctly (3 chars)
  engine.handleCharacterInput("f");
  engine.handleCharacterInput("o");
  engine.handleCharacterInput("x");

  const result = getResult();

  // Total evaluation points = totalKeystrokes (8) + missedCharacters (5) = 13.
  // Correct keystrokes = 7 ('t', 'h', 'e', ' ', 'f', 'o', 'x').
  // Accuracy = 7 / 13 = 53.8%
  assert(result !== null, "Result payload produced");
  assert(result?.characters.missed === 5, `Missed characters is 5 (got: ${result?.characters.missed})`);
  assert(result?.accuracy === 53.8, `Accuracy includes skipped letters in denominator (expected 53.8%, got: ${result?.accuracy}%)`);
  assert(result?.accuracy <= 100, `Accuracy is <= 100% (got: ${result?.accuracy}%)`);
}

// -------------------------------------------------------------
// TEST CASE 4: Repeated Backspace and Retyping (WPM Inflation Exploit Prevention)
// -------------------------------------------------------------
console.log("\n--- TEST 4: Repeated Backspace and Retyping (No WPM Inflation) ---");
{
  const { engine, getResult } = createMockEngine(["apple"]);
  // Elapsed 12 seconds (0.2 minutes)
  engine.timer.getExactElapsed = () => 12.0;

  // User types 'a', deletes 'a', types 'a', deletes 'a' ... 50 times!
  for (let i = 0; i < 50; i++) {
    engine.handleCharacterInput("a");
    engine.handleBackspace();
  }
  // User finishes typing "apple"
  engine.handleCharacterInput("a");
  engine.handleCharacterInput("p");
  engine.handleCharacterInput("p");
  engine.handleCharacterInput("l");
  engine.handleCharacterInput("e");

  // In the document, only "apple" exists (5 correct characters).
  assert(engine.currentCorrectChars === 5, `currentCorrectChars is strictly 5 (got: ${engine.currentCorrectChars})`);
  assert(engine.totalKeystrokes === 55, `totalKeystrokes records all 55 key entries (got: ${engine.totalKeystrokes})`);

  const result = getResult();

  // Net WPM: (5 chars / 5) / 0.2 min = 1 / 0.2 = 5 WPM
  // Under the old bug, correctKeystrokes would be 55, giving 55 WPM!
  assert(result !== null, "Result payload produced");
  assert(result?.wpm === 5, `Net WPM is strictly 5 WPM, NOT inflated to 55 WPM (got: ${result?.wpm} WPM)`);
  // Raw WPM reflects the physical velocity: (55 / 5) / 0.2 = 55 WPM
  assert(result?.rawWpm === 55, `Raw WPM accurately reflects 55 WPM physical velocity (got: ${result?.rawWpm} WPM)`);
  assert(result?.accuracy === 100, `Accuracy is 100% since no wrong keys were hit (got: ${result?.accuracy}%)`);
}

// -------------------------------------------------------------
// TEST CASE 5: Empty Session Handling
// -------------------------------------------------------------
console.log("\n--- TEST 5: Empty Session Handling ---");
{
  const { engine, getResult } = createMockEngine(["hello", "world"]);
  engine.timer.getExactElapsed = () => 0.5;

  // Explicitly finish empty session (e.g. time ran out)
  engine.finishTest();

  const result = getResult();

  assert(result !== null, "Result payload produced");
  assert(result?.wpm === 0, `Net WPM is 0 (got: ${result?.wpm})`);
  assert(result?.rawWpm === 0, `Raw WPM is 0 (got: ${result?.rawWpm})`);
  assert(result?.accuracy === 100, `Accuracy is 100% on empty session, not NaN (got: ${result?.accuracy})`);
  assert(!isNaN(result?.accuracy), "Accuracy is not NaN");
  assert(isFinite(result?.accuracy), "Accuracy is finite");
  assert(result?.consistency === 100, `Consistency is 100% on empty session (got: ${result?.consistency})`);
}

// -------------------------------------------------------------
// TEST CASE 6: Consistency Metric Verification
// -------------------------------------------------------------
console.log("\n--- TEST 6: Consistency Calculation ---");
{
  const { engine } = createMockEngine(["word"]);

  // Sub-case 6a: Perfectly uniform interval speeds
  engine.wpmTimeline = [
    { second: 1, wpm: 80, rawWpm: 80, errors: 0 },
    { second: 2, wpm: 80, rawWpm: 80, errors: 0 },
    { second: 3, wpm: 80, rawWpm: 80, errors: 0 },
    { second: 4, wpm: 80, rawWpm: 80, errors: 0 }
  ];
  engine.timer.getExactElapsed = () => 4.0;
  let resA = null;
  engine.onFinish = (r) => { resA = r; };
  engine.finishTest();
  assert(resA.consistency === 100, `Uniform speed yields 100% consistency (got: ${resA.consistency}%)`);

  // Sub-case 6b: Fluctuation [60, 100, 140] (Mean = 100, StdDev = 32.66, CV = 0.3266, Consistency = 67%)
  const { engine: engineB } = createMockEngine(["word"]);
  engineB.wpmTimeline = [
    { second: 1, wpm: 60, rawWpm: 60, errors: 0 },
    { second: 2, wpm: 100, rawWpm: 100, errors: 0 },
    { second: 3, wpm: 140, rawWpm: 140, errors: 0 }
  ];
  engineB.timer.getExactElapsed = () => 3.0;
  let resB = null;
  engineB.onFinish = (r) => { resB = r; };
  engineB.finishTest();
  assert(resB.consistency === 67, `Fluctuating speed yields 67% consistency (got: ${resB.consistency}%)`);

  // Sub-case 6c: Insufficient samples (< 3 seconds)
  const { engine: engineC } = createMockEngine(["word"]);
  engineC.wpmTimeline = [
    { second: 1, wpm: 90, rawWpm: 90, errors: 0 },
    { second: 2, wpm: 40, rawWpm: 40, errors: 0 }
  ];
  engineC.timer.getExactElapsed = () => 2.0;
  let resC = null;
  engineC.onFinish = (r) => { resC = r; };
  engineC.finishTest();
  assert(resC.consistency === 100, `< 3 intervals defaults safely to 100% consistency (got: ${resC.consistency}%)`);

  // Sub-case 6d: Zero mean speed
  const { engine: engineD } = createMockEngine(["word"]);
  engineD.wpmTimeline = [
    { second: 1, wpm: 0, rawWpm: 0, errors: 0 },
    { second: 2, wpm: 0, rawWpm: 0, errors: 0 },
    { second: 3, wpm: 0, rawWpm: 0, errors: 0 }
  ];
  engineD.timer.getExactElapsed = () => 3.0;
  let resD = null;
  engineD.onFinish = (r) => { resD = r; };
  engineD.finishTest();
  assert(resD.consistency === 0, `Zero mean speed yields 0% consistency, not NaN (got: ${resD.consistency}%)`);
}

// -------------------------------------------------------------
// TEST CASE 7: Netlify Cache Headers Verification
// -------------------------------------------------------------
console.log("\n--- TEST 7: Netlify Caching Configuration ---");
{
  const toml = readFileSync(new URL("../netlify.toml", import.meta.url), "utf-8");
  assert(!toml.includes("immutable"), "netlify.toml does not contain 'immutable'");
  assert(toml.includes("must-revalidate"), "netlify.toml contains 'must-revalidate'");
  assert(toml.includes("max-age=0"), "netlify.toml contains 'max-age=0'");
}

console.log(`\n========================================`);
console.log(`TOTAL TESTS: ${passed + failed}`);
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${failed}`);
console.log(`========================================\n`);

if (failed > 0) {
  process.exit(1);
}
