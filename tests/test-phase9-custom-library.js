/**
 * FairTyper - Phase 9 Verification Suite: Custom Text Studio & Personal Practice Library
 * Verifies:
 * 1. Passage analysis, language detection (EN / HI / Mixed), word/char/reading calculations
 * 2. Paragraph and line-break preservation without corrupting TypingEngine DOM indexing
 * 3. Long-form passages without truncation
 * 4. IndexedDB 'custom_texts' CRUD (Create, Save, Edit, Delete, markUsed) preserving DB_VERSION=2 and existing stores
 * 5. UTF-8 .txt Import & Export (including Devanagari, BOM, empty/unsupported/duplicate guards)
 * 6. Search by title/text, filter by language, sort by recently added / recently used
 * 7. Backup export/import backward compatibility and deduplication
 * 8. Practice integration: Timed & Untimed custom sessions, Hindi grapheme accuracy/APM, offline sw.js precache
 */

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  normalizeLineEndings,
  analyzeCustomPassage,
  generateDefaultTitle,
  filterAndSortPassages,
  validateTxtImport,
  buildTxtExportPayload
} from "../js/words/custom-library-utils.js";
import { WordGenerator } from "../js/words/word-generator.js";
import { TypingEngine } from "../js/engine/typing-engine.js";
import { UnicodeGrapheme } from "../js/engine/unicode-grapheme.js";
import { IndexedDBManager } from "../js/storage/indexed-db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

global.requestAnimationFrame = (fn) => setTimeout(fn, 16);
global.cancelAnimationFrame = (id) => clearTimeout(id);
if (!global.performance) global.performance = { now: () => Date.now() };

// Minimal DOM Mock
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
  querySelector(sel) {
    if (sel.startsWith(".")) return this.children.find(c => c.classList.contains(sel.slice(1))) || null;
    if (sel.includes("data-char-index")) {
      const m = sel.match(/data-char-index="(\d+)"/);
      if (m) return this.children.find(c => c.dataset.charIndex === m[1]) || null;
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

// Persistent In-Memory IndexedDB v2 Simulation
function createPersistentIDBEnv() {
  const backingStores = {
    sessions: { keyPath: "id", autoIncrement: true, seq: 1, data: new Map(), indexes: new Set(["timestamp", "mode", "wpm", "language"]) },
    personal_bests: { keyPath: "key", autoIncrement: false, seq: 1, data: new Map(), indexes: new Set() },
    custom_texts: { keyPath: "id", autoIncrement: true, seq: 1, data: new Map(), indexes: new Set() }
  };

  function makeStoreHandle(storeName) {
    const st = backingStores[storeName];
    return {
      add(val) {
        const req = { result: null, onsuccess: null, onerror: null };
        queueMicrotask(() => {
          const id = st.autoIncrement ? st.seq++ : val[st.keyPath];
          const copy = { ...val, [st.keyPath]: id };
          st.data.set(id, copy);
          req.result = id;
          if (req.onsuccess) req.onsuccess({ target: req });
        });
        return req;
      },
      put(val) {
        const req = { result: null, onsuccess: null, onerror: null };
        queueMicrotask(() => {
          const id = val[st.keyPath] !== undefined ? val[st.keyPath] : st.seq++;
          const copy = { ...val, [st.keyPath]: id };
          st.data.set(id, copy);
          req.result = id;
          if (req.onsuccess) req.onsuccess({ target: req });
        });
        return req;
      },
      get(key) {
        const req = { result: null, onsuccess: null, onerror: null };
        queueMicrotask(() => {
          req.result = st.data.get(key) || undefined;
          if (req.onsuccess) req.onsuccess({ target: req });
        });
        return req;
      },
      getAll() {
        const req = { result: null, onsuccess: null, onerror: null };
        queueMicrotask(() => {
          req.result = Array.from(st.data.values());
          if (req.onsuccess) req.onsuccess({ target: req });
        });
        return req;
      },
      delete(key) {
        const req = { result: null, onsuccess: null, onerror: null };
        queueMicrotask(() => {
          st.data.delete(key);
          if (req.onsuccess) req.onsuccess({ target: req });
        });
        return req;
      },
      clear() {
        st.data.clear();
      }
    };
  }

  const db = {
    version: 2,
    objectStoreNames: { contains: (name) => !!backingStores[name] },
    transaction(names, _mode) {
      const tx = {
        oncomplete: null,
        onerror: null,
        objectStore: (name) => makeStoreHandle(name)
      };
      setTimeout(() => { if (tx.oncomplete) tx.oncomplete(); }, 5);
      return tx;
    }
  };

  global.indexedDB = {
    open(_name, version) {
      assert.strictEqual(version, 2, "DB_VERSION must remain strictly 2 without schema churn");
      const req = { result: db, onupgradeneeded: null, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        if (req.onsuccess) req.onsuccess({ target: req });
      });
      return req;
    }
  };

  return backingStores;
}

let passed = 0;
async function runTest(name, fn) {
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
console.log("FAIRTYPER | PHASE 9: CUSTOM TEXT STUDIO & LIBRARY TESTS");
console.log("=======================================================\n");

// 1. Analysis & Paragraph Preservation
console.log("--- 1. Passage Analysis, Language Detection & Long-Form Paragraphs ---");

await runTest("1.1 Analyze English, Hindi (Matras/Conjuncts), and Mixed passages accurately", () => {
  const en = analyzeCustomPassage("Morning sunlight fills the quiet room.\nSecond paragraph starts here.");
  assert.strictEqual(en.language, "en");
  assert.strictEqual(en.wordCount, 10);
  assert.strictEqual(en.paragraphCount, 2);

  const hiText = "प्रकृति और विज्ञान का गहरा संबंध है।\nक्षत्रिय तथा विद्यार्थी अभ्यास करते हैं।";
  const hi = analyzeCustomPassage(hiText);
  assert.strictEqual(hi.language, "hi");
  assert.strictEqual(hi.paragraphCount, 2);
  assert.ok(hi.graphemeCount > 0 && hi.text === hiText);

  const mixed = analyzeCustomPassage("आज FairTyper में Hindi और English typing अभ्यास है।");
  assert.strictEqual(mixed.language, "mixed");

  // Explicit manual language override preserved when user specifies
  const overrideHi = analyzeCustomPassage("Test notes 123", "hi");
  assert.strictEqual(overrideHi.language, "hi");
  assert.strictEqual(overrideHi.detectedLanguage, "en");
});

await runTest("1.2 Preserve paragraphs, line breaks, and punctuation across long-form passages (1,200+ words)", () => {
  const para = "Typing thoughtfully with calm focus builds accuracy and lasting speed over time. ";
  const longText = [
    para.repeat(50).trim(),
    para.repeat(50).trim(),
    para.repeat(50).trim()
  ].join("\n\n");

  const analysis = analyzeCustomPassage(longText);
  assert.strictEqual(analysis.wordCount, 1800, "Long 1,800-word passage not truncated");
  assert.strictEqual(analysis.paragraphCount, 3);

  const tokenized = WordGenerator.generate({ mode: "custom", customText: longText });
  assert.strictEqual(tokenized.words.length, 1800);
  assert.strictEqual(tokenized.paragraphBreakAfter.size, 2, "Exact 2 paragraph break markers preserved");
  assert.ok(tokenized.paragraphBreakAfter.has(599));
  assert.ok(tokenized.paragraphBreakAfter.has(1199));

  // Verify TypingEngine DOM renders exact 1:1 word children count with line-end class
  const container = new MockElement("div");
  const engine = new TypingEngine({ wordsContainer: container });
  engine.loadTest(tokenized.words, {
    mode: "custom",
    modeParam: 0,
    paragraphBreakAfter: tokenized.paragraphBreakAfter
  });
  assert.strictEqual(container.children.length, 1800);
  assert.ok(container.children[599].classList.contains("word-line-end"));
  assert.ok(container.children[1199].classList.contains("word-line-end"));
  assert.ok(!container.children[0].classList.contains("word-line-end"));
});

// 2. IndexedDB CRUD & Persistence
console.log("\n--- 2. IndexedDB Persistence, CRUD & Backup Integrity ---");

await runTest("2.1 Create, Read, Edit, Mark Used, Delete, and Reload Persistence without harming sessions/PBs", async () => {
  const backing = createPersistentIDBEnv();
  // Seed existing user data that must remain untouched
  backing.sessions.data.set(1, { id: 1, wpm: 88, mode: "time", modeParam: 30, language: "en", timestamp: 1700000000000 });
  backing.personal_bests.data.set("time:30:en", { key: "time:30:en", wpm: 88, speed: 88 });

  const idb1 = new IndexedDBManager();
  await idb1.ensureReady();

  // Save English & Hindi passages
  const p1Analysis = analyzeCustomPassage("First line here.\nSecond line here.");
  const saved1 = await idb1.saveCustomText({
    title: "Paragraph Drill",
    text: p1Analysis.text,
    language: p1Analysis.language,
    wordCount: p1Analysis.wordCount,
    charCount: p1Analysis.charCount,
    readingMinutes: p1Analysis.readingMinutes,
    contentHash: p1Analysis.contentHash
  });
  assert.strictEqual(saved1.id, 1);

  const hiRaw = "हिंदी भाषा में अभ्यास करना सरल और आनंददायक है।\nदूसरा अनुच्छेद यहाँ है।";
  const p2Analysis = analyzeCustomPassage(hiRaw);
  const saved2 = await idb1.saveCustomText({
    title: "हिंदी अनुच्छेद",
    text: p2Analysis.text,
    language: p2Analysis.language,
    wordCount: p2Analysis.wordCount,
    charCount: p2Analysis.charCount,
    readingMinutes: p2Analysis.readingMinutes,
    contentHash: p2Analysis.contentHash
  });
  assert.strictEqual(saved2.id, 2);

  // Edit passage 1
  const updated1 = await idb1.saveCustomText({
    ...saved1,
    title: "Paragraph Drill Edited",
    text: "Updated line 1.\nUpdated line 2."
  });
  assert.strictEqual(updated1.id, 1);
  assert.strictEqual(updated1.title, "Paragraph Drill Edited");

  // Mark passage 2 used
  const used2 = await idb1.markCustomTextUsed(saved2.id);
  assert.ok(used2.lastUsedAt > 0);

  // Simulate Browser Refresh -> new IndexedDBManager instance
  const idbReloaded = new IndexedDBManager();
  await idbReloaded.ensureReady();
  const loadedAll = await idbReloaded.getAllCustomTexts();
  assert.strictEqual(loadedAll.length, 2);
  assert.strictEqual(loadedAll.find(x => x.id === 1).title, "Paragraph Drill Edited");
  assert.strictEqual(loadedAll.find(x => x.id === 2).text, hiRaw, "Hindi Devanagari & newlines survive reload verbatim");

  // Delete passage 1
  await idbReloaded.deleteCustomText(1);
  const afterDelete = await idbReloaded.getAllCustomTexts();
  assert.strictEqual(afterDelete.length, 1);
  assert.strictEqual(afterDelete[0].id, 2);

  // Verify existing sessions & PBs completely untouched
  assert.strictEqual(backing.sessions.data.get(1).wpm, 88);
  assert.strictEqual(backing.personal_bests.data.get("time:30:en").wpm, 88);
});

await runTest("2.2 Backup export & import includes customTexts with deduplication and handles legacy backups", async () => {
  createPersistentIDBEnv();
  const idb = new IndexedDBManager();
  await idb.ensureReady();

  const a = analyzeCustomPassage("Custom backup test passage.");
  await idb.saveCustomText({
    title: "Backup Sample",
    text: a.text,
    language: a.language,
    wordCount: a.wordCount,
    charCount: a.charCount,
    readingMinutes: a.readingMinutes,
    contentHash: a.contentHash
  });

  const exported = await idb.exportData();
  assert.strictEqual(exported.customTexts.length, 1);

  // Re-importing same backup must not create duplicates
  await idb.importData(exported);
  let all = await idb.getAllCustomTexts();
  assert.strictEqual(all.length, 1, "Duplicate custom passage prevented on backup re-import");

  // Importing older backup without customTexts field must succeed and keep existing passages intact
  await idb.importData({ version: 2, sessions: [{ timestamp: 123456, mode: "time", modeParam: 30, wpm: 60 }] });
  all = await idb.getAllCustomTexts();
  assert.strictEqual(all.length, 1);
});

// 3. Library Search, Filtering, Sorting & .TXT Import / Export
console.log("\n--- 3. Search, Filter, Sort & UTF-8 .TXT Import / Export ---");

await runTest("3.1 Search by title/text, filter by EN/HI/Mixed, sort by recent added vs recent used", () => {
  const passages = [
    { id: 1, title: "Alpha English", text: "Typing practice flow", language: "en", createdAt: 1000, lastUsedAt: 5000 },
    { id: 2, title: "कविता", text: "हिंदी अभ्यास बहुत अच्छा है", language: "hi", createdAt: 3000, lastUsedAt: null },
    { id: 3, title: "Notes", text: "Daily Hindi और English mix", language: "mixed", createdAt: 2000, lastUsedAt: 4000 }
  ];

  // Filter Hindi
  const hiOnly = filterAndSortPassages(passages, { language: "hi" });
  assert.strictEqual(hiOnly.length, 1);
  assert.strictEqual(hiOnly[0].id, 2);

  // Search by text content
  const searchMatch = filterAndSortPassages(passages, { search: "अभ्यास" });
  assert.strictEqual(searchMatch.length, 1);
  assert.strictEqual(searchMatch[0].id, 2);

  // Sort Recently Added (3000, 2000, 1000 -> ids 2, 3, 1)
  const byAdded = filterAndSortPassages(passages, { sort: "recent_added" });
  assert.deepStrictEqual(byAdded.map(p => p.id), [2, 3, 1]);

  // Sort Recently Used (5000, 4000, 3000 -> ids 1, 3, 2)
  const byUsed = filterAndSortPassages(passages, { sort: "recent_used" });
  assert.deepStrictEqual(byUsed.map(p => p.id), [1, 3, 2]);
});

await runTest("3.2 UTF-8 .txt Import handles Devanagari, BOM, empty/binary/unsupported, and duplicate prevention", () => {
  // Valid UTF-8 with BOM + Devanagari
  const hiImport = validateTxtImport("hindi-story.txt", "\uFEFFसूरज उग आया।\r\nपक्षी चहचहा रहे हैं।", []);
  assert.strictEqual(hiImport.ok, true);
  assert.strictEqual(hiImport.suggestedTitle, "hindi-story");
  assert.strictEqual(hiImport.cleanText, "सूरज उग आया।\nपक्षी चहचहा रहे हैं।");

  // Unsupported format
  const badExt = validateTxtImport("notes.pdf", "hello", []);
  assert.strictEqual(badExt.ok, false);
  assert.ok(badExt.error.includes(".pdf"));

  // Empty file
  const emptyFile = validateTxtImport("empty.txt", "   \n\t  ", []);
  assert.strictEqual(emptyFile.ok, false);

  // Binary null bytes
  const binaryFile = validateTxtImport("corrupt.txt", "abc\u0000def", []);
  assert.strictEqual(binaryFile.ok, false);

  // Duplicate import prevention
  const existing = [{
    id: 10,
    title: "Saved Story",
    text: "सूरज उग आया।\nपक्षी चहचहा रहे हैं।",
    contentHash: analyzeCustomPassage("सूरज उग आया।\nपक्षी चहचहा रहे हैं।").contentHash
  }];
  const dup = validateTxtImport("copy.txt", "सूरज उग आया।\nपक्षी चहचहा रहे हैं।", existing);
  assert.strictEqual(dup.ok, false);
  assert.strictEqual(dup.isDuplicate, true);
  assert.strictEqual(dup.duplicatePassage.id, 10);

  // UTF-8 Export payload preserves exact text and generates clean filename
  const exported = buildTxtExportPayload({ title: "मेरा पाठ / My Notes?", text: "पहली पंक्ति\nदूसरी पंक्ति" });
  assert.ok(exported.filename.endsWith(".txt"));
  assert.strictEqual(exported.content, "पहली पंक्ति\nदूसरी पंक्ति");
});

// 4. Practice Integration (Timed, Untimed, Hindi Graphemes & PWA Cache)
console.log("\n--- 4. Typing Integration (Timed, Untimed, Hindi Graphemes) & Offline PWA ---");

await runTest("4.1 Saved Hindi passage runs in TypingEngine preserving grapheme evaluation & producing APM metrics", () => {
  const hindiPassage = "किताब पढ़ो।\nज्ञान बढ़ाओ।";
  const tokenized = WordGenerator.generate({ mode: "custom", customText: hindiPassage });

  const container = new MockElement("div");
  let finishedPayload = null;
  const engine = new TypingEngine({
    wordsContainer: container,
    onFinish: (res) => { finishedPayload = res; }
  });

  // Untimed custom passage practice (modeParam: 0)
  engine.loadTest(tokenized.words, {
    mode: "custom",
    modeParam: 0,
    paragraphBreakAfter: tokenized.paragraphBreakAfter
  });

  assert.strictEqual(engine.language, "hi", "Custom Hindi passage auto-classified as 'hi'");
  assert.strictEqual(engine.timer.isCountdown, false, "Untimed full custom passage counts up");
  assert.ok(container.children[1].classList.contains("word-line-end"), "Line break preserved before 'ज्ञान'");

  // Type first word grapheme by grapheme ('कि', 'ता', 'ब') + space + 'प', 'ढ़ो', '।'
  const w0 = UnicodeGrapheme.segment(tokenized.words[0]);
  w0.forEach(g => engine.handleCharacterInput(g));
  engine.handleSpacebar();

  const w1 = UnicodeGrapheme.segment(tokenized.words[1]);
  w1.forEach(g => engine.handleCharacterInput(g));
  engine.handleSpacebar();

  engine.finishTest();
  assert.ok(finishedPayload !== null);
  assert.strictEqual(finishedPayload.mode, "custom");
  assert.strictEqual(finishedPayload.language, "hi");
  assert.ok(finishedPayload.hindiMetrics.aksharas.correct >= 4, "Hindi Akshara count calculated accurately");
});

await runTest("4.2 Timed custom passage configures PrecisionTimer countdown accurately", () => {
  const tokenized = WordGenerator.generate({ mode: "custom", customText: "One two three four five." });
  const container = new MockElement("div");
  const engine = new TypingEngine({ wordsContainer: container });

  engine.loadTest(tokenized.words, { mode: "custom", modeParam: 60 });
  assert.strictEqual(engine.timer.isCountdown, true);
  assert.strictEqual(engine.timer.duration, 60);
  engine.timer.reset();
});

await runTest("4.3 Default title fallback & sw.js offline precache validation", () => {
  const title = generateDefaultTitle("\n   A peaceful evening walk through autumn woods and quiet paths  ");
  assert.strictEqual(title, "A peaceful evening walk through autumn");

  const sw = fs.readFileSync(path.join(projectRoot, "sw.js"), "utf8");
  assert.ok(sw.includes("./js/words/custom-library-utils.js"));
  assert.ok(sw.includes("./js/components/custom-studio-modal.js"));
});

console.log("\n=======================================================");
console.log(`PHASE 9 TEST RESULTS: ${passed} / ${passed} PASSED`);
console.log("=======================================================\n");
