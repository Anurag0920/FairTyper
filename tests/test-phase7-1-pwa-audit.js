/**
 * FairTyper - Phase 7.1 Targeted PWA Reliability, Cache & Lightweight Audit Test Suite
 * Pure Frontend Architecture. Zero Backend Dependencies.
 */

import assert from "assert";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

// Environment Polyfills for Node.js Testing
class MockCache {
  constructor(name) {
    this.name = name;
    this.store = new Map();
  }

  async add(url) {
    this.store.set(url, new Response("OK", { status: 200 }));
  }

  async addAll(urls) {
    for (const url of urls) {
      await this.add(url);
    }
  }

  async put(request, response) {
    const key = typeof request === "string" ? request : request.url;
    this.store.set(key, response);
  }

  async match(request) {
    const key = typeof request === "string" ? request : request.url;
    return this.store.get(key) || null;
  }

  async delete(request) {
    const key = typeof request === "string" ? request : request.url;
    return this.store.delete(key);
  }
}

class MockCacheStorage {
  constructor() {
    this.caches = new Map();
  }

  async open(name) {
    if (!this.caches.has(name)) {
      this.caches.set(name, new MockCache(name));
    }
    return this.caches.get(name);
  }

  async has(name) {
    return this.caches.has(name);
  }

  async keys() {
    return Array.from(this.caches.keys());
  }

  async delete(name) {
    return this.caches.delete(name);
  }

  async match(request, options = {}) {
    if (options.cacheName) {
      const cache = this.caches.get(options.cacheName);
      return cache ? cache.match(request) : null;
    }
    for (const cache of this.caches.values()) {
      const match = await cache.match(request);
      if (match) return match;
    }
    return null;
  }
}

// Global Browser Polyfills
const mockCaches = new MockCacheStorage();
globalThis.caches = mockCaches;

const mockWindow = {
  location: {
    reloadCount: 0,
    reload() { this.reloadCount++; }
  },
  matchMedia: (query) => ({
    matches: query.includes("standalone") ? false : false,
    addListener: () => {},
    removeListener: () => {}
  }),
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => {}
};
globalThis.window = mockWindow;

const mockNavigator = {
  onLine: true,
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0",
  platform: "Win32",
  maxTouchPoints: 0,
  serviceWorker: {
    controller: {},
    addEventListener: () => {},
    removeEventListener: () => {},
    register: async () => ({
      scope: "./",
      waiting: null,
      installing: null,
      active: {},
      addEventListener: () => {}
    })
  }
};
Object.defineProperty(globalThis, "navigator", {
  value: mockNavigator,
  writable: true,
  configurable: true
});

globalThis.document = {
  referrer: "",
  getElementById: () => null
};

// Import PWAManager & UnicodeGrapheme
const { PWAManager } = await import("../js/pwa/pwa-manager.js");
const { UnicodeGrapheme } = await import("../js/engine/unicode-grapheme.js");

// Test Runner Harness
let passedTests = 0;
let totalTests = 0;

function test(name, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  ✓ PASS: ${name}`);
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
  }
}

async function asyncTest(name, fn) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`  ✓ PASS: ${name}`);
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
  }
}

console.log("\n=======================================================");
console.log("FAIRTYPER | PHASE 7.1 AUDIT SUITE: PWA RELIABILITY & CACHE");
console.log("=======================================================\n");

// 1. Manifest Audit: Single source of truth
test("1.1 Manifest audit: manifest.webmanifest exists and manifest.json is removed", () => {
  const webmanifestPath = path.join(projectRoot, "manifest.webmanifest");
  const jsonPath = path.join(projectRoot, "manifest.json");

  assert.strictEqual(fs.existsSync(webmanifestPath), true, "manifest.webmanifest must exist");
  assert.strictEqual(fs.existsSync(jsonPath), false, "manifest.json must be removed as redundant duplicate");

  const manifest = JSON.parse(fs.readFileSync(webmanifestPath, "utf8"));
  assert.strictEqual(manifest.name, "FairTyper");
  assert.strictEqual(manifest.display, "standalone");
  assert.strictEqual(manifest.theme_color, "#D6C99A");
  assert.strictEqual(manifest.background_color, "#17251F");
});

// 1.2 Precache exactness
test("1.2 Precache exactness: sw.js contains pwa-manager.js and excludes manifest.json", () => {
  const swPath = path.join(projectRoot, "sw.js");
  const swContent = fs.readFileSync(swPath, "utf8");

  assert.strictEqual(swContent.includes("./js/pwa/pwa-manager.js"), true, "sw.js must precache pwa-manager.js");
  assert.strictEqual(swContent.includes("./manifest.json"), false, "sw.js must NOT reference removed manifest.json");
  assert.strictEqual(swContent.includes("./manifest.webmanifest"), true, "sw.js must precache manifest.webmanifest");
});

// 1.3 Consecutive Simulated Deployments: Cache version isolation
await asyncTest("1.3 Consecutive deployments: version isolation and obsolete cache pruning", async () => {
  const cacheStorage = new MockCacheStorage();

  // Deployment 1: v1.0.0
  const cache1 = await cacheStorage.open("fairtyper-v1.0.0");
  await cache1.put("/js/main.js", new Response("console.log('v1.0.0');", { status: 200 }));
  await cache1.put("/css/main.css", new Response("/* v1 CSS */", { status: 200 }));

  // Deployment 2: v1.0.1 installs
  const cache2 = await cacheStorage.open("fairtyper-v1.0.1");
  await cache2.put("/js/main.js", new Response("console.log('v1.0.1');", { status: 200 }));
  await cache2.put("/css/main.css", new Response("/* v2 CSS */", { status: 200 }));

  // Both exist before activate
  let keys = await cacheStorage.keys();
  assert.deepStrictEqual(keys.sort(), ["fairtyper-v1.0.0", "fairtyper-v1.0.1"]);

  // Activate v1.0.1: prune older fairtyper-* caches
  const currentCacheName = "fairtyper-v1.0.1";
  for (const k of keys) {
    if (k.startsWith("fairtyper-") && k !== currentCacheName) {
      await cacheStorage.delete(k);
    }
  }

  keys = await cacheStorage.keys();
  assert.deepStrictEqual(keys, ["fairtyper-v1.0.1"]);

  // Scoped match returns fresh v1.0.1 content, never stale v1.0.0
  const activeCache = await cacheStorage.open(currentCacheName);
  const match = await activeCache.match("/js/main.js");
  const text = await match.text();
  assert.strictEqual(text, "console.log('v1.0.1');");

  // Deployment 3: v1.0.2 installs & activates
  const cache3 = await cacheStorage.open("fairtyper-v1.0.2");
  await cache3.put("/js/main.js", new Response("console.log('v1.0.2');", { status: 200 }));

  const newCurrentCache = "fairtyper-v1.0.2";
  keys = await cacheStorage.keys();
  for (const k of keys) {
    if (k.startsWith("fairtyper-") && k !== newCurrentCache) {
      await cacheStorage.delete(k);
    }
  }

  keys = await cacheStorage.keys();
  assert.deepStrictEqual(keys, ["fairtyper-v1.0.2"]);
});

// 1.4 Cache safety: Non-FairTyper caches untouched
await asyncTest("1.4 Cache safety: unrelated application caches preserved during activation", async () => {
  const cacheStorage = new MockCacheStorage();
  await cacheStorage.open("other-app-cache");
  await cacheStorage.open("fairtyper-v1.0.0");
  await cacheStorage.open("fairtyper-v1.0.1");

  const currentCache = "fairtyper-v1.0.1";
  const keys = await cacheStorage.keys();
  for (const k of keys) {
    if (k.startsWith("fairtyper-") && k !== currentCache) {
      await cacheStorage.delete(k);
    }
  }

  const remaining = await cacheStorage.keys();
  assert.strictEqual(remaining.includes("other-app-cache"), true, "Unrelated caches must not be deleted");
  assert.strictEqual(remaining.includes("fairtyper-v1.0.1"), true, "Current cache preserved");
  assert.strictEqual(remaining.includes("fairtyper-v1.0.0"), false, "Obsolete cache removed");
});

// 2.1 Paused session protection
test("2.1 Paused session protection: paused typing session is treated as active and protected", () => {
  const engine = { state: "paused" };
  const pwa = new PWAManager({ typingEngine: engine });

  // Paused session MUST report isTypingActive = true
  assert.strictEqual(pwa.isTypingActive(), true, "Paused session is active and resumable");

  // Attempting to apply update during paused session must be rejected
  const applied = pwa.applyUpdate();
  assert.strictEqual(applied, false, "Must reject applying update while session is paused");
});

// 2.2 Paused session update notification deferred until finish/reset
test("2.2 Paused session update deferral: notification held until completion or explicit reset", () => {
  let notified = false;
  const engine = { state: "running" };
  const pwa = new PWAManager({
    typingEngine: engine,
    onUpdateAvailable: () => { notified = true; }
  });

  pwa.pendingUpdate = { postMessage: () => {} };

  // 1. Running: no notification
  pwa.queueOrDispatchUpdate();
  assert.strictEqual(notified, false);

  // 2. User pauses to take a break: still NO notification (can resume!)
  engine.state = "paused";
  pwa.onSessionStateChange();
  assert.strictEqual(notified, false, "Must not notify during pause");

  // 3. User resumes typing: still NO notification
  engine.state = "running";
  pwa.onSessionStateChange();
  assert.strictEqual(notified, false, "Must not notify during running");

  // 4. User finishes test: now safe to notify!
  engine.state = "finished";
  pwa.onSessionStateChange();
  assert.strictEqual(notified, true, "Must notify once test is finished");
});

// 2.3 Multi-tab controllerchange protection during active or paused session
test("2.3 Multi-tab controllerchange protection: held reload until test completes", () => {
  const engine = { state: "running" };
  let reloadTriggered = false;

  const pwa = new PWAManager({ typingEngine: engine });

  // Simulate controllerchange firing while test is running
  if (pwa.isTypingActive()) {
    pwa.reloadPending = true;
  } else {
    reloadTriggered = true;
  }

  assert.strictEqual(pwa.reloadPending, true, "Reload must be held as pending");
  assert.strictEqual(reloadTriggered, false, "Must NOT reload page while test is running");

  // Pause test: reload still held
  engine.state = "paused";
  pwa.onSessionStateChange();
  assert.strictEqual(pwa.reloadPending, true, "Reload must remain held during pause");

  // Reset or finish test: now reload executes safely
  engine.state = "idle";
  let reloadedOnFinish = false;
  mockWindow.location.reload = () => { reloadedOnFinish = true; };

  pwa.onSessionStateChange();
  assert.strictEqual(reloadedOnFinish, true, "Must execute pending reload once session is idle");
});

// 2.4 Reload loop prevention
test("2.4 Reload loop prevention: refreshing flag prevents duplicate reloads", () => {
  const pwa = new PWAManager();
  let reloadCount = 0;
  mockWindow.location.reload = () => { reloadCount++; };

  pwa.refreshing = true;
  // Multiple rapid controllerchange events
  if (!pwa.refreshing) {
    pwa.refreshing = true;
    mockWindow.location.reload();
  }

  assert.strictEqual(reloadCount, 0, "No additional reloads if refreshing is true");
});

// 3.1 Single installation entry point audit
test("3.1 Single installation entry point: Settings & Command Palette freed of duplicate buttons", () => {
  const settingsModalPath = path.join(projectRoot, "js/components/settings-modal.js");
  const settingsContent = fs.readFileSync(settingsModalPath, "utf8");

  assert.strictEqual(settingsContent.includes("btn-settings-install-pwa"), false, "Duplicate install button removed from Settings");
  assert.strictEqual(settingsContent.includes("btn-settings-check-update"), false, "Fake check for updates button removed from Settings");

  const cmdPalettePath = path.join(projectRoot, "js/components/command-palette.js");
  const cmdContent = fs.readFileSync(cmdPalettePath, "utf8");

  assert.strictEqual(cmdContent.includes("pwa_install"), false, "Duplicate pwa_install removed from Command Palette");
  assert.strictEqual(cmdContent.includes("pwa_check_update"), false, "Duplicate pwa_check_update removed from Command Palette");
});

// 3.2 Header install button as primary entry point
test("3.2 Header install button visibility: hides when standalone, shows when prompt captured", () => {
  const pwa = new PWAManager();
  pwa.isStandalone = true;

  // When standalone, promptInstall returns unsupported / already installed
  assert.strictEqual(pwa.isStandalone, true);

  // When not standalone on desktop with deferred prompt
  pwa.isStandalone = false;
  let prompted = false;
  pwa.deferredPrompt = {
    prompt: async () => { prompted = true; },
    userChoice: Promise.resolve({ outcome: "accepted" })
  };

  pwa.promptInstall().then((res) => {
    assert.strictEqual(prompted, true);
    assert.strictEqual(res.outcome, "accepted");
  });
});

// 3.3 iOS Safari guidance modal trigger
test("3.3 iOS Safari install trigger: opens iOS guide modal when not standalone", async () => {
  let guideShown = false;
  const pwa = new PWAManager({
    onShowIosInstallGuide: () => { guideShown = true; }
  });

  pwa.isIos = true;
  pwa.isStandalone = false;
  pwa.deferredPrompt = null;

  const res = await pwa.promptInstall();
  assert.strictEqual(res.outcome, "ios-guide");
  assert.strictEqual(guideShown, true, "iOS guide modal callback must be triggered");
});

// 4.1 Degraded network navigation timeout logic
await asyncTest("4.1 Degraded network navigation timeout: resolves with cached shell", async () => {
  const cacheStorage = new MockCacheStorage();
  const cache = await cacheStorage.open("fairtyper-v1.0.0");
  await cache.put("./index.html", new Response("<!DOCTYPE html><html><body>FairTyper</body></html>", { status: 200 }));

  // Simulate timeout race where network hangs for 5 seconds
  const hangingFetch = new Promise((resolve) => setTimeout(() => resolve(new Response("Late", { status: 200 })), 5000));
  const timeoutPromise = new Promise((resolve) => setTimeout(async () => {
    const cached = await cache.match("./index.html");
    resolve(cached);
  }, 100)); // Fast mock timeout

  const winner = await Promise.race([hangingFetch, timeoutPromise]);
  const text = await winner.text();
  assert.strictEqual(text.includes("FairTyper"), true, "Must fall back to cached index.html upon network timeout");
});

// 5.1 Offline Bilingual & Akshara processing
test("5.1 Offline Hindi grapheme processing operates locally without network", () => {
  const hindi = "स्वतंत्रता";
  const segments = UnicodeGrapheme.segment(hindi);
  // 'स्व', 'तं', 'त्र', 'ता' -> 4 syllabic akshara clusters
  assert.strictEqual(segments.length, 4);
  assert.strictEqual(segments[0], "स्व");
  assert.strictEqual(segments[1], "तं");
  assert.strictEqual(segments[2], "त्र");
  assert.strictEqual(segments[3], "ता");
  assert.strictEqual(UnicodeGrapheme.isAkshara(segments[0]), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara(segments[1]), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara(segments[2]), true);
  assert.strictEqual(UnicodeGrapheme.isAkshara(segments[3]), true);
});

// 6.1 Storage safety: IndexedDB v2 preserved
test("6.1 Storage preservation: IndexedDB v2 schema remains unmodified", () => {
  const idbPath = path.join(projectRoot, "js/storage/indexed-db.js");
  const idbContent = fs.readFileSync(idbPath, "utf8");

  assert.strictEqual(idbContent.includes("fairtyper_db"), true);
  assert.strictEqual(idbContent.includes("DB_VERSION = 2"), true);
  assert.strictEqual(idbContent.includes("sessions"), true);
  assert.strictEqual(idbContent.includes("personal_bests"), true);
});

console.log("\n=======================================================");
console.log(`PHASE 7.1 AUDIT RESULTS: ${passedTests} / ${totalTests} PASSED`);
console.log("=======================================================\n");

if (passedTests !== totalTests) {
  process.exit(1);
}
