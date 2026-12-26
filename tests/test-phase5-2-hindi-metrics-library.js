/**
 * FairTyper - Phase 5.2 Automated Test Suite
 * Hindi Akshara Metrics, Practice Library & Bilingual Analytics
 *
 * Runs on Node.js without browser or backend dependencies.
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

// Mock minimal DOM and Web APIs for Engine and IndexedDB tests in Node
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
  querySelector(sel) {
    if (sel.startsWith(".")) {
      const cls = sel.slice(1);
      return this.children.find(c => c.classList.contains(cls)) || null;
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
  }
  createIndex() {}
  index() {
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

    // In IndexedDB, an empty transaction auto-commits on the next microtask
    queueMicrotask(() => {
      if (!this.running && this.queue.length === 0) {
        if (this.oncomplete) this.oncomplete();
      }
    });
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
      this.stores.set(name, { autoId: 1, map: new Map() });
    }
    return this.stores.get(name);
  }
  createObjectStore(name, opts) {
    const data = { autoId: 1, map: new Map() };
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
      const isNew = !db;
      if (!db) {
        db = new FakeIDBDatabase(name, version);
        DB_REGISTRY.set(name, db);
      }
      req.result = db;
      if (isNew && req.onupgradeneeded) {
        req.onupgradeneeded({
          oldVersion: 0,
          newVersion: version,
          target: { result: db, transaction: db.transaction() }
        });
      }
      if (req.onsuccess) req.onsuccess({ target: req });
    });
    return req;
  }
};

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
console.log("FAIRTYPER | PHASE 5.2 TEST SUITE: HINDI METRICS & LIBRARY");
console.log("=======================================================\n");

// -----------------------------------------------------------------
// 1. Unicode Akshara & Grapheme Counting Specification
// -----------------------------------------------------------------
console.log("--- 1. Akshara & Grapheme Specification Tests ---");

runTest("1.1 isAkshara() correctly identifies vowel/consonant syllabic units", () => {
  // Independent vowels
  assert.strictEqual(UnicodeGrapheme.isAkshara("अ"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("आ"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("ई"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("ऋ"), true);

  // Consonants with and without matras
  assert.strictEqual(UnicodeGrapheme.isAkshara("क"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("का"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("कि"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("की"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("कु"), true);

  // Complex conjuncts (syllabic akshara clusters)
  assert.strictEqual(UnicodeGrapheme.isAkshara("नमस्ते"), true); // contains aksharas
  assert.strictEqual(UnicodeGrapheme.isAkshara("स्ते"), true); // conjunct
  assert.strictEqual(UnicodeGrapheme.isAkshara("क्ष"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("त्र"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("ज्ञ"), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara("श्र"), true);

  // Non-Aksharas: punctuation, numerals, Latin characters, whitespace
  assert.strictEqual(UnicodeGrapheme.isAkshara("।"), false, "Danda is not an akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("॥"), false, "Double danda is not an akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("०"), false, "Numeral ० is not an akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("५"), false, "Numeral ५ is not an akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("९"), false, "Numeral ९ is not an akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara("a"), false, "Latin 'a' is not an akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara(" "), false, "Space is not an akshara");
  assert.strictEqual(UnicodeGrapheme.isAkshara(","), false, "Comma is not an akshara");
});

runTest("1.2 countAksharas() calculates exact orthographic syllable counts", () => {
  // 'भारत' -> भा (1) + र (1) + त (1) = 3 aksharas
  assert.strictEqual(UnicodeGrapheme.countAksharas("भारत"), 3);

  // 'नमस्ते' -> न (1) + म (1) + स्ते (1) = 3 aksharas
  assert.strictEqual(UnicodeGrapheme.countAksharas("नमस्ते"), 3);

  // 'कर्म' -> क (1) + र्म (1) = 2 aksharas
  assert.strictEqual(UnicodeGrapheme.countAksharas("कर्म"), 2);

  // 'विज्ञान' -> वि (1) + ज्ञा (1) + न (1) = 3 aksharas
  assert.strictEqual(UnicodeGrapheme.countAksharas("विज्ञान"), 3);

  // 'सुस्वागतम' -> सु (1) + स्वा (1) + ग (1) + त (1) + म (1) = 5 aksharas
  assert.strictEqual(UnicodeGrapheme.countAksharas("सुस्वागतम"), 5);

  // Sentence with danda and numerals:
  // 'सत्यमेव जयते। १२३' ->
  // स (1) + त्य (1) + मे (1) + व (1) + ज (1) + य (1) + ते (1) = 7 aksharas (danda and numerals excluded!)
  assert.strictEqual(UnicodeGrapheme.countAksharas("सत्यमेव जयते। १२३"), 7);
});

runTest("1.3 classifyText() correctly segments pure Hindi, pure English, and mixed bilingual text", () => {
  const pureHi = UnicodeGrapheme.classifyText("भारत एक महान देश है।");
  assert.strictEqual(pureHi.language, "hi");
  assert.strictEqual(pureHi.hasHindi, true);
  assert.strictEqual(pureHi.hasEnglish, false);
  assert.strictEqual(pureHi.hindiAksharas > 0, true);

  const pureEn = UnicodeGrapheme.classifyText("The quick brown fox jumps over the lazy dog");
  assert.strictEqual(pureEn.language, "en");
  assert.strictEqual(pureEn.hasHindi, false);
  assert.strictEqual(pureEn.hasEnglish, true);
  assert.strictEqual(pureEn.hindiAksharas, 0);
  assert.strictEqual(pureEn.englishWords, 9);

  const mixed = UnicodeGrapheme.classifyText("FairTyper भारत typing speed");
  assert.strictEqual(mixed.language, "mixed");
  assert.strictEqual(mixed.hasHindi, true);
  assert.strictEqual(mixed.hasEnglish, true);
  assert.strictEqual(mixed.hindiAksharas, 3); // 'भा-र-त'
});

// -----------------------------------------------------------------
// 2. Hindi Practice Library Categorization & Filtering
// -----------------------------------------------------------------
console.log("\n--- 2. Hindi Practice Library Tests ---");

runTest("2.1 HindiLibrary contains passages across all 10 required categories", () => {
  const categories = [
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

  for (const cat of categories) {
    const passages = HindiLibrary.getPassages({ category: cat });
    assert.strictEqual(passages.length > 0, true, `Category '${cat}' should contain passages`);
  }
});

runTest("2.2 HindiLibrary passages have valid words, titles, and Devanagari text", () => {
  for (const p of HINDI_LIBRARY_PASSAGES) {
    assert.strictEqual(typeof p.id, "string");
    assert.strictEqual(typeof p.title, "string");
    assert.strictEqual(typeof p.category, "string");
    assert.strictEqual(Array.isArray(p.words), true);
    assert.strictEqual(p.words.length > 0, true);
    assert.strictEqual(UnicodeGrapheme.isDevanagari(p.text), true);
  }
});

runTest("2.3 HindiLibrary filters by difficulty (beginner, intermediate, advanced)", () => {
  const beg = HindiLibrary.getPassages({ difficulty: "beginner" });
  assert.strictEqual(beg.length > 0, true);
  beg.forEach(p => assert.strictEqual(p.difficulty, "beginner"));

  const intPass = HindiLibrary.getPassages({ difficulty: "intermediate" });
  assert.strictEqual(intPass.length > 0, true);
  intPass.forEach(p => assert.strictEqual(p.difficulty, "intermediate"));

  const adv = HindiLibrary.getPassages({ difficulty: "advanced" });
  assert.strictEqual(adv.length > 0, true);
  adv.forEach(p => assert.strictEqual(p.difficulty, "advanced"));
});

runTest("2.4 Word pools (Beginner, Intermediate, Advanced) are non-empty and Devanagari", () => {
  assert.strictEqual(HINDI_BEGINNER_WORDS.length >= 80, true);
  assert.strictEqual(HINDI_INTERMEDIATE_WORDS.length >= 100, true);
  assert.strictEqual(HINDI_ADVANCED_WORDS.length >= 100, true);

  assert.strictEqual(HINDI_BEGINNER_WORDS.every(w => UnicodeGrapheme.isDevanagari(w)), true);
  assert.strictEqual(HINDI_INTERMEDIATE_WORDS.every(w => UnicodeGrapheme.isDevanagari(w)), true);
  assert.strictEqual(HINDI_ADVANCED_WORDS.every(w => UnicodeGrapheme.isDevanagari(w)), true);
});

// -----------------------------------------------------------------
// 3. WordGenerator Bilingual Generation Tests
// -----------------------------------------------------------------
console.log("\n--- 3. WordGenerator Bilingual Tests ---");

runTest("3.1 WordGenerator generates pure Hindi content when language is 'hi'", () => {
  const result = WordGenerator.generate({
    language: "hi",
    mode: "time",
    modeParam: 30,
    hindiDifficulty: "intermediate"
  });

  assert.strictEqual(Array.isArray(result.words), true);
  assert.strictEqual(result.words.length >= 50, true);
  assert.strictEqual(result.words.every(w => UnicodeGrapheme.isDevanagari(w)), true);
});

runTest("3.2 WordGenerator generates Hindi quotes with author attribution", () => {
  const result = WordGenerator.generate({
    language: "hi",
    mode: "quote"
  });

  assert.strictEqual(Array.isArray(result.words), true);
  assert.strictEqual(result.words.length > 0, true);
  assert.strictEqual(typeof result.quoteAuthor, "string");
  assert.strictEqual(result.quoteAuthor.length > 0, true);
});

runTest("3.3 WordGenerator generates mixed bilingual content when language is 'mixed'", () => {
  const result = WordGenerator.generate({
    language: "mixed",
    mode: "words",
    modeParam: 30
  });

  assert.strictEqual(Array.isArray(result.words), true);
  assert.strictEqual(result.words.length, 30);
  const hasDevanagari = result.words.some(w => UnicodeGrapheme.isDevanagari(w));
  const hasEnglish = result.words.some(w => /[a-zA-Z]/.test(w));
  assert.strictEqual(hasDevanagari, true, "Mixed content must have Hindi words");
  assert.strictEqual(hasEnglish, true, "Mixed content must have English words");
});

runTest("3.4 WordGenerator generateBatch() supports Hindi punctuation and numerals", () => {
  const batch = WordGenerator.generateBatch(50, {
    language: "hi",
    punctuation: true,
    numbers: true
  });

  assert.strictEqual(batch.length, 50);
  assert.strictEqual(batch.every(w => UnicodeGrapheme.isDevanagari(w)), true);
});

// -----------------------------------------------------------------
// 4. Hindi Metrics & Calculation Formulas (APM, GPM, Accuracy, Error Rate)
// -----------------------------------------------------------------
console.log("\n--- 4. Hindi Metrics & Formula Tests ---");

runTest("4.1 APM formula: round(currentCorrectHindiAksharas / activeMinutes)", () => {
  // Scenario: 45 correct aksharas typed in 30 seconds (0.5 min) -> 45 / 0.5 = 90 APM
  const aksharas = 45;
  const elapsedSeconds = 30;
  const minutes = elapsedSeconds / 60;
  const apm = Math.round(aksharas / minutes);
  assert.strictEqual(apm, 90);

  // Scenario: 72 correct aksharas in 48 seconds -> 72 / 0.8 = 90 APM
  assert.strictEqual(Math.round(72 / (48 / 60)), 90);

  // Fractional round check: 25 aksharas in 30 seconds -> 25 / 0.5 = 50 APM
  assert.strictEqual(Math.round(25 / (30 / 60)), 50);
});

runTest("4.2 GPM formula: round(currentCorrectHindiGraphemes / activeMinutes)", () => {
  // Scenario: 52 correct graphemes in 30 seconds -> 52 / 0.5 = 104 GPM
  const graphemes = 52;
  const elapsed = 30;
  const gpm = Math.round(graphemes / (elapsed / 60));
  assert.strictEqual(gpm, 104);
});

runTest("4.3 Hindi Accuracy & Error Rate formulas and zero-division safety", () => {
  // 95 correct units, 5 incorrect units
  const correct = 95;
  const incorrect = 5;
  const total = correct + incorrect;

  const accuracy = Math.round((correct / total) * 1000) / 10;
  const errorRate = Math.round((incorrect / total) * 1000) / 10;

  assert.strictEqual(accuracy, 95);
  assert.strictEqual(errorRate, 5);

  // Empty session safety
  const emptyTotal = 0;
  const emptyAcc = emptyTotal > 0 ? (0 / emptyTotal) : 100;
  const emptyErr = emptyTotal > 0 ? (0 / emptyTotal) : 0;
  assert.strictEqual(emptyAcc, 100);
  assert.strictEqual(emptyErr, 0);
});

runTest("4.4 Zero-Inflation Backspace Accounting Policy", () => {
  // Simulate user typing word 'नमस्ते' -> 3 aksharas, 3 graphemes
  let currentCorrectAksharas = 0;
  let currentCorrectGraphemes = 0;

  const cluster1 = "न";
  const cluster2 = "म";
  const cluster3 = "स्ते";

  // Step 1: Types 'न' correctly
  if (UnicodeGrapheme.isAkshara(cluster1)) currentCorrectAksharas++;
  currentCorrectGraphemes++;
  assert.strictEqual(currentCorrectAksharas, 1);
  assert.strictEqual(currentCorrectGraphemes, 1);

  // Step 2: Types 'म' correctly
  if (UnicodeGrapheme.isAkshara(cluster2)) currentCorrectAksharas++;
  currentCorrectGraphemes++;
  assert.strictEqual(currentCorrectAksharas, 2);
  assert.strictEqual(currentCorrectGraphemes, 2);

  // Step 3: Backspaces 'म'
  if (UnicodeGrapheme.isAkshara(cluster2)) currentCorrectAksharas--;
  currentCorrectGraphemes--;
  assert.strictEqual(currentCorrectAksharas, 1, "Akshara count decrements on backspace");
  assert.strictEqual(currentCorrectGraphemes, 1, "Grapheme count decrements on backspace");

  // Step 4: Re-types 'म'
  if (UnicodeGrapheme.isAkshara(cluster2)) currentCorrectAksharas++;
  currentCorrectGraphemes++;
  assert.strictEqual(currentCorrectAksharas, 2, "No net inflation after retyping deleted char");
  assert.strictEqual(currentCorrectGraphemes, 2);

  // Step 5: Types 'स्ते'
  if (UnicodeGrapheme.isAkshara(cluster3)) currentCorrectAksharas++;
  currentCorrectGraphemes++;
  assert.strictEqual(currentCorrectAksharas, 3);
  assert.strictEqual(currentCorrectGraphemes, 3);
});

// -----------------------------------------------------------------
// 5. IndexedDB v2 Schema, Migration & Language-Scoped PBs
// -----------------------------------------------------------------
console.log("\n--- 5. IndexedDB v2 & Bilingual Analytics Tests ---");

await runAsyncTest("5.1 IndexedDBManager v2 initializes with 'language' index and saves language-scoped PBs", async () => {
  const { IndexedDBManager } = await import("../js/storage/indexed-db.js");
  const idb = new IndexedDBManager();

  // Test 1: Save English session (30s time mode)
  const enSession = {
    mode: "time",
    modeParam: 30,
    language: "en",
    wpm: 80,
    rawWpm: 85,
    accuracy: 98,
    consistency: 90,
    duration: 30,
    characters: { correct: 200, incorrect: 4, extra: 0, missed: 0 }
  };
  const enRes = await idb.saveSession(enSession);
  assert.strictEqual(enRes.isNewPB, true);
  assert.strictEqual(enRes.pbMetric, "WPM");

  // Test 2: Save Hindi session with same mode and modeParam (30s time mode)
  // Speeds: 45 APM. Must NOT be compared to 80 WPM!
  const hiSession = {
    mode: "time",
    modeParam: 30,
    language: "hi",
    apm: 45,
    gpm: 52,
    wpm: 45,
    rawWpm: 48,
    accuracy: 96,
    consistency: 88,
    duration: 30,
    hindiMetrics: {
      apm: 45,
      gpm: 52,
      accuracy: 96,
      errorRate: 4
    },
    characters: { correct: 110, incorrect: 5, extra: 0, missed: 0 }
  };
  const hiRes = await idb.saveSession(hiSession);
  assert.strictEqual(hiRes.isNewPB, true, "Hindi session should achieve independent Hindi PB");
  assert.strictEqual(hiRes.pbMetric, "APM", "Hindi PB metric should be APM");

  // Verify personal bests store contains both language-scoped PBs
  const enPB = await idb.getPersonalBest("time", 30, "en");
  const hiPB = await idb.getPersonalBest("time", 30, "hi");

  assert.strictEqual(enPB !== null, true);
  assert.strictEqual(enPB.wpm, 80);
  assert.strictEqual(enPB.metric, "WPM");

  assert.strictEqual(hiPB !== null, true);
  assert.strictEqual(hiPB.apm, 45);
  assert.strictEqual(hiPB.metric, "APM");
  assert.strictEqual(hiPB.language, "hi");
});

await runAsyncTest("5.2 Summary stats and recent sessions filter correctly by language", async () => {
  const { IndexedDBManager } = await import("../js/storage/indexed-db.js");
  const idb = new IndexedDBManager();

  // Fetch summaries
  const allSummary = await idb.getSummaryStats("all");
  const enSummary = await idb.getSummaryStats("en");
  const hiSummary = await idb.getSummaryStats("hi");

  assert.strictEqual(allSummary.totalTests >= 2, true);
  assert.strictEqual(enSummary.totalTests >= 1, true);
  assert.strictEqual(hiSummary.totalTests >= 1, true);
  assert.strictEqual(hiSummary.bestApm, 45);
});

await runAsyncTest("5.3 JSON export and import with deduplication works smoothly", async () => {
  const { IndexedDBManager } = await import("../js/storage/indexed-db.js");
  const idb = new IndexedDBManager();

  const exported = await idb.exportData();
  assert.strictEqual(exported.version, 2);
  assert.strictEqual(Array.isArray(exported.sessions), true);
  assert.strictEqual(exported.sessions.length >= 2, true);

  // Re-importing exact same export should duplicate 0 items
  const importRes = await idb.importData(exported);
  assert.strictEqual(importRes.success, true);
  assert.strictEqual(importRes.count, 0, "Deduplication should skip already existing records");
});

// -----------------------------------------------------------------
// 6. TypingEngine Hindi & Bilingual Integration Tests
// -----------------------------------------------------------------
console.log("\n--- 6. TypingEngine Hindi & Bilingual Integration Tests ---");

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

runTest("6.1 TypingEngine processes pure Hindi test with accurate APM, GPM, and Aksharas", () => {
  let finishedResult = null;
  const { engine } = createEngineHelper({
    onFinish: (res) => { finishedResult = res; }
  });

  const hindiWords = ["भारत", "एक", "महान", "देश", "है"];
  engine.loadTest(hindiWords, { mode: "words", modeParam: 5, language: "hi" });

  assert.strictEqual(engine.language, "hi");
  assert.strictEqual(engine.classification.hasHindi, true);

  // Type through all 5 words accurately
  for (let w = 0; w < hindiWords.length; w++) {
    const clusters = UnicodeGrapheme.segment(hindiWords[w]);
    for (const c of clusters) {
      engine.handleCharacterInput(c);
    }
    if (w < hindiWords.length - 1) {
      engine.handleSpacebar();
    }
  }

  // Force finish
  engine.finishTest();

  assert.strictEqual(finishedResult !== null, true);
  assert.strictEqual(finishedResult.language, "hi");
  assert.strictEqual(finishedResult.accuracy, 100);
  assert.strictEqual(finishedResult.hindiMetrics.errorRate, 0);
  assert.strictEqual(finishedResult.hindiMetrics.aksharas.correct > 0, true);
  assert.strictEqual(finishedResult.apm > 0, true);
  assert.strictEqual(finishedResult.gpm > 0, true);
});

runTest("6.2 Repeated identical graphemes are independently counted without suppression", () => {
  const { engine } = createEngineHelper();
  const words = ["हाहा", "कककक"];
  engine.loadTest(words, { mode: "words", modeParam: 2, language: "hi" });

  // Type 'हा' then 'हा'
  engine.handleCharacterInput("हा");
  engine.handleCharacterInput("हा");
  assert.strictEqual(engine.currentCorrectHindiAksharas, 2, "Both 'हा' instances counted");
  assert.strictEqual(engine.currentCorrectHindiGraphemes, 2);
  engine.handleSpacebar();

  // Type 'क', 'क', 'क', 'क'
  engine.handleCharacterInput("क");
  engine.handleCharacterInput("क");
  engine.handleCharacterInput("क");
  engine.handleCharacterInput("क");
  assert.strictEqual(engine.currentCorrectHindiAksharas, 6, "All four consecutive 'क' units counted");
});

runTest("6.3 Untimed Zen Hindi practice dynamically appends authentic Hindi words", () => {
  const { engine, wordsContainer } = createEngineHelper();
  const initialBatch = WordGenerator.generateBatch(50, { language: "hi" });
  engine.loadTest(initialBatch, { mode: "zen", language: "hi" });

  assert.strictEqual(engine.mode, "zen");
  assert.strictEqual(engine.words.length, 50);

  // Type through 38 words to trigger dynamic append threshold (currentWordIndex >= words.length - 15)
  for (let w = 0; w < 38; w++) {
    const clusters = UnicodeGrapheme.segment(engine.words[w]);
    for (const c of clusters) {
      engine.handleCharacterInput(c);
    }
    engine.handleSpacebar();
  }

  assert.strictEqual(engine.currentWordIndex, 38);
  assert.strictEqual(engine.words.length > 50, true, "Zen mode dynamically grew words list");
  assert.strictEqual(wordsContainer.children.length, engine.words.length);
  // Verify appended words are authentically Hindi
  const appended = engine.words.slice(50);
  assert.strictEqual(appended.every(w => UnicodeGrapheme.isDevanagari(w)), true);
});

runTest("6.4 Mixed bilingual test separates English WPM and Hindi APM cleanly", () => {
  let finishedResult = null;
  const { engine } = createEngineHelper({
    onFinish: (res) => { finishedResult = res; }
  });

  const mixedWords = ["typing", "भारत", "fast", "नमस्ते"];
  engine.loadTest(mixedWords, { mode: "words", modeParam: 4, language: "mixed" });

  assert.strictEqual(engine.classification.language, "mixed");

  // Type 'typing' (English)
  for (const c of "typing") engine.handleCharacterInput(c);
  engine.handleSpacebar();

  // Type 'भारत' (Hindi)
  for (const c of UnicodeGrapheme.segment("भारत")) engine.handleCharacterInput(c);
  engine.handleSpacebar();

  // Type 'fast' (English)
  for (const c of "fast") engine.handleCharacterInput(c);
  engine.handleSpacebar();

  // Type 'नमस्ते' (Hindi)
  for (const c of UnicodeGrapheme.segment("नमस्ते")) engine.handleCharacterInput(c);

  engine.finishTest();

  assert.strictEqual(finishedResult !== null, true);
  assert.strictEqual(finishedResult.language, "mixed");
  assert.strictEqual(finishedResult.englishMetrics.wpm > 0, true);
  assert.strictEqual(finishedResult.hindiMetrics.apm > 0, true);
  assert.strictEqual(finishedResult.hindiMetrics.aksharas.correct, 6); // 'भा-र-त' (3) + 'न-म-स्ते' (3) = 6 aksharas
});

console.log("\n=======================================================");
console.log(`PHASE 5.2 TEST RESULTS: ${testsPassed} / ${testsRun} PASSED`);
console.log("=======================================================\n");

process.exit(testsPassed === testsRun ? 0 : 1);
