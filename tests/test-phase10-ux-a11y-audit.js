/**
 * FairTyper - Phase 10 Verification Suite: Full Application UX, Accessibility & Responsive Reliability Audit
 * Verifies:
 * 1. WCAG AA contrast compliance across all 3 themes (charcoal, paper, nord)
 * 2. Responsive CSS fixes (toast mobile alignment, span-3 sub-card fix, .setting-row typo fix, table/grid overflow)
 * 3. Accessibility CSS (:focus-visible, prefers-reduced-motion) & HTML semantics (ARIA labels, dialog roles, live regions)
 * 4. CommandPalette runtime behavior: empty filter ArrowUp/ArrowDown NaN fix, listbox/option ARIA, focus restore
 * 5. StatsModal runtime behavior: dialog/tablist/tab ARIA, keyboard-accessible import button, calendar ARIA & focus preservation
 * 6. SettingsModal & CustomTextStudioModal dialog/tablist ARIA & focus restoration
 * 7. App controller reliability: Escape modal close inside inputs, custom cancel state safety, Escape pause in custom mode,
 *    sound toggle sync, reduced-motion confetti guard, brand home navigation
 */

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CommandPalette } from "../js/components/command-palette.js";
import { StatsModal } from "../js/components/stats-modal.js";
import { SettingsModal } from "../js/components/settings-modal.js";
import { CustomTextStudioModal } from "../js/components/custom-studio-modal.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

let passed = 0;
let total = 0;

async function runTest(name, fn) {
  total++;
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// =========================================================================
// Lightweight Interactive DOM Mock for Modal / CommandPalette Unit Checks
// =========================================================================
const storage = {};
global.window = {
  localStorage: {
    getItem: (k) => (storage[k] !== undefined ? storage[k] : null),
    setItem: (k, v) => { storage[k] = String(v); },
    removeItem: (k) => { delete storage[k]; },
    clear: () => { Object.keys(storage).forEach((k) => delete storage[k]); }
  },
  matchMedia: () => ({ matches: false }),
  addEventListener: () => {}
};
global.localStorage = global.window.localStorage;

class MockClassList {
  constructor(owner) {
    this.owner = owner;
    this.set = new Set();
  }
  add(...cls) { cls.forEach((c) => c && this.set.add(c)); }
  remove(...cls) { cls.forEach((c) => this.set.delete(c)); }
  toggle(cls, force) {
    if (force === undefined) {
      if (this.set.has(cls)) { this.set.delete(cls); return false; }
      this.set.add(cls); return true;
    }
    if (force) this.set.add(cls);
    else this.set.delete(cls);
    return !!force;
  }
  contains(cls) { return this.set.has(cls); }
}

class MockNode {
  constructor(tag = "div", ownerDoc = null) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = ownerDoc;
    this.classList = new MockClassList(this);
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.listeners = {};
    this.children = [];
    this.parentElement = null;
    this.value = "";
    this.textContent = "";
    this._innerHTML = "";
    this.focusCount = 0;
  }
  set id(v) { this.attributes.id = v; }
  get id() { return this.attributes.id || ""; }
  set className(v) {
    this.attributes.class = v;
    this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean));
  }
  get className() { return Array.from(this.classList.set).join(" "); }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
    if (k === "class") this.className = v;
    if (k.startsWith("data-")) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[camel] = String(v);
    }
  }
  getAttribute(k) {
    return this.attributes[k] !== undefined ? this.attributes[k] : null;
  }
  hasAttribute(k) { return this.attributes[k] !== undefined; }
  addEventListener(type, fn) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(fn);
  }
  dispatchEvent(evt) {
    const e = {
      target: this,
      currentTarget: this,
      preventDefault() {},
      stopPropagation() {},
      ...evt
    };
    (this.listeners[e.type] || []).forEach((fn) => fn(e));
  }
  focus() {
    this.focusCount++;
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }
  scrollIntoView() {}
  appendChild(child) {
    if (child && child._isFragment) {
      child.children.forEach((c) => this.appendChild(c));
      return child;
    }
    child.parentElement = this;
    child.ownerDocument = this.ownerDocument;
    this.children.push(child);
    return child;
  }
  set innerHTML(html) {
    this._innerHTML = String(html);
    this.children = parseHtmlTree(this._innerHTML, this.ownerDocument, this);
  }
  get innerHTML() { return this._innerHTML; }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
  querySelectorAll(selector) {
    const parts = selector.split(",").map((s) => s.trim()).filter(Boolean);
    const matches = [];
    const walk = (node) => {
      for (const ch of node.children) {
        if (parts.some((sel) => matchesSimpleSelector(ch, sel))) {
          matches.push(ch);
        }
        walk(ch);
      }
    };
    walk(this);
    return matches;
  }
  closest(selector) {
    let cur = this;
    while (cur) {
      if (matchesSimpleSelector(cur, selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
}

function matchesSimpleSelector(el, selector) {
  let rem = selector.trim();
  if (!rem) return false;
  const tagMatch = rem.match(/^([a-zA-Z0-9_-]+)/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[1].toUpperCase()) return false;
    rem = rem.slice(tagMatch[0].length);
  }
  while (rem.length > 0) {
    if (rem[0] === "#") {
      const m = rem.match(/^#([a-zA-Z0-9_-]+)/);
      if (!m || el.id !== m[1]) return false;
      rem = rem.slice(m[0].length);
    } else if (rem[0] === ".") {
      const m = rem.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m || !el.classList.contains(m[1])) return false;
      rem = rem.slice(m[0].length);
    } else if (rem[0] === "[") {
      const m = rem.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/);
      if (!m) return false;
      const val = el.getAttribute(m[1]);
      if (val === null) return false;
      if (m[2] !== undefined && val !== m[2]) return false;
      rem = rem.slice(m[0].length);
    } else {
      return false;
    }
  }
  return true;
}

function parseHtmlTree(html, doc, rootParent) {
  const stack = [rootParent];
  const topChildren = [];
  const voidTags = new Set(["input", "br", "hr", "img", "meta", "link"]);
  const tagRegex = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9]+)>|<([a-zA-Z0-9]+)((?:\s+[^>]*?)?)\s*(\/?)>/g;
  let match;
  while ((match = tagRegex.exec(html)) !== null) {
    if (match[0].startsWith("<!--")) continue;
    if (match[1]) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const tag = match[2].toLowerCase();
    const attrsStr = match[3] || "";
    const selfClosing = match[4] === "/" || voidTags.has(tag);
    const el = new MockNode(tag, doc);
    const attrRegex = /([a-zA-Z0-9_-]+)(?:="([^"]*)"|='([^']*)')?/g;
    let am;
    while ((am = attrRegex.exec(attrsStr)) !== null) {
      el.setAttribute(am[1], am[2] ?? am[3] ?? "");
    }
    const parent = stack[stack.length - 1];
    if (parent === rootParent) topChildren.push(el);
    else parent.children.push(el);
    el.parentElement = parent;
    if (!selfClosing) stack.push(el);
  }
  return topChildren;
}

function setupMockDocument() {
  const doc = {
    activeElement: null,
    createElement: (tag) => new MockNode(tag, doc),
    createDocumentFragment: () => {
      const frag = new MockNode("fragment", doc);
      frag._isFragment = true;
      return frag;
    }
  };
  global.document = doc;
  return doc;
}

// =========================================================================
// WCAG Contrast Helpers
// =========================================================================
function hexToRgb(hex) {
  const clean = hex.replace("#", "").trim();
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}
function relLuminance([r, g, b]) {
  const norm = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * norm[0] + 0.7152 * norm[1] + 0.0722 * norm[2];
}
function contrastRatio(hex1, hex2) {
  const l1 = relLuminance(hexToRgb(hex1));
  const l2 = relLuminance(hexToRgb(hex2));
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

console.log("\n=== FairTyper Phase 10 UX, Accessibility & Responsive Audit ===\n");

// -------------------------------------------------------------------------
// 1. Theme Contrast & CSS Integrity
// -------------------------------------------------------------------------
console.log("--- 1. Theme WCAG Contrast & Responsive CSS ---");

await runTest("1.1 Permanent Forest & Ivory theme meets WCAG AA (>= 4.5:1) contrast for primary and muted text", () => {
  const css = fs.readFileSync(path.join(projectRoot, "css/themes.css"), "utf8");
  const deepForest = css.match(/--forest-deep:\s*(#[0-9a-fA-F]{6})/)?.[1];
  const forestGreen = css.match(/--forest-green:\s*(#[0-9a-fA-F]{6})/)?.[1];
  const mutedOlive = css.match(/--muted-olive:\s*(#[0-9a-fA-F]{6})/)?.[1];
  const warmSand = css.match(/--warm-sand:\s*(#[0-9a-fA-F]{6})/)?.[1];
  const ivoryCream = css.match(/--ivory-cream:\s*(#[0-9a-fA-F]{6})/)?.[1];
  assert.ok(deepForest && forestGreen && mutedOlive && warmSand && ivoryCream, "Palette tokens extracted");
  assert.ok(contrastRatio(deepForest, mutedOlive) >= 4.5, "Muted Olive on Deep Forest must be >= 4.5:1");
  assert.ok(contrastRatio(deepForest, warmSand) >= 4.5, "Warm Sand on Deep Forest must be >= 4.5:1");
  assert.ok(contrastRatio(deepForest, ivoryCream) >= 4.5, "Ivory Cream on Deep Forest must be >= 4.5:1");
  assert.ok(contrastRatio(forestGreen, ivoryCream) >= 4.5, "Ivory Cream on Forest Green must be >= 4.5:1");
  assert.ok(contrastRatio(forestGreen, warmSand) >= 4.5, "Warm Sand on Forest Green must be >= 4.5:1");
});

await runTest("1.2 Global :focus-visible, reduced-motion media query, and mobile #toast-container alignment in main.css", () => {
  const css = fs.readFileSync(path.join(projectRoot, "css/main.css"), "utf8");
  assert.ok(css.includes(":focus-visible"), "Global :focus-visible ring present");
  assert.ok(css.includes("@media (prefers-reduced-motion: reduce)"), "Reduced motion media query present");
  assert.ok(css.includes("@media (max-width: 600px)") && css.includes("#toast-container"), "Mobile toast positioning rule present");
});

await runTest("1.3 Results span-3 responsive fix in results.css and horizontal padding in command-palette.css", () => {
  const resCss = fs.readFileSync(path.join(projectRoot, "css/results.css"), "utf8");
  assert.ok(resCss.includes(".res-sub-card-wide"), "Responsive wide card class defined");
  assert.ok(resCss.includes("@media (max-width: 360px)"), "Extra-small 360px responsive breakpoint present in results.css");

  const cmdCss = fs.readFileSync(path.join(projectRoot, "css/command-palette.css"), "utf8");
  assert.ok(/padding:\s*14vh\s+14px/.test(cmdCss), "Command palette backdrop has 14px horizontal mobile padding");
});

await runTest("1.4 modal.css fixes .setting-row mobile stacking typo and prevents stats/pb/history horizontal overflow", () => {
  const css = fs.readFileSync(path.join(projectRoot, "css/modal.css"), "utf8");
  assert.ok(!css.includes(".settings-row {"), "Broken .settings-row typo removed");
  assert.ok(css.includes(".setting-row {"), ".setting-row responsive flex-direction rule present");
  assert.ok(css.includes(".history-table-wrapper") && css.includes("overflow-x: auto"), "History table scrolls horizontally when needed");
  assert.ok(css.includes(".stats-grid") && css.includes("@media (max-width: 360px)"), "Stats grid responsive breakpoints present");
  assert.ok(css.includes(".cal-cell"), "Mobile calendar cell height adjustment present");
});

// -------------------------------------------------------------------------
// 2. HTML ARIA Landmarks, Dialogs, and Live Regions
// -------------------------------------------------------------------------
console.log("\n--- 2. HTML Accessibility & Semantics ---");

await runTest("2.1 index.html includes semantic nav, button labels, aria-pressed/expanded, dialogs, and live regions", () => {
  const html = fs.readFileSync(path.join(projectRoot, "index.html"), "utf8");
  assert.ok(html.includes('<nav class="nav-actions" aria-label="Quick tools and settings">'), "Header nav uses semantic <nav> landmark");
  assert.ok(html.includes('id="brand-logo" title="FairTyper Home" role="button" tabindex="0"'), "Brand logo is keyboard accessible button");
  assert.ok(html.includes('id="btn-sound-toggle"') && html.includes('aria-pressed="true"'), "Sound toggle exposes aria-pressed");
  assert.ok(html.includes('id="btn-music-toggle"') && html.includes('aria-pressed="false"'), "Music toggle exposes aria-pressed");
  assert.ok(html.includes('id="btn-toggle-rhythm-details"') && html.includes('aria-expanded="false"'), "Rhythm toggle exposes aria-expanded");
  assert.ok(html.includes('id="toast-container" aria-live="polite"'), "Toast container uses polite live region");
  assert.ok(html.includes('id="ios-install-modal"') && html.includes('role="dialog" aria-modal="true" aria-labelledby="ios-install-title"'), "iOS install modal declares dialog semantics");
  assert.ok(html.includes('class="res-sub-card res-sub-card-wide"'), "Results uses .res-sub-card-wide instead of inline grid-column span 3");
  assert.ok(!html.includes('style="grid-column: span 3;"'), "Hardcoded inline span 3 removed from index.html");
});

// -------------------------------------------------------------------------
// 3. CommandPalette Runtime Reliability & Accessibility
// -------------------------------------------------------------------------
console.log("\n--- 3. CommandPalette Audit Fixes ---");

await runTest("3.1 CommandPalette prevents NaN selection on empty search with ArrowDown/ArrowUp & restores focus", async () => {
  const doc = setupMockDocument();
  const triggerBtn = new MockNode("button", doc);
  doc.activeElement = triggerBtn;

  const container = new MockNode("div", doc);
  container.style.display = "none";

  let executed = null;
  const palette = new CommandPalette({
    container,
    onExecute: (a) => { executed = a; }
  });

  const dialog = container.querySelector(".cmd-palette-card");
  const listEl = container.querySelector(".cmd-palette-list");
  assert.strictEqual(dialog.getAttribute("role"), "dialog");
  assert.strictEqual(dialog.getAttribute("aria-modal"), "true");
  assert.strictEqual(listEl.getAttribute("role"), "listbox");

  palette.open();
  await new Promise((r) => setTimeout(r, 65));
  assert.strictEqual(palette.isOpen, true);
  assert.strictEqual(doc.activeElement, palette.inputEl);

  // Filter down to zero items via input event and press ArrowDown / ArrowUp / Enter
  palette.inputEl.value = "zzznomatchzzz";
  palette.inputEl.dispatchEvent({ type: "input" });
  assert.strictEqual(palette.filteredCommands.length, 0);
  assert.strictEqual(palette.selectedIndex, 0);

  palette.inputEl.dispatchEvent({ type: "keydown", key: "ArrowDown" });
  assert.strictEqual(Number.isNaN(palette.selectedIndex), false, "ArrowDown must not produce NaN");
  assert.strictEqual(palette.selectedIndex, 0);

  palette.inputEl.dispatchEvent({ type: "keydown", key: "ArrowUp" });
  assert.strictEqual(Number.isNaN(palette.selectedIndex), false, "ArrowUp must not produce NaN");
  assert.strictEqual(palette.selectedIndex, 0);

  palette.inputEl.dispatchEvent({ type: "keydown", key: "Enter" });
  assert.strictEqual(executed, null, "Enter on empty list does not invoke onExecute");

  // Restore valid filter and check option ARIA
  palette.inputEl.value = "Theme";
  palette.inputEl.dispatchEvent({ type: "input" });
  assert.ok(palette.filteredCommands.length > 0);
  const options = listEl.querySelectorAll(".cmd-item");
  assert.strictEqual(options[0].getAttribute("role"), "option");
  assert.strictEqual(options[0].getAttribute("aria-selected"), "true");

  palette.close();
  assert.strictEqual(palette.isOpen, false);
  assert.strictEqual(doc.activeElement, triggerBtn, "Close restores focus to trigger element");
});

// -------------------------------------------------------------------------
// 4. StatsModal, SettingsModal & CustomStudioModal A11y & Focus Lifecycle
// -------------------------------------------------------------------------
console.log("\n--- 4. Modals Dialog, Focus & Keyboard Controls ---");

await runTest("4.1 StatsModal exposes dialog/tablist ARIA, keyboard JSON import button, calendar labels, and restores focus", async () => {
  const doc = setupMockDocument();
  const openerBtn = new MockNode("button", doc);
  doc.activeElement = openerBtn;

  const container = new MockNode("div", doc);
  const mockIdb = {
    getSummaryStats: async () => ({
      totalTests: 0, avgWpm: 0, bestWpm: 0, avgAccuracy: 100,
      totalTimeSeconds: 0, hindiTests: 0, avgApm: 0, bestApm: 0
    }),
    getPersonalBests: async () => [],
    getRecentSessions: async () => [],
    getAllSessions: async () => [],
    getAllPersonalBests: async () => [],
    getAllDailySummaries: async () => [],
    getUnlockedAchievements: async () => [],
    getProblemKeys: async () => [],
    getAchievementProgress: async () => []
  };
  const mockSettings = {
    get: (k) => (k === "dailyGoalMinutes" ? 15 : 5),
    getStreak: () => ({ current: 0, longest: 0, totalActiveDays: 0 })
  };

  const modal = new StatsModal({
    container,
    idb: mockIdb,
    settingsManager: mockSettings,
    progressTracker: null,
    achievementsManager: null
  });

  const dialog = container.querySelector(".stats-modal-card");
  const tablist = container.querySelector(".stats-modal-tabs");
  assert.strictEqual(dialog.getAttribute("role"), "dialog");
  assert.strictEqual(dialog.getAttribute("aria-modal"), "true");
  assert.strictEqual(tablist.getAttribute("role"), "tablist");

  await modal.open("overview");
  assert.strictEqual(doc.activeElement, modal.closeBtn, "Opening focuses close button");

  const importBtn = container.querySelector("#btn-import-data");
  assert.ok(importBtn && importBtn.tagName === "BUTTON", "Overview renders focusable button for JSON import");
  assert.ok(container.querySelector("#stats-status-banner"), "Status banner exists for polite announcements");

  // Switch to calendar tab
  await modal.open("calendar");
  const calTab = container.querySelector('[data-tab="calendar"]');
  assert.strictEqual(calTab.getAttribute("aria-selected"), "true");

  const prevBtn = container.querySelector("#cal-prev-btn");
  const nextBtn = container.querySelector("#cal-next-btn");
  assert.ok(prevBtn.getAttribute("aria-label"), "Previous month button has aria-label");
  assert.ok(nextBtn.getAttribute("aria-label"), "Next month button has aria-label");

  const cells = container.querySelectorAll(".cal-cell[data-date]");
  assert.ok(cells.length >= 28);
  assert.ok(cells[0].getAttribute("aria-label"), "Calendar day cells have descriptive aria-label");

  // Click next month and ensure focus remains on #cal-next-btn after re-render
  const oldMonth = modal.calMonth;
  const oldYear = modal.calYear;
  nextBtn.dispatchEvent({ type: "click" });
  const expectedNextMonth = oldMonth === 12 ? 1 : oldMonth + 1;
  assert.strictEqual(modal.calMonth, expectedNextMonth);
  assert.strictEqual(doc.activeElement.id, "cal-next-btn", "Calendar navigation preserves button focus after re-render");
  if (oldMonth === 12) assert.strictEqual(modal.calYear, oldYear + 1);

  modal.close();
  assert.strictEqual(doc.activeElement, openerBtn, "Closing StatsModal restores previous focus");
});

await runTest("4.2 SettingsModal and CustomTextStudioModal implement dialog semantics, tab ARIA, and focus restore", async () => {
  const doc = setupMockDocument();
  const launcher = new MockNode("button", doc);
  doc.activeElement = launcher;

  const settingsContainer = new MockNode("div", doc);
  const settingsModal = new SettingsModal({
    container: settingsContainer,
    settingsManager: {
      settings: { theme: "charcoal", dailyGoalMinutes: 15 },
      get: () => 15,
      set: () => {},
      resetDefaults: () => {}
    },
    soundSynth: null,
    musicalEngine: null
  });

  const sDialog = settingsContainer.querySelector(".settings-modal-card");
  assert.strictEqual(sDialog.getAttribute("role"), "dialog");
  assert.strictEqual(sDialog.getAttribute("aria-modal"), "true");
  assert.strictEqual(sDialog.getAttribute("aria-labelledby"), "settings-modal-title");

  settingsModal.open();
  await new Promise((r) => setTimeout(r, 45));
  assert.strictEqual(doc.activeElement, settingsModal.closeBtn);
  settingsModal.close();
  assert.strictEqual(doc.activeElement, launcher);

  // Now check CustomTextStudioModal
  const studioContainer = new MockNode("div", doc);
  const studioModal = new CustomTextStudioModal({
    container: studioContainer,
    idb: { getAllCustomTexts: async () => [] }
  });

  const cDialog = studioContainer.querySelector(".custom-studio-card");
  const cTablist = studioContainer.querySelector(".stats-modal-tabs");
  assert.strictEqual(cDialog.getAttribute("role"), "dialog");
  assert.strictEqual(cDialog.getAttribute("aria-modal"), "true");
  assert.strictEqual(cTablist.getAttribute("role"), "tablist");

  studioModal.switchTab("studio");
  assert.strictEqual(studioContainer.querySelector('[data-studio-tab="studio"]').getAttribute("aria-selected"), "true");
  assert.strictEqual(studioContainer.querySelector('[data-studio-tab="library"]').getAttribute("aria-selected"), "false");

  await studioModal.open("library");
  await new Promise((r) => setTimeout(r, 45));
  assert.strictEqual(doc.activeElement, studioContainer.querySelector("#lib-search-input"));
  studioModal.close();
  assert.strictEqual(doc.activeElement, launcher);
});

// -------------------------------------------------------------------------
// 5. main.js Interaction & Scope Invariants
// -------------------------------------------------------------------------
console.log("\n--- 5. Main Controller Reliability & Scope Invariants ---");

await runTest("5.1 main.js Escape closes modals even inside inputs, pauses custom mode, syncs controls, and keeps audio/DB untouched", () => {
  const mainJs = fs.readFileSync(path.join(projectRoot, "js/main.js"), "utf8");

  // Modal Escape comes before active INPUT/TEXTAREA early return
  const escIdx = mainJs.indexOf('if (e.key === "Escape" && this.isModalOpen())');
  const inputReturnIdx = mainJs.indexOf('e.target !== this.dom.hiddenInput');
  assert.ok(escIdx !== -1 && escIdx < inputReturnIdx, "Modal Escape handler precedes input element return");

  // Escape pause works for custom mode as well as zen
  assert.ok(mainJs.includes('this.currentMode === "zen" || this.currentMode === "custom"'));

  // setMode("custom") does not mutate active state before passage selection
  const setModeBlock = mainJs.match(/setMode\(mode\)\s*\{[\s\S]*?this\.startNewTest\(\);\s*\}/)?.[0] || "";
  const earlyCustomIdx = setModeBlock.indexOf('this.openCustomTextModal()');
  const modeAssignIdx = setModeBlock.indexOf('this.currentMode = mode');
  assert.ok(earlyCustomIdx !== -1 && earlyCustomIdx < modeAssignIdx, "setMode('custom') defers mode activation until passage start");

  // Command palette toggle_sound syncs soundToggleBtn
  assert.ok(mainJs.includes('case "toggle_sound":') && mainJs.includes('this.dom.soundToggleBtn.setAttribute("aria-pressed"'));

  // Reduced motion guard in triggerConfetti
  assert.ok(mainJs.includes('(prefers-reduced-motion: reduce)'));

  // Brand logo wired to reset
  assert.ok(mainJs.includes('document.getElementById("brand-logo")'));

  // Non-negotiable preservation: DB_VERSION remains 2
  const idbJs = fs.readFileSync(path.join(projectRoot, "js/storage/indexed-db.js"), "utf8");
  assert.ok(idbJs.includes("const DB_VERSION = 2;"), "IndexedDB v2 schema preserved");
});

console.log("\n=======================================================");
console.log(`PHASE 10 TEST RESULTS: ${passed} / ${total} PASSED`);
console.log("=======================================================\n");
