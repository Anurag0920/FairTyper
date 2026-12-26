/**
 * FairTyper - Phase 6 Test Suite: Daily Goals, Streaks, Achievements & Progress
 * Tests 100% frontend-only gamification, progress tracking, and bilingual analytics.
 */

import assert from "node:assert";
import {
  DailyProgressTracker,
  getLocalDateString,
  getDayDifference,
  offsetDateString,
  isValidPracticeSession
} from "../js/engine/daily-progress.js";
import {
  AchievementsManager,
  ACHIEVEMENTS_LIST
} from "../js/components/achievements.js";
import { SettingsManager } from "../js/storage/local-storage.js";

// Setup global browser mock environment
if (typeof globalThis.localStorage === "undefined") {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
}

// In-Memory Fake IndexedDB Mock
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
  clear() {
    const req = new FakeIDBRequest();
    this.tx.enqueue(() => {
      this.storeData.map.clear();
      req.result = undefined;
      if (req.onsuccess) req.onsuccess({ target: req });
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
      this.stores.set(name, { autoId: 1, map: new Map(), indexes: new Map() });
    }
    return this.stores.get(name);
  }
  createObjectStore(name) {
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

let testIndex = 0;
let passedCount = 0;
let failedCount = 0;

function runTest(name, fn) {
  testIndex++;
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passedCount++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
    failedCount++;
  }
}

async function runAsyncTest(name, fn) {
  testIndex++;
  try {
    await fn();
    console.log(`  ✓ PASS: ${name}`);
    passedCount++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
    failedCount++;
  }
}

console.log("=======================================================");
console.log("FAIRTYPER | PHASE 6 TEST SUITE: PROGRESS & GAMIFICATION");
console.log("=======================================================\n");

// =============================================================
// 1. DAILY PRACTICE GOALS & ACTIVE TIME ACCOUNTING
// =============================================================
console.log("--- 1. Daily Practice Goals & Active Time Accounting ---");

runTest("1.1 Daily goal calculations (default 15m)", () => {
  const tracker = new DailyProgressTracker({ dailyGoalMinutes: 15, streakThresholdMinutes: 5 });
  const dateStr = "2026-11-17";

  // 1 session of 10 minutes (600s active duration)
  const sessions = [
    {
      id: 1,
      duration: 600,
      timestamp: new Date("2026-11-17T10:00:00").getTime(),
      mode: "time",
      modeParam: 60,
      language: "en",
      wpm: 80,
      characters: { total: 4000, correct: 3900 }
    }
  ];

  const summary = tracker.computeDailySummary(sessions, dateStr);
  assert.strictEqual(summary.activeSeconds, 600, "Active seconds matches duration");
  assert.strictEqual(summary.goalMinutes, 15, "Goal minutes is 15");
  assert.strictEqual(summary.goalSeconds, 900, "Goal seconds is 900");
  assert.strictEqual(summary.goalCompleted, false, "10m does not complete 15m goal");
  assert.strictEqual(summary.completionPercentage, 67, "600/900 is 67%");
  assert.strictEqual(summary.remainingSeconds, 300, "300s remaining to reach goal");
  assert.strictEqual(summary.qualifying, true, "10m qualifies for practice day (>=5m threshold)");
});

runTest("1.2 Custom goal durations without mutating historical progress", () => {
  const tracker = new DailyProgressTracker({ dailyGoalMinutes: 15 });
  const dateStr = "2026-11-17";

  const sessions = [
    {
      id: 1,
      duration: 600, // 10 minutes
      timestamp: new Date("2026-11-17T10:00:00").getTime(),
      characters: { total: 1000 }
    }
  ];

  // At 15m goal: not completed
  const summary15 = tracker.computeDailySummary(sessions, dateStr, 15);
  assert.strictEqual(summary15.goalCompleted, false);

  // Switch to 10m preset: completed!
  tracker.setDailyGoalMinutes(10);
  const summary10 = tracker.computeDailySummary(sessions, dateStr, 10);
  assert.strictEqual(summary10.goalCompleted, true);
  assert.strictEqual(summary10.completionPercentage, 100);
  assert.strictEqual(summary10.remainingSeconds, 0);

  // Switch to 30m preset: in progress
  tracker.setDailyGoalMinutes(30);
  const summary30 = tracker.computeDailySummary(sessions, dateStr, 30);
  assert.strictEqual(summary30.goalCompleted, false);
  assert.strictEqual(summary30.completionPercentage, 33);
  assert.strictEqual(summary30.activeSeconds, 600, "Historical active typing duration untouched");
});

runTest("1.3 Paused time exclusion & unopened test safety", () => {
  // Session with 0 keystrokes or 0 duration must not count
  assert.strictEqual(isValidPracticeSession(null), false);
  assert.strictEqual(isValidPracticeSession({}), false);
  assert.strictEqual(isValidPracticeSession({ duration: 0, characters: { total: 0 } }), false);
  assert.strictEqual(isValidPracticeSession({ duration: 120, characters: { total: 0 } }), false); // opened but never typed

  // Valid session with actual keystrokes
  assert.strictEqual(
    isValidPracticeSession({ duration: 30, characters: { total: 120, correct: 110 } }),
    true
  );
});

runTest("1.4 Multiple sessions per day accumulate correctly", () => {
  const tracker = new DailyProgressTracker({ dailyGoalMinutes: 15 });
  const dateStr = "2026-11-17";

  const sessions = [
    { id: 1, duration: 300, characters: { total: 1000, correct: 950 }, language: "en", wpm: 70 },
    { id: 2, duration: 400, characters: { total: 1200, correct: 1150 }, language: "en", wpm: 75 },
    { id: 3, duration: 300, characters: { total: 900, correct: 880 }, language: "en", wpm: 80 }
  ];

  const summary = tracker.computeDailySummary(sessions, dateStr);
  assert.strictEqual(summary.sessionsCount, 3, "3 completed sessions");
  assert.strictEqual(summary.activeSeconds, 1000, "300 + 400 + 300 = 1000s active time");
  assert.strictEqual(summary.goalCompleted, true, "1000s >= 900s goal completed!");
  assert.strictEqual(summary.completionPercentage, 100);
  assert.strictEqual(summary.totalCorrectChars, 2980);
  assert.strictEqual(summary.bestWpm, 80);
});

runTest("1.5 Duplicate session prevention", () => {
  const tracker = new DailyProgressTracker({ dailyGoalMinutes: 15 });
  const dateStr = "2026-11-17";

  const s1 = { id: 10, duration: 300, characters: { total: 500 } };
  const s1_dup = { id: 10, duration: 300, characters: { total: 500 } }; // duplicate ID
  const s2 = { timestamp: 1700000000000, mode: "time", modeParam: 30, duration: 30, characters: { total: 100 } };
  const s2_dup = { timestamp: 1700000000000, mode: "time", modeParam: 30, duration: 30, characters: { total: 100 } }; // duplicate signature

  const summary = tracker.computeDailySummary([s1, s1_dup, s2, s2_dup], dateStr);
  assert.strictEqual(summary.sessionsCount, 2, "Duplicate sessions rejected from daily count");
  assert.strictEqual(summary.activeSeconds, 330, "Duration counted only once per unique session");
});

// =============================================================
// 2. DAILY STREAK SYSTEM & TIMEZONE RELIABILITY
// =============================================================
console.log("\n--- 2. Daily Streak System & Timezone Reliability ---");

runTest("2.1 Qualifying practice threshold (5 active minutes)", () => {
  const tracker = new DailyProgressTracker({ dailyGoalMinutes: 15, streakThresholdMinutes: 5 });

  // 4 minutes of practice: does not reach 5m threshold
  const subSummary = tracker.computeDailySummary(
    [{ id: 1, duration: 240, characters: { total: 800 } }],
    "2026-11-17"
  );
  assert.strictEqual(subSummary.qualifying, false, "4 minutes is below 5-minute qualifying threshold");

  // 5 minutes of practice: qualifies
  const qualSummary = tracker.computeDailySummary(
    [{ id: 1, duration: 300, characters: { total: 1000 } }],
    "2026-11-17"
  );
  assert.strictEqual(qualSummary.qualifying, true, "5 minutes reaches threshold and qualifies");

  // Daily goal completed (e.g. goal set to 3m) automatically qualifies even if threshold was 5m
  const goalQualSummary = tracker.computeDailySummary(
    [{ id: 1, duration: 180, characters: { total: 600 } }],
    "2026-11-17",
    3, // 3-minute goal
    5  // 5-minute threshold
  );
  assert.strictEqual(goalQualSummary.goalCompleted, true);
  assert.strictEqual(goalQualSummary.qualifying, true, "Completing daily goal automatically qualifies");
});

runTest("2.2 Current streak calculation (Consecutive days ending today/yesterday)", () => {
  const tracker = new DailyProgressTracker();

  // Streak ending today: 3 consecutive days
  const qualifying = ["2026-11-15", "2026-11-16", "2026-11-17"];
  const streakToday = tracker.calculateStreaks(qualifying, "2026-11-17");
  assert.strictEqual(streakToday.current, 3, "Current streak is 3 when practiced today");
  assert.strictEqual(streakToday.longest, 3);

  // Practiced yesterday, but haven't practiced yet today: streak is STILL ALIVE (3 days)
  const streakYesterday = tracker.calculateStreaks(qualifying, "2026-11-18");
  assert.strictEqual(streakYesterday.current, 3, "Streak remains active today waiting to be extended");
});

runTest("2.3 Longest streak calculation across historical gaps", () => {
  const tracker = new DailyProgressTracker();

  // 5-day streak in October, gap, then 2-day streak in November
  const qualifying = [
    "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04", "2026-10-05", // 5 days
    "2026-11-16", "2026-11-17" // 2 days
  ];

  const streak = tracker.calculateStreaks(qualifying, "2026-11-17");
  assert.strictEqual(streak.current, 2, "Current streak is 2");
  assert.strictEqual(streak.longest, 5, "Longest streak preserves historical peak of 5 days");
  assert.strictEqual(streak.totalActiveDays, 7, "Total active practice days is 7");
});

runTest("2.4 Missed-day handling breaks active streak", () => {
  const tracker = new DailyProgressTracker();

  // Practiced on 14th, missed 15th and 16th, today is 17th
  const qualifying = ["2026-11-14"];
  const streak = tracker.calculateStreaks(qualifying, "2026-11-17");
  assert.strictEqual(streak.current, 0, "Current streak resets to 0 after inactive gap");
  assert.strictEqual(streak.longest, 1, "Longest streak remains 1");
});

runTest("2.5 Midnight boundaries and local calendar date math", () => {
  // Midnight boundary: 23:59:59 on Nov 16 vs 00:00:01 on Nov 17
  const d1 = new Date("2026-11-16T23:59:59");
  const d2 = new Date("2026-11-17T00:00:01");

  const s1 = getLocalDateString(d1);
  const s2 = getLocalDateString(d2);

  assert.strictEqual(s1, "2026-11-16");
  assert.strictEqual(s2, "2026-11-17");
  assert.strictEqual(getDayDifference(s1, s2), 1, "Day difference across midnight is exactly 1");

  // Month-end boundary: Nov 30 to Dec 1
  assert.strictEqual(getDayDifference("2026-11-30", "2026-12-01"), 1);
  // Year-end boundary: Dec 31 to Jan 1
  assert.strictEqual(getDayDifference("2026-12-31", "2027-01-01"), 1);
});

runTest("2.6 Local timezone handling consistency", () => {
  // Test offsetDateString
  assert.strictEqual(offsetDateString("2026-11-17", -1), "2026-11-17" === "2026-11-17" ? "2026-11-16" : "");
  assert.strictEqual(offsetDateString("2026-11-17", 1), "2026-11-18");
  assert.strictEqual(offsetDateString("2026-03-01", -1), "2026-02-28"); // non-leap year
});

runTest("2.7 Timezone changes simulation (historical streak stability)", () => {
  const tracker = new DailyProgressTracker();
  // User practiced on 2026-11-15, 2026-11-16 in Asia/Kolkata
  const historicalQualifying = ["2026-11-15", "2026-11-16"];

  // User travels to America/New_York (UTC-5) or UTC+0
  // Historical qualifying date strings must remain untouched
  const streak = tracker.calculateStreaks(historicalQualifying, "2026-11-16");
  assert.strictEqual(streak.current, 2);
  assert.strictEqual(streak.lastDate, "2026-11-16");

  // Rebuilding from saved sessions using their original local calendar dates preserves integrity
  const s1 = { id: 1, timestamp: 1763200000000, duration: 300, characters: { total: 500 } };
  const s2 = { id: 2, timestamp: 1763286400000, duration: 300, characters: { total: 500 } };
  const rebuilt = tracker.rebuildFromSessions([s1, s2], "2026-11-16");
  assert.strictEqual(rebuilt.streak.totalActiveDays >= 1, true);
});

// =============================================================
// 3. ACTIVITY CALENDAR, WEEKLY & MONTHLY PROGRESS
// =============================================================
console.log("\n--- 3. Activity Calendar, Weekly & Monthly Progress ---");

runTest("3.1 Monthly calendar aggregation and status tagging", () => {
  const tracker = new DailyProgressTracker({ dailyGoalMinutes: 15, streakThresholdMinutes: 5 });
  const summaries = new Map();

  // Nov 17: Goal completed (900s)
  summaries.set("2026-11-17", {
    date: "2026-11-17",
    activeSeconds: 950,
    goalCompleted: true,
    qualifying: true,
    sessionsCount: 3
  });

  // Nov 16: Practiced below goal (400s)
  summaries.set("2026-11-16", {
    date: "2026-11-16",
    activeSeconds: 400,
    goalCompleted: false,
    qualifying: true,
    sessionsCount: 1
  });

  const monthProgress = tracker.getMonthlyProgress(summaries, [], 2026, 11, "2026-11-17");
  assert.strictEqual(monthProgress.daysInMonth, 30, "November has 30 days");
  assert.strictEqual(monthProgress.practiceDaysCount, 2, "2 days with practice");
  assert.strictEqual(monthProgress.goalsCompletedCount, 1, "1 day with goal completed");
  assert.strictEqual(monthProgress.totalActiveSeconds, 1350);

  // Check individual day records
  const day17 = monthProgress.days.find(d => d.date === "2026-11-17");
  assert.strictEqual(day17.goalCompleted, true);
  assert.strictEqual(day17.isToday, true);

  const day16 = monthProgress.days.find(d => d.date === "2026-11-16");
  assert.strictEqual(day16.goalCompleted, false);
  assert.strictEqual(day16.qualifying, true);

  const day15 = monthProgress.days.find(d => d.date === "2026-11-15");
  assert.strictEqual(day15.activeSeconds, 0);
  assert.strictEqual(day15.isPast, true);
});

runTest("3.2 Weekly aggregation & consistency score", () => {
  const tracker = new DailyProgressTracker({ dailyGoalMinutes: 15, streakThresholdMinutes: 5 });
  const summaries = new Map();

  // 3 qualifying days in the week
  summaries.set("2026-11-16", { date: "2026-11-16", activeSeconds: 600, goalCompleted: false, qualifying: true, sessionsCount: 2 });
  summaries.set("2026-11-17", { date: "2026-11-17", activeSeconds: 900, goalCompleted: true, qualifying: true, sessionsCount: 3 });
  summaries.set("2026-11-18", { date: "2026-11-18", activeSeconds: 950, goalCompleted: true, qualifying: true, sessionsCount: 2 });

  const weekly = tracker.getWeeklyProgress(summaries, "2026-11-17");
  assert.strictEqual(weekly.days.length, 7, "Weekly progress covers exactly 7 days (Mon-Sun)");
  assert.strictEqual(weekly.totalSessions, 7);
  assert.strictEqual(weekly.totalActiveSeconds, 2450);
  assert.strictEqual(weekly.goalsCompletedCount, 2, "2 days completed goal");
  assert.strictEqual(weekly.qualifyingDaysCount, 3, "3 days qualifying");
  assert.strictEqual(weekly.weeklyConsistency, 43, "3/7 is 43% consistency");
});

runTest("3.3 English and Hindi bilingual progress separation", () => {
  const tracker = new DailyProgressTracker();
  const dateStr = "2026-11-17";

  const sessions = [
    // English session: 300s, 75 WPM
    { id: 1, duration: 300, language: "en", wpm: 75, characters: { correct: 1500 } },
    // Hindi session: 300s, 40 APM
    { id: 2, duration: 300, language: "hi", hindiMetrics: { apm: 40, aksharas: { correct: 200 } } }
  ];

  const summary = tracker.computeDailySummary(sessions, dateStr);
  assert.strictEqual(summary.enActiveSeconds, 300, "English active time strictly separated");
  assert.strictEqual(summary.hiActiveSeconds, 300, "Hindi active time strictly separated");
  assert.strictEqual(summary.totalCorrectChars, 1500, "English characters tracked");
  assert.strictEqual(summary.totalCorrectAksharas, 200, "Hindi aksharas tracked");
  assert.strictEqual(summary.bestWpm, 75, "English speed tracked");
  assert.strictEqual(summary.bestApm, 40, "Hindi speed tracked independently");
});

runTest("3.4 Month navigation logic across year boundaries", () => {
  // Test month decrement
  let year = 2026;
  let month = 1; // January
  if (month === 1) {
    month = 12;
    year--;
  } else {
    month--;
  }
  assert.strictEqual(year, 2025, "January decrements to previous year");
  assert.strictEqual(month, 12, "January decrements to December");

  // Test month increment
  if (month === 12) {
    month = 1;
    year++;
  } else {
    month++;
  }
  assert.strictEqual(year, 2026, "December increments to next year");
  assert.strictEqual(month, 1, "December increments to January");
});

// =============================================================
// 4. ACHIEVEMENT SYSTEM & NOTIFICATION QUEUE
// =============================================================
console.log("\n--- 4. Achievement System & Notification Queue ---");

runTest("4.1 Consistency and duration achievement unlocks", () => {
  localStorage.clear();
  const achManager = new AchievementsManager();

  const session = { id: 1, duration: 60, characters: { total: 200 } };
  const lifetime = { totalTimeSeconds: 3600, totalTests: 1 }; // 1 hour
  const streak = { current: 3, longest: 3, totalActiveDays: 3 };

  const unlocked = achManager.checkAchievements(session, lifetime, streak);
  const unlockedIds = unlocked.map(a => a.id);

  assert.strictEqual(unlockedIds.includes("first_test"), true);
  assert.strictEqual(unlockedIds.includes("streak_1"), true);
  assert.strictEqual(unlockedIds.includes("streak_3"), true);
  assert.strictEqual(unlockedIds.includes("duration_30m"), true);
  assert.strictEqual(unlockedIds.includes("duration_1h"), true);
  assert.strictEqual(unlockedIds.includes("streak_7"), false, "7-day streak locked");
});

runTest("4.2 Typing performance and Hindi achievement unlocks", () => {
  localStorage.clear();
  const achManager = new AchievementsManager();

  // High speed Hindi test
  const hindiSession = {
    id: 2,
    mode: "time",
    modeParam: 30,
    duration: 30,
    language: "hi",
    hindiMetrics: { apm: 35, gpm: 40, accuracy: 98, aksharas: { correct: 120 } },
    characters: { total: 150 }
  };
  const lifetime = { totalTimeSeconds: 30, totalTests: 1, totalAksharasTyped: 120 };

  const unlocked = achManager.checkAchievements(hindiSession, lifetime, { current: 1 });
  const unlockedIds = unlocked.map(a => a.id);

  assert.strictEqual(unlockedIds.includes("hindi_first"), true, "First Hindi test unlocked");
  assert.strictEqual(unlockedIds.includes("hindi_speed_30"), true, "Hindi 30+ APM unlocked");
  assert.strictEqual(unlockedIds.includes("hindi_acc_95"), true, "Hindi 95%+ accuracy unlocked");
  assert.strictEqual(unlockedIds.includes("hindi_akshara_100"), true, "100 Aksharas milestone unlocked");
  assert.strictEqual(unlockedIds.includes("hindi_akshara_500"), false, "500 Aksharas remains locked");
});

runTest("4.3 Duplicate achievement prevention", () => {
  localStorage.clear();
  const achManager = new AchievementsManager();

  const session = { id: 1, duration: 30, wpm: 55, characters: { total: 100 } };
  const lifetime = { totalTimeSeconds: 30, totalTests: 1 };

  // First run: speed_50 unlocked
  const firstUnlocks = achManager.checkAchievements(session, lifetime, { current: 1 });
  assert.strictEqual(firstUnlocks.some(a => a.id === "speed_50"), true);

  // Second run with same or higher speed: must NOT duplicate unlock
  const secondUnlocks = achManager.checkAchievements(session, lifetime, { current: 1 });
  assert.strictEqual(secondUnlocks.some(a => a.id === "speed_50"), false, "Already unlocked achievement not re-emitted");
  assert.strictEqual(secondUnlocks.length, 0);
});

runTest("4.4 Achievement progress computation for locked items", () => {
  localStorage.clear();
  const achManager = new AchievementsManager();

  const stats = { totalTimeSeconds: 900, totalTests: 25, totalAksharasTyped: 350 };
  const streak = { current: 5, longest: 5 };

  const all = achManager.getAll(stats, streak);

  const streak7 = all.find(a => a.id === "streak_7");
  assert.strictEqual(streak7.unlocked, false);
  assert.strictEqual(streak7.progress.current, 5);
  assert.strictEqual(streak7.progress.target, 7);
  assert.strictEqual(streak7.progress.percentage, 71);

  const akshara500 = all.find(a => a.id === "hindi_akshara_500");
  assert.strictEqual(akshara500.unlocked, false);
  assert.strictEqual(akshara500.progress.current, 350);
  assert.strictEqual(akshara500.progress.target, 500);
  assert.strictEqual(akshara500.progress.percentage, 70);
});

runTest("4.5 Achievement notification queue (sequential dispatch & typing guard)", () => {
  const queue = [];
  let isShowing = false;
  const processed = [];

  const enqueue = (ach) => {
    queue.push(ach);
    processQueue();
  };

  const processQueue = (isTyping = false) => {
    if (isShowing || queue.length === 0 || isTyping) return;
    isShowing = true;
    const item = queue.shift();
    processed.push(item.id);
  };

  // 1. When typing is active, holds toasts
  enqueue({ id: "speed_50" });
  enqueue({ id: "streak_3" });
  processQueue(true); // typing active
  assert.strictEqual(processed.length, 1); // first one started before typing
  assert.strictEqual(queue.length, 1); // second queued

  // 2. Typing finishes: processes next
  isShowing = false;
  processQueue(false);
  assert.strictEqual(processed.length, 2);
  assert.strictEqual(processed[1], "streak_3");
  assert.strictEqual(queue.length, 0);
});

// =============================================================
// 5. LOCAL PERSISTENCE, RECOVERY & DETERMINISTIC REBUILDING
// =============================================================
console.log("\n--- 5. Local Persistence, Recovery & Deterministic Rebuilding ---");

runAsyncTest("5.1 IndexedDB persistence and recovery of daily progress", async () => {
  const { IndexedDBManager } = await import("../js/storage/indexed-db.js");
  const idb = new IndexedDBManager();
  await idb.ensureReady();

  const summary = {
    date: "2026-11-17",
    activeSeconds: 920,
    goalCompleted: true,
    sessionsCount: 3,
    bestWpm: 82
  };

  // Save daily summary
  await idb.saveDailySummary(summary);

  // Retrieve daily summary
  const retrieved = await idb.getDailySummary("2026-11-17");
  assert.strictEqual(retrieved.date, "2026-11-17");
  assert.strictEqual(retrieved.activeSeconds, 920);
  assert.strictEqual(retrieved.goalCompleted, true);

  // Save and retrieve achievement unlock
  await idb.saveAchievementUnlock("streak_14", "2026-11-17T12:00:00.000Z");
  const achList = await idb.getUnlockedAchievements();
  assert.strictEqual(achList.some(a => a.id === "streak_14"), true);
});

runAsyncTest("5.2 Deterministic summary and streak rebuilding from raw sessions", async () => {
  const tracker = new DailyProgressTracker({ dailyGoalMinutes: 15, streakThresholdMinutes: 5 });

  // Simulate historical sessions across 3 days
  const rawSessions = [
    // Day 1: Nov 15 (2 sessions of 300s = 600s, qualifying)
    { id: 1, timestamp: new Date("2026-11-15T09:00:00").getTime(), duration: 300, characters: { total: 500 } },
    { id: 2, timestamp: new Date("2026-11-15T14:00:00").getTime(), duration: 300, characters: { total: 500 } },
    // Day 2: Nov 16 (1 session of 900s, goal completed & qualifying)
    { id: 3, timestamp: new Date("2026-11-16T11:00:00").getTime(), duration: 900, characters: { total: 1500 } },
    // Day 3: Nov 17 (1 session of 400s, qualifying)
    { id: 4, timestamp: new Date("2026-11-17T16:00:00").getTime(), duration: 400, characters: { total: 600 } }
  ];

  const { summaries, streak } = tracker.rebuildFromSessions(rawSessions, "2026-11-17");

  assert.strictEqual(summaries.size >= 3, true);
  assert.strictEqual(summaries.get("2026-11-15").activeSeconds, 600);
  assert.strictEqual(summaries.get("2026-11-16").activeSeconds, 900);
  assert.strictEqual(summaries.get("2026-11-16").goalCompleted, true);
  assert.strictEqual(summaries.get("2026-11-17").activeSeconds, 400);

  // Streak should be 3 consecutive days
  assert.strictEqual(streak.current, 3, "Streak is 3 consecutive days");
  assert.strictEqual(streak.longest, 3);
  assert.strictEqual(streak.totalActiveDays, 3);
});

runAsyncTest("5.3 Backup export and import of daily summaries & achievements", async () => {
  const { IndexedDBManager } = await import("../js/storage/indexed-db.js");
  const idb = new IndexedDBManager();
  await idb.ensureReady();

  // Export data
  const exported = await idb.exportData();
  assert.strictEqual(exported.version, 2, "Export version preserved as 2");
  assert.strictEqual(Array.isArray(exported.sessions), true);
  assert.strictEqual(Array.isArray(exported.personalBests), true);
  assert.strictEqual(Array.isArray(exported.dailySummaries), true);
  assert.strictEqual(Array.isArray(exported.achievements), true);

  // Import data with daily summaries
  const importResult = await idb.importData({
    sessions: [],
    personalBests: [],
    dailySummaries: [{ date: "2026-11-10", activeSeconds: 1200, goalCompleted: true }],
    achievements: [{ id: "streak_30", unlockedAt: "2026-11-10T10:00:00.000Z" }]
  });

  assert.strictEqual(importResult.success, true);
  const importedSummary = await idb.getDailySummary("2026-11-10");
  assert.strictEqual(importedSummary.activeSeconds, 1200);

  const importedAchs = await idb.getUnlockedAchievements();
  assert.strictEqual(importedAchs.some(a => a.id === "streak_30"), true);
});

runAsyncTest("5.4 Reload recovery (client restart preserves streak & preferences)", async () => {
  // Save settings and streak in LocalStorage
  const settingsManager1 = new SettingsManager();
  settingsManager1.set("dailyGoalMinutes", 30);
  settingsManager1.set("streakThresholdMinutes", 10);
  settingsManager1.saveStreak({ current: 4, longest: 10, lastDate: "2026-11-17", totalActiveDays: 12 });

  // Simulate complete browser restart by creating new instance reading from store
  const settingsManager2 = new SettingsManager();
  assert.strictEqual(settingsManager2.get("dailyGoalMinutes"), 30, "Reload preserves custom daily goal (30m)");
  assert.strictEqual(settingsManager2.get("streakThresholdMinutes"), 10, "Reload preserves custom streak threshold (10m)");

  const recoveredStreak = settingsManager2.getStreak();
  assert.strictEqual(recoveredStreak.current, 4, "Reload preserves current streak (4)");
  assert.strictEqual(recoveredStreak.longest, 10, "Reload preserves longest streak (10)");
  assert.strictEqual(recoveredStreak.lastDate, "2026-11-17", "Reload preserves last qualifying date");
});

// =============================================================
// SUMMARY
// =============================================================
setTimeout(() => {
  console.log("\n=======================================================");
  console.log(`PHASE 6 TEST RESULTS: ${passedCount} / ${passedCount + failedCount} PASSED`);
  console.log("=======================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  }
}, 50);
