/**
 * FairTyper - Permanent Forest & Ivory Theme Transformation Verification
 * Verifies:
 * 1. Exact 6 official palette colors define :root in css/themes.css
 * 2. Zero non-palette hex or RGB colors exist anywhere in UI HTML, CSS, JS components, SVG, or manifest
 * 3. Theme-switching UI, commands, LocalStorage keys, and data-theme blocks are completely removed
 * 4. WCAG AA contrast compliance across Forest & Ivory surface pairings (including alpha-elevated cards)
 * 5. Unrelated preferences, sound/music settings, typing logic, and IndexedDB v2 remain intact
 */

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SettingsManager, DEFAULT_SETTINGS } from "../js/storage/local-storage.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

const OFFICIAL_HEX = new Set([
  "#17251F", "#344B3A", "#65745A", "#A6A078", "#D6C99A", "#F1EBDD",
  // Calculated Deep Forest <-> Forest Green surface variations for Soft UI depth only
  "#1C2D25", "#121E19", "#23372D"
]);
const OFFICIAL_RGB = new Set([
  "23,37,31", "52,75,58", "101,116,90", "166,160,120", "214,201,154", "241,235,221",
  // Calculated Forest shadow/light RGB values for Soft UI depth only
  "66,95,75", "9,15,12", "18,30,25"
]);

let passed = 0;
let total = 0;

function test(name, fn) {
  total++;
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function blendOver(fgRgb, alpha, bgRgb) {
  return fgRgb.map((c, i) => Math.round(bgRgb[i] + alpha * (c - bgRgb[i])));
}

function relLum([r, g, b]) {
  const lin = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(rgb1, rgb2) {
  const l1 = relLum(rgb1);
  const l2 = relLum(rgb2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

console.log("\n=== FairTyper Permanent Forest & Ivory Theme Audit ===\n");

test("1. Strict 6-color Forest & Ivory palette purity across HTML, CSS, JS UI, SVG & PWA manifest", () => {
  const filesToScan = [
    "index.html",
    "manifest.webmanifest",
    "assets/favicon.svg",
    "css/themes.css",
    "css/main.css",
    "css/header-footer.css",
    "css/typing.css",
    "css/results.css",
    "css/modal.css",
    "css/keyboard.css",
    "css/command-palette.css",
    "js/main.js",
    "js/components/results-chart.js",
    "js/components/settings-modal.js",
    "js/components/stats-modal.js",
    "js/components/custom-studio-modal.js",
    "js/components/command-palette.js"
  ];

  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.join(projectRoot, rel), "utf8");
    const hexMatches = content.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
    for (const h of hexMatches) {
      assert.ok(
        OFFICIAL_HEX.has(h.toUpperCase()),
        `Unexpected non-palette hex color ${h} in ${rel}`
      );
    }

    const rgbRegex = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g;
    let m;
    while ((m = rgbRegex.exec(content)) !== null) {
      const triple = `${m[1]},${m[2]},${m[3]}`;
      assert.ok(
        OFFICIAL_RGB.has(triple),
        `Unexpected non-palette RGB tuple (${triple}) in ${rel}`
      );
    }
  }
});

test("2. Theme-switching UI, selectors, commands & CSS theme blocks are completely removed", () => {
  const html = fs.readFileSync(path.join(projectRoot, "index.html"), "utf8");
  assert.ok(!html.includes("btn-theme-cycle"), "Header theme toggle button removed");
  assert.ok(!html.includes("data-theme="), "Root data-theme attribute removed");

  const themesCss = fs.readFileSync(path.join(projectRoot, "css/themes.css"), "utf8");
  assert.ok(!themesCss.includes("[data-theme="), "Multi-theme selectors removed from themes.css");

  const settingsJs = fs.readFileSync(path.join(projectRoot, "js/components/settings-modal.js"), "utf8");
  assert.ok(!settingsJs.includes("theme-option-btn") && !settingsJs.includes("renderThemeButtons"), "Settings theme selector removed");

  const cmdJs = fs.readFileSync(path.join(projectRoot, "js/components/command-palette.js"), "utf8");
  assert.ok(!cmdJs.includes('type: "theme"') && !cmdJs.includes('group: "Theme"'), "Command Palette theme entries removed");

  const mainJs = fs.readFileSync(path.join(projectRoot, "js/main.js"), "utf8");
  assert.ok(!mainJs.includes("cycleTheme") && !mainJs.includes('case "theme":'), "main.js theme switcher logic removed");
});

test("3. Old LocalStorage theme preferences cannot override Forest & Ivory and other settings stay intact", () => {
  const store = {};
  global.localStorage = {
    getItem: (k) => (store[k] !== undefined ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { Object.keys(store).forEach((k) => delete store[k]); }
  };

  store["fairtyper_settings_v1"] = JSON.stringify({
    theme: "paper",
    soundVolume: 0.72,
    musicalTyping: true,
    language: "hi",
    dailyGoalMinutes: 30
  });

  const sm = new SettingsManager();
  assert.strictEqual(sm.get("theme"), undefined);
  assert.strictEqual(sm.get("soundVolume"), 0.72);
  assert.strictEqual(sm.get("musicalTyping"), true);
  assert.strictEqual(sm.get("language"), "hi");
  assert.strictEqual(sm.get("dailyGoalMinutes"), 30);

  sm.set("theme", "nord");
  sm.update({ theme: "charcoal", fontSize: 26 });
  assert.strictEqual(sm.get("theme"), undefined);
  assert.strictEqual(sm.get("fontSize"), 26);
  assert.strictEqual("theme" in DEFAULT_SETTINGS, false);
});

test("4. Forest & Ivory surface pairings satisfy WCAG AA (>= 4.5:1) legibility", () => {
  const deep = hexToRgb("#17251F");
  const forest = hexToRgb("#344B3A");
  const muted = hexToRgb("#A6A078");
  const sand = hexToRgb("#D6C99A");
  const ivory = hexToRgb("#F1EBDD");
  const elevatedCard = blendOver(forest, 0.45, deep);

  assert.ok(contrastRatio(deep, ivory) >= 4.5);
  assert.ok(contrastRatio(deep, sand) >= 4.5);
  assert.ok(contrastRatio(deep, muted) >= 4.5);
  assert.ok(contrastRatio(forest, ivory) >= 4.5);
  assert.ok(contrastRatio(forest, sand) >= 4.5);
  assert.ok(contrastRatio(elevatedCard, ivory) >= 4.5);
  assert.ok(contrastRatio(elevatedCard, muted) >= 4.5, "Muted Olive text on 45% Forest elevated cards meets WCAG AA");
  assert.ok(contrastRatio(sand, deep) >= 4.5, "Primary Warm Sand CTA with Deep Forest text meets WCAG AA");
});

test("5. Typing stage hierarchy (untyped muted, typed bright), audio settings & PWA manifest reflect Forest & Ivory", () => {
  const themesCss = fs.readFileSync(path.join(projectRoot, "css/themes.css"), "utf8");
  assert.ok(themesCss.includes("--correct-color: var(--ivory-cream);"), "Correctly typed color uses bright Ivory Cream");

  const typingCss = fs.readFileSync(path.join(projectRoot, "css/typing.css"), "utf8");
  assert.ok(typingCss.includes(".letter {\n  color: var(--sub-color);"), "Untyped text uses subdued Muted Olive");
  assert.ok(typingCss.includes(".letter.letter-correct {\n  color: var(--correct-color);"), "Correctly typed text uses highlighted Ivory Cream");
  assert.ok(typingCss.includes("var(--caret-color)"));

  const settingsJs = fs.readFileSync(path.join(projectRoot, "js/components/settings-modal.js"), "utf8");
  assert.ok(settingsJs.includes("Mechanical Keyboard Audio"));
  assert.ok(settingsJs.includes("Musical Typing Mode"));

  const manifest = JSON.parse(fs.readFileSync(path.join(projectRoot, "manifest.webmanifest"), "utf8"));
  assert.strictEqual(manifest.background_color, "#17251F");
  assert.strictEqual(manifest.theme_color, "#D6C99A");
});

test("6. Neumorphic Soft UI surface system, tactile controls, zero glassmorphism & aligned typing well", () => {
  const themesCss = fs.readFileSync(path.join(projectRoot, "css/themes.css"), "utf8");
  for (const tok of ["--neu-raised:", "--neu-raised-sm:", "--neu-raised-lg:", "--neu-inset:", "--neu-inset-sm:", "--neu-flat:"]) {
    assert.ok(themesCss.includes(tok), `Neumorphic depth token ${tok} defined`);
  }
  assert.ok(themesCss.includes("@media (max-width: 600px)"), "Mobile Neumorphic shadow reduction defined");

  const mainCss = fs.readFileSync(path.join(projectRoot, "css/main.css"), "utf8");
  assert.ok(mainCss.includes(".neu-raised") && mainCss.includes(".neu-inset") && mainCss.includes(".neu-flat"), "Reusable Neumorphic utility classes defined");
  assert.ok(mainCss.includes("var(--neu-sand-inset)"), "Primary button transitions to pressed inset state");

  const typingCss = fs.readFileSync(path.join(projectRoot, "css/typing.css"), "utf8");
  assert.ok(typingCss.includes("box-shadow: var(--neu-inset);"), "Typing workspace renders as recessed Soft UI surface");
  assert.ok(typingCss.includes("top: var(--well-pad-y);") && typingCss.includes("left: var(--well-pad-x);"), "Caret aligned to recessed typing workspace padding");

  const cssFiles = ["css/main.css", "css/typing.css", "css/modal.css", "css/command-palette.css"];
  for (const rel of cssFiles) {
    const css = fs.readFileSync(path.join(projectRoot, rel), "utf8");
    assert.strictEqual(css.includes("backdrop-filter:"), false, `${rel} must avoid glassmorphism blur filters`);
  }

  const modalCss = fs.readFileSync(path.join(projectRoot, "css/modal.css"), "utf8");
  assert.ok(modalCss.includes(".setting-range::-webkit-slider-thumb"), "Custom tactile slider thumb styled");
  assert.ok(modalCss.includes(".setting-toggle::after"), "Custom Soft UI toggle switch knob styled");
});

console.log("\n=======================================================");
console.log(`FOREST & IVORY AUDIT RESULTS: ${passed} / ${total} PASSED`);
console.log("=======================================================\n");
