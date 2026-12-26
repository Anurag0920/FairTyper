/**
 * FairTyper - Phase 5.1 Verification Tests: Hindi Input Architecture & Rendering
 * Pure Frontend Architecture. Zero Backend Dependencies.
 *
 * Deterministic test battery verifying:
 * 1. Hindi independent vowels and consonants
 * 2. All common matra combinations (क, कि, की, कु, कू, के, कै, को, कौ, कं, कँ, कः)
 * 3. Half letters and conjuncts (क्र, क्ष, त्र, ज्ञ, श्र, हिन्दी, प्रज्ञा, विद्यालय, संयुक्ताक्षर)
 * 4. Anusvara, chandrabindu, visarga, and nukta (ज़िन्दगी, हँसना, दुःख)
 * 5. Hindi punctuation (danda '।') and Devanagari numerals (०..९)
 * 6. Mixed Hindi-English text ("मेरा नाम Anurag है।")
 * 7. IME composition lifecycle (compositionstart, compositionupdate, compositionend)
 * 8. Composition commit exactly once
 * 9. Duplicate input-event prevention (compositionend + input, keydown + input)
 * 10. Composition cancellation (no unwanted text inserted)
 * 11. Grapheme-safe backspace and word deletion
 * 12. Safe paste handling for Devanagari passages
 * 13. Grapheme-safe DOM rendering (no split matras, textContent used)
 * 14. Existing English typing regression
 * 15. Inscript sequential typing and virtual keyboard integration
 */

import { UnicodeGrapheme } from "../js/engine/unicode-grapheme.js";
import { InputPipeline } from "../js/engine/input-pipeline.js";
import { TypingEngine } from "../js/engine/typing-engine.js";

// Polyfill Node environment for rAF / performance
global.requestAnimationFrame = (fn) => setTimeout(fn, 16);
global.cancelAnimationFrame = (id) => clearTimeout(id);
if (!global.performance) {
  global.performance = { now: () => Date.now() };
}

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

// ---------------------------------------------------------------------------
// Mock DOM Elements for Node.js test environment
// ---------------------------------------------------------------------------
class MockDOMElement {
  constructor(tagName = "div") {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    const classes = new Set();
    this.classList = {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
      toggle: (c, force) => {
        if (force !== undefined) {
          if (force) classes.add(c);
          else classes.delete(c);
          return force;
        }
        if (classes.has(c)) {
          classes.delete(c);
          return false;
        }
        classes.add(c);
        return true;
      }
    };
    this.dataset = {};
    this.style = {};
    this._textContent = "";
    this.value = "";
    this.selectionStart = 0;
    this.selectionEnd = 0;
    this.eventListeners = {};
  }

  get textContent() {
    if (this.children.length > 0) {
      return this.children.map(c => c.textContent).join("");
    }
    return this._textContent;
  }

  set textContent(val) {
    this._textContent = String(val);
    this.children = [];
  }

  get innerHTML() {
    return this.textContent;
  }

  set innerHTML(val) {
    if (val === "") {
      this.children = [];
      this._textContent = "";
    } else {
      this._textContent = String(val);
    }
  }

  appendChild(child) {
    if (child.tagName === "FRAGMENT") {
      for (const c of child.children) {
        this.children.push(c);
      }
      child.children = [];
      return child;
    }
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) this.children.splice(idx, 1);
    return child;
  }

  querySelector(selector) {
    // Basic selector support for data-char-index and classes
    const charIndexMatch = selector.match(/\[data-char-index="(\d+)"\]/);
    if (charIndexMatch) {
      const idx = charIndexMatch[1];
      return this.children.find(c => c.dataset.charIndex === idx) || null;
    }
    if (selector.startsWith(".")) {
      const className = selector.slice(1);
      return this.children.find(c => c.classList.contains(className)) || null;
    }
    return null;
  }

  querySelectorAll(selector) {
    if (selector.startsWith(".")) {
      const className = selector.slice(1);
      return this.children.filter(c => c.classList.contains(className));
    }
    return [];
  }

  addEventListener(type, handler) {
    if (!this.eventListeners[type]) this.eventListeners[type] = [];
    this.eventListeners[type].push(handler);
  }

  removeEventListener(type, handler) {
    if (!this.eventListeners[type]) return;
    this.eventListeners[type] = this.eventListeners[type].filter(h => h !== handler);
  }

  dispatchEvent(event) {
    const handlers = this.eventListeners[event.type] || [];
    for (const h of handlers) {
      h(event);
    }
  }

  focus() {}
  setSelectionRange(start, end) {
    this.selectionStart = start;
    this.selectionEnd = end;
  }
  getBoundingClientRect() {
    return { left: 10, top: 20, right: 30, bottom: 40, width: 20, height: 28 };
  }
}

// Set up mock window and document for Node.js if not present
if (typeof document === "undefined") {
  global.document = {
    createElement: (tag) => new MockDOMElement(tag),
    createDocumentFragment: () => new MockDOMElement("fragment"),
    activeElement: null
  };
}
if (typeof window === "undefined") {
  global.window = {
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

console.log("=== FAIRTYPER PHASE 5.1 VERIFICATION TESTS ===");

// -------------------------------------------------------------
// TEST 1: Hindi Independent Vowels and Consonants
// -------------------------------------------------------------
console.log("\n--- TEST 1: Hindi Independent Vowels & Consonants ---");
{
  const vowels = ["अ", "आ", "इ", "ई", "उ", "ऊ", "ऋ", "ए", "ऐ", "ओ", "औ"];
  for (const v of vowels) {
    const segs = UnicodeGrapheme.segment(v);
    assert(segs.length === 1 && segs[0] === v, `Independent vowel '${v}' segments as 1 grapheme`);
    assert(UnicodeGrapheme.isDevanagari(v), `isDevanagari('${v}') is true`);
  }

  const consonants = ["क", "ख", "ग", "घ", "ङ", "च", "छ", "ज", "झ", "ञ", "ट", "ठ", "ड", "ढ", "ण", "त", "थ", "द", "ध", "न", "प", "फ", "ब", "भ", "म", "य", "र", "ल", "व", "श", "ष", "स", "ह"];
  for (const c of consonants) {
    const segs = UnicodeGrapheme.segment(c);
    assert(segs.length === 1 && segs[0] === c, `Consonant '${c}' segments as 1 grapheme`);
  }
}

// -------------------------------------------------------------
// TEST 2: All Common Matra Combinations
// -------------------------------------------------------------
console.log("\n--- TEST 2: All Common Matra Combinations ---");
{
  const matraSeries = [
    { text: "क", label: "bare consonant" },
    { text: "कि", label: "i matra (short)" },
    { text: "की", label: "ii matra (long)" },
    { text: "कु", label: "u matra (short)" },
    { text: "कू", label: "uu matra (long)" },
    { text: "के", label: "e matra" },
    { text: "कै", label: "ai matra" },
    { text: "को", label: "o matra" },
    { text: "कौ", label: "au matra" },
    { text: "कं", label: "anusvara" },
    { text: "कँ", label: "chandrabindu" },
    { text: "कः", label: "visarga" }
  ];

  for (const item of matraSeries) {
    const segs = UnicodeGrapheme.segment(item.text);
    assert(segs.length === 1, `'${item.text}' (${item.label}) forms exactly 1 indivisible grapheme cluster`);
    assert(segs[0] === item.text, `Grapheme text preserved exactly: got '${segs[0]}'`);
  }
}

// -------------------------------------------------------------
// TEST 3: Half Letters and Conjunct Consonants
// -------------------------------------------------------------
console.log("\n--- TEST 3: Half Letters and Conjunct Consonants ---");
{
  const conjuncts = [
    { text: "क्र", expectedLength: 1 },
    { text: "क्ष", expectedLength: 1 },
    { text: "त्र", expectedLength: 1 },
    { text: "ज्ञ", expectedLength: 1 },
    { text: "श्र", expectedLength: 1 }
  ];

  for (const c of conjuncts) {
    const segs = UnicodeGrapheme.segment(c.text);
    assert(segs.length === c.expectedLength, `Conjunct '${c.text}' segments as ${c.expectedLength} grapheme cluster`);
    assert(segs[0] === c.text, `Conjunct '${c.text}' preserved exactly`);
  }

  // Complex multi-syllable words with conjuncts
  const complexWords = [
    { word: "हिन्दी", expected: ["हि", "न्दी"] },
    { word: "हिंदी", expected: ["हिं", "दी"] },
    { word: "प्रज्ञा", expected: ["प्र", "ज्ञा"] },
    { word: "विद्यालय", expected: ["वि", "द्या", "ल", "य"] },
    { word: "संयुक्ताक्षर", expected: ["सं", "यु", "क्ता", "क्ष", "र"] },
    { word: "सत्य", expected: ["स", "त्य"] }
  ];

  for (const item of complexWords) {
    const segs = UnicodeGrapheme.segment(item.word);
    assert(
      JSON.stringify(segs) === JSON.stringify(item.expected),
      `Word '${item.word}' segmented correctly: [${segs.join(", ")}] === [${item.expected.join(", ")}]`
    );
  }
}

// -------------------------------------------------------------
// TEST 4: Anusvara, Chandrabindu, Visarga, and Nukta
// -------------------------------------------------------------
console.log("\n--- TEST 4: Anusvara, Chandrabindu, Visarga & Nukta ---");
{
  // Nukta with matra
  const nuktaWord = "ज़िन्दगी";
  const nuktaSegs = UnicodeGrapheme.segment(nuktaWord);
  assert(JSON.stringify(nuktaSegs) === JSON.stringify(["ज़ि", "न्द", "गी"]), `Nukta word '${nuktaWord}' segmented correctly`);

  // Chandrabindu
  const chandraWord = "हँसना";
  const chandraSegs = UnicodeGrapheme.segment(chandraWord);
  assert(JSON.stringify(chandraSegs) === JSON.stringify(["हँ", "स", "ना"]), `Chandrabindu word '${chandraWord}' segmented correctly`);

  // Visarga
  const visargaWord = "दुःख";
  const visargaSegs = UnicodeGrapheme.segment(visargaWord);
  assert(JSON.stringify(visargaSegs) === JSON.stringify(["दुः", "ख"]), `Visarga word '${visargaWord}' segmented correctly`);
}

// -------------------------------------------------------------
// TEST 5: Hindi Punctuation and Numerals
// -------------------------------------------------------------
console.log("\n--- TEST 5: Hindi Punctuation and Numerals ---");
{
  const dandaSentence = "नमस्ते।";
  const dandaSegs = UnicodeGrapheme.segment(dandaSentence);
  assert(JSON.stringify(dandaSegs) === JSON.stringify(["न", "म", "स्ते", "।"]), "Danda '।' preserved as terminal punctuation grapheme");

  const numerals = "०१२३४५६७८९";
  const numSegs = UnicodeGrapheme.segment(numerals);
  assert(numSegs.length === 10, "Devanagari numerals ०-९ segmented into 10 individual units");
  assert(numSegs[0] === "०" && numSegs[9] === "९", "Devanagari numerals preserved: '०' through '९'");
}

// -------------------------------------------------------------
// TEST 6: Mixed Hindi and English Text
// -------------------------------------------------------------
console.log("\n--- TEST 6: Mixed Hindi and English Text ---");
{
  const mixed1 = "मेरा नाम Anurag है।";
  const segs1 = UnicodeGrapheme.segment(mixed1);
  const expected1 = ["मे", "रा", " ", "ना", "म", " ", "A", "n", "u", "r", "a", "g", " ", "है", "।"];
  assert(
    JSON.stringify(segs1) === JSON.stringify(expected1),
    `Mixed text 1 '${mixed1}' segmented accurately`
  );

  const mixed2 = "आज 2026 में technology तेजी से बदल रही है।";
  const segs2 = UnicodeGrapheme.segment(mixed2);
  assert(segs2.includes("2") && segs2.includes("0") && segs2.includes("2") && segs2.includes("6"), "English digits segmented in mixed text");
  assert(segs2.includes("t") && segs2.includes("y"), "English ASCII letters segmented individually in mixed text");
  assert(segs2.includes("में") && segs2.includes("ते") && segs2.includes("जी"), "Devanagari graphemes intact in mixed text");
}

// -------------------------------------------------------------
// TEST 7: Fallback Regex Segmentation vs Intl.Segmenter
// -------------------------------------------------------------
console.log("\n--- TEST 7: Fallback Regex Segmentation Verification ---");
{
  // Temporarily force fallback path by temporarily unsetting segmenter
  const origSegmenter = UnicodeGrapheme._segmenter;
  UnicodeGrapheme._segmenter = false; // forces fallback branch

  const testList = [
    "क", "कि", "की", "कु", "कू", "के", "कै", "को", "कौ", "कं", "कँ", "कः",
    "क्र", "क्ष", "त्र", "ज्ञ", "श्र",
    "हिन्दी", "हिंदी", "प्रज्ञा", "विद्यालय", "संयुक्ताक्षर",
    "स्त्री", "उज्ज्वल", "कार्त्स्न्य", "स्वातन्त्र्य",
    "क़ीं", "फ़िल्म", "दुःख", "कूँ", "ॐ", "॥", "।", "क॑",
    "क्\u200Dया", // ZWJ conjunct
    "क्\u200Cया", // ZWNJ split
    "मेरा नाम Anurag है।"
  ];

  UnicodeGrapheme.clearCache();
  let allFallbackMatched = true;

  for (const item of testList) {
    const fallbackRes = UnicodeGrapheme.segment(item);
    // Standard Intl.Segmenter comparison
    const standardRes = Array.from(new Intl.Segmenter("hi", { granularity: "grapheme" }).segment(item), s => s.segment);
    if (JSON.stringify(fallbackRes) !== JSON.stringify(standardRes)) {
      allFallbackMatched = false;
      console.error(`Mismatch on '${item}': fallback=${JSON.stringify(fallbackRes)}, standard=${JSON.stringify(standardRes)}`);
    }
  }

  assert(allFallbackMatched, "Fallback regex produces 100% identical grapheme clusters to Intl.Segmenter across all test words including extended conjuncts, Nukta, ZWJ/ZWNJ, and Vedic accents");

  // Restore primary segmenter
  UnicodeGrapheme._segmenter = origSegmenter;
  UnicodeGrapheme.clearCache();
}

// -------------------------------------------------------------
// TEST 8: IME Composition Start / Update / End Lifecycle
// -------------------------------------------------------------
console.log("\n--- TEST 8: IME Composition Start / Update / End Lifecycle ---");
{
  const hiddenInput = new MockDOMElement("input");
  let committed = [];
  let intermediateUpdates = [];

  const pipeline = new InputPipeline({
    hiddenInput,
    onCommitText: (text) => committed.push(text),
    onCompositionUpdate: (text) => intermediateUpdates.push(text)
  });
  pipeline.attach();

  // 1. compositionstart fires
  hiddenInput.dispatchEvent({ type: "compositionstart", data: "" });
  assert(pipeline.isComposing === true, "Pipeline marked as actively composing");
  assert(committed.length === 0, "No text committed on compositionstart");

  // 2. compositionupdate fires with in-flight candidates
  hiddenInput.dispatchEvent({ type: "compositionupdate", data: "k" });
  hiddenInput.dispatchEvent({ type: "compositionupdate", data: "ki" });
  hiddenInput.dispatchEvent({ type: "compositionupdate", data: "kit" });
  hiddenInput.dispatchEvent({ type: "compositionupdate", data: "किताब" });
  assert(intermediateUpdates.includes("किताब"), "Composition preview received intermediate candidates");
  assert(committed.length === 0, "Never count intermediate IME composition updates as final typed characters");

  // 3. beforeinput with insertCompositionText should be ignored
  hiddenInput.dispatchEvent({ type: "beforeinput", isComposing: true, inputType: "insertCompositionText" });
  assert(committed.length === 0, "beforeinput during composition ignored");

  // 4. compositionend fires with final committed text
  hiddenInput.dispatchEvent({ type: "compositionend", data: "किताब" });
  assert(pipeline.isComposing === false, "Pipeline marked as not composing after compositionend");
  assert(committed.length === 3, `Graphemes committed after compositionend: got ${committed.length} (expected 3: 'कि', 'ता', 'ब')`);
  assert(committed[0] === "कि" && committed[1] === "ता" && committed[2] === "ब", "Committed graphemes are 'कि', 'ता', 'ब'");

  pipeline.detach();
}

// -------------------------------------------------------------
// TEST 9: Commit Exactly Once & Duplicate Input Prevention (Audit 1)
// -------------------------------------------------------------
console.log("\n--- TEST 9: Commit Exactly Once & Duplicate Input Prevention ---");
{
  const hiddenInput = new MockDOMElement("input");
  let committedCount = 0;

  const pipeline = new InputPipeline({
    hiddenInput,
    onCommitText: () => committedCount++
  });
  pipeline.attach();

  // Scenario 1: Browser fires compositionend, and then immediately fires input with insertText
  hiddenInput.dispatchEvent({ type: "compositionstart", data: "" });
  hiddenInput.dispatchEvent({ type: "compositionend", data: "भारत" }); // 'भा', 'र', 'त' = 3 graphemes
  assert(committedCount === 3, "compositionend committed 3 graphemes for 'भारत'");

  // Immediately following input event with the exact same committed text
  hiddenInput.dispatchEvent({ type: "input", inputType: "insertText", data: "भारत" });
  assert(committedCount === 3, "Subsequent duplicate input event was suppressed: committedCount remained strictly 3");

  // Scenario 2: Browser fires compositionend, and then immediately fires input with insertFromComposition
  hiddenInput.dispatchEvent({ type: "compositionstart", data: "" });
  hiddenInput.dispatchEvent({ type: "compositionend", data: "देश" }); // 'दे', 'श' = 2 graphemes
  assert(committedCount === 5, "compositionend committed 2 graphemes for 'देश'");

  hiddenInput.dispatchEvent({ type: "input", inputType: "insertFromComposition", data: "देश" });
  assert(committedCount === 5, "insertFromComposition duplicate event was suppressed: committedCount remained 5");

  pipeline.detach();
}

// -------------------------------------------------------------
// TEST 9B: Rapid Repeated Identical Sequences Never Suppressed (Audit 1)
// -------------------------------------------------------------
console.log("\n--- TEST 9B: Rapid Repeated Identical Sequences Never Suppressed ---");
{
  const hiddenInput = new MockDOMElement("input");
  let committedList = [];

  const pipeline = new InputPipeline({
    hiddenInput,
    onCommitText: (text) => committedList.push(text),
    onSpace: () => committedList.push(" ")
  });
  pipeline.attach();

  // 1. Virtual keyboard rapid repeated input events (no keydown, e.g. Android Gboard)
  const repeatedSequences = [
    { name: "ककककक", inputs: ["क", "क", "क", "क", "क"], expectedCount: 5 },
    { name: "किकि", inputs: ["कि", "कि"], expectedCount: 2 },
    { name: "हाहा", inputs: ["हा", "हा"], expectedCount: 2 },
    { name: "क्षक्ष", inputs: ["क्ष", "क्ष"], expectedCount: 2 },
    { name: "अआअआ", inputs: ["अ", "आ", "अ", "आ"], expectedCount: 4 }
  ];

  for (const seq of repeatedSequences) {
    committedList = [];
    for (const inp of seq.inputs) {
      // Simulate rapid virtual keyboard input events
      hiddenInput.dispatchEvent({ type: "input", inputType: "insertText", data: inp });
    }
    assert(
      committedList.length === seq.expectedCount,
      `Repeated sequence '${seq.name}' via virtual keyboard: expected ${seq.expectedCount} commits, got ${committedList.length}`
    );
  }

  // 2. Multi-word phrase with identical words: "हिंदी हिंदी"
  committedList = [];
  // Word 1: "हिंदी"
  hiddenInput.dispatchEvent({ type: "compositionstart", data: "" });
  hiddenInput.dispatchEvent({ type: "compositionend", data: "हिंदी" });
  hiddenInput.dispatchEvent({ type: "input", inputType: "insertFromComposition", data: "हिंदी" });
  // Space
  hiddenInput.dispatchEvent({ type: "input", inputType: "insertText", data: " " });
  // Word 2: "हिंदी" (identical committed text)
  hiddenInput.dispatchEvent({ type: "compositionstart", data: "" });
  hiddenInput.dispatchEvent({ type: "compositionend", data: "हिंदी" });
  hiddenInput.dispatchEvent({ type: "input", inputType: "insertFromComposition", data: "हिंदी" });

  const totalHindiCommitted = committedList.join("");
  assert(
    totalHindiCommitted === "हिंदी हिंदी",
    `Identical consecutive words 'हिंदी हिंदी' committed accurately without suppression: got '${totalHindiCommitted}'`
  );

  // 3. Physical keyboard sequence: keydown followed by matching input event
  // Test rapid consecutive identical keypresses (e.g. typing 'क' 5 times)
  committedList = [];
  for (let i = 0; i < 5; i++) {
    hiddenInput.dispatchEvent({ type: "keydown", key: "क", preventDefault: () => {} });
    hiddenInput.dispatchEvent({ type: "input", inputType: "insertText", data: "क" });
  }
  assert(
    committedList.length === 5 && committedList.every(c => c === "क"),
    `Physical keyboard rapid typing of 'क' 5 times processed exactly 5 times (not suppressed)`
  );

  pipeline.detach();
}

// -------------------------------------------------------------
// TEST 10: Composition Cancellation (No Unwanted Text Inserted)
// -------------------------------------------------------------
console.log("\n--- TEST 10: Composition Cancellation ---");
{
  const hiddenInput = new MockDOMElement("input");
  let committed = [];

  const pipeline = new InputPipeline({
    hiddenInput,
    onCommitText: (text) => committed.push(text)
  });
  pipeline.attach();

  // User begins composing and cancels (e.g. hits Escape or deletes buffer)
  hiddenInput.dispatchEvent({ type: "compositionstart", data: "" });
  hiddenInput.dispatchEvent({ type: "compositionupdate", data: "namas" });
  hiddenInput.dispatchEvent({ type: "compositionend", data: "" }); // Empty data on cancel

  assert(pipeline.isComposing === false, "isComposing reset to false on cancel");
  assert(committed.length === 0, "Composition cancellation does not insert unwanted text");

  pipeline.detach();
}

// -------------------------------------------------------------
// TEST 11: Inscript Sequential Typing & Grapheme Assembly
// -------------------------------------------------------------
console.log("\n--- TEST 11: Inscript Sequential Keystroke Typing ---");
{
  const hiddenInput = new MockDOMElement("input");
  const wordsContainer = new MockDOMElement("div");

  const engine = new TypingEngine({
    wordsContainer,
    caretManager: { show: () => {}, hide: () => {}, updatePosition: () => {} }
  });

  // Load target word "किताब" (graphemes: 'कि', 'ता', 'ब')
  engine.loadTest(["किताब"]);

  const pipeline = new InputPipeline({
    hiddenInput,
    onCommitText: (text) => engine.handleCharacterInput(text),
    onBackspace: (wordDelete) => engine.handleBackspace(wordDelete),
    onSpace: () => engine.handleSpacebar(),
    getExpectedGrapheme: () => engine.getExpectedGrapheme()
  });

  // Inscript sequential typing:
  // Step 1: User hits 'क' (prefix of 'कि')
  pipeline.processSingleKey("क");
  assert(pipeline.pendingGrapheme === "क", "Consonant 'क' buffered as valid prefix of 'कि'");
  assert(engine.currentCharIndex === 0, "Caret remains at grapheme 0 while waiting for matra");

  // Step 2: User hits 'ि' (combines with 'क' -> 'कि')
  pipeline.processSingleKey("ि");
  assert(pipeline.pendingGrapheme === "", "Pending grapheme cleared upon complete match");
  assert(engine.currentCharIndex === 1, "Caret advanced to grapheme 1 ('ता')");
  assert(engine.correctKeystrokes === 1, "Grapheme 'कि' evaluated as correct keystroke");

  // Step 3: User hits 'त' (prefix of 'ता')
  pipeline.processSingleKey("त");
  assert(pipeline.pendingGrapheme === "त", "'त' buffered as valid prefix of 'ता'");

  // Step 4: User hits 'ा' (combines to 'ता')
  pipeline.processSingleKey("ा");
  assert(engine.currentCharIndex === 2, "Caret advanced to grapheme 2 ('ब')");

  // Step 5: User hits 'ब' (direct match, no matra needed)
  pipeline.processSingleKey("ब");
  assert(engine.currentCharIndex === 3, "Word complete: caret at end of word");
  assert(engine.correctKeystrokes === 3, "All 3 graphemes evaluated as correct");

  engine.timer.reset();
}

// -------------------------------------------------------------
// TEST 12: Grapheme-Safe Backspace and Word Deletion
// -------------------------------------------------------------
console.log("\n--- TEST 12: Grapheme-Safe Backspace and Word Deletion ---");
{
  const wordsContainer = new MockDOMElement("div");
  const engine = new TypingEngine({
    wordsContainer,
    caretManager: { show: () => {}, hide: () => {}, updatePosition: () => {} }
  });

  // Target word "नमस्ते" (graphemes: 'न', 'म', 'स्ते')
  engine.loadTest(["नमस्ते", "भारत"]);

  // Type first two graphemes correctly
  engine.handleCharacterInput("न");
  engine.handleCharacterInput("म");
  assert(engine.currentCharIndex === 2, "Typed 'न' and 'म', caret at index 2");

  // Single backspace should delete 'म' cleanly
  engine.handleBackspace(false);
  assert(engine.currentCharIndex === 1, "Backspace rewound caret to index 1");
  const letter1 = wordsContainer.children[0].children[1];
  assert(!letter1.classList.contains("letter-correct"), "Deleted letter reset classes");

  // Re-type 'म' and 'स्ते'
  engine.handleCharacterInput("म");
  engine.handleCharacterInput("स्ते");
  assert(engine.currentCharIndex === 3, "Word 'नमस्ते' fully typed");

  // Word delete (Ctrl+Backspace) should roll back the entire word safely
  engine.handleBackspace(true);
  assert(engine.currentCharIndex === 0, "Word delete rewound caret to 0");
  assert(engine.currentCorrectChars === 0, "Current correct chars rolled back to 0 without WPM inflation");

  engine.timer.reset();
}

// -------------------------------------------------------------
// TEST 13: Grapheme-Safe DOM Rendering (No Split Matras, Safe textContent)
// -------------------------------------------------------------
console.log("\n--- TEST 13: Grapheme-Safe DOM Rendering ---");
{
  const wordsContainer = new MockDOMElement("div");
  const engine = new TypingEngine({
    wordsContainer,
    caretManager: { show: () => {}, hide: () => {}, updatePosition: () => {} }
  });

  // Render "हिन्दी"
  engine.loadTest(["हिन्दी"]);

  const wordDiv = wordsContainer.children[0];
  assert(wordDiv.children.length === 2, `Word 'हिन्दी' rendered into exactly 2 spans (got ${wordDiv.children.length})`);

  const span0 = wordDiv.children[0];
  const span1 = wordDiv.children[1];

  assert(span0.textContent === "हि", "Span 0 textContent is exactly 'हि' (matra not split from consonant)");
  assert(span1.textContent === "न्दी", "Span 1 textContent is exactly 'न्दी' (conjunct not split)");

  // Verify safe text assignment (no innerHTML script injection)
  assert(span0._textContent === "हि", "textContent property used for text node insertion");

  engine.timer.reset();
}

// -------------------------------------------------------------
// TEST 14: Safe Paste Handling with Devanagari Passages
// -------------------------------------------------------------
console.log("\n--- TEST 14: Safe Paste Handling ---");
{
  const hiddenInput = new MockDOMElement("input");
  let committed = [];

  const pipeline = new InputPipeline({
    hiddenInput,
    onCommitText: (text) => committed.push(text),
    onSpace: () => committed.push(" ")
  });
  pipeline.attach();

  const passage = "सत्यमेव जयते।";
  hiddenInput.dispatchEvent({
    type: "paste",
    clipboardData: { getData: () => passage },
    preventDefault: () => {}
  });

  const expectedGraphemes = ["स", "त्य", "मे", "व", " ", "ज", "य", "ते", "।"];
  assert(
    JSON.stringify(committed) === JSON.stringify(expectedGraphemes),
    `Pasted passage '${passage}' segmented and committed cleanly into ${committed.length} tokens`
  );

  pipeline.detach();
}

// -------------------------------------------------------------
// TEST 15: Existing English Typing Regression
// -------------------------------------------------------------
console.log("\n--- TEST 15: Existing English Typing Regression ---");
{
  const wordsContainer = new MockDOMElement("div");
  const engine = new TypingEngine({
    wordsContainer,
    caretManager: { show: () => {}, hide: () => {}, updatePosition: () => {} }
  });

  engine.loadTest(["the", "quick", "fox"], { mode: "words", modeParam: 3 });

  // Type "the "
  engine.handleCharacterInput("t");
  engine.handleCharacterInput("h");
  engine.handleCharacterInput("e");
  engine.handleSpacebar();

  assert(engine.currentWordIndex === 1, "Advanced to second English word");
  assert(engine.correctKeystrokes === 4, "4 correct keystrokes recorded (3 letters + space)");
  assert(engine.currentCorrectChars === 4, "4 net correct characters recorded");

  // Type "qu" with backspace
  engine.handleCharacterInput("q");
  engine.handleCharacterInput("u");
  engine.handleBackspace(false);
  assert(engine.currentCharIndex === 1, "English backspace decremented char index to 1");

  engine.handleCharacterInput("u");
  engine.handleCharacterInput("i");
  engine.handleCharacterInput("c");
  engine.handleCharacterInput("k");
  engine.handleSpacebar();

  assert(engine.currentWordIndex === 2, "Advanced to third English word");

  engine.timer.reset();
}

// -------------------------------------------------------------
// TEST 16: Mobile Keyboard & Visual Viewport Preservation
// -------------------------------------------------------------
console.log("\n--- TEST 16: Mobile Keyboard & Visual Viewport Preservation ---");
{
  const wordsContainer = new MockDOMElement("div");
  const engine = new TypingEngine({
    wordsContainer,
    caretManager: { show: () => {}, hide: () => {}, updatePosition: () => {} }
  });

  engine.loadTest(["भारत", "महान"]);
  engine.handleCharacterInput("भा");

  assert(engine.state === "running", "Session is running");
  const savedWordIdx = engine.currentWordIndex;
  const savedCharIdx = engine.currentCharIndex;

  // Simulate mobile keyboard opening/closing causing viewport resize
  engine.handleResize();

  assert(engine.state === "running", "Session remains running after viewport resize");
  assert(engine.currentWordIndex === savedWordIdx, "Active word index preserved");
  assert(engine.currentCharIndex === savedCharIdx, "Active char index preserved");

  engine.timer.reset();
}

// -------------------------------------------------------------
// TEST 17: Inscript Prefix Buffer Lifecycle (Audit 3)
// -------------------------------------------------------------
console.log("\n--- TEST 17: Inscript Prefix Buffer Lifecycle ---");
{
  const hiddenInput = new MockDOMElement("input");
  let committed = [];

  const pipeline = new InputPipeline({
    hiddenInput,
    onCommitText: (text) => committed.push(text),
    getExpectedGrapheme: () => "कि"
  });
  pipeline.attach();

  // 1. Consonant prefix buffering
  pipeline.processSingleKey("क");
  assert(pipeline.pendingGrapheme === "क", "Prefix 'क' buffered waiting for matra");
  assert(committed.length === 0, "No commit while prefix is pending");

  // 2. Focus loss (blur) flushes pending prefix
  hiddenInput.dispatchEvent({ type: "blur" });
  assert(pipeline.pendingGrapheme === "", "Pending grapheme flushed on blur");
  assert(committed.length === 1 && committed[0] === "क", "Buffered consonant committed on blur to maintain state integrity");

  // 3. Virama conjunct buffering
  pipeline.getExpectedGrapheme = () => "क्य";
  committed = [];
  pipeline.processSingleKey("क");
  assert(pipeline.pendingGrapheme === "क", "'क' buffered for 'क्य'");
  pipeline.processSingleKey("्");
  assert(pipeline.pendingGrapheme === "क्", "'क्' buffered for 'क्य'");
  pipeline.processSingleKey("य");
  assert(pipeline.pendingGrapheme === "", "Pending buffer cleared after full conjunct 'क्य'");
  assert(committed.length === 1 && committed[0] === "क्य", "Full conjunct 'क्य' committed");

  // 4. Reset on pause, finish, restart, or cancellation
  pipeline.processSingleKey("क");
  assert(pipeline.pendingGrapheme === "क", "Prefix buffered before reset");
  pipeline.reset();
  assert(pipeline.pendingGrapheme === "", "Pending grapheme cleared on pipeline.reset()");
  assert(pipeline.isComposing === false, "isComposing cleared on reset()");

  pipeline.detach();
}

// -------------------------------------------------------------
// TEST 18: Cache Bounded Size, LRU Eviction & Lifecycle (Audit 4)
// -------------------------------------------------------------
console.log("\n--- TEST 18: Cache Bounded Size, LRU Eviction & Lifecycle ---");
{
  UnicodeGrapheme.clearCache();
  assert(UnicodeGrapheme.getCacheSize() === 0, "Segment cache empty after clearCache()");

  // 1. Prime cache with a sentinel item
  UnicodeGrapheme.segment("प्राथमिक-0");

  // 2. Insert 2500 unique entries to test bounding
  for (let i = 1; i <= 2500; i++) {
    // Repeatedly read the sentinel item to refresh its recency in the LRU cache
    if (i % 200 === 0) {
      UnicodeGrapheme.segment("प्राथमिक-0");
    }
    UnicodeGrapheme.segment(`परीक्षण-शब्द-${i}`);
  }

  const cacheSize = UnicodeGrapheme.getCacheSize();
  assert(
    cacheSize <= 2000,
    `Cache size strictly capped at 2,000 entries (got ${cacheSize})`
  );

  // 3. Verify LRU eviction preserved frequently accessed sentinel
  assert(
    UnicodeGrapheme.SEGMENT_CACHE.has("प्राथमिक-0"),
    "True LRU eviction preserved frequently refreshed entry 'प्राथमिक-0' while pruning oldest unaccessed entries"
  );

  // 4. Verify clearCache cleans up completely
  UnicodeGrapheme.clearCache();
  assert(UnicodeGrapheme.getCacheSize() === 0, "Cache cleanly emptied by clearCache()");

  // 5. Test listener attachment idempotency
  const getListenerCount = (el) => Object.values(el.eventListeners).reduce((sum, arr) => sum + arr.length, 0);
  const hiddenInput = new MockDOMElement("input");
  const pipeline = new InputPipeline({ hiddenInput });
  pipeline.attach();
  const count1 = getListenerCount(hiddenInput);
  pipeline.attach(); // Call attach second time
  const count2 = getListenerCount(hiddenInput);
  assert(count1 > 0 && count1 === count2, "InputPipeline.attach() is strictly idempotent (no listener duplication)");

  pipeline.detach();
  assert(getListenerCount(hiddenInput) === 0, "InputPipeline.detach() cleans up all registered event listeners");
}

// -------------------------------------------------------------
// SUMMARY
// -------------------------------------------------------------
console.log("\n========================================");
console.log(`TOTAL PHASE 5.1 TESTS: ${totalTests}`);
console.log(`PASSED: ${passedTests}`);
console.log(`FAILED: ${failedTests}`);
console.log("========================================\n");

if (failedTests > 0) {
  process.exit(1);
}
