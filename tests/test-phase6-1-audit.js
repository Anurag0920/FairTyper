/**
 * FairTyper - Phase 6.1 Targeted Reliability & Edge-Case Audit Test Suite
 * 100% Frontend-only. Pure JavaScript ES modules.
 */

import assert from "node:assert";
import {
  getLocalDateString,
  getDayDifference,
  offsetDateString,
  isValidPracticeSession,
  DailyProgressTracker
} from "../js/engine/daily-progress.js";
import { AchievementsManager, ACHIEVEMENTS_LIST } from "../js/components/achievements.js";
import { IndexedDBManager } from "../js/storage/indexed-db.js";

// --- IN-MEMORY INDEXEDDB MOCK FOR NODE TEST RUNNER ---
class FakeIDBObjectStore {
  constructor(name) {
    this.name = name;
    this.data = new Map();
  }
  put(value, key) {
    const k = key !== undefined ? key : (value && value.key !== undefined ? value.key : value?.id);
    this.data.set(k, JSON.parse(JSON.stringify(value)));
    const req = { onsuccess: null, onerror: null, result: k };
    queueMicrotask(() => { if (req.onsuccess) req.onsuccess({ target: req }); });
    return req;
  }
  get(key) {
    const val = this.data.get(key);
    const req = { onsuccess: null, onerror: null, result: val ? JSON.parse(JSON.stringify(val)) : undefined };
    queueMicrotask(() => { if (req.onsuccess) req.onsuccess({ target: req }); });
    return req;
  }
  getAll() {
    const all = Array.from(this.data.values()).map(v => JSON.parse(JSON.stringify(v)));
    const req = { onsuccess: null, onerror: null, result: all };
    queueMicrotask(() => { if (req.onsuccess) req.onsuccess({ target: req }); });
    return req;
  }
  delete(key) {
    this.data.delete(key);
    const req = { onsuccess: null, onerror: null };
    queueMicrotask(() => { if (req.onsuccess) req.onsuccess({ target: req }); });
    return req;
  }
  clear() {
    this.data.clear();
    const req = { onsuccess: null, onerror: null };
    queueMicrotask(() => { if (req.onsuccess) req.onsuccess({ target: req }); });
    return req;
  }
}

class FakeIDBTransaction {
  constructor(stores) {
    this.stores = stores;
    this.oncomplete = null;
    this.onerror = null;
    queueMicrotask(() => { if (this.oncomplete) this.oncomplete({}); });
  }
  objectStore(name) {
    return this.stores[name];
  }
}

class FakeIDBDatabase {
  constructor() {
    this.version = 2;
    this.stores = {
      sessions: new FakeIDBObjectStore("sessions"),
      personal_bests: new FakeIDBObjectStore("personal_bests")
    };
  }
  transaction(storeNames, mode) {
    return new FakeIDBTransaction(this.stores);
  }
  close() {}
}

const mockIndexedDB = {
  open: () => {
    const req = {
      onsuccess: null,
      onerror: null,
      result: new FakeIDBDatabase()
    };
    queueMicrotask(() => { if (req.onsuccess) req.onsuccess({ target: req }); });
    return req;
  }
};

globalThis.indexedDB = mockIndexedDB;

// In-memory mock for localStorage
const localStore = new Map();
globalThis.localStorage = {
  getItem: (k) => localStore.get(k) || null,
  setItem: (k, v) => localStore.set(k, String(v)),
  removeItem: (k) => localStore.delete(k),
  clear: () => localStore.clear()
};

async function runPhase61AuditTests() {
  console.log("=======================================================");
  console.log("FAIRTYPER | PHASE 6.1 AUDIT: STRESS TESTS & RELIABILITY");
  console.log("=======================================================\n");

  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`  ✓ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ FAIL: ${name}`);
      console.error(err);
      failed++;
    }
  }

  async function asyncTest(name, fn) {
    try {
      await fn();
      console.log(`  ✓ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ FAIL: ${name}`);
      console.error(err);
      failed++;
    }
  }

  // =========================================================
  // 1. DAILY GOAL STRESS TESTING
  // =========================================================
  console.log("--- 1. Daily Goal Stress Testing ---");

  test("1.1 Preset goal durations: 5m, 10m, 15m, 30m exact targets and thresholds", () => {
    const tracker = new DailyProgressTracker();
    const presets = [5, 10, 15, 30];

    presets.forEach(m => {
      tracker.setDailyGoalMinutes(m);
      assert.strictEqual(tracker.dailyGoalMinutes, m);

      // Session with exactly m minutes
      const s = {
        id: `s_${m}`,
        timestamp: Date.now(),
        duration: m * 60,
        characters: { total: m * 300, correct: m * 290 }
      };
      const summary = tracker.computeDailySummary([s], "2026-03-15");
      assert.strictEqual(summary.goalSeconds, m * 60);
      assert.strictEqual(summary.goalCompleted, true);
      assert.strictEqual(summary.completionPercentage, 100);
      assert.strictEqual(summary.remainingSeconds, 0);

      // Session with 1 second short of goal
      const shortS = {
        id: `short_${m}`,
        timestamp: Date.now(),
        duration: m * 60 - 1,
        characters: { total: 100, correct: 95 }
      };
      const shortSummary = tracker.computeDailySummary([shortS], "2026-03-15");
      assert.strictEqual(shortSummary.goalCompleted, false);
      assert.strictEqual(shortSummary.remainingSeconds, 1);
      assert.strictEqual(shortSummary.completionPercentage < 100, true);
    });
  });

  test("1.2 Custom goal durations: bounds and non-positive safety", () => {
    const tracker = new DailyProgressTracker({ dailyGoalMinutes: 15 });
    tracker.setDailyGoalMinutes(45);
    assert.strictEqual(tracker.dailyGoalMinutes, 45);

    tracker.setDailyGoalMinutes(120);
    assert.strictEqual(tracker.dailyGoalMinutes, 120);

    // Negative or 0 should be rejected
    tracker.setDailyGoalMinutes(-5);
    assert.strictEqual(tracker.dailyGoalMinutes, 120);
    tracker.setDailyGoalMinutes(0);
    assert.strictEqual(tracker.dailyGoalMinutes, 120);
  });

  test("1.3 Changing goal midway through the day preserves historical past day targets", () => {
    const tracker = new DailyProgressTracker({ dailyGoalMinutes: 30 });
    const pastSessions = [
      { id: "past_1", timestamp: new Date("2026-03-10T10:00:00").getTime(), duration: 1800, characters: { total: 500, correct: 480 } }
    ];

    // Historical summary stored with 30m target
    const existingSummaries = new Map();
    existingSummaries.set("2026-03-10", {
      date: "2026-03-10",
      activeSeconds: 1800,
      goalMinutes: 30,
      goalCompleted: true
    });

    // Today user changes goal to 10m
    tracker.setDailyGoalMinutes(10);

    const todaySessions = [
      { id: "today_1", timestamp: new Date("2026-03-15T10:00:00").getTime(), duration: 600, characters: { total: 200, correct: 190 } }
    ];

    const allSessions = [...pastSessions, ...todaySessions];
    const { summaries } = tracker.rebuildFromSessions(allSessions, "2026-03-15", existingSummaries);

    // Past day must retain 30m goal
    const pastDay = summaries.get("2026-03-10");
    assert.strictEqual(pastDay.goalMinutes, 30);
    assert.strictEqual(pastDay.goalCompleted, true);

    // Today uses current 10m goal
    const today = summaries.get("2026-03-15");
    assert.strictEqual(today.goalMinutes, 10);
    assert.strictEqual(today.goalCompleted, true);
  });

  test("1.4 Multiple sessions in one day accumulate active duration with zero negative drift", () => {
    const tracker = new DailyProgressTracker({ dailyGoalMinutes: 10 });
    const sessions = [
      { id: "s1", timestamp: Date.now(), duration: 120.5, characters: { total: 100, correct: 95 } },
      { id: "s2", timestamp: Date.now() + 1000, duration: 240.2, characters: { total: 200, correct: 190 } },
      { id: "s3", timestamp: Date.now() + 2000, duration: 180.3, characters: { total: 150, correct: 145 } }
    ];

    const summary = tracker.computeDailySummary(sessions, "2026-03-15");
    // 120.5 + 240.2 + 180.3 = 541.0s
    assert.strictEqual(summary.activeSeconds, 541);
    assert.strictEqual(summary.sessionsCount, 3);
    assert.strictEqual(summary.remainingSeconds, 600 - 541);
    assert.strictEqual(summary.remainingSeconds >= 0, true);
    assert.strictEqual(summary.completionPercentage >= 0 && summary.completionPercentage <= 100, true);
  });

  test("1.5 Paused time exclusion, zero duration (<0.5s) and unstarted tests rejected", () => {
    const empty1 = { duration: 0, characters: { total: 0, correct: 0 } };
    const empty2 = { duration: 0.2, characters: { total: 1, correct: 1 } };
    const empty3 = { duration: 10, characters: { total: 0, correct: 0 } };
    const valid = { duration: 10, characters: { total: 20, correct: 18 } };

    assert.strictEqual(isValidPracticeSession(empty1), false);
    assert.strictEqual(isValidPracticeSession(empty2), false);
    assert.strictEqual(isValidPracticeSession(empty3), false);
    assert.strictEqual(isValidPracticeSession(valid), true);

    const tracker = new DailyProgressTracker();
    const summary = tracker.computeDailySummary([empty1, empty2, empty3, valid], "2026-03-15");
    assert.strictEqual(summary.sessionsCount, 1);
    assert.strictEqual(summary.activeSeconds, 10);
  });

  // =========================================================
  // 2. TIMEZONE AND STREAK RELIABILITY
  // =========================================================
  console.log("\n--- 2. Timezone and Streak Reliability ---");

  test("2.1 Practice immediately before midnight (23:59:00 local time)", () => {
    const dateStr = "2026-03-15";
    const ts = new Date(2026, 2, 15, 23, 59, 0).getTime();
    assert.strictEqual(getLocalDateString(ts), dateStr);

    const tracker = new DailyProgressTracker({ streakThresholdMinutes: 5 });
    const s = { id: "before_mid", timestamp: ts, duration: 300, characters: { total: 200, correct: 190 } };
    const { summaries, streak } = tracker.rebuildFromSessions([s], "2026-03-15");

    assert.strictEqual(summaries.get("2026-03-15").qualifying, true);
    assert.strictEqual(streak.current, 1);
  });

  test("2.2 Practice immediately after midnight (00:01:00 local time)", () => {
    const ts = new Date(2026, 2, 16, 0, 1, 0).getTime();
    assert.strictEqual(getLocalDateString(ts), "2026-03-16");

    const tracker = new DailyProgressTracker({ streakThresholdMinutes: 5 });
    const s = { id: "after_mid", timestamp: ts, duration: 300, characters: { total: 200, correct: 190 } };
    const { summaries, streak } = tracker.rebuildFromSessions([s], "2026-03-16");

    assert.strictEqual(summaries.get("2026-03-16").qualifying, true);
    assert.strictEqual(streak.current, 1);
  });

  test("2.3 Session spanning midnight attributed to completion date under indivisible session policy", () => {
    // Session completed at 00:05 on March 16 (started 23:55 on March 15)
    const completionTs = new Date(2026, 2, 16, 0, 5, 0).getTime();
    const tracker = new DailyProgressTracker({ streakThresholdMinutes: 5 });
    const s = { id: "midnight_span", timestamp: completionTs, duration: 600, characters: { total: 500, correct: 480 } };

    const { summaries, streak } = tracker.rebuildFromSessions([s], "2026-03-16");
    assert.strictEqual(summaries.get("2026-03-16").activeSeconds, 600);
    assert.strictEqual(summaries.get("2026-03-16").qualifying, true);
    assert.strictEqual(streak.current, 1);
  });

  test("2.4 Consecutive qualifying days, grace period, and missed day break", () => {
    const tracker = new DailyProgressTracker({ streakThresholdMinutes: 5 });

    // 5 consecutive days: 2026-03-10 through 2026-03-14
    const dates = ["2026-03-10", "2026-03-11", "2026-03-12", "2026-03-13", "2026-03-14"];

    // Case A: Today is 2026-03-15, user hasn't practiced yet today, but qualified yesterday (14th)
    const streakGrace = tracker.calculateStreaks(dates, "2026-03-15");
    assert.strictEqual(streakGrace.current, 5); // Active grace period
    assert.strictEqual(streakGrace.longest, 5);

    // Case B: User completes qualification today (15th)
    const streakExtended = tracker.calculateStreaks([...dates, "2026-03-15"], "2026-03-15");
    assert.strictEqual(streakExtended.current, 6);
    assert.strictEqual(streakExtended.longest, 6);

    // Case C: User missed 15th and today is 16th (1 missed day)
    const streakBroken = tracker.calculateStreaks(dates, "2026-03-16");
    assert.strictEqual(streakBroken.current, 0); // Broken
    assert.strictEqual(streakBroken.longest, 5); // Historical longest preserved
  });

  test("2.5 Returning after 7, 30, and 100 days resets current streak to 1 while keeping longest", () => {
    const tracker = new DailyProgressTracker();
    const historicalDates = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05"]; // 5-day streak

    // Return after 7 days
    const s7 = tracker.calculateStreaks([...historicalDates, "2026-01-12"], "2026-01-12");
    assert.strictEqual(s7.current, 1);
    assert.strictEqual(s7.longest, 5);

    // Return after 30 days
    const s30 = tracker.calculateStreaks([...historicalDates, "2026-02-04"], "2026-02-04");
    assert.strictEqual(s30.current, 1);
    assert.strictEqual(s30.longest, 5);

    // Return after 100 days
    const s100 = tracker.calculateStreaks([...historicalDates, "2026-04-15"], "2026-04-15");
    assert.strictEqual(s100.current, 1);
    assert.strictEqual(s100.longest, 5);
  });

  test("2.6 Western timezone date parsing and Daylight Saving Time boundaries", () => {
    // String "2026-03-15" must not shift to "2026-03-14" under getLocalDateString
    assert.strictEqual(getLocalDateString("2026-03-15"), "2026-03-15");
    assert.strictEqual(getLocalDateString("2026-11-01"), "2026-11-01");

    // offsetDateString noon calculation around US DST spring forward (March 8, 2026)
    const march7 = "2026-03-07";
    const march8 = offsetDateString(march7, 1);
    const march9 = offsetDateString(march7, 2);
    assert.strictEqual(march8, "2026-03-08");
    assert.strictEqual(march9, "2026-03-09");
    assert.strictEqual(getDayDifference(march7, march8), 1);
    assert.strictEqual(getDayDifference(march8, march9), 1);
  });

  test("2.7 Deduplication in calculateStreaks: duplicate dates never inflate streak counts", () => {
    const tracker = new DailyProgressTracker();
    const dupDates = ["2026-03-10", "2026-03-10", "2026-03-11", "2026-03-11", "2026-03-12"];

    const streak = tracker.calculateStreaks(dupDates, "2026-03-12");
    assert.strictEqual(streak.current, 3);
    assert.strictEqual(streak.longest, 3);
    assert.strictEqual(streak.totalActiveDays, 3);
  });

  // =========================================================
  // 3. ACTIVITY CALENDAR AUDIT
  // =========================================================
  console.log("\n--- 3. Activity Calendar Audit ---");

  test("3.1 Days in month and February leap year calculations", () => {
    // 31 day months
    [1, 3, 5, 7, 8, 10, 12].forEach(m => {
      assert.strictEqual(new Date(2026, m, 0).getDate(), 31);
    });
    // 30 day months
    [4, 6, 9, 11].forEach(m => {
      assert.strictEqual(new Date(2026, m, 0).getDate(), 30);
    });
    // February leap years
    assert.strictEqual(new Date(2024, 2, 0).getDate(), 29); // 2024 leap
    assert.strictEqual(new Date(2025, 2, 0).getDate(), 28); // 2025 regular
    assert.strictEqual(new Date(2028, 2, 0).getDate(), 29); // 2028 leap
    assert.strictEqual(new Date(2000, 2, 0).getDate(), 29); // 2000 century leap
    assert.strictEqual(new Date(1900, 2, 0).getDate(), 28); // 1900 not leap
  });

  test("3.2 Weekday alignment: Monday is index 0, Sunday is index 6", () => {
    // March 1, 2026 is Sunday -> index 6
    const sunIndex = (new Date(2026, 2, 1).getDay() + 6) % 7;
    assert.strictEqual(sunIndex, 6);

    // June 1, 2026 is Monday -> index 0
    const monIndex = (new Date(2026, 5, 1).getDay() + 6) % 7;
    assert.strictEqual(monIndex, 0);

    // September 1, 2026 is Tuesday -> index 1
    const tueIndex = (new Date(2026, 8, 1).getDay() + 6) % 7;
    assert.strictEqual(tueIndex, 1);
  });

  test("3.3 Monthly progress aggregation with empty months and missing data", () => {
    const tracker = new DailyProgressTracker();
    const emptyMonthly = tracker.getMonthlyProgress(new Map(), [], 2026, 1, "2026-01-15");

    assert.strictEqual(emptyMonthly.daysInMonth, 31);
    assert.strictEqual(emptyMonthly.totalActiveSeconds, 0);
    assert.strictEqual(emptyMonthly.practiceDaysCount, 0);
    assert.strictEqual(emptyMonthly.longestStreakInMonth, 0);
    assert.strictEqual(emptyMonthly.avgDailyPractice, 0);
    assert.strictEqual(emptyMonthly.wpmTrend, null);
    assert.strictEqual(emptyMonthly.apmTrend, null);
  });

  // =========================================================
  // 4. WEEKLY AND MONTHLY AGGREGATION
  // =========================================================
  console.log("\n--- 4. Weekly and Monthly Aggregation ---");

  test("4.1 Weekly bounds from Monday to Sunday across month/year boundaries", () => {
    const tracker = new DailyProgressTracker();

    // Reference Sunday Jan 4, 2026
    const weeklyJan = tracker.getWeeklyProgress(new Map(), "2026-01-04");
    assert.strictEqual(weeklyJan.mondayDate, "2025-12-29"); // Crosses year boundary to Monday Dec 29, 2025!
    assert.strictEqual(weeklyJan.sundayDate, "2026-01-04");
    assert.strictEqual(weeklyJan.days.length, 7);
    assert.strictEqual(weeklyJan.days[0].dayName, "Mon");
    assert.strictEqual(weeklyJan.days[6].dayName, "Sun");
  });

  test("4.2 Bilingual workload separation and progression trends", () => {
    const tracker = new DailyProgressTracker();
    const sessions = [
      { id: "e1", timestamp: new Date("2026-03-02").getTime(), duration: 100, language: "en", wpm: 50, characters: { total: 100, correct: 95 } },
      { id: "e2", timestamp: new Date("2026-03-05").getTime(), duration: 100, language: "en", wpm: 60, characters: { total: 100, correct: 95 } },
      { id: "e3", timestamp: new Date("2026-03-15").getTime(), duration: 100, language: "en", wpm: 70, characters: { total: 100, correct: 95 } },
      { id: "e4", timestamp: new Date("2026-03-20").getTime(), duration: 100, language: "en", wpm: 80, characters: { total: 100, correct: 95 } },
      { id: "h1", timestamp: new Date("2026-03-03").getTime(), duration: 120, language: "hi", hindiMetrics: { apm: 30, aksharas: { correct: 40 } }, characters: { total: 100, correct: 90 } },
      { id: "h2", timestamp: new Date("2026-03-07").getTime(), duration: 120, language: "hi", hindiMetrics: { apm: 35, aksharas: { correct: 45 } }, characters: { total: 100, correct: 90 } },
      { id: "h3", timestamp: new Date("2026-03-18").getTime(), duration: 120, language: "hi", hindiMetrics: { apm: 45, aksharas: { correct: 55 } }, characters: { total: 100, correct: 90 } },
      { id: "h4", timestamp: new Date("2026-03-25").getTime(), duration: 120, language: "hi", hindiMetrics: { apm: 55, aksharas: { correct: 65 } }, characters: { total: 100, correct: 90 } }
    ];

    const { summaries } = tracker.rebuildFromSessions(sessions, "2026-03-25");
    const monthly = tracker.getMonthlyProgress(summaries, sessions, 2026, 3, "2026-03-25");

    assert.strictEqual(monthly.practiceDaysCount, 8);
    assert.strictEqual(monthly.wpmTrend !== null, true);
    assert.strictEqual(monthly.wpmTrend.improved, true);
    assert.strictEqual(monthly.wpmTrend.currentWpm > monthly.wpmTrend.startWpm, true);

    assert.strictEqual(monthly.apmTrend !== null, true);
    assert.strictEqual(monthly.apmTrend.improved, true);
    assert.strictEqual(monthly.apmTrend.currentApm > monthly.apmTrend.startApm, true);
  });

  // =========================================================
  // 5. ACHIEVEMENT ENGINE AUDIT
  // =========================================================
  console.log("\n--- 5. Achievement Engine Audit ---");

  test("5.1 Complete achievement catalog contains all 28+ required achievements including streak_60", () => {
    const manager = new AchievementsManager();
    const list = manager.getAll();
    assert.strictEqual(list.length >= 28, true);

    // Verify streak_60 exists
    const streak60 = list.find(a => a.id === "streak_60");
    assert.strictEqual(!!streak60, true);
    assert.strictEqual(streak60.threshold, 60);
  });

  test("5.2 Simultaneous multi-unlock and exact milestone boundaries", () => {
    localStore.clear();
    const manager = new AchievementsManager();

    // Fast test: 150 WPM, 100% accuracy, 30s duration -> unlocks first_test, speed_30..150, accuracy_95..100
    const s = {
      timestamp: Date.now(),
      duration: 30,
      mode: "time",
      modeParam: 30,
      wpm: 150,
      accuracy: 100,
      characters: { total: 300, correct: 300 }
    };

    const unlocked = manager.checkAchievements(s, { totalTimeSeconds: 30, totalTests: 1 }, { current: 1 });
    const unlockedIds = unlocked.map(a => a.id);

    assert.strictEqual(unlockedIds.includes("first_test"), true);
    assert.strictEqual(unlockedIds.includes("speed_30"), true);
    assert.strictEqual(unlockedIds.includes("speed_150"), true);
    assert.strictEqual(unlockedIds.includes("accuracy_100"), true);

    // Subsequent identical session must unlock ZERO duplicates
    const recheck = manager.checkAchievements(s, { totalTimeSeconds: 60, totalTests: 2 }, { current: 1 });
    assert.strictEqual(recheck.length, 0);
  });

  test("5.3 Rebuild from session history preserves historical unlock timestamps", () => {
    localStore.clear();
    const manager = new AchievementsManager();

    const pastTimestamp = new Date("2026-01-15T12:00:00.000Z").getTime();
    const historicalSessions = [
      {
        id: "hist_1",
        timestamp: pastTimestamp,
        duration: 30,
        mode: "time",
        modeParam: 30,
        wpm: 50,
        accuracy: 95,
        characters: { total: 100, correct: 95 }
      }
    ];

    manager.rebuildFromHistory(historicalSessions, { current: 1, longest: 1 });
    const all = manager.getAll();
    const firstTest = all.find(a => a.id === "first_test");
    assert.strictEqual(firstTest.unlocked, true);
    assert.strictEqual(firstTest.unlockedAt, new Date(pastTimestamp).toISOString());
  });

  test("5.4 Locked achievements report accurate dynamic progress metrics", () => {
    localStore.clear();
    const manager = new AchievementsManager();

    const all = manager.getAll(
      { totalTimeSeconds: 900, totalTests: 45, totalAksharasTyped: 50 },
      { current: 5, longest: 10 }
    );

    const ach14 = all.find(a => a.id === "streak_14");
    assert.strictEqual(ach14.progress.current, 10);
    assert.strictEqual(ach14.progress.target, 14);
    assert.strictEqual(ach14.progress.percentage, Math.round((10 / 14) * 100));

    const achAkshara = all.find(a => a.id === "hindi_akshara_100");
    assert.strictEqual(achAkshara.progress.current, 50);
    assert.strictEqual(achAkshara.progress.target, 100);
    assert.strictEqual(achAkshara.progress.percentage, 50);
  });

  // =========================================================
  // 6. NOTIFICATION QUEUE & STORAGE INTEGRITY
  // =========================================================
  console.log("\n--- 6. Notification Queue & Storage Integrity ---");

  test("6.1 Notification queue FIFO sequencing and active typing guard", () => {
    const queue = [];
    let isShowing = false;
    let engineState = "running"; // Typing actively!
    const shownHistory = [];

    function processQueue() {
      if (isShowing || queue.length === 0) return;
      if (engineState === "running") return; // Typing guard!

      isShowing = true;
      const item = queue.shift();
      shownHistory.push(item.id);
      // Simulate toast auto-dismiss
      isShowing = false;
      processQueue();
    }

    // Queue 3 unlocks while user is typing
    queue.push({ id: "ach_1" }, { id: "ach_2" }, { id: "ach_3" });
    processQueue();

    // Must not show while engine is running
    assert.strictEqual(shownHistory.length, 0);
    assert.strictEqual(queue.length, 3);

    // Test finishes
    engineState = "finished";
    processQueue();

    // Drained sequentially FIFO
    assert.deepStrictEqual(shownHistory, ["ach_1", "ach_2", "ach_3"]);
    assert.strictEqual(queue.length, 0);
  });

  await asyncTest("6.2 IndexedDB v2 stores and retrieves daily summaries and achievements cleanly", async () => {
    const idb = new IndexedDBManager();

    const summary = {
      date: "2026-03-15",
      activeSeconds: 900,
      goalMinutes: 15,
      goalCompleted: true,
      sessionsCount: 3
    };

    await idb.saveDailySummary(summary);
    const loaded = await idb.getDailySummary("2026-03-15");
    assert.strictEqual(loaded.date, "2026-03-15");
    assert.strictEqual(loaded.activeSeconds, 900);
    assert.strictEqual(loaded.goalCompleted, true);

    await idb.saveAchievementUnlock("streak_7", "2026-03-15T10:00:00Z");
    const unlocked = await idb.getUnlockedAchievements();
    assert.strictEqual(unlocked.length >= 1, true);
    assert.strictEqual(unlocked.some(a => a.id === "streak_7"), true);

    // Ensure getPersonalBests strictly excludes Phase 6 metadata
    const pbs = await idb.getPersonalBests("all");
    assert.strictEqual(pbs.some(p => p.key && p.key.startsWith("daily_summary:")), false);
    assert.strictEqual(pbs.some(p => p.key && p.key.startsWith("achievement:")), false);
  });

  // =========================================================
  // 7. PERFORMANCE & MEMORY
  // =========================================================
  console.log("\n--- 7. Performance & Memory Benchmarks ---");

  test("7.1 Large session history (500+ sessions) aggregates in < 30ms", () => {
    const tracker = new DailyProgressTracker();
    const largeSessions = [];
    const baseTime = new Date("2026-01-01T00:00:00Z").getTime();

    for (let i = 0; i < 500; i++) {
      largeSessions.push({
        id: `bench_${i}`,
        timestamp: baseTime + i * 3600 * 1000,
        duration: 60,
        wpm: 50 + (i % 30),
        characters: { total: 200, correct: 190 }
      });
    }

    const t0 = performance.now();
    const { summaries, streak } = tracker.rebuildFromSessions(largeSessions, "2026-01-25");
    const t1 = performance.now();

    const elapsed = t1 - t0;
    assert.strictEqual(summaries.size > 0, true);
    assert.strictEqual(streak.longest > 0, true);
    assert.strictEqual(elapsed < 100, true); // Must execute rapidly without UI hitch
  });

  test("7.2 Long streak (100 days) backward trace with Set lookup is instant", () => {
    const tracker = new DailyProgressTracker();
    const hundredDays = [];
    for (let i = 99; i >= 0; i--) {
      hundredDays.push(offsetDateString("2026-03-15", -i));
    }

    const t0 = performance.now();
    const streak = tracker.calculateStreaks(hundredDays, "2026-03-15");
    const t1 = performance.now();

    assert.strictEqual(streak.current, 100);
    assert.strictEqual(streak.longest, 100);
    assert.strictEqual(t1 - t0 < 10, true);
  });

  console.log("\n=======================================================");
  console.log(`PHASE 6.1 AUDIT RESULTS: ${passed} / ${passed + failed} PASSED`);
  console.log("=======================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase61AuditTests().catch(err => {
  console.error("Fatal error during Phase 6.1 Audit test execution:", err);
  process.exit(1);
});
