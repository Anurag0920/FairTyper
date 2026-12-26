/**
 * FairTyper - Main Application Entrypoint
 * Pure Frontend Architecture. Zero Backend.
 */

import { SettingsManager } from "./storage/local-storage.js";
import { IndexedDBManager } from "./storage/indexed-db.js";
import { SoundSynthesizer } from "./audio/sound-synthesizer.js";
import { MusicalSoundEngine, MUSICAL_THEMES } from "./audio/musical-sound-engine.js";
import { WordGenerator } from "./words/word-generator.js";
import { CaretManager } from "./engine/caret-manager.js";
import { TypingEngine } from "./engine/typing-engine.js";
import { InputPipeline } from "./engine/input-pipeline.js";
import { ResultsChart } from "./components/results-chart.js";
import { KeyboardVisualizer } from "./components/keyboard-visualizer.js";
import { AchievementsManager } from "./components/achievements.js";
import { CommandPalette } from "./components/command-palette.js";
import { StatsModal } from "./components/stats-modal.js";
import { SettingsModal } from "./components/settings-modal.js";
import { CustomTextStudioModal } from "./components/custom-studio-modal.js";
import { DailyProgressTracker, getLocalDateString, isValidPracticeSession } from "./engine/daily-progress.js";
import { PWAManager } from "./pwa/pwa-manager.js";
import { escapeHtml } from "./security/sanitize.js";

class FairTyperApp {
  constructor() {
    // 1. Storage & Engines
    this.settingsManager = new SettingsManager();
    this.idb = new IndexedDBManager();
    this.soundSynth = new SoundSynthesizer();
    this.musicalEngine = new MusicalSoundEngine({
      getAudioContext: () => this.soundSynth.getAudioContext()
    });
    this.progressTracker = new DailyProgressTracker({
      dailyGoalMinutes: this.settingsManager.get("dailyGoalMinutes") || 15,
      streakThresholdMinutes: this.settingsManager.get("streakThresholdMinutes") || 5,
      onGoalComplete: () => {
        this.showAchievementToast({
          icon: "🎯",
          category: "Daily Goal",
          title: "Daily Goal Achieved!",
          description: `You reached your ${this.settingsManager.get("dailyGoalMinutes") || 15}-minute practice goal for today!`
        });
      }
    });

    this.toastQueue = [];
    this.isToastShowing = false;

    // 2. Active Mode Configuration
    this.currentMode = "time"; // 'time' | 'words' | 'quote' | 'zen' | 'custom' | 'code' | 'weak_keys'
    this.currentModeParam = 30;
    this.currentLanguage = this.settingsManager.get("language") || "en"; // 'en' | 'hi' | 'mixed'
    this.hindiCategory = this.settingsManager.get("hindiCategory") || "all";
    this.hindiDifficulty = this.settingsManager.get("hindiDifficulty") || "intermediate";
    this.punctuation = false;
    this.numbers = false;
    this.customText = "";
    this.customTitle = "";
    this.lastWordList = [];
    this.activeWeakKeys = [];

    // 3. Cached DOM References
    this.dom = {
      appContainer: document.getElementById("app-container"),
      typingStage: document.getElementById("typing-stage"),
      resultsStage: document.getElementById("results-stage"),
      wordsContainer: document.getElementById("words-container"),
      typingCaret: document.getElementById("typing-caret"),
      hiddenInput: document.getElementById("hidden-input"),
      liveHud: document.getElementById("live-hud"),
      liveWpm: document.getElementById("live-wpm"),
      liveApm: document.getElementById("live-apm"),
      liveAcc: document.getElementById("live-acc"),
      liveTimer: document.getElementById("live-timer"),
      liveCpm: document.getElementById("live-cpm"),
      liveKpm: document.getElementById("live-kpm"),
      langEnBtn: document.getElementById("btn-lang-en"),
      langHiBtn: document.getElementById("btn-lang-hi"),
      hindiCatGroup: document.getElementById("params-hindi-cat"),
      hindiDiffGroup: document.getElementById("params-hindi-diff"),
      resHeroLabel: document.getElementById("res-hero-label"),
      resHindiHeroContainer: document.getElementById("res-hindi-hero-container"),
      resApm: document.getElementById("res-apm"),
      cardResGpm: document.getElementById("card-res-gpm"),
      resGpm: document.getElementById("res-gpm"),
      cardResAksharas: document.getElementById("card-res-aksharas"),
      resAksharasDetail: document.getElementById("res-aksharas-detail"),
      cardResHindiAcc: document.getElementById("card-res-hindi-acc"),
      resHindiAccDetail: document.getElementById("res-hindi-acc-detail"),
      quoteAuthorBadge: document.getElementById("quote-author-badge"),
      virtualKeyboardContainer: document.getElementById("virtual-keyboard-container"),
      resultsChartCanvas: document.getElementById("results-chart-canvas"),
      chartTooltip: document.getElementById("chart-tooltip"),
      soundToggleBtn: document.getElementById("btn-sound-toggle"),
      musicToggleBtn: document.getElementById("btn-music-toggle"),
      keyboardToggleBtn: document.getElementById("btn-keyboard-toggle"),
      statsBtn: document.getElementById("btn-stats"),
      achievementsBtn: document.getElementById("btn-achievements"),
      settingsBtn: document.getElementById("btn-settings"),
      restartBtn: document.getElementById("btn-restart"),
      pauseBtn: document.getElementById("btn-pause-test"),
      pauseIcon: document.getElementById("btn-pause-icon"),
      pauseLabel: document.getElementById("btn-pause-label"),
      finishBtn: document.getElementById("btn-finish-test"),
      pauseOverlay: document.getElementById("pause-overlay"),
      resumeOverlayBtn: document.getElementById("btn-resume-overlay"),
      finishOverlayBtn: document.getElementById("btn-finish-overlay"),
      toggleRhythmDetailsBtn: document.getElementById("btn-toggle-rhythm-details"),
      rhythmDetailsGrid: document.getElementById("rhythm-details-grid"),
      customTextModal: document.getElementById("custom-text-modal"),
      toastContainer: document.getElementById("toast-container"),
      headerGoalWidget: document.getElementById("header-goal-widget"),
      headerStreakCount: document.getElementById("header-streak-count"),
      headerGoalFill: document.getElementById("header-goal-fill"),
      headerGoalLabel: document.getElementById("header-goal-label"),
      resDailyProgress: document.getElementById("res-daily-progress"),
      resGoalTime: document.getElementById("res-goal-time"),
      resGoalPct: document.getElementById("res-goal-pct"),
      resStreakCount: document.getElementById("res-streak-count"),
      resGoalFill: document.getElementById("res-goal-fill"),
      networkBadge: document.getElementById("network-status-badge"),
      networkLabel: document.getElementById("network-status-label"),
      pwaInstallBtn: document.getElementById("btn-pwa-install"),
      pwaUpdateBanner: document.getElementById("pwa-update-banner"),
      pwaUpdateNowBtn: document.getElementById("btn-pwa-update-now"),
      pwaUpdateDismissBtn: document.getElementById("btn-pwa-update-dismiss"),
      iosInstallModal: document.getElementById("ios-install-modal"),
      closeIosModalBtn: document.getElementById("btn-close-ios-modal"),
      dismissIosModalBtn: document.getElementById("btn-dismiss-ios-modal")
    };

    // 4. Initialize Core Components
    this.caretManager = new CaretManager(this.dom.typingCaret, this.dom.wordsContainer);
    this.resultsChart = new ResultsChart(this.dom.resultsChartCanvas);
    this.resultsChart.setTooltipElement(this.dom.chartTooltip);
    this.keyboardVisualizer = new KeyboardVisualizer(this.dom.virtualKeyboardContainer);

    this.achievements = new AchievementsManager({
      idb: this.idb,
      onUnlock: (ach) => this.showAchievementToast(ach)
    });

    this.typingEngine = new TypingEngine({
      wordsContainer: this.dom.wordsContainer,
      caretManager: this.caretManager,
      soundSynth: this.soundSynth,
      musicalEngine: this.musicalEngine,
      settings: this.settingsManager.settings,
      onStateChange: (state) => this.handleStateChange(state),
      onTick: (metrics) => this.handleTick(metrics),
      onFinish: (result) => this.handleTestFinish(result),
      onKeyTyped: (key) => this.keyboardVisualizer.highlightKey(key)
    });

    // 5. Initialize PWA Lifecycle Manager (Phase 7)
    this.pwaManager = new PWAManager({
      typingEngine: this.typingEngine,
      onUpdateAvailable: ({ apply }) => this.showPwaUpdateBanner(apply),
      onInstallPromptAvailable: () => this.showPwaInstallButton(),
      onAppInstalled: () => this.handlePwaAppInstalled(),
      onConnectivityChange: (isOnline) => this.updateConnectivityStatus(isOnline),
      onShowIosInstallGuide: () => this.showIosInstallModal()
    });

    this.inputPipeline = new InputPipeline({
      hiddenInput: this.dom.hiddenInput,
      onCommitText: (text) => {
        if (this.isModalOpen() || this.typingEngine.state === "finished") return;
        this.typingEngine.handleCharacterInput(text);
      },
      onBackspace: (wordDelete) => {
        if (this.isModalOpen() || this.typingEngine.state === "finished") return;
        this.typingEngine.handleBackspace(wordDelete);
      },
      onSpace: () => {
        if (this.isModalOpen() || this.typingEngine.state === "finished") return;
        this.typingEngine.handleSpacebar();
      },
      isModalOpen: () => this.isModalOpen(),
      isSessionActive: () => this.typingEngine.state !== "finished",
      getExpectedGrapheme: () => this.typingEngine.getExpectedGrapheme()
    });

    // 6. Initialize Modals
    this.statsModal = new StatsModal({
      container: document.getElementById("stats-modal-container"),
      idb: this.idb,
      settingsManager: this.settingsManager,
      progressTracker: this.progressTracker,
      achievementsManager: this.achievements,
      onPracticeWeakKeys: (keys) => this.startWeakKeysDrill(keys)
    });

    this.settingsModal = new SettingsModal({
      container: document.getElementById("settings-modal-container"),
      settingsManager: this.settingsManager,
      soundSynth: this.soundSynth,
      musicalEngine: this.musicalEngine,
      pwaManager: this.pwaManager,
      onSettingsChange: (s) => this.applySettings(s)
    });

    this.commandPalette = new CommandPalette({
      container: document.getElementById("cmd-palette-container"),
      onExecute: (action) => this.handleCommandAction(action)
    });

    this.customStudioModal = new CustomTextStudioModal({
      container: this.dom.customTextModal,
      idb: this.idb,
      onStartPractice: ({ text, title, timedSeconds }) => {
        this.customText = text;
        this.customTitle = title || "";
        this.currentMode = "custom";
        this.currentModeParam = Number(timedSeconds) || 0;
        document.querySelectorAll(".mode-btn[data-mode]").forEach((b) => {
          b.classList.toggle("active", b.dataset.mode === "custom");
        });
        this.updateParamButtonsForMode("custom");
        document.querySelectorAll("#params-custom .param-btn").forEach((b) => {
          b.classList.toggle("active", String(b.dataset.param) === String(this.currentModeParam));
        });
        this.startNewTest();
      }
    });

    // 6. Bootstrap App
    this.bootstrap();
  }

  bootstrap() {
    this.applySettings(this.settingsManager.settings);
    this.bindGlobalEvents();
    this.bindViewportAndResizeEvents();
    this.bindHeaderControls();
    this.bindResultsActions();

    // Initialize Language UI state
    document.querySelectorAll("[data-lang]").forEach((b) => {
      b.classList.toggle("active", b.dataset.lang === this.currentLanguage);
    });
    const isHindi = this.currentLanguage === "hi";
    if (this.dom.hindiCatGroup) this.dom.hindiCatGroup.style.display = isHindi ? "flex" : "none";
    if (this.dom.hindiDiffGroup) this.dom.hindiDiffGroup.style.display = isHindi ? "flex" : "none";
    if (isHindi) {
      document.documentElement.style.setProperty("--font-family-typing", "'Noto Sans Devanagari', 'JetBrains Mono', sans-serif");
    }
    document.querySelectorAll("[data-hicat]").forEach((b) => {
      b.classList.toggle("active", b.dataset.hicat === this.hindiCategory);
    });
    document.querySelectorAll("[data-hidiff]").forEach((b) => {
      b.classList.toggle("active", b.dataset.hidiff === this.hindiDifficulty);
    });

    this.initDailyProgress();
    this.initPwa();
    this.startNewTest();
  }

  /**
   * Initialize Daily Goals & Streaks on application startup
   */
  async initDailyProgress() {
    try {
      const allSessions = await this.idb.getAllSessions();
      const streak = this.settingsManager.getStreak();
      const dailyGoalMins = this.settingsManager.get("dailyGoalMinutes") || 15;
      const threshMins = this.settingsManager.get("streakThresholdMinutes") || 5;

      this.progressTracker.setDailyGoalMinutes(dailyGoalMins);
      this.progressTracker.setStreakThresholdMinutes(threshMins);

      const { summaries, streak: calcStreak } = this.progressTracker.rebuildFromSessions(allSessions);
      if (calcStreak) {
        this.settingsManager.saveStreak(calcStreak);
      }

      const todayStr = getLocalDateString(new Date());
      const todaySummary = summaries.get(todayStr);

      this.updateHeaderProgressWidget(todaySummary, calcStreak || streak);
    } catch (e) {
      console.warn("Daily progress initialization error:", e);
    }
  }

  /**
   * Update the persistent header goal & streak widget
   */
  updateHeaderProgressWidget(todaySummary, streak) {
    if (!this.dom.headerGoalWidget) return;
    const goalMins = this.settingsManager.get("dailyGoalMinutes") || 15;
    const curStreak = streak ? (streak.current || 0) : 0;
    if (this.dom.headerStreakCount) {
      this.dom.headerStreakCount.textContent = String(curStreak);
    }

    const activeSecs = todaySummary ? (todaySummary.activeSeconds || 0) : 0;
    const activeMins = Math.floor(activeSecs / 60);
    const goalSecs = goalMins * 60;
    const pct = Math.min(100, Math.round((activeSecs / goalSecs) * 100));

    if (this.dom.headerGoalFill) {
      this.dom.headerGoalFill.style.width = `${pct}%`;
      if (todaySummary && todaySummary.goalCompleted) {
        this.dom.headerGoalFill.classList.add("goal-completed");
      } else {
        this.dom.headerGoalFill.classList.remove("goal-completed");
      }
    }
    if (this.dom.headerGoalLabel) {
      this.dom.headerGoalLabel.textContent = `${activeMins}/${goalMins}m`;
    }
  }

  /**
   * Apply settings (Typography, Sound, Caret, etc.)
   */
  applySettings(s) {
    // Typography
    document.documentElement.style.setProperty("--font-family-typing", s.fontFamily || "JetBrains Mono");
    document.documentElement.style.setProperty("--font-size-typing", `${s.fontSize || 24}px`);

    // Caret
    this.caretManager.setStyle(s.caretStyle || "smooth");
    this.caretManager.setSmooth(s.smoothCaret !== false);

    // Mechanical Keyboard Sound (Single Fixed Switch)
    this.soundSynth.setVolume(s.soundVolume !== undefined ? s.soundVolume : 0.5);
    this.soundSynth.playErrorSound = s.playErrorSound !== false;

    // Musical Typing Background Music Engine (Phase 8.2)
    const activeMusicalTheme = MUSICAL_THEMES[s.musicalInstrument]
      ? s.musicalInstrument
      : "celestial_carol";
    if (this.musicalEngine) {
      this.musicalEngine.setEnabled(!!s.musicalTyping);
      this.musicalEngine.setInstrument(activeMusicalTheme);
      this.musicalEngine.setVolume(s.musicalVolume !== undefined ? s.musicalVolume : 0.5);
    }
    if (this.dom.musicToggleBtn) {
      const isMusicActive = !!s.musicalTyping;
      const themeLabel = MUSICAL_THEMES[activeMusicalTheme] || "Celestial Carol";
      this.dom.musicToggleBtn.classList.toggle("active", isMusicActive);
      this.dom.musicToggleBtn.setAttribute("aria-pressed", String(isMusicActive));
      this.dom.musicToggleBtn.style.opacity = isMusicActive ? "1" : "0.55";
      this.dom.musicToggleBtn.title = isMusicActive
        ? `Musical Mode: ON (${themeLabel})`
        : "Musical Mode: OFF (Click to Enable)";
    }

    // HUD Visibility
    if (this.dom.liveWpm) this.dom.liveWpm.style.display = s.showLiveWpm ? "inline-block" : "none";
    if (this.dom.liveAcc) this.dom.liveAcc.style.display = s.showLiveAccuracy ? "inline-block" : "none";
    if (this.dom.liveTimer) this.dom.liveTimer.style.display = s.showTimer ? "inline-block" : "none";
    if (this.dom.liveCpm) this.dom.liveCpm.style.display = s.showLiveCpm ? "inline-block" : "none";
    if (this.dom.liveKpm) this.dom.liveKpm.style.display = s.showLiveKpm ? "inline-block" : "none";

    // Virtual Keyboard
    this.keyboardVisualizer.toggle(s.showVirtualKeyboard);
    if (this.dom.keyboardToggleBtn) {
      this.dom.keyboardToggleBtn.classList.toggle("active", !!s.showVirtualKeyboard);
      this.dom.keyboardToggleBtn.setAttribute("aria-pressed", String(!!s.showVirtualKeyboard));
    }

    // Engine settings update
    this.typingEngine.settings = s;
  }

  /**
   * Helper: check if any modal is currently visible
   */
  isModalOpen() {
    const statsEl = document.getElementById("stats-modal-container");
    const settingsEl = document.getElementById("settings-modal-container");
    const achEl = document.getElementById("achievements-modal-container");
    const cmdEl = document.getElementById("cmd-palette-container");
    const customEl = this.dom.customTextModal;
    const iosEl = this.dom.iosInstallModal;

    const statsOpen = statsEl && statsEl.style.display !== "none" && statsEl.innerHTML.trim() !== "";
    const settingsOpen = settingsEl && settingsEl.style.display !== "none" && settingsEl.innerHTML.trim() !== "";
    const achOpen = achEl && achEl.style.display !== "none" && achEl.innerHTML.trim() !== "";
    const cmdOpen = cmdEl && cmdEl.style.display !== "none" && cmdEl.innerHTML.trim() !== "";
    const customOpen = customEl && customEl.style.display !== "none";
    const iosOpen = iosEl && iosEl.style.display !== "none";

    return !!(statsOpen || settingsOpen || achOpen || cmdOpen || customOpen || iosOpen);
  }

  /**
   * Safe focus on hidden input without auto-scrolling page or stealing modal focus
   */
  focusHiddenInputSafely() {
    if (this.inputPipeline) {
      this.inputPipeline.focusSafely();
    }
  }

  /**
   * Maintain a non-empty buffer in hidden input so mobile virtual keyboards (e.g. Gboard)
   * reliably fire deleteContentBackward on backspace without input disabling.
   */
  _resetHiddenInputValue() {
    if (this.inputPipeline) {
      this.inputPipeline.resetHiddenInputValue();
    }
  }

  /**
   * Bind global input & keyboard listeners
   * Supports Desktop, Physical Bluetooth/OTG, Android Gboard, iOS Virtual Keyboards, and Inscript
   */
  bindGlobalEvents() {
    // 1. Physical Keyboard & Global Shortcuts Listener
    window.addEventListener("keydown", (e) => {
      // Allow Escape to close any open modal even if focus is inside modal form inputs
      if (e.key === "Escape" && this.isModalOpen()) {
        e.preventDefault();
        if (this.commandPalette?.isOpen) {
          this.commandPalette.close();
          return;
        }
        if (this.customStudioModal?.isOpen) {
          this.customStudioModal.close();
          return;
        }
        if (this.settingsModal?.isOpen) {
          this.settingsModal.close();
          return;
        }
        if (this.statsModal?.isOpen) {
          this.statsModal.close();
          return;
        }
        if (this.dom.iosInstallModal && this.dom.iosInstallModal.style.display !== "none") {
          this.dom.iosInstallModal.style.display = "none";
          return;
        }
      }

      // Don't intercept if user is typing in a modal or non-hidden input/textarea
      const active = document.activeElement;
      if (
        (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.isContentEditable) &&
        e.target !== this.dom.hiddenInput
      ) {
        return;
      }
      if (
        active &&
        active !== this.dom.hiddenInput &&
        (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)
      ) {
        return;
      }

      // If any modal dialog is currently open, don't capture typing
      if (this.isModalOpen()) {
        return;
      }

      const isPausablePractice = this.currentMode === "zen" || this.currentMode === "custom";

      // Quick Restart key check
      const restartKey = this.settingsManager.get("quickRestartKey") || "tab";
      if (
        (restartKey === "tab" && e.key === "Tab") ||
        (restartKey === "esc" && e.key === "Escape") ||
        (restartKey === "enter" && e.key === "Enter" && this.typingEngine.state === "finished")
      ) {
        // In Zen or Custom practice, Escape toggles pause/resume instead of discarding the session
        if (e.key === "Escape" && isPausablePractice && (this.typingEngine.state === "running" || this.typingEngine.state === "paused")) {
          e.preventDefault();
          this.typingEngine.togglePause();
          return;
        }
        e.preventDefault();
        this.startNewTest();
        return;
      }

      // If Escape is pressed during active Zen or Custom practice, toggle pause/resume
      if (e.key === "Escape" && isPausablePractice && (this.typingEngine.state === "running" || this.typingEngine.state === "paused")) {
        e.preventDefault();
        this.typingEngine.togglePause();
        return;
      }

      // Hotkey: Command Palette (Ctrl+K / Cmd+K)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        this.commandPalette.open();
        return;
      }
    });

    // 2. Touch & Click Focus on Typing Stage
    this.dom.typingStage.addEventListener("click", () => {
      this.focusHiddenInputSafely();
    });
    this.dom.typingStage.addEventListener("touchend", (e) => {
      if (e.target.tagName === "BUTTON" || e.target.closest("button")) return;
      this.focusHiddenInputSafely();
    });

    // 3. Attach Dedicated Input Pipeline (IME Composition, Gboard, Inscript, OTG)
    this.inputPipeline.attach();
  }

  /**
   * Bind viewport resize, orientation change and Visual Viewport API listeners (Tasks 4, 5, 6)
   */
  bindViewportAndResizeEvents() {
    let resizeTimer = null;
    const onViewportChange = () => {
      if (resizeTimer) cancelAnimationFrame(resizeTimer);
      resizeTimer = requestAnimationFrame(() => {
        // 1. Recalculate typing engine caret coordinates & scroll position without resetting test state
        if (this.typingEngine) {
          this.typingEngine.handleResize();
        }
        // 2. Re-render results chart if on results screen
        if (
          this.dom.resultsStage?.style.display !== "none" &&
          this.resultsChart &&
          this._lastTestResult
        ) {
          this.resultsChart.render(this._lastTestResult.wpmTimeline);
        }
        // 3. Visual Viewport soft-keyboard visibility check
        this.checkVisualViewportKeyboard();
      });
    };

    window.addEventListener("resize", onViewportChange);
    window.addEventListener("orientationchange", () => {
      // Orientation transition triggers layout changes with slight delay on mobile OS
      onViewportChange();
      setTimeout(onViewportChange, 100);
      setTimeout(onViewportChange, 300);
    });

    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", () => {
        onViewportChange();
      });
      window.visualViewport.addEventListener("scroll", () => {
        onViewportChange();
      });
    }
  }

  /**
   * Use Visual Viewport API to detect soft-keyboard state and keep typing stage visible (Task 6)
   */
  checkVisualViewportKeyboard() {
    if (!window.visualViewport) return;
    const vh = window.visualViewport.height;
    const winH = window.innerHeight;
    // Soft keyboard typically occupies >25% of viewport height
    const isSoftKeyboardOpen = vh < winH * 0.75;

    if (isSoftKeyboardOpen) {
      document.body.classList.add("soft-keyboard-open");
      if (this.dom.typingStage?.style.display !== "none") {
        this.dom.typingStage.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    } else {
      document.body.classList.remove("soft-keyboard-open");
    }
  }

  /**
   * Bind Header Mode, Param & Quick Toggle Controls
   */
  bindHeaderControls() {
    // Language switcher buttons (en, hi)
    document.querySelectorAll("[data-lang]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lang = btn.dataset.lang;
        this.setLanguage(lang);
      });
    });

    // Hindi Category buttons
    document.querySelectorAll("[data-hicat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cat = btn.dataset.hicat;
        this.setHindiCategory(cat);
      });
    });

    // Hindi Difficulty buttons
    document.querySelectorAll("[data-hidiff]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const diff = btn.dataset.hidiff;
        this.setHindiDifficulty(diff);
      });
    });

    // Mode buttons (time, words, quote, zen, custom, code)
    document.querySelectorAll(".mode-btn[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.mode;
        this.setMode(mode);
      });
    });

    // Mode Param buttons (15, 30, 60, 120 / 10, 25, 50, 100 / short, med, long)
    document.querySelectorAll(".param-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const param = btn.dataset.param;
        this.setModeParam(isNaN(Number(param)) ? param : Number(param));
      });
    });

    // Punctuation toggle
    const punctBtn = document.getElementById("toggle-punctuation");
    if (punctBtn) {
      punctBtn.addEventListener("click", () => {
        this.punctuation = !this.punctuation;
        punctBtn.classList.toggle("active", this.punctuation);
        punctBtn.setAttribute("aria-pressed", String(this.punctuation));
        this.startNewTest();
      });
    }

    // Numbers toggle
    const numBtn = document.getElementById("toggle-numbers");
    if (numBtn) {
      numBtn.addEventListener("click", () => {
        this.numbers = !this.numbers;
        numBtn.classList.toggle("active", this.numbers);
        numBtn.setAttribute("aria-pressed", String(this.numbers));
        this.startNewTest();
      });
    }

    // Sound quick mute button
    if (this.dom.soundToggleBtn) {
      this.dom.soundToggleBtn.addEventListener("click", () => {
        this.soundSynth.toggleMute();
        this.dom.soundToggleBtn.classList.toggle("muted", this.soundSynth.isMuted);
        this.dom.soundToggleBtn.textContent = this.soundSynth.isMuted ? "🔇" : "🔊";
        this.dom.soundToggleBtn.setAttribute("aria-pressed", String(!this.soundSynth.isMuted));
      });
    }

    // Brand logo home / reset action
    const brandLogo = document.getElementById("brand-logo");
    if (brandLogo) {
      brandLogo.addEventListener("click", () => this.startNewTest());
      brandLogo.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this.startNewTest();
        }
      });
    }

    // Footer Command Palette trigger (bound cleanly for strict CSP without inline onclick)
    const footerCmdBtn = document.getElementById("btn-footer-cmd");
    if (footerCmdBtn) {
      footerCmdBtn.addEventListener("click", () => this.commandPalette.open());
    }

    // Musical typing quick toggle button (Phase 4)
    if (this.dom.musicToggleBtn) {
      this.dom.musicToggleBtn.addEventListener("click", () => {
        const next = !this.settingsManager.get("musicalTyping");
        if (next && this.musicalEngine) {
          this.musicalEngine.initContext();
        }
        this.settingsManager.set("musicalTyping", next);
        this.applySettings(this.settingsManager.settings);
      });
    }

    // Keyboard visualizer toggle button
    if (this.dom.keyboardToggleBtn) {
      this.dom.keyboardToggleBtn.addEventListener("click", () => {
        const current = this.settingsManager.get("showVirtualKeyboard");
        this.settingsManager.set("showVirtualKeyboard", !current);
        this.applySettings(this.settingsManager.settings);
      });
    }

    // Daily goal & streak widget
    if (this.dom.headerGoalWidget) {
      this.dom.headerGoalWidget.addEventListener("click", () => this.statsModal.open("calendar"));
      this.dom.headerGoalWidget.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this.statsModal.open("calendar");
        }
      });
    }

    // Stats button
    if (this.dom.statsBtn) {
      this.dom.statsBtn.addEventListener("click", () => this.statsModal.open("overview"));
    }

    // Achievements button
    if (this.dom.achievementsBtn) {
      this.dom.achievementsBtn.addEventListener("click", () => this.statsModal.open("achievements"));
    }

    // Settings button
    if (this.dom.settingsBtn) {
      this.dom.settingsBtn.addEventListener("click", () => this.settingsModal.open());
    }

    // Quick Restart button under word box
    if (this.dom.restartBtn) {
      this.dom.restartBtn.addEventListener("click", () => this.startNewTest());
    }

    // Untimed Zen Practice Controls (Pause, Resume, Finish)
    if (this.dom.pauseBtn) {
      this.dom.pauseBtn.addEventListener("click", () => this.typingEngine.togglePause());
    }
    if (this.dom.finishBtn) {
      this.dom.finishBtn.addEventListener("click", () => this.typingEngine.finishTest());
    }
    if (this.dom.resumeOverlayBtn) {
      this.dom.resumeOverlayBtn.addEventListener("click", () => this.typingEngine.resume());
    }
    if (this.dom.finishOverlayBtn) {
      this.dom.finishOverlayBtn.addEventListener("click", () => this.typingEngine.finishTest());
    }

    // Custom text modal bindings
    this.bindCustomTextModal();
  }

  /**
   * Set active language ('en' | 'hi' | 'mixed')
   */
  setLanguage(lang) {
    this.currentLanguage = lang;
    this.settingsManager.set("language", lang);
    document.querySelectorAll("[data-lang]").forEach((b) => {
      b.classList.toggle("active", b.dataset.lang === lang);
    });

    // Toggle Hindi sub-parameters visibility
    const isHindi = lang === "hi";
    if (this.dom.hindiCatGroup) this.dom.hindiCatGroup.style.display = isHindi ? "flex" : "none";
    if (this.dom.hindiDiffGroup) this.dom.hindiDiffGroup.style.display = isHindi ? "flex" : "none";

    // Adjust typing font family for optimal Devanagari rendering
    if (isHindi) {
      document.documentElement.style.setProperty("--font-family-typing", "'Noto Sans Devanagari', 'JetBrains Mono', sans-serif");
    } else {
      const userFont = this.settingsManager.get("fontFamily") || "JetBrains Mono";
      document.documentElement.style.setProperty("--font-family-typing", userFont);
    }

    this.startNewTest();
  }

  /**
   * Set active Hindi category
   */
  setHindiCategory(cat) {
    this.hindiCategory = cat;
    this.settingsManager.set("hindiCategory", cat);
    document.querySelectorAll("[data-hicat]").forEach((b) => {
      b.classList.toggle("active", b.dataset.hicat === cat);
    });
    this.startNewTest();
  }

  /**
   * Set active Hindi difficulty
   */
  setHindiDifficulty(diff) {
    this.hindiDifficulty = diff;
    this.settingsManager.set("hindiDifficulty", diff);
    document.querySelectorAll("[data-hidiff]").forEach((b) => {
      b.classList.toggle("active", b.dataset.hidiff === diff);
    });
    this.startNewTest();
  }

  /**
   * Set active mode
   */
  setMode(mode) {
    if (mode === "custom") {
      // Preserve active mode until the user launches a passage in Custom Studio
      this.openCustomTextModal();
      return;
    }

    this.currentMode = mode;
    document.querySelectorAll(".mode-btn[data-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === mode);
    });

    // Update visible param buttons based on mode
    this.updateParamButtonsForMode(mode);

    this.startNewTest();
  }

  /**
   * Set active mode parameter (time, word count, quote length, or custom timing)
   */
  setModeParam(param) {
    this.currentModeParam = this.currentMode === "custom" ? (Number(param) || 0) : param;
    document.querySelectorAll(".param-btn").forEach((b) => {
      b.classList.toggle("active", String(b.dataset.param) === String(param));
    });
    this.startNewTest();
  }

  updateParamButtonsForMode(mode) {
    const timeParams = document.getElementById("params-time");
    const wordsParams = document.getElementById("params-words");
    const quoteParams = document.getElementById("params-quote");
    const customParams = document.getElementById("params-custom");

    if (timeParams) timeParams.style.display = mode === "time" ? "flex" : "none";
    if (wordsParams) wordsParams.style.display = mode === "words" ? "flex" : "none";
    if (quoteParams) quoteParams.style.display = mode === "quote" ? "flex" : "none";
    if (customParams) customParams.style.display = mode === "custom" ? "flex" : "none";

    // Set sensible default param when switching
    if (mode === "time" && (typeof this.currentModeParam !== "number" || this.currentModeParam <= 0)) {
      this.currentModeParam = 30;
    } else if (mode === "words" && (typeof this.currentModeParam !== "number" || this.currentModeParam <= 0)) {
      this.currentModeParam = 25;
    } else if (mode === "quote") {
      this.currentModeParam = "medium";
    } else if (mode === "custom" && typeof this.currentModeParam !== "number") {
      this.currentModeParam = 0;
    }
  }

  /**
   * Generate words and load a fresh typing test
   * @param {boolean} repeatLast - if true, reuse exact same words
   */
  startNewTest(repeatLast = false) {
    // Switch to typing stage
    this.dom.typingStage.style.display = "block";
    this.dom.resultsStage.style.display = "none";
    if (this.inputPipeline) {
      this.inputPipeline.reset();
    } else {
      this._resetHiddenInputValue();
    }
    this.focusHiddenInputSafely();

    let words = [];
    let quoteAuthor = null;
    let paragraphBreakAfter = new Set();

    if (repeatLast && this.lastWordList.length > 0) {
      words = [...this.lastWordList];
      if (this.lastParagraphBreaks) {
        paragraphBreakAfter = new Set(this.lastParagraphBreaks);
      }
    } else {
      const generated = WordGenerator.generate({
        mode: this.currentMode,
        modeParam: this.currentModeParam,
        language: this.currentLanguage,
        hindiCategory: this.hindiCategory,
        hindiDifficulty: this.hindiDifficulty,
        punctuation: this.punctuation,
        numbers: this.numbers,
        weakKeys: this.activeWeakKeys,
        customText: this.customText,
        wordPool: this.settingsManager.get("wordPool") || "english200"
      });
      words = generated.words;
      quoteAuthor = generated.quoteAuthor || null;
      paragraphBreakAfter = generated.paragraphBreakAfter || new Set();
      this.lastWordList = [...words];
      this.lastParagraphBreaks = new Set(paragraphBreakAfter);
    }

    // Quote Author or Custom Title attribution display
    if (this.currentMode === "quote" && quoteAuthor) {
      this.dom.quoteAuthorBadge.textContent = `— ${quoteAuthor}`;
      this.dom.quoteAuthorBadge.style.display = "block";
    } else if (this.currentMode === "custom" && this.customTitle) {
      this.dom.quoteAuthorBadge.textContent = `📚 ${this.customTitle}`;
      this.dom.quoteAuthorBadge.style.display = "block";
    } else {
      this.dom.quoteAuthorBadge.style.display = "none";
    }

    // Load words into engine (auto-detects language cleanly for custom passages)
    this.typingEngine.loadTest(words, {
      mode: this.currentMode,
      modeParam: this.currentModeParam,
      quoteAuthor,
      paragraphBreakAfter,
      language: this.currentMode === "custom" ? undefined : this.currentLanguage
    });

    // Configure Practice Controls visibility (Zen and Custom long-form passages)
    const showSessionControls = this.currentMode === "zen" || this.currentMode === "custom";
    if (this.dom.pauseBtn) {
      this.dom.pauseBtn.style.display = showSessionControls ? "inline-flex" : "none";
      if (this.dom.pauseIcon) this.dom.pauseIcon.textContent = "⏸️";
      if (this.dom.pauseLabel) this.dom.pauseLabel.textContent = "Pause";
    }
    if (this.dom.finishBtn) {
      this.dom.finishBtn.style.display = showSessionControls ? "inline-flex" : "none";
    }
    if (this.dom.pauseOverlay) {
      this.dom.pauseOverlay.style.display = "none";
    }

    // Reset HUD using detected language on custom passages or selected language otherwise
    const activeLang = this.currentMode === "custom"
      ? (this.typingEngine.language || this.currentLanguage)
      : this.currentLanguage;
    const isHi = activeLang === "hi";
    const isMixed = activeLang === "mixed";
    if (this.dom.liveWpm) {
      this.dom.liveWpm.style.display = isHi ? "none" : (this.settingsManager.get("showLiveWpm") ? "inline-block" : "none");
      this.dom.liveWpm.textContent = "0 WPM";
    }
    if (this.dom.liveApm) {
      this.dom.liveApm.style.display = (isHi || isMixed) ? "inline-block" : "none";
      this.dom.liveApm.textContent = "0 APM";
    }
    if (this.dom.liveAcc) this.dom.liveAcc.textContent = "100%";
    if (this.dom.liveCpm) this.dom.liveCpm.textContent = "0 CPM";
    if (this.dom.liveKpm) this.dom.liveKpm.textContent = "0 KPM";
    if (this.dom.liveTimer) {
      const timedCustom = this.currentMode === "custom" && Number(this.currentModeParam) > 0;
      const initialTime = (this.currentMode === "time" || timedCustom) ? Number(this.currentModeParam) || 30 : 0;
      this.dom.liveTimer.textContent = `${initialTime}s`;
    }
  }

  /**
   * Handle engine state change
   */
  handleStateChange(state) {
    if (state === "running") {
      this.dom.appContainer.classList.add("typing-in-progress");
      if (this.dom.pauseOverlay) this.dom.pauseOverlay.style.display = "none";
      if (this.dom.pauseIcon) this.dom.pauseIcon.textContent = "⏸️";
      if (this.dom.pauseLabel) this.dom.pauseLabel.textContent = "Pause";
      if (this.dom.pwaUpdateBanner) this.dom.pwaUpdateBanner.style.display = "none";
      this.focusHiddenInputSafely();
    } else if (state === "paused") {
      if (this.inputPipeline) this.inputPipeline.flushPendingGrapheme();
      this.dom.appContainer.classList.remove("typing-in-progress");
      if (this.dom.pauseOverlay) this.dom.pauseOverlay.style.display = "flex";
      if (this.dom.pauseIcon) this.dom.pauseIcon.textContent = "▶";
      if (this.dom.pauseLabel) this.dom.pauseLabel.textContent = "Resume";
      if (this.dom.pwaUpdateBanner) this.dom.pwaUpdateBanner.style.display = "none";
      this.processToastQueue();
      if (this.pwaManager) this.pwaManager.onSessionStateChange();
    } else {
      if (this.inputPipeline) this.inputPipeline.reset();
      this.dom.appContainer.classList.remove("typing-in-progress");
      if (this.dom.pauseOverlay) this.dom.pauseOverlay.style.display = "none";
      if (this.dom.pauseBtn && this.currentMode !== "zen" && this.currentMode !== "custom") this.dom.pauseBtn.style.display = "none";
      if (this.dom.finishBtn && this.currentMode !== "zen" && this.currentMode !== "custom") this.dom.finishBtn.style.display = "none";
      this.processToastQueue();
      if (this.pwaManager) this.pwaManager.onSessionStateChange();
    }
  }

  /**
   * Initialize PWA service worker, installation prompts and connectivity (Phase 7)
   */
  initPwa() {
    if (!this.pwaManager) return;
    this.pwaManager.registerServiceWorker("./sw.js");
    this.updateConnectivityStatus(this.pwaManager.isOnline);
    this.bindPwaControls();

    // If standalone mode detected, ensure install button remains hidden
    if (this.pwaManager.isStandalone && this.dom.pwaInstallBtn) {
      this.dom.pwaInstallBtn.style.display = "none";
    }
  }

  bindPwaControls() {
    // 1. Header Install Button
    if (this.dom.pwaInstallBtn) {
      this.dom.pwaInstallBtn.addEventListener("click", async () => {
        await this.pwaManager.promptInstall();
      });
    }

    // 2. Update Banner Actions
    if (this.dom.pwaUpdateNowBtn) {
      this.dom.pwaUpdateNowBtn.addEventListener("click", () => {
        if (this._applyUpdateFn) {
          this._applyUpdateFn();
        } else if (this.pwaManager) {
          this.pwaManager.applyUpdate();
        }
      });
    }

    if (this.dom.pwaUpdateDismissBtn) {
      this.dom.pwaUpdateDismissBtn.addEventListener("click", () => {
        if (this.dom.pwaUpdateBanner) {
          this.dom.pwaUpdateBanner.style.display = "none";
        }
      });
    }

    // 3. iOS Install Modal Actions
    const hideIosModal = () => {
      if (this.dom.iosInstallModal) this.dom.iosInstallModal.style.display = "none";
    };
    if (this.dom.closeIosModalBtn) this.dom.closeIosModalBtn.addEventListener("click", hideIosModal);
    if (this.dom.dismissIosModalBtn) this.dom.dismissIosModalBtn.addEventListener("click", hideIosModal);
    if (this.dom.iosInstallModal) {
      const backdrop = this.dom.iosInstallModal.querySelector(".modal-backdrop");
      if (backdrop) {
        backdrop.addEventListener("click", (e) => {
          if (e.target === backdrop) hideIosModal();
        });
      }
    }
  }

  showPwaInstallButton() {
    if (this.pwaManager && this.pwaManager.isStandalone) return;
    if (this.dom.pwaInstallBtn) {
      this.dom.pwaInstallBtn.style.display = "inline-flex";
    }
  }

  handlePwaAppInstalled() {
    if (this.dom.pwaInstallBtn) {
      this.dom.pwaInstallBtn.style.display = "none";
    }
    this.showAchievementToast({
      icon: "📲",
      category: "Installation",
      title: "FairTyper Installed!",
      description: "App is ready on your device with full offline capabilities."
    });
  }

  showPwaUpdateBanner(applyFn) {
    this._applyUpdateFn = applyFn;
    if (this.dom.pwaUpdateBanner) {
      this.dom.pwaUpdateBanner.style.display = "flex";
    }
  }

  showIosInstallModal() {
    if (this.dom.iosInstallModal) {
      this.dom.iosInstallModal.style.display = "block";
    }
  }

  updateConnectivityStatus(isOnline) {
    if (!this.dom.networkBadge) return;

    if (!isOnline) {
      this.dom.networkBadge.classList.remove("online-restored");
      if (this.dom.networkLabel) this.dom.networkLabel.textContent = "Offline Mode";
      this.dom.networkBadge.style.display = "inline-flex";
    } else {
      // If was previously offline, show green restored state briefly then hide
      if (this.dom.networkBadge.style.display !== "none") {
        this.dom.networkBadge.classList.add("online-restored");
        if (this.dom.networkLabel) this.dom.networkLabel.textContent = "Back Online";
        setTimeout(() => {
          this.dom.networkBadge.style.display = "none";
          this.dom.networkBadge.classList.remove("online-restored");
        }, 3200);
      }
    }
  }

  /**
   * Handle real-time timer tick with DOM render throttling
   */
  handleTick(metrics) {
    const timeStr = `${metrics.displayTime}s`;
    if (this._lastTimeStr !== timeStr && this.dom.liveTimer) {
      this.dom.liveTimer.textContent = timeStr;
      this._lastTimeStr = timeStr;
    }

    if (metrics.isHindi || metrics.isMixed) {
      const apmStr = `${metrics.liveApm || 0} APM`;
      if (this._lastApmStr !== apmStr && this.dom.liveApm) {
        this.dom.liveApm.textContent = apmStr;
        this._lastApmStr = apmStr;
      }
      if (this.dom.liveApm) this.dom.liveApm.style.display = "inline-block";
    } else {
      if (this.dom.liveApm) this.dom.liveApm.style.display = "none";
    }

    if (metrics.isHindi && !metrics.isMixed) {
      if (this.dom.liveWpm) this.dom.liveWpm.style.display = "none";
    } else {
      const wpmStr = `${metrics.liveWpm} WPM`;
      if (this._lastWpmStr !== wpmStr && this.dom.liveWpm) {
        this.dom.liveWpm.textContent = wpmStr;
        this._lastWpmStr = wpmStr;
      }
      if (this.dom.liveWpm && this.settingsManager.get("showLiveWpm")) {
        this.dom.liveWpm.style.display = "inline-block";
      }
    }

    const accStr = `${metrics.liveAcc}%`;
    if (this._lastAccStr !== accStr && this.dom.liveAcc) {
      this.dom.liveAcc.textContent = accStr;
      this._lastAccStr = accStr;
    }
    const cpmStr = `${metrics.liveCpm || 0} CPM`;
    if (this._lastCpmStr !== cpmStr && this.dom.liveCpm) {
      this.dom.liveCpm.textContent = cpmStr;
      this._lastCpmStr = cpmStr;
    }
    const kpmStr = `${metrics.liveKpm || 0} KPM`;
    if (this._lastKpmStr !== kpmStr && this.dom.liveKpm) {
      this.dom.liveKpm.textContent = kpmStr;
      this._lastKpmStr = kpmStr;
    }
  }

  /**
   * Handle test completion
   */
  async handleTestFinish(result) {
    // Cache last test result for responsive chart re-rendering on rotation
    this._lastTestResult = result;

    // 1. Save session to IndexedDB & check Personal Best
    const { isNewPB, pbDiff, pbMetric } = await this.idb.saveSession(result);

    // 2. Rebuild daily progress & streak from all sessions
    const allSessions = await this.idb.getAllSessions();
    const { summaries, streak } = this.progressTracker.rebuildFromSessions(allSessions);
    this.settingsManager.saveStreak(streak);

    const todayStr = getLocalDateString(new Date());
    const todaySummary = summaries.get(todayStr);
    if (todaySummary) {
      await this.idb.saveDailySummary(todaySummary);
      this.updateHeaderProgressWidget(todaySummary, streak);
    }

    // 3. Fetch summary stats to check achievements
    const lifetime = await this.idb.getSummaryStats();
    this.achievements.checkAchievements(result, lifetime, streak, todaySummary);

    // 4. Render Results Screen
    this.renderResultsScreen(result, isNewPB, pbDiff, pbMetric, todaySummary, streak);

    // 5. Trigger queued achievement notifications
    this.processToastQueue();
  }

  /**
   * Render the comprehensive post-test results screen
   */
  renderResultsScreen(result, isNewPB, pbDiff, pbMetric, todaySummary, streak) {
    this.dom.typingStage.style.display = "none";
    this.dom.resultsStage.style.display = "block";

    // Daily Goal Progress in Results Screen (Phase 6)
    if (this.dom.resDailyProgress) {
      const goalMins = this.settingsManager.get("dailyGoalMinutes") || 15;
      const curStreak = streak ? (streak.current || 0) : 0;
      const activeSecs = todaySummary ? (todaySummary.activeSeconds || 0) : 0;
      const activeMins = Math.floor(activeSecs / 60);
      const activeSecsRem = Math.round(activeSecs % 60);
      const goalSecs = goalMins * 60;
      const pct = Math.min(100, Math.round((activeSecs / goalSecs) * 100));

      if (this.dom.resGoalTime) this.dom.resGoalTime.textContent = `${activeMins}m ${activeSecsRem}s / ${goalMins}m`;
      if (this.dom.resGoalPct) this.dom.resGoalPct.textContent = `${pct}%`;
      if (this.dom.resStreakCount) this.dom.resStreakCount.textContent = String(curStreak);
      if (this.dom.resGoalFill) {
        this.dom.resGoalFill.style.width = `${pct}%`;
        if (todaySummary && todaySummary.goalCompleted) {
          this.dom.resGoalFill.classList.add("goal-completed");
        } else {
          this.dom.resGoalFill.classList.remove("goal-completed");
        }
      }
    }

    const isHindi = result.language === "hi";
    const isMixed = result.language === "mixed";
    const hindiMetrics = result.hindiMetrics;

    // Configure Hero display based on language
    if (isHindi) {
      if (this.dom.resHeroLabel) this.dom.resHeroLabel.textContent = "Akshara Speed";
      document.getElementById("res-wpm").textContent = String(result.apm || (hindiMetrics && hindiMetrics.apm) || 0);
      document.getElementById("res-acc").textContent = `${result.accuracy}%`;
      if (this.dom.resHindiHeroContainer) this.dom.resHindiHeroContainer.style.display = "none";
    } else if (isMixed) {
      if (this.dom.resHeroLabel) this.dom.resHeroLabel.textContent = "Net WPM (English)";
      document.getElementById("res-wpm").textContent = String(result.englishMetrics?.wpm || result.wpm || 0);
      document.getElementById("res-acc").textContent = `${result.accuracy}%`;
      if (this.dom.resHindiHeroContainer) {
        this.dom.resHindiHeroContainer.style.display = "flex";
        if (this.dom.resApm) this.dom.resApm.textContent = String(result.apm || (hindiMetrics && hindiMetrics.apm) || 0);
      }
    } else {
      if (this.dom.resHeroLabel) this.dom.resHeroLabel.textContent = "Net Speed";
      document.getElementById("res-wpm").textContent = String(result.wpm);
      document.getElementById("res-acc").textContent = `${result.accuracy}%`;
      if (this.dom.resHindiHeroContainer) this.dom.resHindiHeroContainer.style.display = "none";
    }

    document.getElementById("res-raw").textContent = String(result.rawWpm);
    document.getElementById("res-consistency").textContent = `${result.consistency}%`;
    document.getElementById("res-time").textContent = `${result.duration}s`;
    document.getElementById("res-chars").textContent =
      `${result.characters.correct}/${result.characters.incorrect}/${result.characters.extra}/${result.characters.missed}`;

    // Hindi-specific metric cards
    if (isHindi || isMixed) {
      if (this.dom.cardResGpm) {
        this.dom.cardResGpm.style.display = "flex";
        if (this.dom.resGpm) this.dom.resGpm.textContent = String(result.gpm || (hindiMetrics && hindiMetrics.gpm) || 0);
      }
      if (this.dom.cardResAksharas) {
        this.dom.cardResAksharas.style.display = "flex";
        if (this.dom.resAksharasDetail) {
          const hm = hindiMetrics || {};
          this.dom.resAksharasDetail.textContent = `${hm.aksharasCorrect || 0} / ${hm.aksharasIncorrect || 0}`;
        }
      }
      if (this.dom.cardResHindiAcc) {
        this.dom.cardResHindiAcc.style.display = "flex";
        if (this.dom.resHindiAccDetail) {
          const hm = hindiMetrics || {};
          this.dom.resHindiAccDetail.textContent = `${hm.accuracy || 100}% (${hm.errorRate || 0}% err)`;
        }
      }
    } else {
      if (this.dom.cardResGpm) this.dom.cardResGpm.style.display = "none";
      if (this.dom.cardResAksharas) this.dom.cardResAksharas.style.display = "none";
      if (this.dom.cardResHindiAcc) this.dom.cardResHindiAcc.style.display = "none";
    }

    // Extended Analytics: CPM, KPM, and Rhythm Cadence (Phase 3)
    const resCpm = document.getElementById("res-cpm");
    if (resCpm) resCpm.textContent = String(result.cpm || 0);

    const resKpm = document.getElementById("res-kpm");
    if (resKpm) resKpm.textContent = String(result.kpm || 0);

    const rhythm = result.rhythm || {};
    const resRhythmScore = document.getElementById("res-rhythm-score");
    if (resRhythmScore) resRhythmScore.textContent = `${rhythm.rhythmScore !== undefined ? rhythm.rhythmScore : 100}%`;

    const resRhythmMean = document.getElementById("res-rhythm-mean");
    if (resRhythmMean) resRhythmMean.textContent = `${rhythm.mean || 0} ms`;

    const resRhythmMedian = document.getElementById("res-rhythm-median");
    if (resRhythmMedian) resRhythmMedian.textContent = `${rhythm.median || 0} ms`;

    const resRhythmRange = document.getElementById("res-rhythm-range");
    if (resRhythmRange) resRhythmRange.textContent = `${rhythm.min || 0} / ${rhythm.max || 0} ms`;

    const resRhythmStddev = document.getElementById("res-rhythm-stddev");
    if (resRhythmStddev) resRhythmStddev.textContent = `±${rhythm.stdDev || 0} ms`;

    const resRhythmBurstiness = document.getElementById("res-rhythm-burstiness");
    if (resRhythmBurstiness) resRhythmBurstiness.textContent = `${rhythm.burstiness !== undefined ? rhythm.burstiness : "0.00"}`;

    // Reset rhythm details collapse state
    if (this.dom.rhythmDetailsGrid) {
      this.dom.rhythmDetailsGrid.classList.add("is-collapsed");
    }
    if (this.dom.toggleRhythmDetailsBtn) {
      this.dom.toggleRhythmDetailsBtn.textContent = "Details ▾";
      this.dom.toggleRhythmDetailsBtn.setAttribute("aria-expanded", "false");
    }

    // New Personal Best Celebration Banner
    const metricLabel = pbMetric || (isHindi ? "APM" : "WPM");
    const pbBanner = document.getElementById("res-pb-banner");
    if (isNewPB) {
      pbBanner.innerHTML = `
        <div class="pb-celebration">
          <span class="pb-star">⭐</span>
          <span><strong>NEW PERSONAL BEST!</strong> +${escapeHtml(pbDiff)} ${escapeHtml(metricLabel)} improvement!</span>
        </div>
      `;
      pbBanner.style.display = "block";
      this.triggerConfetti();
    } else {
      pbBanner.style.display = "none";
    }

    // Problem Keys Breakdown
    const problemKeysContainer = document.getElementById("res-problem-keys");
    const errorsList = Object.entries(result.keyErrors || {}).sort((a, b) => b[1] - a[1]);
    if (errorsList.length > 0) {
      problemKeysContainer.innerHTML = `
        <div class="problem-keys-box">
          <span class="pk-label">Keys to focus on:</span>
          ${errorsList.slice(0, 6).map(([k, count]) => `
            <span class="pk-tag">${k === " " ? "Space" : escapeHtml(k)} (${escapeHtml(count)})</span>
          `).join("")}
          <button class="btn btn-secondary btn-sm" id="btn-practice-these-keys">⚡ Drill These Keys</button>
        </div>
      `;
      const drillBtn = problemKeysContainer.querySelector("#btn-practice-these-keys");
      if (drillBtn) {
        drillBtn.addEventListener("click", () => {
          this.startWeakKeysDrill(errorsList.map(e => e[0]));
        });
      }
    } else {
      problemKeysContainer.innerHTML = `<div class="pk-clean">✨ 100% clean typing! No missed keys recorded!</div>`;
    }

    // Render Canvas Interactive Chart
    setTimeout(() => {
      this.resultsChart.render(result.wpmTimeline);
    }, 50);
  }

  /**
   * Bind buttons on the Results screen
   */
  bindResultsActions() {
    // Next Test
    document.getElementById("btn-res-next")?.addEventListener("click", () => {
      this.startNewTest();
    });

    // Repeat Test
    document.getElementById("btn-res-repeat")?.addEventListener("click", () => {
      this.startNewTest(true);
    });

    // Toggle detailed rhythm metrics breakdown (Phase 3)
    if (this.dom.toggleRhythmDetailsBtn && this.dom.rhythmDetailsGrid) {
      this.dom.toggleRhythmDetailsBtn.addEventListener("click", () => {
        const isCollapsed = this.dom.rhythmDetailsGrid.classList.toggle("is-collapsed");
        this.dom.toggleRhythmDetailsBtn.textContent = isCollapsed ? "Details ▾" : "Details ▴";
        this.dom.toggleRhythmDetailsBtn.setAttribute("aria-expanded", String(!isCollapsed));
      });
    }

    // Share Result to clipboard
    document.getElementById("btn-res-share")?.addEventListener("click", () => {
      const wpm = document.getElementById("res-wpm")?.textContent;
      const acc = document.getElementById("res-acc")?.textContent;
      const time = document.getElementById("res-time")?.textContent;
      const text = `⚡ FairTyper: I just achieved ${wpm} WPM with ${acc} accuracy on a ${time} test! #FairTyper`;

      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => {
          alert("Result summary copied to clipboard! Ready to share.");
        });
      } else {
        alert(text);
      }
    });
  }

  /**
   * Trigger weak problem keys practice drill
   */
  startWeakKeysDrill(keys) {
    this.activeWeakKeys = keys;
    this.currentMode = "weak_keys";

    // If keys contain Devanagari characters, switch to Hindi mode
    const hasHindi = keys.some((k) => /[\u0900-\u097F]/.test(k));
    if (hasHindi && this.currentLanguage !== "hi") {
      this.currentLanguage = "hi";
      this.settingsManager.set("language", "hi");
      document.querySelectorAll("[data-lang]").forEach((b) => {
        b.classList.toggle("active", b.dataset.lang === "hi");
      });
      if (this.dom.hindiCatGroup) this.dom.hindiCatGroup.style.display = "flex";
      if (this.dom.hindiDiffGroup) this.dom.hindiDiffGroup.style.display = "flex";
      document.documentElement.style.setProperty("--font-family-typing", "'Noto Sans Devanagari', 'JetBrains Mono', sans-serif");
    }

    document.querySelectorAll(".mode-btn[data-mode]").forEach((b) => b.classList.remove("active"));
    this.startNewTest();
  }

  /**
   * Custom Text Studio & Library Modal logic (reused via CustomTextStudioModal)
   */
  bindCustomTextModal() {
    // Handled inside this.customStudioModal
  }

  openCustomTextModal(initialTab = null) {
    if (this.customStudioModal) {
      this.customStudioModal.open(initialTab);
    }
  }

  /**
   * Achievements Modal
   */
  openAchievementsModal() {
    this.statsModal.open("achievements");
  }

  /**
   * Display non-blocking, dismissible toast notification when an achievement is unlocked.
   * Uses sequential queue and does not interrupt active typing.
   */
  showAchievementToast(ach) {
    if (!ach) return;
    this.toastQueue.push(ach);
    this.processToastQueue();
  }

  processToastQueue() {
    if (this.isToastShowing || this.toastQueue.length === 0 || !this.dom.toastContainer) return;
    // If typing test is running, hold notification until session finishes or pauses
    if (this.typingEngine && this.typingEngine.state === "running") {
      return;
    }

    try {
      this.isToastShowing = true;
      const ach = this.toastQueue.shift();
      if (!ach) {
        this.isToastShowing = false;
        return;
      }

      const toast = document.createElement("div");
      toast.className = "achievement-toast";
      toast.innerHTML = `
        <div class="toast-icon">${escapeHtml(ach.icon || "🏆")}</div>
        <div class="toast-body">
          <div class="toast-title">${ach.category ? `Achievement Unlocked (${escapeHtml(ach.category)})` : "Achievement Unlocked!"}</div>
          <div class="toast-desc"><strong>${escapeHtml(ach.title)}</strong> — ${escapeHtml(ach.description)}</div>
        </div>
        <button class="toast-close-btn" aria-label="Dismiss toast">✕</button>
      `;

      const closeBtn = toast.querySelector(".toast-close-btn");
      let dismissed = false;
      const dismiss = () => {
        if (dismissed) return;
        dismissed = true;
        toast.classList.remove("toast-show");
        setTimeout(() => {
          toast.remove();
          this.isToastShowing = false;
          setTimeout(() => this.processToastQueue(), 250);
        }, 350);
      };

      if (closeBtn) closeBtn.addEventListener("click", dismiss);

      this.dom.toastContainer.appendChild(toast);
      requestAnimationFrame(() => toast.classList.add("toast-show"));
      setTimeout(dismiss, 3800);
    } catch (err) {
      console.error("Error displaying toast notification:", err);
      this.isToastShowing = false;
      setTimeout(() => this.processToastQueue(), 500);
    }
  }

  /**
   * Handle actions dispatched from Command Palette
   */
  handleCommandAction(action) {
    if (!action) return;
    switch (action.type) {
      case "mode":
        this.setMode(action.mode);
        if (action.param !== undefined) this.setModeParam(action.param);
        break;
      case "toggle_sound":
        this.soundSynth.toggleMute();
        if (this.dom.soundToggleBtn) {
          this.dom.soundToggleBtn.classList.toggle("muted", this.soundSynth.isMuted);
          this.dom.soundToggleBtn.textContent = this.soundSynth.isMuted ? "🔇" : "🔊";
          this.dom.soundToggleBtn.setAttribute("aria-pressed", String(!this.soundSynth.isMuted));
        }
        break;
      case "toggle_music":
        const nextMusic = !this.settingsManager.get("musicalTyping");
        if (nextMusic && this.musicalEngine) {
          this.musicalEngine.initContext();
        }
        this.settingsManager.set("musicalTyping", nextMusic);
        this.applySettings(this.settingsManager.settings);
        break;
      case "musical_instrument":
        this.settingsManager.set("musicalInstrument", action.value);
        this.applySettings(this.settingsManager.settings);
        break;
      case "caret":
        this.settingsManager.set("caretStyle", action.value);
        this.applySettings(this.settingsManager.settings);
        break;
      case "practice_weak":
        this.idb.getProblemKeys(20).then(keys => {
          this.startWeakKeysDrill(keys.slice(0, 5).map(k => k.key));
        });
        break;
      case "nav":
        if (action.view === "stats") this.statsModal.open("overview");
        else if (action.view === "calendar") this.statsModal.open("calendar");
        else if (action.view === "trends") this.statsModal.open("trends");
        else if (action.view === "settings") this.settingsModal.open();
        else if (action.view === "achievements") this.statsModal.open("achievements");
        break;
      case "goal":
        this.settingsManager.set("dailyGoalMinutes", action.value);
        if (this.progressTracker) this.progressTracker.setDailyGoalMinutes(action.value);
        this.initDailyProgress();
        break;
      case "toggle_keyboard":
        const curr = this.settingsManager.get("showVirtualKeyboard");
        this.settingsManager.set("showVirtualKeyboard", !curr);
        this.applySettings(this.settingsManager.settings);
        break;
    }
  }

  /**
   * Pure Canvas Confetti Burst for new Personal Best
   */
  triggerConfetti() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.style.position = "fixed";
    canvas.style.top = "0";
    canvas.style.left = "0";
    canvas.style.width = "100vw";
    canvas.style.height = "100vh";
    canvas.style.pointerEvents = "none";
    canvas.style.zIndex = "9999";
    document.body.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.scale(dpr, dpr);

    const colors = ["#D6C99A", "#F1EBDD", "#A6A078", "#65745A", "#344B3A"];
    const particles = [];
    for (let i = 0; i < 90; i++) {
      particles.push({
        x: window.innerWidth / 2,
        y: window.innerHeight * 0.45,
        vx: (Math.random() - 0.5) * 16,
        vy: (Math.random() - 0.7) * 18,
        size: Math.random() * 8 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * 360,
        rSpeed: (Math.random() - 0.5) * 12,
        opacity: 1
      });
    }

    const startTime = performance.now();
    function animate(t) {
      const elapsed = t - startTime;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.35; // gravity
        p.rotation += p.rSpeed;
        p.opacity = Math.max(0, 1 - elapsed / 2200);

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.opacity;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      });

      if (elapsed < 2400) {
        requestAnimationFrame(animate);
      } else {
        canvas.remove();
      }
    }
    requestAnimationFrame(animate);
  }
}

// Instantiate on DOM load
window.addEventListener("DOMContentLoaded", () => {
  window.fairTyper = new FairTyperApp();
});
