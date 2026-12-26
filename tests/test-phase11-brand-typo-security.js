/**
 * FairTyper - Security Audit, Typography & Brand Polish Verification Suite
 * Verifies:
 * 1. Removal of internal development labels ("Frontend Only", "Client-side", "AI Slop") from public-facing UI
 * 2. Offline-safe editorial typography tokens with Devanagari fallback & zero external font dependencies
 * 3. XSS escaping for HTML metacharacters across dynamic Stats, Results, Toasts, and Custom Studio
 * 4. Prototype-pollution defense, JSON backup validation, LocalStorage sanitization & file-size caps
 * 5. Strict Content-Security-Policy (no inline script/onclick), Netlify/dev security headers, and SW origin guard
 */

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  escapeHtml,
  stripDangerousKeys,
  validateBackupPayload,
  MAX_BACKUP_FILE_BYTES,
  MAX_TXT_IMPORT_BYTES
} from "../js/security/sanitize.js";
import { SettingsManager } from "../js/storage/local-storage.js";
import { validateTxtImport } from "../js/words/custom-library-utils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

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

console.log("\n=== FairTyper Brand Cleanup, Typography & Security Audit ===\n");

// 1. Public-Facing Brand Cleanup
console.log("--- 1. Public-Facing Wording Cleanup ---");

test("1.1 Public HTML, manifest, and UI modals contain no 'Frontend Only', 'Client-Side', or 'AI Slop' copy", () => {
  const indexHtml = fs.readFileSync(path.join(projectRoot, "index.html"), "utf8");
  const manifest = fs.readFileSync(path.join(projectRoot, "manifest.webmanifest"), "utf8");
  const statsJs = fs.readFileSync(path.join(projectRoot, "js/components/stats-modal.js"), "utf8");

  const forbidden = [/frontend[\s-]only/i, /client[\s-]side/i, /ai\s*slop/i, /\(IndexedDB\)/i];
  for (const rx of forbidden) {
    assert.strictEqual(rx.test(indexHtml), false, `index.html must not contain ${rx}`);
    assert.strictEqual(rx.test(manifest), false, `manifest.webmanifest must not contain ${rx}`);
  }
  assert.strictEqual(/Recent Tests \(IndexedDB\)/i.test(statsJs), false, "Stats table title cleaned");
  assert.ok(indexHtml.includes("Bilingual"), "Legitimate product descriptor present");
});

// 2. Editorial Typography System & Offline Font Safety
console.log("\n--- 2. Typography Redesign & Offline Safety ---");

test("2.1 Zero external Google Fonts links; centralized CSS typography tokens with Devanagari fallback", () => {
  const indexHtml = fs.readFileSync(path.join(projectRoot, "index.html"), "utf8");
  assert.strictEqual(indexHtml.includes("fonts.googleapis.com"), false, "No external font stylesheet dependency");
  assert.strictEqual(indexHtml.includes("fonts.gstatic.com"), false, "No external font preconnect");

  const themesCss = fs.readFileSync(path.join(projectRoot, "css/themes.css"), "utf8");
  assert.ok(themesCss.includes("--font-display:"), "Editorial display font stack defined");
  assert.ok(themesCss.includes("--font-sans:"), "UI sans font stack defined");
  assert.ok(themesCss.includes("--font-mono-ui:"), "UI monospace numerals font stack defined");
  assert.ok(themesCss.includes("Noto Sans Devanagari"), "Devanagari script fallback included");

  const typingCss = fs.readFileSync(path.join(projectRoot, "css/typing.css"), "utf8");
  assert.ok(typingCss.includes("--font-family-typing") && typingCss.includes("--typing-line-height"), "Typing passage alignment tokens preserved");
});

// 3. XSS Escaping & Safe HTML Rendering
console.log("\n--- 3. XSS & Injection Defenses ---");

test("3.1 escapeHtml blocks HTML/script injection while preserving English & Hindi Devanagari text", () => {
  const attack = `<img src=x onerror="alert(1)"><script>fetch('evil')</script>`;
  const escaped = escapeHtml(attack);
  assert.strictEqual(escaped.includes("<"), false);
  assert.strictEqual(escaped.includes(">"), false);
  assert.strictEqual(escaped.includes('"'), false);

  const bilingual = `नमस्ते — कक्षा क्षत्रिय "FairTyper"`;
  const escapedHindi = escapeHtml(bilingual);
  assert.ok(escapedHindi.includes("नमस्ते") && escapedHindi.includes("कक्षा"), "Devanagari preserved intact");
});

test("3.2 stats-modal.js and main.js sanitize dynamic HTML interpolations via escapeHtml", () => {
  const statsJs = fs.readFileSync(path.join(projectRoot, "js/components/stats-modal.js"), "utf8");
  const mainJs = fs.readFileSync(path.join(projectRoot, "js/main.js"), "utf8");

  assert.ok(statsJs.includes("escapeHtml(pk.key)"), "Weak key labels escaped in StatsModal");
  assert.ok(statsJs.includes("escapeHtml(s.mode)"), "Imported session mode escaped in StatsModal");
  assert.ok(statsJs.includes("escapeHtml(ach.title)"), "Achievement title escaped in StatsModal");
  assert.ok(mainJs.includes("escapeHtml(k)"), "Problem keys escaped in Results");
  assert.ok(mainJs.includes("escapeHtml(ach.title)"), "Achievement toast title escaped in main.js");
});

// 4. Backup JSON, Prototype Pollution, File Size & Settings Validation
console.log("\n--- 4. Backup Validation, Prototype Pollution & Settings Hardening ---");

test("4.1 validateBackupPayload strips __proto__/constructor, rejects malformed backups & clamps bad fields", () => {
  assert.throws(() => validateBackupPayload(null));
  assert.throws(() => validateBackupPayload({ sessions: "not-an-array" }));

  // Prototype pollution attempt parsed from raw JSON
  const rawJson = JSON.parse(`{
    "sessions": [{
      "timestamp": 1700000000000,
      "mode": "<script>alert(1)</script>",
      "wpm": 999999,
      "accuracy": -40,
      "keyErrors": { "a": 3, "toolongkeystringexceeding16chars": 9 }
    }],
    "personalBests": [
      { "key": "time:30:en", "speed": 65, "accuracy": 98 },
      { "key": "achievement:hacked", "speed": 999 }
    ],
    "dailySummaries": [
      { "date": "2026-12-26", "activeSeconds": 300, "sessionsCount": 2 },
      { "date": "bad-date-fmt", "activeSeconds": 100 }
    ],
    "achievements": [
      { "id": "first_test", "unlockedAt": "2026-12-26T00:00:00.000Z" },
      { "id": "<svg onload=alert(1)>", "unlockedAt": "now" }
    ],
    "__proto__": { "polluted": true }
  }`);

  const clean = validateBackupPayload(rawJson);
  assert.strictEqual(({}).polluted, undefined, "Object.prototype must not be polluted");
  assert.strictEqual(clean.sessions.length, 1);
  assert.strictEqual(clean.sessions[0].wpm, 1000, "Out-of-range WPM clamped safely");
  assert.strictEqual(clean.sessions[0].accuracy, 0, "Negative accuracy clamped to 0");
  assert.strictEqual(clean.sessions[0].keyErrors.a, 3);
  assert.strictEqual(clean.sessions[0].keyErrors.toolongkeystringexceeding16chars, undefined);

  assert.strictEqual(clean.personalBests.length, 1, "Invalid PB namespace rejected");
  assert.strictEqual(clean.personalBests[0].key, "time:30:en");
  assert.strictEqual(clean.dailySummaries.length, 1, "Invalid date format rejected");
  assert.strictEqual(clean.achievements.length, 1, "Unsafe achievement ID rejected");

  const stripped = stripDangerousKeys(JSON.parse('{"__proto__":{"p":1},"constructor":{"x":2},"safe":42}'));
  assert.strictEqual(Object.prototype.hasOwnProperty.call(stripped, "__proto__"), false);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(stripped, "constructor"), false);
  assert.strictEqual(stripped.safe, 42);
});

test("4.2 SettingsManager rejects CSS injection in fontFamily, invalid types, and forbidden keys", () => {
  const store = {};
  global.localStorage = {
    getItem: (k) => (store[k] !== undefined ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };

  store["fairtyper_settings_v1"] = JSON.stringify({
    fontFamily: "evil; background: url(https://evil.test)",
    fontSize: 99999,
    soundVolume: -10,
    language: "javascript",
    theme: "paper",
    injectedKey: "oops"
  });

  const sm = new SettingsManager();
  assert.strictEqual(sm.get("fontFamily"), "JetBrains Mono", "Unwhitelisted fontFamily rejected");
  assert.strictEqual(sm.get("fontSize"), 36, "fontSize clamped safely");
  assert.strictEqual(sm.get("soundVolume"), 0, "Negative volume clamped to 0");
  assert.strictEqual(sm.get("language"), "en", "Invalid language reset to safe default");
  assert.strictEqual(sm.get("theme"), undefined);
  assert.strictEqual(sm.get("injectedKey"), undefined);
});

test("4.3 validateTxtImport enforces 2 MB limit while allowing legitimate long Hindi/English UTF-8 text", () => {
  const oversized = validateTxtImport("huge.txt", "hello world", [], MAX_TXT_IMPORT_BYTES + 1);
  assert.strictEqual(oversized.ok, false);
  assert.ok(oversized.error.includes("too large"));

  const validHindi = validateTxtImport("hindi.txt", "यह एक सुरक्षित हिंदी पाठ है।", [], 128);
  assert.strictEqual(validHindi.ok, true);
  assert.strictEqual(MAX_BACKUP_FILE_BYTES, 10 * 1024 * 1024);
});

// 5. CSP, Inline Handler Removal, Security Headers & SW Origin Isolation
console.log("\n--- 5. Content Security Policy, Headers & Service Worker Isolation ---");

test("5.1 Strict CSP without unsafe-inline scripts, no inline onclick handlers, and SW same-origin guard", () => {
  const indexHtml = fs.readFileSync(path.join(projectRoot, "index.html"), "utf8");
  assert.strictEqual(/\son[a-z]+\s*=/i.test(indexHtml), false, "No inline DOM event attributes in index.html");
  assert.strictEqual(/<script(?![^>]*\bsrc=)/i.test(indexHtml), false, "No inline <script> blocks in index.html");

  const netlify = fs.readFileSync(path.join(projectRoot, "netlify.toml"), "utf8");
  assert.ok(netlify.includes("Content-Security-Policy"), "netlify.toml sets CSP header");
  assert.ok(netlify.includes("script-src 'self'"), "CSP restricts scripts strictly to self");
  assert.strictEqual(netlify.includes("script-src 'self' 'unsafe-inline'"), false, "CSP avoids unsafe-inline scripts");
  assert.ok(netlify.includes('X-Frame-Options = "DENY"'));
  assert.ok(netlify.includes('X-Content-Type-Options = "nosniff"'));
  assert.ok(netlify.includes("Permissions-Policy"));
  assert.strictEqual(netlify.includes('Access-Control-Allow-Origin = "*"'), false, "Wildcard CORS removed");

  const sw = fs.readFileSync(path.join(projectRoot, "sw.js"), "utf8");
  assert.ok(sw.includes("url.origin !== self.location.origin"), "Service Worker rejects cross-origin requests");
  assert.ok(sw.includes("./js/security/sanitize.js"), "Sanitize helper precached for offline PWA");
});

console.log("\n=======================================================");
console.log(`PHASE 11 AUDIT RESULTS: ${passed} / ${total} PASSED`);
console.log("=======================================================\n");
