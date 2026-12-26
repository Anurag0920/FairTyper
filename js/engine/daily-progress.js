/**
 * FairTyper - Daily Goals, Streaks & Progress Engine
 * 100% Frontend-only. Pure JavaScript ES module.
 */

/**
 * Returns local calendar date string YYYY-MM-DD
 * Timezone-aware: uses client local time rather than UTC.
 * @param {Date|number|string} dateInput
 * @returns {string}
 */
export function getLocalDateString(dateInput = new Date()) {
  if (typeof dateInput === "string") {
    // If already in YYYY-MM-DD format, return directly to prevent UTC parsing date shifts
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      return dateInput;
    }
  }
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return "";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Calculates calendar day difference between two YYYY-MM-DD date strings.
 * Disregards time and daylight saving shifts.
 * @param {string} dateStr1 - YYYY-MM-DD
 * @param {string} dateStr2 - YYYY-MM-DD
 * @returns {number} Difference in days (date2 - date1)
 */
export function getDayDifference(dateStr1, dateStr2) {
  if (!dateStr1 || !dateStr2) return 0;
  const [y1, m1, d1] = dateStr1.split("-").map(Number);
  const [y2, m2, d2] = dateStr2.split("-").map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
}

/**
 * Get date string shifted by N days
 * @param {string} dateStr - YYYY-MM-DD
 * @param {number} daysOffset
 * @returns {string}
 */
export function offsetDateString(dateStr, daysOffset) {
  const [y, m, d] = dateStr.split("-").map(Number);
  // Use noon (12:00:00) to ensure Daylight Saving Time shifts (+-1h) never cross calendar midnight
  const date = new Date(y, m - 1, d + daysOffset, 12, 0, 0);
  return getLocalDateString(date);
}

/**
 * Checks if a session has valid active typing practice.
 * Excludes empty sessions, 0s sessions, and unopened tests.
 * @param {Object} session
 * @returns {boolean}
 */
export function isValidPracticeSession(session) {
  if (!session || typeof session !== "object") return false;
  const duration = Number(session.duration) || 0;
  const totalKeystrokes = Number(session.characters?.total ?? session.totalKeystrokes ?? 0);
  const correctChars = Number(session.characters?.correct ?? session.correctKeystrokes ?? 0);
  const correctAksharas = Number(
    session.hindiMetrics?.aksharas?.correct ?? session.hindiMetrics?.aksharasCorrect ?? 0
  );

  // Active time must be at least 0.5s and at least 1 motor keystroke or correct unit completed
  return duration >= 0.5 && (totalKeystrokes > 0 || correctChars > 0 || correctAksharas > 0);
}

export class DailyProgressTracker {
  /**
   * @param {Object} options
   * @param {number} [options.dailyGoalMinutes=15]
   * @param {number} [options.streakThresholdMinutes=5]
   * @param {Function} [options.onGoalComplete]
   */
  constructor(options = {}) {
    this.dailyGoalMinutes = options.dailyGoalMinutes || 15;
    this.streakThresholdMinutes = options.streakThresholdMinutes || 5;
    this.onGoalComplete = options.onGoalComplete || (() => {});
  }

  /**
   * Set daily goal duration in minutes
   * @param {number} minutes
   */
  setDailyGoalMinutes(minutes) {
    if (typeof minutes === "number" && minutes > 0) {
      this.dailyGoalMinutes = minutes;
    }
  }

  /**
   * Set qualifying streak threshold in minutes
   * @param {number} minutes
   */
  setStreakThresholdMinutes(minutes) {
    if (typeof minutes === "number" && minutes > 0) {
      this.streakThresholdMinutes = minutes;
    }
  }

  /**
   * Compute daily summary for a collection of sessions on a specific date.
   * @param {Array<Object>} sessions
   * @param {string} dateStr - YYYY-MM-DD
   * @param {number} [goalMinutes]
   * @param {number} [thresholdMinutes]
   * @returns {Object}
   */
  computeDailySummary(sessions = [], dateStr, goalMinutes, thresholdMinutes) {
    const goalMins = goalMinutes || this.dailyGoalMinutes;
    const threshMins = thresholdMinutes || this.streakThresholdMinutes;
    const goalSeconds = goalMins * 60;
    const threshSeconds = threshMins * 60;

    let activeSeconds = 0;
    let enActiveSeconds = 0;
    let hiActiveSeconds = 0;
    let mixedActiveSeconds = 0;
    let totalCorrectChars = 0;
    let totalCorrectAksharas = 0;
    let bestWpm = 0;
    let bestApm = 0;
    const modesSet = new Set();
    const sessionIds = new Set();
    const validSessions = [];

    for (const s of sessions) {
      if (!isValidPracticeSession(s)) continue;

      // Deduplication: skip if exact duplicate timestamp/id
      const idKey = s.id ? `id_${s.id}` : `ts_${s.timestamp}_${s.mode}_${s.modeParam}`;
      if (sessionIds.has(idKey)) continue;
      sessionIds.add(idKey);

      validSessions.push(s);
      const dur = Number(s.duration) || 0;
      activeSeconds += dur;

      const lang = s.language || (s.classification?.hasHindi ? "hi" : "en");
      if (lang === "en") {
        enActiveSeconds += dur;
      } else if (lang === "hi") {
        hiActiveSeconds += dur;
      } else {
        mixedActiveSeconds += dur;
      }

      const sWpm = Number(s.wpm) || 0;
      if (sWpm > bestWpm) bestWpm = sWpm;

      const sApm = Number(s.hindiMetrics?.apm || s.apm || 0);
      if (sApm > bestApm) bestApm = sApm;

      if (s.characters?.correct) {
        totalCorrectChars += Number(s.characters.correct);
      } else if (s.correctKeystrokes) {
        totalCorrectChars += Number(s.correctKeystrokes);
      }

      if (s.hindiMetrics?.aksharas?.correct) {
        totalCorrectAksharas += Number(s.hindiMetrics.aksharas.correct);
      } else if (s.hindiMetrics?.aksharasCorrect) {
        totalCorrectAksharas += Number(s.hindiMetrics.aksharasCorrect);
      }

      if (s.mode) modesSet.add(s.mode);
    }

    const goalCompleted = activeSeconds >= goalSeconds;
    const qualifying = activeSeconds >= threshSeconds || goalCompleted;
    // Capped at 99% until goalCompleted is genuinely true, preventing premature 100% rounding
    const completionPercentage = goalCompleted
      ? 100
      : Math.min(99, Math.round((activeSeconds / goalSeconds) * 100));
    const remainingSeconds = Math.max(0, goalSeconds - activeSeconds);

    return {
      date: dateStr,
      activeSeconds: Math.round(activeSeconds * 10) / 10,
      goalMinutes: goalMins,
      goalSeconds,
      goalCompleted,
      completionPercentage,
      remainingSeconds: Math.round(remainingSeconds),
      qualifying,
      sessionsCount: validSessions.length,
      enActiveSeconds: Math.round(enActiveSeconds * 10) / 10,
      hiActiveSeconds: Math.round(hiActiveSeconds * 10) / 10,
      mixedActiveSeconds: Math.round(mixedActiveSeconds * 10) / 10,
      totalCorrectChars,
      totalCorrectAksharas,
      bestWpm,
      bestApm,
      modes: Array.from(modesSet)
    };
  }

  /**
   * Rebuilds all daily summaries and streak information from raw session history.
   * Completely deterministic; source of truth is the session log.
   *
   * Attribution Policy:
   * Each practice session is an indivisible, verified typing test with net speed,
   * accuracy, and mistake milestones. It is attributed to the local calendar date
   * of its completion timestamp (session.timestamp).
   *
   * @param {Array<Object>} sessions
   * @param {string} [referenceDateStr] - YYYY-MM-DD anchor for streak evaluation (defaults to today)
   * @param {Map<string, Object>} [existingSummariesMap] - Optional map of previously stored summaries to preserve historical goal settings
   * @returns {{ summaries: Map<string, Object>, streak: Object }}
   */
  rebuildFromSessions(sessions = [], referenceDateStr, existingSummariesMap = null) {
    const todayStr = referenceDateStr || getLocalDateString(new Date());

    // 1. Group sessions by local calendar date
    const dateMap = new Map();
    for (const s of sessions) {
      if (!isValidPracticeSession(s)) continue;
      const dateStr = getLocalDateString(s.timestamp || Date.now());
      if (!dateMap.has(dateStr)) {
        dateMap.set(dateStr, []);
      }
      dateMap.get(dateStr).push(s);
    }

    // Ensure today's date exists in summary map even if no sessions yet
    if (!dateMap.has(todayStr)) {
      dateMap.set(todayStr, []);
    }

    // 2. Compute summary for each day
    const summaries = new Map();
    const qualifyingDates = [];

    // Sort dates ascending
    const sortedDates = Array.from(dateMap.keys()).sort();

    for (const dateStr of sortedDates) {
      const daySessions = dateMap.get(dateStr);
      // Preserve historical dailyGoalMinutes for past dates if previously stored
      const pastGoal = (dateStr !== todayStr && existingSummariesMap && existingSummariesMap.get(dateStr)?.goalMinutes)
        ? existingSummariesMap.get(dateStr).goalMinutes
        : this.dailyGoalMinutes;

      const summary = this.computeDailySummary(
        daySessions,
        dateStr,
        pastGoal,
        this.streakThresholdMinutes
      );
      summaries.set(dateStr, summary);

      if (summary.qualifying) {
        qualifyingDates.push(dateStr);
      }
    }

    // 3. Compute streaks from qualifying dates
    const streak = this.calculateStreaks(qualifyingDates, todayStr);

    return { summaries, streak };
  }

  /**
   * Calculate current and longest streaks from qualifying date strings
   * Deduplicates dates and uses O(1) set lookup for streak backward trace.
   * @param {Array<string>} sortedQualifyingDates - Ascending YYYY-MM-DD
   * @param {string} todayStr - YYYY-MM-DD
   * @returns {{ current: number, longest: number, lastDate: string|null, totalActiveDays: number }}
   */
  calculateStreaks(sortedQualifyingDates = [], todayStr) {
    if (!sortedQualifyingDates || sortedQualifyingDates.length === 0) {
      return {
        current: 0,
        longest: 0,
        lastDate: null,
        totalActiveDays: 0
      };
    }

    // Deduplicate and sort dates ascending
    const uniqueDates = Array.from(new Set(sortedQualifyingDates)).sort();
    if (uniqueDates.length === 0) {
      return { current: 0, longest: 0, lastDate: null, totalActiveDays: 0 };
    }

    // Longest streak calculation
    let longest = 1;
    let currentRun = 1;

    for (let i = 1; i < uniqueDates.length; i++) {
      const diff = getDayDifference(uniqueDates[i - 1], uniqueDates[i]);
      if (diff === 1) {
        currentRun++;
        if (currentRun > longest) longest = currentRun;
      } else if (diff > 1) {
        currentRun = 1;
      }
    }

    // Current streak calculation with O(1) Set lookup
    const yesterdayStr = offsetDateString(todayStr, -1);
    const lastQualifying = uniqueDates[uniqueDates.length - 1];
    const qualifyingSet = new Set(uniqueDates);

    let current = 0;
    const isTodayQualifying = qualifyingSet.has(todayStr);
    const isYesterdayQualifying = qualifyingSet.has(yesterdayStr);

    if (isTodayQualifying) {
      // Streak ends today: trace backwards
      current = 1;
      let checkDate = yesterdayStr;
      while (qualifyingSet.has(checkDate)) {
        current++;
        checkDate = offsetDateString(checkDate, -1);
      }
    } else if (isYesterdayQualifying) {
      // Streak ends yesterday: active today waiting to be extended
      current = 1;
      let checkDate = offsetDateString(yesterdayStr, -1);
      while (qualifyingSet.has(checkDate)) {
        current++;
        checkDate = offsetDateString(checkDate, -1);
      }
    } else {
      // Neither today nor yesterday had qualifying activity -> streak broken
      current = 0;
    }

    return {
      current,
      longest: Math.max(longest, current),
      lastDate: lastQualifying || null,
      totalActiveDays: uniqueDates.length
    };
  }

  /**
   * Calculate weekly progress stats for a given reference date
   * Uses local noon parsing to prevent UTC skew in western timezones.
   * @param {Map<string, Object>|Array<Object>} summariesMapOrArray
   * @param {string} [referenceDateStr] - YYYY-MM-DD
   * @returns {Object}
   */
  getWeeklyProgress(summariesMapOrArray, referenceDateStr) {
    const todayStr = referenceDateStr || getLocalDateString(new Date());
    const [y, m, d] = todayStr.split("-").map(Number);
    // Construct local date at noon (12:00:00) so getDay() reflects exact local calendar weekday
    const refDate = new Date(y, m - 1, d, 12, 0, 0);

    // Get current Monday (start of week)
    const dayOfWeek = refDate.getDay(); // 0 is Sunday, 1 is Monday
    const distanceToMonday = (dayOfWeek + 6) % 7; // Monday = 0, Tuesday = 1, ... Sunday = 6
    const mondayStr = offsetDateString(todayStr, -distanceToMonday);

    const summariesMap = summariesMapOrArray instanceof Map
      ? summariesMapOrArray
      : new Map((summariesMapOrArray || []).map(s => [s.date, s]));

    const days = [];
    let totalActiveSeconds = 0;
    let totalSessions = 0;
    let enActiveSeconds = 0;
    let hiActiveSeconds = 0;
    let goalsCompletedCount = 0;
    let qualifyingDaysCount = 0;

    const weekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    for (let i = 0; i < 7; i++) {
      const dStr = offsetDateString(mondayStr, i);
      const summary = summariesMap.get(dStr) || {
        date: dStr,
        activeSeconds: 0,
        sessionsCount: 0,
        goalCompleted: false,
        qualifying: false,
        enActiveSeconds: 0,
        hiActiveSeconds: 0
      };

      totalActiveSeconds += summary.activeSeconds || 0;
      totalSessions += summary.sessionsCount || 0;
      enActiveSeconds += summary.enActiveSeconds || 0;
      hiActiveSeconds += summary.hiActiveSeconds || 0;
      if (summary.goalCompleted) goalsCompletedCount++;
      if (summary.qualifying) qualifyingDaysCount++;

      days.push({
        dayName: weekdayNames[i],
        date: dStr,
        isToday: dStr === todayStr,
        isPast: getDayDifference(dStr, todayStr) > 0,
        activeSeconds: summary.activeSeconds || 0,
        goalCompleted: summary.goalCompleted || false,
        qualifying: summary.qualifying || false,
        sessionsCount: summary.sessionsCount || 0
      });
    }

    const avgSessionDuration = totalSessions > 0
      ? Math.round(totalActiveSeconds / totalSessions)
      : 0;

    // Consistency score: % of target days practiced (out of 7)
    const weeklyConsistency = Math.round((qualifyingDaysCount / 7) * 100);

    return {
      mondayDate: mondayStr,
      sundayDate: offsetDateString(mondayStr, 6),
      totalActiveSeconds: Math.round(totalActiveSeconds),
      totalSessions,
      avgSessionDuration,
      enActiveSeconds: Math.round(enActiveSeconds),
      hiActiveSeconds: Math.round(hiActiveSeconds),
      goalsCompletedCount,
      qualifyingDaysCount,
      weeklyConsistency,
      days
    };
  }

  /**
   * Calculate monthly progress stats for a specific year and month
   * @param {Map<string, Object>|Array<Object>} summariesMapOrArray
   * @param {Array<Object>} [rawSessions=[]] - Sessions for trend analysis
   * @param {number} year - Full year e.g. 2026
   * @param {number} month - 1-12
   * @param {string} [todayStr]
   * @returns {Object}
   */
  getMonthlyProgress(summariesMapOrArray, rawSessions = [], year, month, todayStr) {
    const today = todayStr || getLocalDateString(new Date());
    const summariesMap = summariesMapOrArray instanceof Map
      ? summariesMapOrArray
      : new Map((summariesMapOrArray || []).map(s => [s.date, s]));

    const daysInMonth = new Date(year, month, 0).getDate();
    const days = [];
    let totalActiveSeconds = 0;
    let totalSessions = 0;
    let totalCorrectChars = 0;
    let totalCorrectAksharas = 0;
    let practiceDaysCount = 0;
    let goalsCompletedCount = 0;

    const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;
    const qualifyingDates = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${monthPrefix}-${String(d).padStart(2, "0")}`;
      const summary = summariesMap.get(dateStr) || {
        date: dateStr,
        activeSeconds: 0,
        sessionsCount: 0,
        goalCompleted: false,
        qualifying: false,
        totalCorrectChars: 0,
        totalCorrectAksharas: 0
      };

      totalActiveSeconds += summary.activeSeconds || 0;
      totalSessions += summary.sessionsCount || 0;
      totalCorrectChars += summary.totalCorrectChars || 0;
      totalCorrectAksharas += summary.totalCorrectAksharas || 0;

      if (summary.activeSeconds > 0) practiceDaysCount++;
      if (summary.goalCompleted) goalsCompletedCount++;
      if (summary.qualifying) qualifyingDates.push(dateStr);

      days.push({
        dayNumber: d,
        date: dateStr,
        isToday: dateStr === today,
        isPast: getDayDifference(dateStr, today) > 0,
        activeSeconds: summary.activeSeconds || 0,
        goalCompleted: summary.goalCompleted || false,
        qualifying: summary.qualifying || false,
        sessionsCount: summary.sessionsCount || 0,
        totalCorrectChars: summary.totalCorrectChars || 0,
        totalCorrectAksharas: summary.totalCorrectAksharas || 0,
        bestWpm: summary.bestWpm || 0,
        bestApm: summary.bestApm || 0
      });
    }

    // Longest streak in this month
    let longestStreak = 0;
    let curStreak = 0;
    for (let i = 0; i < qualifyingDates.length; i++) {
      if (i === 0) {
        curStreak = 1;
      } else {
        const diff = getDayDifference(qualifyingDates[i - 1], qualifyingDates[i]);
        if (diff === 1) {
          curStreak++;
        } else {
          curStreak = 1;
        }
      }
      if (curStreak > longestStreak) longestStreak = curStreak;
    }

    const avgDailyPractice = practiceDaysCount > 0
      ? Math.round(totalActiveSeconds / practiceDaysCount)
      : 0;

    // Trends: compare first half and second half of month if sufficient sessions (>= 4 sessions)
    // Sort chronologically by timestamp so first half and second half truly reflect temporal progression
    const monthSessions = (rawSessions || [])
      .filter(s => {
        const sDate = getLocalDateString(s.timestamp || 0);
        return sDate.startsWith(monthPrefix) && isValidPracticeSession(s);
      })
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    let wpmTrend = null;
    let apmTrend = null;

    if (monthSessions.length >= 4) {
      const half = Math.floor(monthSessions.length / 2);
      const firstHalf = monthSessions.slice(0, half);
      const secondHalf = monthSessions.slice(half);

      const firstAvgWpm = Math.round(firstHalf.reduce((acc, s) => acc + (s.wpm || 0), 0) / firstHalf.length);
      const secondAvgWpm = Math.round(secondHalf.reduce((acc, s) => acc + (s.wpm || 0), 0) / secondHalf.length);
      const wpmDiff = secondAvgWpm - firstAvgWpm;

      wpmTrend = {
        startWpm: firstAvgWpm,
        currentWpm: secondAvgWpm,
        diff: wpmDiff,
        improved: wpmDiff >= 0
      };

      const hindiFirst = firstHalf.filter(s => s.language === "hi" || s.classification?.hasHindi);
      const hindiSecond = secondHalf.filter(s => s.language === "hi" || s.classification?.hasHindi);

      if (hindiFirst.length > 0 && hindiSecond.length > 0) {
        const firstAvgApm = Math.round(
          hindiFirst.reduce((acc, s) => acc + (s.hindiMetrics?.apm || s.apm || 0), 0) / hindiFirst.length
        );
        const secondAvgApm = Math.round(
          hindiSecond.reduce((acc, s) => acc + (s.hindiMetrics?.apm || s.apm || 0), 0) / hindiSecond.length
        );
        const apmDiff = secondAvgApm - firstAvgApm;

        apmTrend = {
          startApm: firstAvgApm,
          currentApm: secondAvgApm,
          diff: apmDiff,
          improved: apmDiff >= 0
        };
      }
    }

    return {
      year,
      month,
      daysInMonth,
      totalActiveSeconds: Math.round(totalActiveSeconds),
      practiceDaysCount,
      goalsCompletedCount,
      longestStreakInMonth: longestStreak,
      avgDailyPractice,
      totalCorrectChars,
      totalCorrectAksharas,
      wpmTrend,
      apmTrend,
      days
    };
  }
}
