/**
 * FairTyper - Local Achievements & Gamification Engine
 * 100% Client-side. Stored locally.
 */

const ACHIEVEMENTS_KEY = "fairtyper_achievements_v1";

export const ACHIEVEMENTS_LIST = [
  // --- A. Practice Consistency ---
  {
    id: "streak_1",
    category: "consistency",
    title: "Day One",
    description: "Complete your first qualifying practice day.",
    icon: "🌱",
    threshold: 1
  },
  {
    id: "streak_3",
    category: "consistency",
    title: "Habit Builder",
    description: "Maintain a 3-day typing streak.",
    icon: "📅",
    threshold: 3
  },
  {
    id: "streak_7",
    category: "consistency",
    title: "Weekly Legend",
    description: "Keep a 7-day daily typing streak alive.",
    icon: "🌟",
    threshold: 7
  },
  {
    id: "streak_14",
    category: "consistency",
    title: "Fortnight Focus",
    description: "Reach a 14-day unbroken practice streak.",
    icon: "🔥",
    threshold: 14
  },
  {
    id: "streak_30",
    category: "consistency",
    title: "Monthly Master",
    description: "Persevere with a 30-day daily practice streak.",
    icon: "🏆",
    threshold: 30
  },
  {
    id: "streak_60",
    category: "consistency",
    title: "Unstoppable",
    description: "Persevere with a 60-day daily practice streak.",
    icon: "⚡",
    threshold: 60
  },
  {
    id: "streak_100",
    category: "consistency",
    title: "Century Streak",
    description: "Unstoppable! Maintain a 100-day typing streak.",
    icon: "👑",
    threshold: 100
  },

  // --- B. Practice Duration ---
  {
    id: "duration_30m",
    category: "duration",
    title: "Getting Warmed Up",
    description: "Accumulate 30 minutes of total active practice time.",
    icon: "⏱️",
    thresholdSeconds: 1800
  },
  {
    id: "duration_1h",
    category: "duration",
    title: "Hour of Power",
    description: "Reach 1 hour of total active typing practice.",
    icon: "⏳",
    thresholdSeconds: 3600
  },
  {
    id: "duration_5h",
    category: "duration",
    title: "Dedicated Typist",
    description: "Accumulate 5 hours of total active typing practice.",
    icon: "💼",
    thresholdSeconds: 18000
  },
  {
    id: "duration_10h",
    category: "duration",
    title: "Tenacity",
    description: "Accumulate 10 hours of active typing practice.",
    icon: "🛡️",
    thresholdSeconds: 36000
  },
  {
    id: "duration_25h",
    category: "duration",
    title: "Keyboard Artisan",
    description: "Reach 25 hours of active typing practice.",
    icon: "⚙️",
    thresholdSeconds: 90000
  },
  {
    id: "duration_50h",
    category: "duration",
    title: "Grandmaster of Time",
    description: "Complete 50 hours of total typing practice.",
    icon: "🌌",
    thresholdSeconds: 180000
  },

  // --- C. Typing Performance ---
  {
    id: "first_test",
    category: "performance",
    title: "First Contact",
    description: "Complete your very first typing test.",
    icon: "🚀"
  },
  {
    id: "speed_30",
    category: "performance",
    title: "Cruising Speed",
    description: "Reach 30+ WPM typing speed.",
    icon: "🚲",
    thresholdWpm: 30
  },
  {
    id: "speed_50",
    category: "performance",
    title: "Velocity 50",
    description: "Surpass 50 WPM in any typing test.",
    icon: "⚡",
    thresholdWpm: 50
  },
  {
    id: "speed_70",
    category: "performance",
    title: "Swift Strokes",
    description: "Reach 70+ WPM typing speed.",
    icon: "🏎️",
    thresholdWpm: 70
  },
  {
    id: "speed_75",
    category: "performance",
    title: "Cruise Control",
    description: "Reach 75 WPM speed.",
    icon: "🏎️",
    thresholdWpm: 75
  },
  {
    id: "speed_90",
    category: "performance",
    title: "Rapid Fire",
    description: "Surpass 90 WPM typing speed.",
    icon: "🔥",
    thresholdWpm: 90
  },
  {
    id: "speed_100",
    category: "performance",
    title: "Triple Digits",
    description: "Join the elite 100+ WPM typing club!",
    icon: "💯",
    thresholdWpm: 100
  },
  {
    id: "speed_120",
    category: "performance",
    title: "Speed Demon",
    description: "Blast past 120 WPM with superhuman fingers.",
    icon: "⚡",
    thresholdWpm: 120
  },
  {
    id: "speed_150",
    category: "performance",
    title: "Hypersonic",
    description: "Achieve 150+ WPM. True keyboard mastery.",
    icon: "👑",
    thresholdWpm: 150
  },
  {
    id: "accuracy_95",
    category: "performance",
    title: "Sharp Shooter",
    description: "Achieve 95%+ accuracy on a test of 25+ words or 30+ seconds.",
    icon: "🎯",
    thresholdAcc: 95
  },
  {
    id: "accuracy_98",
    category: "performance",
    title: "Near Perfection",
    description: "Achieve 98%+ accuracy on a test of 25+ words or 30+ seconds.",
    icon: "💎",
    thresholdAcc: 98
  },
  {
    id: "accuracy_100",
    category: "performance",
    title: "Flawless Precision",
    description: "100% accuracy on a test of 25+ words or 30+ seconds.",
    icon: "✨",
    thresholdAcc: 100
  },

  // --- D. Hindi Achievements ---
  {
    id: "hindi_first",
    category: "hindi",
    title: "आरंभ (Beginning)",
    description: "Complete your very first Hindi (Devanagari) typing test.",
    icon: "🇮🇳"
  },
  {
    id: "hindi_akshara_100",
    category: "hindi",
    title: "शताब्दी (Century of Aksharas)",
    description: "Type 100 total correct Hindi aksharas.",
    icon: "🪷",
    thresholdAksharas: 100
  },
  {
    id: "hindi_akshara_500",
    category: "hindi",
    title: "प्रवाह (Flow)",
    description: "Type 500 total correct Hindi aksharas.",
    icon: "🌊",
    thresholdAksharas: 500
  },
  {
    id: "hindi_akshara_1000",
    category: "hindi",
    title: "सहस्र (Thousand Aksharas)",
    description: "Type 1,000 total correct Hindi aksharas.",
    icon: "🏛️",
    thresholdAksharas: 1000
  },
  {
    id: "hindi_speed_30",
    category: "hindi",
    title: "गति (Hindi Velocity)",
    description: "Reach 30+ APM in Hindi typing.",
    icon: "🚀",
    thresholdApm: 30
  },
  {
    id: "hindi_speed_50",
    category: "hindi",
    title: "तीव्र (Hindi Alacrity)",
    description: "Reach 50+ APM in Hindi typing.",
    icon: "⚡",
    thresholdApm: 50
  },
  {
    id: "hindi_acc_95",
    category: "hindi",
    title: "शुद्धता (Hindi Precision)",
    description: "Maintain 95%+ Hindi accuracy on a test of 20+ aksharas or 30+ seconds.",
    icon: "🎯",
    thresholdAcc: 95
  },

  // --- E. Exploration & Milestones ---
  {
    id: "explorer_modes",
    category: "exploration",
    title: "Versatile Typist",
    description: "Complete practice sessions in at least 3 distinct typing modes.",
    icon: "🧭",
    thresholdModes: 3
  },
  {
    id: "explorer_bilingual",
    category: "exploration",
    title: "Bilingual Virtuoso",
    description: "Complete practice sessions in both English and Hindi.",
    icon: "🌐"
  },
  {
    id: "explorer_custom",
    category: "exploration",
    title: "Curator",
    description: "Complete a custom text practice session.",
    icon: "✏️"
  },
  {
    id: "marathon",
    category: "exploration",
    title: "Iron Endurance",
    description: "Complete a full 120-second test or 5-minute Zen practice.",
    icon: "⏱️"
  },
  {
    id: "code_hacker",
    category: "exploration",
    title: "Terminal Native",
    description: "Complete a test in Programming Code mode.",
    icon: "💻"
  },
  {
    id: "century_club",
    category: "exploration",
    title: "Century Club",
    description: "Complete 100 total typing tests.",
    icon: "💯",
    thresholdTests: 100
  }
];

export class AchievementsManager {
  /**
   * @param {Object} options
   * @param {Function} [options.onUnlock]
   * @param {Object} [options.idb]
   */
  constructor(options = {}) {
    this.onUnlock = options.onUnlock || (() => {});
    this.idb = options.idb || null;
    this.unlocked = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  save() {
    try {
      localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(this.unlocked));
    } catch (e) {}
  }

  isUnlocked(id) {
    return !!this.unlocked[id];
  }

  /**
   * Get all achievements with unlocked status, unlock timestamp, and progress metrics.
   * @param {Object} [stats]
   * @param {Object} [streak]
   * @returns {Array<Object>}
   */
  getAll(stats = {}, streak = {}) {
    const totalTime = stats.totalTimeSeconds || 0;
    const totalTests = stats.totalTests || 0;
    const totalAksharas = stats.totalAksharasTyped || 0;
    const currentStreak = streak.current || 0;
    const longestStreak = streak.longest || streak.best || 0;
    const bestStreak = Math.max(currentStreak, longestStreak);

    return ACHIEVEMENTS_LIST.map((ach) => {
      const isUn = !!this.unlocked[ach.id];
      const unlockedAt = this.unlocked[ach.id]?.unlockedAt || null;

      let currentProgress = 0;
      let targetProgress = 1;

      // Compute visual progress toward locked achievements
      if (ach.category === "consistency" && ach.threshold) {
        currentProgress = Math.min(ach.threshold, bestStreak);
        targetProgress = ach.threshold;
      } else if (ach.category === "duration" && ach.thresholdSeconds) {
        currentProgress = Math.min(ach.thresholdSeconds, totalTime);
        targetProgress = ach.thresholdSeconds;
      } else if (ach.id.startsWith("hindi_akshara_") && ach.thresholdAksharas) {
        currentProgress = Math.min(ach.thresholdAksharas, totalAksharas);
        targetProgress = ach.thresholdAksharas;
      } else if (ach.id === "century_club") {
        currentProgress = Math.min(100, totalTests);
        targetProgress = 100;
      } else {
        currentProgress = isUn ? 1 : 0;
        targetProgress = 1;
      }

      const progressPercent = Math.min(100, Math.round((currentProgress / targetProgress) * 100));

      return {
        ...ach,
        unlocked: isUn,
        unlockedAt,
        progress: {
          current: currentProgress,
          target: targetProgress,
          percentage: progressPercent
        }
      };
    });
  }

  getUnlockedCount() {
    return Object.keys(this.unlocked).length;
  }

  /**
   * Evaluate session, lifetime stats, streak, and daily progress for newly unlocked achievements.
   * @param {Object} session
   * @param {Object} lifetimeStats
   * @param {Object} streak
   * @param {Object} [dailyProgress]
   * @returns {Array<Object>} Newly unlocked achievement objects
   */
  checkAchievements(session, lifetimeStats = {}, streak = {}, dailyProgress = {}) {
    if (!session || typeof session !== "object") return [];

    // Ensure session had actual activity
    const duration = Number(session.duration) || 0;
    const totalKeystrokes = Number(session.characters?.total ?? session.totalKeystrokes ?? 0);
    const correctChars = Number(session.characters?.correct ?? session.correctKeystrokes ?? 0);
    const correctAksharas = Number(
      session.hindiMetrics?.aksharas?.correct ?? session.hindiMetrics?.aksharasCorrect ?? 0
    );
    if (duration < 0.5 || (totalKeystrokes === 0 && correctChars === 0 && correctAksharas === 0)) {
      return [];
    }

    const newlyUnlocked = [];

    const unlock = (id) => {
      if (!this.unlocked[id]) {
        const timestamp = session.timestamp
          ? new Date(session.timestamp).toISOString()
          : new Date().toISOString();
        this.unlocked[id] = { unlockedAt: timestamp };
        const ach = ACHIEVEMENTS_LIST.find((a) => a.id === id);
        if (ach) {
          newlyUnlocked.push({ ...ach, unlockedAt: timestamp });
          if (this.idb && typeof this.idb.saveAchievementUnlock === "function") {
            this.idb.saveAchievementUnlock(id, timestamp).catch(() => {});
          }
        }
      }
    };

    const bestStreak = Math.max(
      Number(streak.current) || 0,
      Number(streak.longest) || 0,
      Number(streak.best) || 0
    );
    const totalTime = Number(lifetimeStats.totalTimeSeconds) || 0;
    const totalTests = Number(lifetimeStats.totalTests) || 0;
    const totalAksharas = Number(lifetimeStats.totalAksharasTyped) || 0;

    const isHindiSession = session.language === "hi" || session.classification?.hasHindi;
    const isEnglishSession = session.language === "en" || (!isHindiSession && session.language !== "mixed");
    const sessionWpm = Number(session.wpm) || 0;
    const sessionApm = Number(session.hindiMetrics?.apm || session.apm || 0);
    const sessionAccuracy = Number(session.accuracy) || 0;
    const hindiAccuracy = Number(session.hindiMetrics?.accuracy ?? sessionAccuracy);

    // 1. First test
    unlock("first_test");

    // 2. Consistency streaks
    if (bestStreak >= 1 || streak.totalActiveDays >= 1) unlock("streak_1");
    if (bestStreak >= 3) unlock("streak_3");
    if (bestStreak >= 7) unlock("streak_7");
    if (bestStreak >= 14) unlock("streak_14");
    if (bestStreak >= 30) unlock("streak_30");
    if (bestStreak >= 60) unlock("streak_60");
    if (bestStreak >= 100) unlock("streak_100");

    // 3. Practice duration
    if (totalTime >= 1800) unlock("duration_30m");
    if (totalTime >= 3600) unlock("duration_1h");
    if (totalTime >= 18000) unlock("duration_5h");
    if (totalTime >= 36000) unlock("duration_10h");
    if (totalTime >= 90000) unlock("duration_25h");
    if (totalTime >= 180000) unlock("duration_50h");

    // 4. Typing performance (WPM)
    if (sessionWpm >= 30) unlock("speed_30");
    if (sessionWpm >= 50) unlock("speed_50");
    if (sessionWpm >= 70) unlock("speed_70");
    if (sessionWpm >= 75) unlock("speed_75");
    if (sessionWpm >= 90) unlock("speed_90");
    if (sessionWpm >= 100) unlock("speed_100");
    if (sessionWpm >= 120) unlock("speed_120");
    if (sessionWpm >= 150) unlock("speed_150");

    // 5. Accuracy thresholds (requires meaningful length: >= 25 words or >= 30 seconds)
    const isMeaningfulLength =
      (session.mode === "time" && session.modeParam >= 30) ||
      (session.mode === "words" && session.modeParam >= 25) ||
      (session.mode === "zen" && duration >= 30) ||
      (session.mode === "quote" && (session.modeParam === "medium" || session.modeParam === "long")) ||
      (correctChars >= 100);

    if (isMeaningfulLength) {
      if (sessionAccuracy >= 95) unlock("accuracy_95");
      if (sessionAccuracy >= 98) unlock("accuracy_98");
      if (sessionAccuracy === 100) unlock("accuracy_100");
    }

    // 6. Hindi achievements
    if (isHindiSession) {
      unlock("hindi_first");
      if (sessionApm >= 30) unlock("hindi_speed_30");
      if (sessionApm >= 50) unlock("hindi_speed_50");

      const isMeaningfulHindiLength =
        (session.mode === "time" && session.modeParam >= 30) ||
        (session.mode === "words" && session.modeParam >= 20) ||
        (session.mode === "zen" && duration >= 30) ||
        (correctAksharas >= 20);

      if (isMeaningfulHindiLength && hindiAccuracy >= 95) {
        unlock("hindi_acc_95");
      }
    }

    if (totalAksharas >= 100) unlock("hindi_akshara_100");
    if (totalAksharas >= 500) unlock("hindi_akshara_500");
    if (totalAksharas >= 1000) unlock("hindi_akshara_1000");

    // 7. Exploration & modes
    if (session.mode === "code") unlock("code_hacker");
    if (session.mode === "custom") unlock("explorer_custom");

    // Marathon test (120s+ time mode or 5m+ zen mode)
    if (
      (session.mode === "time" && session.modeParam >= 120) ||
      (session.mode === "zen" && duration >= 300)
    ) {
      unlock("marathon");
    }

    // Total test counts
    if (totalTests >= 100) unlock("century_club");

    // Check multiple modes & bilingual from lifetime stats or daily progress
    if (dailyProgress && dailyProgress.modes && dailyProgress.modes.length >= 3) {
      unlock("explorer_modes");
    }

    if (
      (isHindiSession && totalTests > 1 && totalTime > 120) ||
      (dailyProgress && dailyProgress.enActiveSeconds > 0 && dailyProgress.hiActiveSeconds > 0)
    ) {
      unlock("explorer_bilingual");
    }

    if (newlyUnlocked.length > 0) {
      this.save();
      newlyUnlocked.forEach((ach) => this.onUnlock(ach));
    }

    return newlyUnlocked;
  }

  /**
   * Deterministically rebuild all achievements from full session history.
   * Useful on restore or when recalculating local integrity.
   * @param {Array<Object>} sessions
   * @param {Object} streak
   */
  rebuildFromHistory(sessions = [], streak = {}) {
    if (!Array.isArray(sessions) || sessions.length === 0) return;

    let totalTime = 0;
    let totalTests = 0;
    let totalAksharas = 0;
    const modesUsed = new Set();
    let hasEnglish = false;
    let hasHindi = false;

    // Sort chronologically
    const sorted = [...sessions].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    for (const s of sorted) {
      const dur = Number(s.duration) || 0;
      totalTime += dur;
      totalTests++;

      const isHi = s.language === "hi" || s.classification?.hasHindi;
      if (isHi) {
        hasHindi = true;
        totalAksharas += Number(s.hindiMetrics?.aksharas?.correct ?? 0);
      } else {
        hasEnglish = true;
      }

      if (s.mode) modesUsed.add(s.mode);

      const cumulativeStats = {
        totalTimeSeconds: Math.round(totalTime),
        totalTests,
        totalAksharasTyped: totalAksharas
      };

      const dailyProg = {
        modes: Array.from(modesUsed),
        enActiveSeconds: hasEnglish ? 1 : 0,
        hiActiveSeconds: hasHindi ? 1 : 0
      };

      this.checkAchievements(s, cumulativeStats, streak, dailyProg);
    }

    this.save();
  }
}
