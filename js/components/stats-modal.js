/**
 * FairTyper - Lifetime Stats, Daily Goals, Streak Calendar & Achievements Modal
 * 100% Client-side. Reads directly from IndexedDB and LocalStorage.
 */

import { getLocalDateString, getDayDifference } from "../engine/daily-progress.js";
import { escapeHtml, MAX_BACKUP_FILE_BYTES } from "../security/sanitize.js";

export class StatsModal {
  constructor(options = {}) {
    this.container = options.container;
    this.idb = options.idb;
    this.settingsManager = options.settingsManager;
    this.progressTracker = options.progressTracker;
    this.achievementsManager = options.achievementsManager;
    this.onPracticeWeakKeys = options.onPracticeWeakKeys || (() => {});
    this.onSetGoal = options.onSetGoal || (() => {});
    this.isOpen = false;
    this.activeTab = "overview"; // 'overview' | 'calendar' | 'trends' | 'achievements'
    this.selectedLanguage = "all"; // 'all' | 'en' | 'hi'
    this.achCategoryFilter = "all";

    const now = new Date();
    this.calYear = now.getFullYear();
    this.calMonth = now.getMonth() + 1; // 1-12
    this.selectedDateStr = getLocalDateString(now);

    this.renderBase();
  }

  renderBase() {
    if (!this.container) return;
    this._previousFocus = null;
    this._statusNotice = null;
    this.container.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card stats-modal-card" role="dialog" aria-modal="true" aria-labelledby="stats-modal-title">
          <div class="modal-header">
            <div class="modal-title-group">
              <span class="modal-icon" aria-hidden="true">📊</span>
              <h2 id="stats-modal-title">Performance &amp; Long-term Progress</h2>
            </div>
            <button type="button" class="modal-close-btn" aria-label="Close statistics modal">✕</button>
          </div>

          <!-- Top Navigation Tabs -->
          <div class="stats-modal-tabs" role="tablist" aria-label="Analytics sections">
            <button type="button" class="stats-tab-btn active" data-tab="overview" role="tab" aria-selected="true">📊 Overview</button>
            <button type="button" class="stats-tab-btn" data-tab="calendar" role="tab" aria-selected="false">📅 Goals &amp; Calendar</button>
            <button type="button" class="stats-tab-btn" data-tab="trends" role="tab" aria-selected="false">📈 Weekly &amp; Monthly</button>
            <button type="button" class="stats-tab-btn" data-tab="achievements" role="tab" aria-selected="false">🏆 Achievements</button>
          </div>

          <div class="modal-body stats-modal-body">
            <div class="stats-loading">Loading local analytics...</div>
          </div>
        </div>
      </div>
    `;

    this.backdropEl = this.container.querySelector(".modal-backdrop");
    this.closeBtn = this.container.querySelector(".modal-close-btn");
    this.bodyEl = this.container.querySelector(".stats-modal-body");
    this.tabBtns = this.container.querySelectorAll(".stats-tab-btn");

    this.backdropEl.addEventListener("click", (e) => {
      if (e.target === this.backdropEl) this.close();
    });
    this.closeBtn.addEventListener("click", () => this.close());

    this.tabBtns.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const tab = btn.dataset.tab;
        if (tab === this.activeTab) return;
        this.activeTab = tab;
        this.tabBtns.forEach((b) => {
          const isActive = b.dataset.tab === tab;
          b.classList.toggle("active", isActive);
          b.setAttribute("aria-selected", String(isActive));
        });
        await this.refreshContent();
      });
    });
  }

  async open(tab = null) {
    if (!this.isOpen && typeof document !== "undefined") {
      this._previousFocus = document.activeElement;
    }
    if (tab) {
      this.activeTab = tab;
      this.tabBtns.forEach((b) => {
        const isActive = b.dataset.tab === tab;
        b.classList.toggle("active", isActive);
        b.setAttribute("aria-selected", String(isActive));
      });
    }
    this.isOpen = true;
    this.container.style.display = "block";
    if (this.closeBtn && typeof this.closeBtn.focus === "function") {
      this.closeBtn.focus();
    }
    await this.refreshContent();
  }

  close() {
    this.isOpen = false;
    this.container.style.display = "none";
    if (this._previousFocus && typeof this._previousFocus.focus === "function") {
      try {
        this._previousFocus.focus();
      } catch (e) {}
      this._previousFocus = null;
    }
  }

  async refreshContent() {
    if (!this.bodyEl) return;
    this.bodyEl.innerHTML = `<div class="stats-loading">Loading local analytics from IndexedDB...</div>`;

    try {
      const allSessions = await this.idb.getAllSessions();
      const existingDailyList = (await this.idb.getAllDailySummaries()) || [];
      const existingDailyMap = new Map(existingDailyList.map(d => [d.date, d]));
      const streak = this.settingsManager.getStreak();
      const dailyGoalMins = this.settingsManager.get("dailyGoalMinutes") || 15;
      const threshMins = this.settingsManager.get("streakThresholdMinutes") || 5;

      if (this.progressTracker) {
        this.progressTracker.setDailyGoalMinutes(dailyGoalMins);
        this.progressTracker.setStreakThresholdMinutes(threshMins);
      }

      const { summaries, streak: calcStreak } = this.progressTracker
        ? this.progressTracker.rebuildFromSessions(allSessions, null, existingDailyMap)
        : { summaries: new Map(), streak };

      // Update streak in storage if changed
      if (calcStreak && (calcStreak.current !== streak.current || calcStreak.longest !== streak.longest)) {
        this.settingsManager.saveStreak(calcStreak);
      }

      if (this.activeTab === "overview") {
        await this.renderOverviewTab(allSessions, calcStreak || streak);
      } else if (this.activeTab === "calendar") {
        this.renderCalendarTab(summaries, calcStreak || streak, dailyGoalMins);
      } else if (this.activeTab === "trends") {
        this.renderTrendsTab(summaries, allSessions, dailyGoalMins);
      } else if (this.activeTab === "achievements") {
        await this.renderAchievementsTab(allSessions, calcStreak || streak);
      }
    } catch (e) {
      console.error("Error loading stats modal:", e);
      this.bodyEl.innerHTML = `<div class="stats-error">Failed to load local statistics: ${escapeHtml(e?.message || "Unknown error")}</div>`;
    }
  }

  // -------------------------------------------------------------
  // TAB 1: OVERVIEW & PERFORMANCE
  // -------------------------------------------------------------
  async renderOverviewTab(allSessions, streak) {
    const summary = await this.idb.getSummaryStats(this.selectedLanguage);
    const pbs = await this.idb.getPersonalBests(this.selectedLanguage);
    const recentSessions = await this.idb.getRecentSessions(50, this.selectedLanguage);
    const problemKeys = await this.idb.getProblemKeys(20, this.selectedLanguage);

    const hrs = Math.floor(summary.totalTimeSeconds / 3600);
    const mins = Math.floor((summary.totalTimeSeconds % 3600) / 60);
    const secs = summary.totalTimeSeconds % 60;
    const formattedTime = hrs > 0 ? `${hrs}h ${mins}m ${secs}s` : `${mins}m ${secs}s`;

    const isHindiView = this.selectedLanguage === "hi";

    this.bodyEl.innerHTML = `
      <!-- Language Filter Bar -->
      <div class="stats-lang-filter-bar" style="display:flex; gap:8px; margin-bottom:16px;">
        <button class="toggle-btn ${this.selectedLanguage === 'all' ? 'active' : ''}" data-lang-filter="all">🌐 All Languages</button>
        <button class="toggle-btn ${this.selectedLanguage === 'en' ? 'active' : ''}" data-lang-filter="en">🇬🇧 English</button>
        <button class="toggle-btn ${this.selectedLanguage === 'hi' ? 'active' : ''}" data-lang-filter="hi">🇮🇳 हिंदी (Hindi)</button>
      </div>

      <!-- Lifetime Cards -->
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-card-label">${isHindiView ? "Highest Akshara Speed" : "Highest Speed"}</div>
          <div class="stat-card-val highlight-val">${isHindiView ? summary.highestApm : summary.highestWpm} <span class="stat-unit">${isHindiView ? "APM" : "WPM"}</span></div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">${isHindiView ? "Average Akshara Speed" : "Average Speed"}</div>
          <div class="stat-card-val">${isHindiView ? summary.avgApm : summary.avgWpm} <span class="stat-unit">${isHindiView ? "APM" : "WPM"}</span></div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Average Accuracy</div>
          <div class="stat-card-val">${summary.avgAccuracy}%</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Tests Completed</div>
          <div class="stat-card-val">${summary.totalTests}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Time Spent Typing</div>
          <div class="stat-card-val">${formattedTime}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">${isHindiView ? "Total Aksharas Typed" : "Daily Practice Streak"}</div>
          <div class="stat-card-val">${isHindiView ? summary.totalAksharasTyped : `🔥 ${streak.current} <span class="stat-unit">days</span>`}</div>
        </div>
      </div>

      <!-- Personal Bests Section -->
      <div class="stats-section">
        <h3 class="section-title">Personal Bests (${isHindiView ? "Hindi APM" : "English WPM"})</h3>
        <div class="pb-grid">
          ${this.renderPBGrid(pbs, isHindiView)}
        </div>
      </div>

      <!-- Problem Keys / Weak Keys Analysis -->
      <div class="stats-section">
        <div class="section-header-flex">
          <h3 class="section-title">${isHindiView ? "Weak Graphemes & Matras Diagnostic" : "Weak Keys Diagnostic"}</h3>
          ${problemKeys.length > 0 ? `
            <button class="btn btn-secondary btn-sm" id="btn-practice-weak">
              ⚡ Practice ${isHindiView ? "Weak Graphemes" : "Weak Keys"} Now
            </button>
          ` : ""}
        </div>
        ${problemKeys.length > 0 ? `
          <div class="weak-keys-tags">
            ${problemKeys.slice(0, 10).map(pk => `
              <div class="weak-key-badge">
                <span class="key-char">${pk.key === " " ? "Space" : escapeHtml(pk.key)}</span>
                <span class="key-errors">${escapeHtml(pk.count)} errors</span>
              </div>
            `).join("")}
          </div>
        ` : `
          <p class="stats-empty-hint">No error patterns detected yet. Keep typing to see which letters need practice!</p>
        `}
      </div>

      <!-- Recent Sessions History Table -->
      <div class="stats-section">
        <div class="section-header-flex">
          <h3 class="section-title">Recent Tests</h3>
          <div class="table-actions">
            <button type="button" class="btn btn-outline btn-sm" id="btn-export-data">📥 Export JSON</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-import-data" aria-label="Import JSON backup">📤 Import JSON</button>
            <input type="file" id="input-import-data" accept=".json" style="display:none;" aria-hidden="true" tabindex="-1" />
            <button type="button" class="btn btn-danger-outline btn-sm" id="btn-clear-data">🗑️ Clear Data</button>
          </div>
        </div>
        <div id="stats-status-banner" role="status" aria-live="polite" style="display:${this._statusNotice ? 'block' : 'none'}; margin-bottom:10px; font-size:0.84rem; padding:8px 12px; border-radius:6px; border:1px solid ${this._statusNotice?.isError ? 'var(--error-color)' : 'var(--main-color)'}; color:${this._statusNotice?.isError ? 'var(--error-color)' : 'var(--text-color)'};">${this._statusNotice ? escapeHtml(this._statusNotice.text) : ''}</div>

        ${recentSessions.length > 0 ? `
          <div class="history-table-wrapper">
            <table class="history-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Lang</th>
                  <th>Mode</th>
                  <th>Speed</th>
                  <th>Raw / GPM</th>
                  <th>Accuracy</th>
                  <th>Consistency</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                ${recentSessions.map(s => {
                  const isSessionHi = s.language === "hi" || s.classification?.hasHindi;
                  const speedDisplay = isSessionHi
                    ? `${s.hindiMetrics?.apm || s.apm || s.wpm} APM`
                    : `${s.wpm} WPM`;
                  const subSpeedDisplay = isSessionHi
                    ? `${s.hindiMetrics?.gpm || s.gpm || s.rawWpm} GPM`
                    : s.rawWpm;
                  const langBadge = isSessionHi ? "🇮🇳 hi" : (s.language === "mixed" ? "🌐 mix" : "🇬🇧 en");

                  return `
                    <tr>
                      <td>${escapeHtml(new Date(s.timestamp).toLocaleDateString())} ${escapeHtml(new Date(s.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</td>
                      <td><span class="mode-badge">${langBadge}</span></td>
                      <td><span class="mode-badge">${escapeHtml(s.mode)} ${escapeHtml(s.modeParam || "")}</span></td>
                      <td class="td-bold td-accent">${escapeHtml(speedDisplay)}</td>
                      <td>${escapeHtml(subSpeedDisplay)}</td>
                      <td>${escapeHtml(s.hindiMetrics?.accuracy ?? s.accuracy)}%</td>
                      <td>${escapeHtml(s.consistency || 100)}%</td>
                      <td>${escapeHtml(s.duration)}s</td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        ` : `
          <p class="stats-empty-hint">No sessions completed yet. Finish a typing test to start your history!</p>
        `}
      </div>
    `;

    this.bindOverviewActions(problemKeys);
  }

  // -------------------------------------------------------------
  // TAB 2: DAILY GOALS & STREAK CALENDAR
  // -------------------------------------------------------------
  renderCalendarTab(summaries, streak, dailyGoalMins) {
    const todayStr = getLocalDateString(new Date());
    const todaySummary = summaries.get(todayStr) || {
      activeSeconds: 0,
      goalCompleted: false,
      sessionsCount: 0,
      enActiveSeconds: 0,
      hiActiveSeconds: 0
    };

    const todayMins = Math.floor(todaySummary.activeSeconds / 60);
    const todaySecs = Math.round(todaySummary.activeSeconds % 60);
    const goalSecs = dailyGoalMins * 60;
    const goalPct = Math.min(100, Math.round((todaySummary.activeSeconds / goalSecs) * 100));
    const remainingMins = Math.max(0, Math.ceil((goalSecs - todaySummary.activeSeconds) / 60));

    // Calendar generation for this.calYear and this.calMonth
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthTitle = `${monthNames[this.calMonth - 1]} ${this.calYear}`;

    const firstDayIndex = (new Date(this.calYear, this.calMonth - 1, 1).getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(this.calYear, this.calMonth, 0).getDate();

    // Day inspector selected day summary
    const selSummary = summaries.get(this.selectedDateStr) || {
      date: this.selectedDateStr,
      activeSeconds: 0,
      sessionsCount: 0,
      goalCompleted: false,
      qualifying: false,
      enActiveSeconds: 0,
      hiActiveSeconds: 0,
      totalCorrectChars: 0,
      totalCorrectAksharas: 0,
      bestWpm: 0,
      bestApm: 0
    };

    const selMins = Math.floor(selSummary.activeSeconds / 60);
    const selSecs = Math.round(selSummary.activeSeconds % 60);

    this.bodyEl.innerHTML = `
      <!-- Daily Goal Banner -->
      <div class="calendar-hero-card">
        <div class="goal-hero-left">
          <div class="goal-hero-badge">🎯 Today's Goal</div>
          <div class="goal-hero-title">${todayMins}m ${todaySecs}s / ${dailyGoalMins}m</div>
          <div class="goal-hero-status">
            ${todaySummary.goalCompleted
              ? `<span style="color:var(--main-color); font-weight:700;">✓ Daily Goal Completed! Great work!</span>`
              : `<span>${remainingMins} minutes remaining to reach your goal.</span>`}
          </div>
          <div class="goal-progress-bar-container">
            <div class="goal-progress-bar-fill" style="width: ${goalPct}%;"></div>
          </div>
        </div>

        <div class="goal-hero-right">
          <div class="streak-hero-stat">
            <div class="streak-hero-icon">🔥</div>
            <div class="streak-hero-number">${streak.current}</div>
            <div class="streak-hero-label">Current Streak</div>
          </div>
          <div class="streak-hero-stat">
            <div class="streak-hero-icon">🏆</div>
            <div class="streak-hero-number">${streak.longest || streak.best || 0}</div>
            <div class="streak-hero-label">Longest Streak</div>
          </div>
          <div class="streak-hero-stat">
            <div class="streak-hero-icon">📅</div>
            <div class="streak-hero-number">${streak.totalActiveDays || (streak.current > 0 ? 1 : 0)}</div>
            <div class="streak-hero-label">Active Days</div>
          </div>
        </div>
      </div>

      <!-- Calendar & Day Inspector Grid -->
      <div class="calendar-layout-grid">
        <!-- Monthly Calendar View -->
        <div class="calendar-card">
          <div class="calendar-nav-bar">
            <h3 class="calendar-month-title">${monthTitle}</h3>
            <div class="calendar-nav-actions">
              <button type="button" class="btn btn-outline btn-sm" id="cal-prev-btn" aria-label="Previous month">◀</button>
              <button type="button" class="btn btn-outline btn-sm" id="cal-today-btn" aria-label="Jump to current month and today">Today</button>
              <button type="button" class="btn btn-outline btn-sm" id="cal-next-btn" aria-label="Next month">▶</button>
            </div>
          </div>

          <div class="calendar-grid">
            <div class="cal-day-header">Mon</div>
            <div class="cal-day-header">Tue</div>
            <div class="cal-day-header">Wed</div>
            <div class="cal-day-header">Thu</div>
            <div class="cal-day-header">Fri</div>
            <div class="cal-day-header">Sat</div>
            <div class="cal-day-header">Sun</div>

            <!-- Empty cells before day 1 -->
            ${Array.from({ length: firstDayIndex }).map(() => `<div class="cal-cell cal-empty"></div>`).join("")}

            <!-- Month days -->
            ${Array.from({ length: daysInMonth }).map((_, idx) => {
              const dNum = idx + 1;
              const dStr = `${this.calYear}-${String(this.calMonth).padStart(2, "0")}-${String(dNum).padStart(2, "0")}`;
              const dSummary = summaries.get(dStr);
              const dayMins = dSummary ? Math.round((dSummary.activeSeconds || 0) / 60) : 0;
              const isToday = dStr === todayStr;
              const isSelected = dStr === this.selectedDateStr;
              const isPast = getDayDifference(dStr, todayStr) > 0;

              let statusClass = "";
              let dotBadge = "";

              if (dSummary && dSummary.goalCompleted) {
                statusClass = "cal-goal-completed";
                dotBadge = `<span class="cal-dot dot-completed"></span>`;
              } else if (dSummary && dSummary.activeSeconds > 0) {
                statusClass = "cal-practiced";
                dotBadge = `<span class="cal-dot dot-practiced"></span>`;
              } else if (isPast) {
                statusClass = "cal-missed";
              }

              return `
                <button
                  type="button"
                  class="cal-cell ${statusClass} ${isToday ? 'cal-today' : ''} ${isSelected ? 'cal-selected' : ''}"
                  data-date="${dStr}"
                  aria-label="${dStr}${dayMins > 0 ? `, ${dayMins} minutes practiced` : ', no practice recorded'}"
                  aria-pressed="${isSelected ? 'true' : 'false'}"
                >
                  <span class="cal-cell-num">${dNum}</span>
                  ${dotBadge}
                </button>
              `;
            }).join("")}
          </div>

          <!-- Calendar Legend -->
          <div class="calendar-legend">
            <span class="legend-item"><span class="cal-dot dot-completed"></span> Goal Met</span>
            <span class="legend-item"><span class="cal-dot dot-practiced"></span> Practiced</span>
            <span class="legend-item"><span class="legend-box box-today"></span> Today</span>
            <span class="legend-item"><span class="cal-dot dot-missed"></span> Missed</span>
          </div>
        </div>

        <!-- Selected Day Inspector -->
        <div class="day-inspector-card">
          <div class="inspector-header">
            <h4>${new Date(this.selectedDateStr + "T00:00:00").toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</h4>
            ${this.selectedDateStr === todayStr ? `<span class="mode-badge" style="color:var(--main-color);">Today</span>` : ""}
          </div>

          <div class="inspector-metric-row">
            <span class="inspector-label">Active Practice Time:</span>
            <span class="inspector-val td-bold td-accent">${selMins}m ${selSecs}s</span>
          </div>
          <div class="inspector-metric-row">
            <span class="inspector-label">Tests Completed:</span>
            <span class="inspector-val">${selSummary.sessionsCount} sessions</span>
          </div>
          <div class="inspector-metric-row">
            <span class="inspector-label">Goal Status:</span>
            <span class="inspector-val">
              ${selSummary.goalCompleted
                ? `<span style="color:var(--main-color); font-weight:700;">✓ Completed (${dailyGoalMins}m)</span>`
                : (selSummary.activeSeconds > 0 ? `${selMins}m / ${dailyGoalMins}m` : "No activity")}
            </span>
          </div>

          <div class="divider" style="margin: 12px 0;"></div>

          <div class="inspector-bilingual-section">
            <div class="inspector-subhead">Language Breakdown</div>
            <div class="inspector-lang-grid">
              <div class="inspector-lang-card">
                <div class="lang-card-header">🇬🇧 English</div>
                <div class="lang-card-time">${Math.round((selSummary.enActiveSeconds || 0) / 60)} mins</div>
                <div class="lang-card-sub">${selSummary.totalCorrectChars || 0} chars</div>
                ${selSummary.bestWpm ? `<div class="lang-card-sub">Best: ${selSummary.bestWpm} WPM</div>` : ""}
              </div>
              <div class="inspector-lang-card">
                <div class="lang-card-header">🇮🇳 हिंदी (Hindi)</div>
                <div class="lang-card-time">${Math.round((selSummary.hiActiveSeconds || 0) / 60)} mins</div>
                <div class="lang-card-sub">${selSummary.totalCorrectAksharas || 0} aksharas</div>
                ${selSummary.bestApm ? `<div class="lang-card-sub">Best: ${selSummary.bestApm} APM</div>` : ""}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindCalendarActions(summaries, streak, dailyGoalMins);
  }

  // -------------------------------------------------------------
  // TAB 3: WEEKLY & MONTHLY PROGRESS
  // -------------------------------------------------------------
  renderTrendsTab(summaries, allSessions, dailyGoalMins) {
    const weekly = this.progressTracker
      ? this.progressTracker.getWeeklyProgress(summaries)
      : { days: [], totalActiveSeconds: 0, totalSessions: 0, weeklyConsistency: 0 };

    const now = new Date();
    const monthly = this.progressTracker
      ? this.progressTracker.getMonthlyProgress(summaries, allSessions, now.getFullYear(), now.getMonth() + 1)
      : { totalActiveSeconds: 0, practiceDaysCount: 0, avgDailyPractice: 0 };

    const weekMins = Math.round(weekly.totalActiveSeconds / 60);
    const monthMins = Math.round(monthly.totalActiveSeconds / 60);
    const monthHrs = Math.floor(monthMins / 60);
    const monthRemMins = monthMins % 60;

    this.bodyEl.innerHTML = `
      <!-- Weekly Progress Section -->
      <div class="stats-section">
        <h3 class="section-title">This Week's Activity (${weekly.mondayDate} to ${weekly.sundayDate})</h3>
        <div class="trends-hero-grid">
          <div class="stat-card">
            <div class="stat-card-label">Weekly Active Time</div>
            <div class="stat-card-val highlight-val">${weekMins} <span class="stat-unit">mins</span></div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">Sessions Completed</div>
            <div class="stat-card-val">${weekly.totalSessions}</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">Daily Goals Met</div>
            <div class="stat-card-val">${weekly.goalsCompletedCount} / 7 <span class="stat-unit">days</span></div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">Weekly Consistency</div>
            <div class="stat-card-val">${weekly.weeklyConsistency}%</div>
          </div>
        </div>

        <!-- 7-Day Visual Bars -->
        <div class="weekly-bars-container">
          ${weekly.days.map(d => {
            const dMins = Math.round((d.activeSeconds || 0) / 60);
            const barHeightPct = Math.min(100, Math.round((d.activeSeconds / (dailyGoalMins * 60)) * 100));
            return `
              <div class="weekly-bar-col ${d.isToday ? 'bar-today' : ''}">
                <div class="weekly-bar-track">
                  <div
                    class="weekly-bar-fill ${d.goalCompleted ? 'fill-completed' : (d.activeSeconds > 0 ? 'fill-practiced' : '')}"
                    style="height: ${barHeightPct}%;"
                    title="${d.date}: ${dMins}m practiced"
                  ></div>
                </div>
                <div class="weekly-bar-label">${d.dayName}</div>
                <div class="weekly-bar-time">${dMins}m</div>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <!-- Monthly Overview Section -->
      <div class="stats-section">
        <h3 class="section-title">Monthly Summary (${now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })})</h3>
        <div class="trends-hero-grid">
          <div class="stat-card">
            <div class="stat-card-label">Total Monthly Practice</div>
            <div class="stat-card-val">${monthHrs > 0 ? `${monthHrs}h ${monthRemMins}m` : `${monthMins}m`}</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">Active Practice Days</div>
            <div class="stat-card-val">${monthly.practiceDaysCount} <span class="stat-unit">days</span></div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">Average Practice / Day</div>
            <div class="stat-card-val">${Math.round(monthly.avgDailyPractice / 60)} <span class="stat-unit">mins</span></div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">Longest Streak This Month</div>
            <div class="stat-card-val">🔥 ${monthly.longestStreakInMonth || 0} <span class="stat-unit">days</span></div>
          </div>
        </div>

        <!-- Language Breakdown & Progress Trends -->
        <div class="trends-details-grid">
          <div class="trends-card">
            <h4 class="trends-card-title">Bilingual Workload</h4>
            <div class="bilingual-meter-row">
              <span>English Practice Time:</span>
              <strong>${Math.round(weekly.enActiveSeconds / 60)} mins</strong>
            </div>
            <div class="bilingual-meter-row">
              <span>Hindi Practice Time:</span>
              <strong>${Math.round(weekly.hiActiveSeconds / 60)} mins</strong>
            </div>
            <div class="bilingual-meter-row">
              <span>Total Hindi Aksharas:</span>
              <strong>${monthly.totalCorrectAksharas || 0}</strong>
            </div>
          </div>

          <div class="trends-card">
            <h4 class="trends-card-title">Performance Progression</h4>
            ${monthly.wpmTrend ? `
              <div class="bilingual-meter-row">
                <span>English WPM Progress:</span>
                <strong style="color: ${monthly.wpmTrend.improved ? 'var(--main-color)' : 'var(--text-color)'};">
                  ${monthly.wpmTrend.startWpm} → ${monthly.wpmTrend.currentWpm} WPM (${monthly.wpmTrend.diff >= 0 ? `+${monthly.wpmTrend.diff}` : monthly.wpmTrend.diff})
                </strong>
              </div>
            ` : `<p class="stats-empty-hint" style="margin:4px 0;">Complete more English tests to see monthly velocity trends.</p>`}

            ${monthly.apmTrend ? `
              <div class="bilingual-meter-row">
                <span>Hindi APM Progress:</span>
                <strong style="color: ${monthly.apmTrend.improved ? 'var(--main-color)' : 'var(--text-color)'};">
                  ${monthly.apmTrend.startApm} → ${monthly.apmTrend.currentApm} APM (${monthly.apmTrend.diff >= 0 ? `+${monthly.apmTrend.diff}` : monthly.apmTrend.diff})
                </strong>
              </div>
            ` : `<p class="stats-empty-hint" style="margin:4px 0;">Complete more Hindi tests to see monthly Akshara velocity trends.</p>`}
          </div>
        </div>
      </div>
    `;
  }

  // -------------------------------------------------------------
  // TAB 4: ACHIEVEMENTS GALLERY
  // -------------------------------------------------------------
  async renderAchievementsTab(allSessions, streak) {
    const summary = await this.idb.getSummaryStats("all");
    const list = this.achievementsManager
      ? this.achievementsManager.getAll(summary, streak)
      : [];

    const unlockedCount = list.filter(a => a.unlocked).length;

    const filtered = this.achCategoryFilter === "all"
      ? list
      : list.filter(a => a.category === this.achCategoryFilter);

    this.bodyEl.innerHTML = `
      <div class="ach-gallery-header">
        <div class="ach-gallery-count">
          <strong>${unlockedCount} of ${list.length}</strong> Achievements Unlocked (${Math.round((unlockedCount / (list.length || 1)) * 100)}%)
        </div>

        <!-- Category Filters -->
        <div class="ach-filter-pills">
          <button class="toggle-btn ${this.achCategoryFilter === 'all' ? 'active' : ''}" data-ach-cat="all">All</button>
          <button class="toggle-btn ${this.achCategoryFilter === 'consistency' ? 'active' : ''}" data-ach-cat="consistency">Consistency</button>
          <button class="toggle-btn ${this.achCategoryFilter === 'duration' ? 'active' : ''}" data-ach-cat="duration">Duration</button>
          <button class="toggle-btn ${this.achCategoryFilter === 'performance' ? 'active' : ''}" data-ach-cat="performance">Performance</button>
          <button class="toggle-btn ${this.achCategoryFilter === 'hindi' ? 'active' : ''}" data-ach-cat="hindi">Hindi</button>
          <button class="toggle-btn ${this.achCategoryFilter === 'exploration' ? 'active' : ''}" data-ach-cat="exploration">Exploration</button>
        </div>
      </div>

      <div class="achievements-grid" style="margin-top: 16px;">
        ${filtered.map(ach => `
          <div class="achievement-card ${ach.unlocked ? 'unlocked' : 'locked'}">
            <div class="ach-icon">${escapeHtml(ach.icon)}</div>
            <div class="ach-details">
              <div class="ach-title">${escapeHtml(ach.title)}</div>
              <div class="ach-desc">${escapeHtml(ach.description)}</div>
              <div class="ach-status">
                ${ach.unlocked
                  ? `✓ Unlocked: ${escapeHtml(new Date(ach.unlockedAt).toLocaleDateString())}`
                  : `🔒 In Progress: ${escapeHtml(ach.progress.current)} / ${escapeHtml(ach.progress.target)} (${escapeHtml(ach.progress.percentage)}%)`}
              </div>
              ${!ach.unlocked && ach.progress.percentage > 0 ? `
                <div class="ach-progress-bar">
                  <div class="ach-progress-fill" style="width: ${ach.progress.percentage}%;"></div>
                </div>
              ` : ""}
            </div>
          </div>
        `).join("")}
      </div>
    `;

    const filterBtns = this.bodyEl.querySelectorAll("[data-ach-cat]");
    filterBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        this.achCategoryFilter = btn.dataset.achCat;
        this.renderAchievementsTab(allSessions, streak);
      });
    });
  }

  // -------------------------------------------------------------
  // ACTION BINDINGS
  // -------------------------------------------------------------
  bindOverviewActions(problemKeys) {
    const langBtns = this.bodyEl.querySelectorAll("[data-lang-filter]");
    langBtns.forEach(btn => {
      btn.addEventListener("click", async () => {
        this.selectedLanguage = btn.dataset.langFilter;
        await this.refreshContent();
      });
    });

    const btnWeak = this.bodyEl.querySelector("#btn-practice-weak");
    if (btnWeak) {
      btnWeak.addEventListener("click", () => {
        this.close();
        const topWeak = problemKeys.slice(0, 5).map(pk => pk.key);
        this.onPracticeWeakKeys(topWeak);
      });
    }

    const btnExport = this.bodyEl.querySelector("#btn-export-data");
    if (btnExport) {
      btnExport.addEventListener("click", async () => {
        const data = await this.idb.exportData();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `fairtyper-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
      });
    }

    const btnImport = this.bodyEl.querySelector("#btn-import-data");
    const inputImport = this.bodyEl.querySelector("#input-import-data");
    if (btnImport && inputImport) {
      btnImport.addEventListener("click", () => inputImport.click());
    }
    if (inputImport) {
      inputImport.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (typeof file.size === "number" && file.size > MAX_BACKUP_FILE_BYTES) {
          this._statusNotice = {
            text: "Backup file exceeds maximum 10 MB size limit.",
            isError: true
          };
          const banner = this.bodyEl.querySelector("#stats-status-banner");
          if (banner) {
            banner.style.display = "block";
            banner.style.borderColor = "var(--error-color)";
            banner.style.color = "var(--error-color)";
            banner.textContent = this._statusNotice.text;
          }
          inputImport.value = "";
          return;
        }
        const reader = new FileReader();
        reader.onload = async (evt) => {
          try {
            const parsed = JSON.parse(evt.target.result);
            const res = await this.idb.importData(parsed);
            this._statusNotice = {
              text: `Backup imported successfully (${res.importedCount} new sessions imported).`,
              isError: false
            };
            await this.refreshContent();
          } catch (err) {
            this._statusNotice = {
              text: "Failed to import backup: " + err.message,
              isError: true
            };
            const banner = this.bodyEl.querySelector("#stats-status-banner");
            if (banner) {
              banner.style.display = "block";
              banner.style.borderColor = "var(--error-color)";
              banner.style.color = "var(--error-color)";
              banner.textContent = this._statusNotice.text;
            }
          }
        };
        reader.readAsText(file);
      });
    }

    const btnClear = this.bodyEl.querySelector("#btn-clear-data");
    if (btnClear) {
      btnClear.addEventListener("click", async () => {
        if (confirm("Are you sure you want to delete all saved test history and Personal Bests? This cannot be undone.")) {
          await this.idb.clearAll();
          await this.refreshContent();
        }
      });
    }
  }

  bindCalendarActions(summaries, streak, dailyGoalMins) {
    const prevBtn = this.bodyEl.querySelector("#cal-prev-btn");
    const nextBtn = this.bodyEl.querySelector("#cal-next-btn");
    const todayBtn = this.bodyEl.querySelector("#cal-today-btn");

    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (this.calMonth === 1) {
          this.calMonth = 12;
          this.calYear--;
        } else {
          this.calMonth--;
        }
        this.renderCalendarTab(summaries, streak, dailyGoalMins);
        this.bodyEl.querySelector("#cal-prev-btn")?.focus();
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (this.calMonth === 12) {
          this.calMonth = 1;
          this.calYear++;
        } else {
          this.calMonth++;
        }
        this.renderCalendarTab(summaries, streak, dailyGoalMins);
        this.bodyEl.querySelector("#cal-next-btn")?.focus();
      });
    }

    if (todayBtn) {
      todayBtn.addEventListener("click", () => {
        const now = new Date();
        this.calYear = now.getFullYear();
        this.calMonth = now.getMonth() + 1;
        this.selectedDateStr = getLocalDateString(now);
        this.renderCalendarTab(summaries, streak, dailyGoalMins);
        this.bodyEl.querySelector("#cal-today-btn")?.focus();
      });
    }

    const dayCells = this.bodyEl.querySelectorAll(".cal-cell[data-date]");
    dayCells.forEach(cell => {
      cell.addEventListener("click", () => {
        this.selectedDateStr = cell.dataset.date;
        this.renderCalendarTab(summaries, streak, dailyGoalMins);
        this.bodyEl.querySelector(`.cal-cell[data-date="${this.selectedDateStr}"]`)?.focus();
      });
    });
  }

  renderPBGrid(pbs, isHindiView = false) {
    const defaultModes = [
      { key: "time:15", title: "Time 15s" },
      { key: "time:30", title: "Time 30s" },
      { key: "time:60", title: "Time 60s" },
      { key: "time:120", title: "Time 120s" },
      { key: "words:10", title: "Words 10" },
      { key: "words:25", title: "Words 25" },
      { key: "words:50", title: "Words 50" },
      { key: "words:100", title: "Words 100" }
    ];

    const pbMap = {};
    (pbs || []).forEach(p => { pbMap[p.key] = p; });

    const unit = isHindiView ? "APM" : "WPM";

    return defaultModes.map(m => {
      const scopedKey = isHindiView ? `${m.key}:hi` : `${m.key}:en`;
      const record = pbMap[scopedKey] || (!isHindiView ? pbMap[m.key] : null);
      const speedVal = record ? (record.speed !== undefined ? record.speed : (isHindiView ? (record.apm || record.wpm) : record.wpm)) : null;

      return `
        <div class="pb-card ${record ? 'pb-card-active' : ''}">
          <div class="pb-card-title">${m.title}</div>
          <div class="pb-card-wpm">${record && speedVal !== null ? `${speedVal} <span class="pb-unit">${unit}</span>` : "-"}</div>
          <div class="pb-card-acc">${record ? `${record.accuracy}% acc` : "Unplayed"}</div>
        </div>
      `;
    }).join("");
  }
}
