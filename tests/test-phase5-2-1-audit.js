/**
 * FairTyper - Phase 5.2.1 Audit & Reliability Verification Test Suite
 * Comprehensive verification of:
 * Audit A: Hindi Akshara Classification & Edge Cases
 * Audit B: Metric Accounting, Backspace & Repeated Sequences
 * Audit C: Mixed Hindi-English Metric Separation
 * Audit D: IndexedDB v1 to v2 Migration & Data Preservation
 * Audit E: Personal Best Compatibility & Legacy Fallback
 * Audit F: JSON Export/Import & Anti-Downgrade Protection
 * Audit G: Hindi Library Quality & Authentic Grammar
 */

import assert from "assert";
import { UnicodeGrapheme } from "../js/engine/unicode-grapheme.js";
import { HindiLibrary, HINDI_LIBRARY_PASSAGES, HINDI_BEGINNER_WORDS, HINDI_INTERMEDIATE_WORDS, HINDI_ADVANCED_WORDS } from "../js/words/hindi-library.js";
import { WordGenerator } from "../js/words/word-generator.js";
import { TypingEngine } from "../js/engine/typing-engine.js";

// Polyfill Node environment for rAF / cancelAF / performance
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 16);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
if (!globalThis.performance) {
  globalThis.performance = { now: () => Date.now() };
}

// Minimal Mock DOM
class MockElement {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentElement = null;
    this.classList = {
      _classes: new Set(),
      add: (c) => this.classList._classes.add(c),
      remove: (c) => this.classList._classes.delete(c),
      contains: (c) => this.classList._classes.has(c),
      toggle: (c, force) => {
        if (force !== undefined) {
          if (force) this.classList._classes.add(c);
          else this.classList._classes.delete(c);
          return force;
        }
        if (this.classList._classes.has(c)) {
          this.classList._classes.delete(c);
          return false;
        } else {
          this.classList._classes.add(c);
          return true;
        }
      }
    };
    this.style = {};
    this.dataset = {};
    this.textContent = "";
    this.scrollTop = 0;
    this.offsetTop = 0;
    this.offsetHeight = 40;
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
    return { left: 0, top: 0, width: 100, height: 40 };
  }
  scrollTo() {}
}

globalThis.document = {
  createElement: (tag) => new MockElement(tag),
  createDocumentFragment: () => {
    const f = new MockElement("fragment");
    f._isFragment = true;
    return f;
  },
  getElementById: () => new MockElement("div"),
  querySelectorAll: () => []
};

// Persistent in-memory Database Registry for Node testing
const DB_REGISTRY = new Map();

class FakeIDBRequest {
  constructor() {
    this.onsuccess = null;
    this.onerror = null;
    this.result = null;
  }
}

class FakeIDBObjectStore {
  constructor(name, tx, storeData) {
    this.name = name;
    this.tx = tx;
    this.storeData = storeData;
    this.indexNames = {
      contains: (idxName) => storeData.indexes.has(idxName)
    };
  }
  createIndex(idxName, keyPath) {
    this.storeData.indexes.set(idxName, keyPath);
  }
  index(idxName) {
    return this;
  }
  add(record) {
    const req = new FakeIDBRequest();
    this.tx.enqueue(() => {
      const copy = JSON.parse(JSON.stringify(record));
      const id = this.storeData.autoId++;
      copy.id = id;
      this.storeData.map.set(id, copy);
      req.result = id;
      if (req.onsuccess) req.onsuccess({ target: req });
    });
    return req;
  }
  put(record) {
    const req = new FakeIDBRequest();
    this.tx.enqueue(() => {
      const copy = JSON.parse(JSON.stringify(record));
      const key = copy.key || copy.id || (copy.key = `k_${this.storeData.autoId++}`);
      this.storeData.map.set(key, copy);
      req.result = key;
      if (req.onsuccess) req.onsuccess({ target: req });
    });
    return req;
  }
  get(key) {
    const req = new FakeIDBRequest();
    this.tx.enqueue(() => {
      const found = this.storeData.map.get(key);
      req.result = found ? JSON.parse(JSON.stringify(found)) : null;
      if (req.onsuccess) req.onsuccess({ target: req });
    });
    return req;
  }
  getAll() {
    const req = new FakeIDBRequest();
    this.tx.enqueue(() => {
      const all = Array.from(this.storeData.map.values()).map(r => JSON.parse(JSON.stringify(r)));
      req.result = all;
      if (req.onsuccess) req.onsuccess({ target: req });
    });
    return req;
  }
  openCursor() {
    const req = new FakeIDBRequest();
    this.tx.enqueue(() => {
      const values = Array.from(this.storeData.map.values()).reverse();
      let idx = 0;
      const advanceCursor = () => {
        if (idx < values.length) {
          const val = JSON.parse(JSON.stringify(values[idx++]));
          req.result = {
            value: val,
            continue: () => {
              this.tx.enqueue(advanceCursor);
            }
          };
          if (req.onsuccess) req.onsuccess({ target: req });
        } else {
          req.result = null;
          if (req.onsuccess) req.onsuccess({ target: req });
        }
      };
      advanceCursor();
    });
    return req;
  }
}

class FakeIDBTransaction {
  constructor(db, storeNames, mode) {
    this.db = db;
    this.storeNames = Array.isArray(storeNames) ? storeNames : [storeNames];
    this.mode = mode;
    this.oncomplete = null;
    this.onerror = null;
    this.queue = [];
    this.running = false;
  }

  enqueue(fn) {
    this.queue.push(fn);
    if (!this.running) {
      this.running = true;
      queueMicrotask(() => this.process());
    }
  }

  process() {
    if (this.queue.length > 0) {
      const op = this.queue.shift();
      op();
      queueMicrotask(() => this.process());
    } else {
      this.running = false;
      if (this.oncomplete) this.oncomplete();
    }
  }

  objectStore(name) {
    const storeData = this.db.getStoreData(name);
    return new FakeIDBObjectStore(name, this, storeData);
  }
}

class FakeIDBDatabase {
  constructor(name, version) {
    this.name = name;
    this.version = version;
    this.stores = new Map();
    this.objectStoreNames = {
      contains: (name) => this.stores.has(name)
    };
  }
  getStoreData(name) {
    if (!this.stores.has(name)) {
      this.stores.set(name, { autoId: 1, map: new Map(), indexes: new Map() });
    }
    return this.stores.get(name);
  }
  createObjectStore(name, opts) {
    const data = { autoId: 1, map: new Map(), indexes: new Map() };
    this.stores.set(name, data);
    return new FakeIDBObjectStore(name, null, data);
  }
  transaction(storeNames, mode) {
    return new FakeIDBTransaction(this, storeNames, mode);
  }
}

globalThis.indexedDB = {
  open: (name, version) => {
    const req = new FakeIDBRequest();
    queueMicrotask(() => {
      let db = DB_REGISTRY.get(name);
      const oldVersion = db ? db.version : 0;
      const isNewOrUpgrade = !db || (version && version > db.version);

      if (!db) {
        db = new FakeIDBDatabase(name, version || 1);
        DB_REGISTRY.set(name, db);
      } else if (version && version > db.version) {
        db.version = version;
      }
      req.result = db;

      if (isNewOrUpgrade && req.onupgradeneeded) {
        req.onupgradeneeded({
          oldVersion,
          newVersion: version || 1,
          target: { result: db, transaction: db.transaction(Array.from(db.stores.keys()), "readwrite") }
        });
      }
      if (req.onsuccess) req.onsuccess({ target: req });
    });
    return req;
  }
};

function createEngineHelper(options = {}) {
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

let testsRun = 0;
let testsPassed = 0;

function runTest(name, fn) {
  testsRun++;
  try {
    fn();
    testsPassed++;
    console.log(`  ✓ PASS: ${name}`);
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

async function runAsyncTest(name, fn) {
  testsRun++;
  try {
    await fn();
    testsPassed++;
    console.log(`  ✓ PASS: ${name}`);
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log("\n=======================================================");
console.log("FAIRTYPER | PHASE 5.2.1 AUDIT & RELIABILITY TEST SUITE");
console.log("=======================================================\n");

// -------------------------------------------------------------
// AUDIT A: Hindi Akshara Classification & Edge Cases
// -------------------------------------------------------------
console.log("--- Audit A: Hindi Akshara Classification & Edge Cases ---");

runTest("A.1 Independent vowels classified as Aksharas", () => {
  const vowels = ["अ", "आ", "इ", "ई", "उ", "ऊ", "ऋ", "ए", "ऐ", "ओ", "औ"];
  for (const v of vowels) {
    assert.strictEqual(UnicodeGrapheme.isAkshara(v), true, `Vowel '${v}' must be an Akshara`);
  }
});

runTest("A.2 Independent consonants and matras classified as Aksharas", () => {
  const consonants = ["क", "ख", "ग", "घ", "च", "छ", "ज", "झ", "ट", "ठ", "ड", "ढ", "त", "थ", "द", "ध", "न", "प", "फ", "ब", "भ", "म", "य", "र", "ल", "व", "श", "ष", "स", "ह"];
  for (const c of consonants) {
    assert.strictEqual(UnicodeGrapheme.isAkshara(c), true, `Consonant '${c}' must be an Akshara`);
    assert.strictEqual(UnicodeGrapheme.isAkshara(c + "ा"), true, `${c} + matra aa must be an Akshara`);
    assert.strictEqual(UnicodeGrapheme.isAkshara(c + "ि"), true, `${c} + matra i must be an Akshara`);
    assert.strictEqual(UnicodeGrapheme.isAkshara(c + "ी"), true, `${c} + matra ii must be an Akshara`);
    assert.strictEqual(UnicodeGrapheme.isAkshara(c + "ु"), true, `${c} + matra u must be an Akshara`);
    assert.strictEqual(UnicodeGrapheme.isAkshara(c + "ू"), true, `${c} + matra uu must be an Akshara`);
    assert.strictEqual(UnicodeGrapheme.isAkshara(c + "े"), true, `${c} + matra e must be an Akshara`);
    assert.strictEqual(UnicodeGrapheme.isAkshara(c + "ै"), true, `${c} + matra ai must be an Akshara`);
    assert.strictEqual(UnicodeGrapheme.isAkshara(c + "ो"), true, `${c} + matra o must be an Akshara`);
    assert.strictEqual(UnicodeGrapheme.isAkshara(c + "ौ"), true, `${c} + matra au must be an Akshara`);
  }
});

runTest("A.3 Complex conjuncts and half-letters classified as Aksharas", () => {
  assert.strictEqual(UnicodeGrapheme.isAkshara("क्ष"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("त्र"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("ज्ञ"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("श्र"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("प्र"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("ट्र"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("द्व"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("स्थ्य"), true);
});

runTest("A.4 Nukta combinations and nasal modifiers classified as Aksharas", () => {
  assert.strictEqual(UnicodeGrapheme.isAkshara("क़"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("ज़"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("फ़"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("ड़"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("ढ़"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("कं"), true); // Anusvara
  assert.strictEqual(UnicodeGrapheme.isAkshara("कँ"), true); // Chandrabindu
  assert.strictEqual(UnicodeGrapheme.isAkshara("कः"), true); // Visarga
});

runTest("A.5 Numerals, Dandas, standalone combining marks, and malformed sequences strictly excluded", () => {
  // Numerals
  for (let i = 0; i <= 9; i++) {
    const num = String.fromCharCode(0x0966 + i);
    assert.strictEqual(UnicodeGrapheme.isAkshara(num), false, `Devanagari numeral ${num} must NOT be an Akshara`);
  }

  // Dandas
  assert.strictEqual(UnicodeGrapheme.isAkshara("।"), false, "Danda । must NOT be an Akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("॥"), false, "Double Danda ॥ must NOT be an Akshara");

  // Standalone combining marks
  assert.strictEqual(UnicodeGrapheme.isAkshara("ा"), false, "Standalone matra aa must NOT be an Akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("ि"), false, "Standalone matra i must NOT be an Akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("्"), false, "Standalone virama must NOT be an Akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("ं"), false, "Standalone anusvara must NOT be an Akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("़"), false, "Standalone nukta must NOT be an Akshara");

  // Malformed / mixed sequences
  assert.strictEqual(UnicodeGrapheme.isAkshara("aक"), false, "Mixed 'aक' must NOT be an Akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("क1"), false, "Mixed 'क1' must NOT be an Akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara(" क"), false, "Whitespace prefix must NOT be an Akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("?क"), false, "Punctuation prefix must NOT be an Akshara");
});

// -------------------------------------------------------------
// AUDIT B: Metric Accounting, Backspace & Repeated Sequences
// -------------------------------------------------------------
console.log("\n--- Audit B: Metric Accounting, Backspace & Repeated Sequences ---");

runTest("B.1 Repeated identical sequences evaluated independently without suppression", () => {
  const testSequences = [
    { word: "कककक", expectedAksharas: 4 },
    { word: "हाहा", expectedAksharas: 2 },
    { word: "दिल्ली", expectedAksharas: 2 }, // दि (1) + ल्ली (1)
    { word: "सच्चा", expectedAksharas: 2 }, // स (1) + च्चा (1)
    { word: "नमस्ते", expectedAksharas: 3 }, // न (1) + म (1) + स्ते (1)
    { word: "कर्म", expectedAksharas: 2 },   // क (1) + र्म (1)
    { word: "क्षक्ष", expectedAksharas: 2 }   // क्ष (1) + क्ष (1)
  ];

  for (const item of testSequences) {
    const { engine } = createEngineHelper();
    engine.loadTest([item.word], { mode: "words", modeParam: 1, language: "hi" });
    const clusters = UnicodeGrapheme.segment(item.word);

    for (const c of clusters) {
      engine.handleCharacterInput(c);
    }

    assert.strictEqual(
      engine.currentCorrectHindiAksharas,
      item.expectedAksharas,
      `Word '${item.word}' must yield exactly ${item.expectedAksharas} aksharas (got ${engine.currentCorrectHindiAksharas})`
    );
  }
});

runTest("B.2 Correcting a mistake does not inflate APM or GPM", () => {
  const { engine } = createEngineHelper();
  engine.loadTest(["कर्म", "फल"], { mode: "words", modeParam: 2, language: "hi" });

  // 1. Type 'क' correctly
  engine.handleCharacterInput("क");
  assert.strictEqual(engine.currentCorrectHindiAksharas, 1);
  assert.strictEqual(engine.currentCorrectHindiGraphemes, 1);

  // 2. Type wrong character instead of 'र्म'
  engine.handleCharacterInput("त");
  assert.strictEqual(engine.currentCorrectHindiAksharas, 1, "Wrong character does not increment aksharas");
  assert.strictEqual(engine.incorrectHindiUnits, 1);

  // 3. Backspace to delete the wrong character
  engine.handleBackspace();
  assert.strictEqual(engine.currentCorrectHindiAksharas, 1);

  // 4. Backspace again to delete 'क'
  engine.handleBackspace();
  assert.strictEqual(engine.currentCorrectHindiAksharas, 0, "Deleting correct akshara decrements net aksharas");
  assert.strictEqual(engine.currentCorrectHindiGraphemes, 0);

  // 5. Retype 'क'
  engine.handleCharacterInput("क");
  assert.strictEqual(engine.currentCorrectHindiAksharas, 1, "Retyping restores count to 1 without inflation");

  // 6. Type 'र्म' correctly
  engine.handleCharacterInput("र्म");
  assert.strictEqual(engine.currentCorrectHindiAksharas, 2);
  assert.strictEqual(engine.currentCorrectHindiGraphemes, 2);
});

runTest("B.3 Spacebar between Hindi words does NOT inflate incorrect or correct Hindi units", () => {
  const { engine } = createEngineHelper();
  engine.loadTest(["घर", "जल"], { mode: "words", modeParam: 2, language: "hi" });

  // Type word 'घर' with an error on 'र'
  engine.handleCharacterInput("घ");
  engine.handleCharacterInput("प"); // incorrect
  assert.strictEqual(engine.incorrectHindiUnits, 1);

  // Press spacebar to advance
  engine.handleSpacebar();
  assert.strictEqual(engine.incorrectHindiUnits, 1, "Spacebar on error word must NOT double-count as an incorrect Hindi unit");

  // Type word 'जल' correctly
  engine.handleCharacterInput("ज");
  engine.handleCharacterInput("ल");
  assert.strictEqual(engine.correctHindiUnits, 3); // घ (1) + ज (1) + ल (1) = 3

  // Press spacebar
  engine.handleSpacebar();
  assert.strictEqual(engine.correctHindiUnits, 3, "Spacebar on correct word must NOT increment Hindi akshara units");
});

runTest("B.4 Very short / empty sessions do not produce NaN or infinite metrics", () => {
  let finishedResult = null;
  const { engine } = createEngineHelper({
    onFinish: (res) => { finishedResult = res; }
  });

  engine.loadTest(["नमस्ते"], { mode: "words", modeParam: 1, language: "hi" });
  engine.finishTest();

  assert.strictEqual(finishedResult !== null, true);
  assert.strictEqual(Number.isFinite(finishedResult.apm), true);
  assert.strictEqual(Number.isFinite(finishedResult.gpm), true);
  assert.strictEqual(Number.isFinite(finishedResult.hindiMetrics.accuracy), true);
  assert.strictEqual(Number.isFinite(finishedResult.hindiMetrics.errorRate), true);
  assert.strictEqual(finishedResult.apm, 0);
  assert.strictEqual(finishedResult.hindiMetrics.accuracy, 100);
  assert.strictEqual(finishedResult.hindiMetrics.errorRate, 0);
});

// -------------------------------------------------------------
// AUDIT C: Mixed Hindi-English Accounting
// -------------------------------------------------------------
console.log("\n--- Audit C: Mixed Hindi-English Accounting ---");

runTest("C.1 Mixed passage: 'मेरा नाम Anurag है।' separates metrics cleanly", () => {
  let finishedResult = null;
  const { engine } = createEngineHelper({
    onFinish: (res) => { finishedResult = res; }
  });

  const passage = ["मेरा", "नाम", "Anurag", "है।"];
  engine.loadTest(passage, { mode: "words", modeParam: 4, language: "mixed" });

  assert.strictEqual(engine.classification.language, "mixed");

  // Type 'मेरा' (Hindi: 2 aksharas)
  for (const c of UnicodeGrapheme.segment("मेरा")) engine.handleCharacterInput(c);
  engine.handleSpacebar();

  // Type 'नाम' (Hindi: 2 aksharas)
  for (const c of UnicodeGrapheme.segment("नाम")) engine.handleCharacterInput(c);
  engine.handleSpacebar();

  // Type 'Anurag' (English: 6 letters)
  for (const c of "Anurag") engine.handleCharacterInput(c);
  engine.handleSpacebar();

  // Type 'है।' (Hindi: 1 akshara + 1 danda)
  for (const c of UnicodeGrapheme.segment("है।")) engine.handleCharacterInput(c);

  engine.finishTest();

  assert.strictEqual(finishedResult.language, "mixed");
  assert.strictEqual(finishedResult.hindiMetrics.aksharas.correct, 5); // मे-रा (2) + ना-म (2) + है (1) = 5
  assert.strictEqual(finishedResult.englishMetrics.characters.correct, 7); // Anurag (6) + space (1) = 7
  assert.strictEqual(finishedResult.englishMetrics.characters.netCorrect, 7);
});

runTest("C.2 Extra letter typed on English word in mixed mode does NOT contaminate Hindi metrics", () => {
  const { engine } = createEngineHelper();
  const mixedWords = ["typing", "भारत"];
  engine.loadTest(mixedWords, { mode: "words", modeParam: 2, language: "mixed" });

  // Type 'typing' + extra 's'
  for (const c of "typings") {
    engine.handleCharacterInput(c);
  }

  assert.strictEqual(engine.incorrectEnglishKeystrokes, 1, "Extra letter on English word assigned to English");
  assert.strictEqual(engine.incorrectHindiUnits, 0, "Hindi metrics strictly uncontaminated by English extra letter");
});

runTest("C.3 Mixed passage: 'Today मेरा typing test है।' handles shared spaces and punctuation", () => {
  let finishedResult = null;
  const { engine } = createEngineHelper({
    onFinish: (res) => { finishedResult = res; }
  });

  const words = ["Today", "मेरा", "typing", "test", "है।"];
  engine.loadTest(words, { mode: "words", modeParam: 5, language: "mixed" });

  for (let w = 0; w < words.length; w++) {
    const word = words[w];
    const clusters = UnicodeGrapheme.segment(word);
    for (const c of clusters) engine.handleCharacterInput(c);
    if (w < words.length - 1) engine.handleSpacebar();
  }

  engine.finishTest();

  assert.strictEqual(finishedResult.hindiMetrics.aksharas.correct, 3); // मे-रा (2) + है (1) = 3
  assert.strictEqual(finishedResult.hindiMetrics.graphemes.correct, 4); // मे-रा (2) + है (1) + । (1) = 4
  assert.strictEqual(finishedResult.englishMetrics.characters.correct > 0, true);
  assert.strictEqual(finishedResult.accuracy, 100);
});

// -------------------------------------------------------------
// AUDIT D: IndexedDB v1 to v2 Migration
// -------------------------------------------------------------
console.log("\n--- Audit D: IndexedDB v1 to v2 Migration ---");

await runAsyncTest("D.1 Realistic v1 database migration to v2 preserves sessions and adds language index", async () => {
  // 1. Manually construct a simulated v1 database in registry
  const v1Db = new FakeIDBDatabase("fairtyper_db", 1);
  const sessionStoreData = v1Db.getStoreData("sessions");
  const pbStoreData = v1Db.getStoreData("personal_bests");

  // Seed with legacy v1 records (no language property)
  const legacySession1 = {
    id: 1,
    mode: "time",
    modeParam: 30,
    wpm: 75,
    rawWpm: 80,
    accuracy: 97,
    duration: 30,
    timestamp: 1700000000000
  };
  const legacySession2 = {
    id: 2,
    mode: "words",
    modeParam: 25,
    wpm: 82,
    rawWpm: 85,
    accuracy: 99,
    duration: 20,
    timestamp: 1700000050000
  };
  sessionStoreData.map.set(1, legacySession1);
  sessionStoreData.map.set(2, legacySession2);
  sessionStoreData.autoId = 3;

  // Legacy personal bests (unscoped keys)
  pbStoreData.map.set("time:30", { key: "time:30", mode: "time", modeParam: 30, wpm: 75, accuracy: 97 });
  pbStoreData.map.set("words:25", { key: "words:25", mode: "words", modeParam: 25, wpm: 82, accuracy: 99 });

  DB_REGISTRY.set("fairtyper_db", v1Db);

  // 2. Open via IndexedDBManager (which upgrades to v2)
  const { IndexedDBManager } = await import("../js/storage/indexed-db.js");
  const idb = new IndexedDBManager();
  const db = await idb.ensureReady();

  // Verify DB version is 2
  assert.strictEqual(db.version, 2, "Database successfully upgraded to version 2");

  // Verify language index created
  const sessionStore = db.getStoreData("sessions");
  assert.strictEqual(sessionStore.indexes.has("language"), true, "Language index created on sessions store");

  // Verify existing sessions remain intact
  const sessions = await idb.getRecentSessions(10, "all");
  assert.strictEqual(sessions.length, 2, "Both legacy sessions preserved intact");
  assert.strictEqual(sessions[0].wpm, 82);
  assert.strictEqual(sessions[1].wpm, 75);

  // Verify legacy personal bests remain intact
  const pb30 = await idb.getPersonalBest("time", 30, "en");
  assert.strictEqual(pb30 !== null, true);
  assert.strictEqual(pb30.wpm, 75, "Legacy PB retrieved seamlessly via fallback");
});

// -------------------------------------------------------------
// AUDIT E: Personal Best Compatibility
// -------------------------------------------------------------
console.log("\n--- Audit E: Personal Best Compatibility ---");

await runAsyncTest("E.1 English and Hindi Personal Bests are completely isolated", async () => {
  const { IndexedDBManager } = await import("../js/storage/indexed-db.js");
  const idb = new IndexedDBManager();

  // Save new English PB: 85 WPM on time:30
  await idb.saveSession({
    mode: "time",
    modeParam: 30,
    language: "en",
    wpm: 85,
    rawWpm: 90,
    accuracy: 98,
    duration: 30
  });

  // Save Hindi PB: 42 APM on time:30
  const hiRes = await idb.saveSession({
    mode: "time",
    modeParam: 30,
    language: "hi",
    apm: 42,
    gpm: 48,
    wpm: 42,
    rawWpm: 45,
    accuracy: 96,
    duration: 30,
    hindiMetrics: { apm: 42, gpm: 48, accuracy: 96, errorRate: 4 }
  });

  assert.strictEqual(hiRes.isNewPB, true, "Hindi session achieves independent Hindi PB");
  assert.strictEqual(hiRes.pbMetric, "APM");

  // Verify both PBs exist independently
  const enPB = await idb.getPersonalBest("time", 30, "en");
  const hiPB = await idb.getPersonalBest("time", 30, "hi");

  assert.strictEqual(enPB.wpm, 85, "English PB remains 85 WPM");
  assert.strictEqual(hiPB.apm, 42, "Hindi PB remains 42 APM");
  assert.strictEqual(hiPB.metric, "APM");

  // Querying all PBs returns deduplicated scoped records
  const allPbs = await idb.getPersonalBests("all");
  const time30Pbs = allPbs.filter(p => p.key.startsWith("time:30"));
  assert.strictEqual(time30Pbs.length, 2, "Exact 2 PBs for time:30 (1 English + 1 Hindi)");
});

// -------------------------------------------------------------
// AUDIT F: JSON Export and Import
// -------------------------------------------------------------
console.log("\n--- Audit F: JSON Export and Import ---");

await runAsyncTest("F.1 JSON Import prevents overwriting higher existing PBs with older backup", async () => {
  const { IndexedDBManager } = await import("../js/storage/indexed-db.js");
  const idb = new IndexedDBManager();

  // Current DB has 85 WPM English PB and 42 APM Hindi PB
  // Import older backup that has only 60 WPM English PB
  const olderBackup = {
    version: 1,
    exportedAt: "2025-01-01T00:00:00.000Z",
    sessions: [
      { mode: "time", modeParam: 30, wpm: 60, timestamp: 1600000000000 }
    ],
    personalBests: [
      { key: "time:30:en", mode: "time", modeParam: 30, wpm: 60, speed: 60 }
    ]
  };

  const importResult = await idb.importData(olderBackup);
  assert.strictEqual(importResult.success, true);

  // Verify current 85 WPM was NOT downgraded to 60 WPM!
  const currentPB = await idb.getPersonalBest("time", 30, "en");
  assert.strictEqual(currentPB.wpm, 85, "Higher current PB strictly protected against backup downgrade");
});

runTest("F.2 Malformed JSON and missing fields handled gracefully without crashing", async () => {
  const { IndexedDBManager } = await import("../js/storage/indexed-db.js");
  const idb = new IndexedDBManager();

  // Null sessions
  await assert.rejects(
    async () => { await idb.importData({ sessions: null }); },
    /Invalid backup format/
  );

  // Backup with null entries in sessions array
  const importNulls = await idb.importData({
    sessions: [null, undefined, { mode: "time", modeParam: 30, wpm: 50, timestamp: 1709999999999 }]
  });
  assert.strictEqual(importNulls.success, true);
  assert.strictEqual(importNulls.count, 1, "Safely skipped null entries and imported valid record");
});

// -------------------------------------------------------------
// AUDIT G: Hindi Library Quality & Grammar
// -------------------------------------------------------------
console.log("\n--- Audit G: Hindi Library Quality & Grammar ---");

runTest("G.1 All passages contain valid, authentic, non-empty Devanagari text", () => {
  for (const p of HINDI_LIBRARY_PASSAGES) {
    assert.strictEqual(typeof p.text, "string");
    assert.strictEqual(p.text.length > 10, true);
    assert.strictEqual(UnicodeGrapheme.isDevanagari(p.text), true);
    // Verify no broken characters or un-encoded artifacts
    assert.strictEqual(/[\uFFFD]/.test(p.text), false, `Passage '${p.id}' contains Unicode replacement char`);
  }
});

runTest("G.2 All 10 categories are populated with passages and word pools", () => {
  const requiredCategories = [
    "sentences",
    "matra_drills",
    "conjunct_drills",
    "nasal_drills",
    "punctuation_numerals",
    "short_paragraphs",
    "long_paragraphs",
    "quotes",
    "educational",
    "common_words"
  ];

  for (const cat of requiredCategories) {
    const list = HindiLibrary.getPassages({ category: cat });
    assert.strictEqual(list.length > 0, true, `Category '${cat}' must be non-empty`);
  }
});

runTest("G.3 Long Hindi Zen practice dynamic batch appends valid authentic words", () => {
  const batch1 = WordGenerator.generateBatch(50, { language: "hi", hindiDifficulty: "intermediate" });
  assert.strictEqual(batch1.length, 50);
  assert.strictEqual(batch1.every(w => UnicodeGrapheme.isDevanagari(w)), true);

  const batch2 = WordGenerator.generateBatch(50, { language: "hi", hindiDifficulty: "advanced" });
  assert.strictEqual(batch2.length, 50);
  assert.strictEqual(batch2.every(w => UnicodeGrapheme.isDevanagari(w)), true);
});

console.log("\n=======================================================");
console.log(`PHASE 5.2.1 AUDIT RESULTS: ${testsPassed} / ${testsRun} PASSED`);
console.log("=======================================================\n");

process.exit(testsPassed === testsRun ? 0 : 1);
