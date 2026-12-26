/**
 * FairTyper - LocalStorage Preferences & Settings Manager
 */

const SETTINGS_KEY = "fairtyper_settings_v1";
const STREAK_KEY = "fairtyper_streak_v1";

const VALID_FONT_FAMILIES = ["JetBrains Mono", "Fira Code", "Roboto Mono", "monospace"];
const VALID_CARET_STYLES = ["smooth", "block", "line", "underline", "outline"];
const VALID_CONFIDENCE_MODES = ["off", "on", "max"];
const VALID_RESTART_KEYS = ["tab", "esc", "enter"];
const VALID_WORD_POOLS = ["english200", "english1000"];
const VALID_PACE_CARETS = ["off", "pb", "target"];
const VALID_LANGUAGES = ["en", "hi", "mixed"];
const VALID_HINDI_DIFFS = ["beginner", "intermediate", "advanced"];
const VALID_HINDI_CATS = [
  "all", "sentences", "matra_drills", "conjunct_drills", "nasal_drills",
  "punctuation_numerals", "short_paragraphs", "long_paragraphs", "quotes", "educational"
];
export const VALID_MUSICAL_THEMES = [
  "celestial_carol",
  "dreamy_ambient",
  "gentle_piano_flow"
];

export const DEFAULT_SETTINGS = {
  fontFamily: "JetBrains Mono", // 'JetBrains Mono' | 'Fira Code' | 'Roboto Mono' | 'System Mono'
  fontSize: 24, // 16 to 32
  caretStyle: "smooth", // 'smooth' | 'block' | 'line' | 'underline' | 'outline'
  soundPack: "mechanical", // Single fixed realistic mechanical switch
  soundVolume: 0.5,
  playErrorSound: true,
  blindMode: false, // hide errors during typing
  confidenceMode: "off", // 'off' | 'on' (cannot backspace past current word) | 'max' (cannot backspace at all)
  quickRestartKey: "tab", // 'tab' | 'esc' | 'enter'
  showLiveWpm: true,
  showLiveAccuracy: true,
  showTimer: true,
  showLiveCpm: false,
  showLiveKpm: false,
  showVirtualKeyboard: false,
  // Continuous Instrumental Background Music (Phase 8.2)
  musicalTyping: false, // strictly OFF by default
  musicalInstrument: "celestial_carol", // 'celestial_carol' | 'dreamy_ambient' | 'gentle_piano_flow'
  musicalVolume: 0.5, // 0.0 to 1.0
  wordPool: "english200", // 'english200' | 'english1000'
  smoothCaret: true,
  paceCaret: "off", // 'off' | 'pb' | 'target'
  paceCaretSpeed: 80, // WPM for target pace
  // Bilingual & Hindi Practice Settings (Phase 5.2)
  language: "en", // 'en' | 'hi' | 'mixed'
  hindiDifficulty: "intermediate", // 'beginner' | 'intermediate' | 'advanced'
  hindiCategory: "all", // 'all' | 'sentences' | 'matra_drills' | 'conjunct_drills' | 'nasal_drills' | 'punctuation_numerals' | 'short_paragraphs' | 'long_paragraphs' | 'quotes' | 'educational'
  // Daily Practice Goals & Streak System (Phase 6)
  dailyGoalMinutes: 15, // 5 | 10 | 15 | 30 | custom
  streakThresholdMinutes: 5 // active minutes required to qualify a day
};

export class SettingsManager {
  constructor() {
    this.settings = this.loadSettings();
  }

  sanitizeSettings(raw) {
    const src = (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : {};
    const merged = { ...DEFAULT_SETTINGS };
    const clampNum = (v, min, max, fb) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb;
    };

    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (key in src) {
        merged[key] = src[key];
      }
    }

    merged.fontFamily = VALID_FONT_FAMILIES.includes(merged.fontFamily) ? merged.fontFamily : DEFAULT_SETTINGS.fontFamily;
    merged.fontSize = clampNum(merged.fontSize, 16, 36, DEFAULT_SETTINGS.fontSize);
    merged.caretStyle = VALID_CARET_STYLES.includes(merged.caretStyle) ? merged.caretStyle : DEFAULT_SETTINGS.caretStyle;
    merged.soundPack = "mechanical";
    merged.soundVolume = clampNum(merged.soundVolume, 0, 1, DEFAULT_SETTINGS.soundVolume);
    merged.playErrorSound = Boolean(merged.playErrorSound);
    merged.blindMode = Boolean(merged.blindMode);
    merged.confidenceMode = VALID_CONFIDENCE_MODES.includes(merged.confidenceMode) ? merged.confidenceMode : DEFAULT_SETTINGS.confidenceMode;
    merged.quickRestartKey = VALID_RESTART_KEYS.includes(merged.quickRestartKey) ? merged.quickRestartKey : DEFAULT_SETTINGS.quickRestartKey;
    merged.showLiveWpm = Boolean(merged.showLiveWpm);
    merged.showLiveAccuracy = Boolean(merged.showLiveAccuracy);
    merged.showTimer = Boolean(merged.showTimer);
    merged.showLiveCpm = Boolean(merged.showLiveCpm);
    merged.showLiveKpm = Boolean(merged.showLiveKpm);
    merged.showVirtualKeyboard = Boolean(merged.showVirtualKeyboard);
    merged.musicalTyping = Boolean(merged.musicalTyping);
    merged.musicalInstrument = VALID_MUSICAL_THEMES.includes(merged.musicalInstrument) ? merged.musicalInstrument : DEFAULT_SETTINGS.musicalInstrument;
    merged.musicalVolume = clampNum(merged.musicalVolume, 0, 1, DEFAULT_SETTINGS.musicalVolume);
    merged.wordPool = VALID_WORD_POOLS.includes(merged.wordPool) ? merged.wordPool : DEFAULT_SETTINGS.wordPool;
    merged.smoothCaret = Boolean(merged.smoothCaret);
    merged.paceCaret = VALID_PACE_CARETS.includes(merged.paceCaret) ? merged.paceCaret : DEFAULT_SETTINGS.paceCaret;
    merged.paceCaretSpeed = clampNum(merged.paceCaretSpeed, 10, 300, DEFAULT_SETTINGS.paceCaretSpeed);
    merged.language = VALID_LANGUAGES.includes(merged.language) ? merged.language : DEFAULT_SETTINGS.language;
    merged.hindiDifficulty = VALID_HINDI_DIFFS.includes(merged.hindiDifficulty) ? merged.hindiDifficulty : DEFAULT_SETTINGS.hindiDifficulty;
    merged.hindiCategory = VALID_HINDI_CATS.includes(merged.hindiCategory) ? merged.hindiCategory : DEFAULT_SETTINGS.hindiCategory;
    merged.dailyGoalMinutes = clampNum(merged.dailyGoalMinutes, 1, 720, DEFAULT_SETTINGS.dailyGoalMinutes);
    merged.streakThresholdMinutes = clampNum(merged.streakThresholdMinutes, 1, 180, DEFAULT_SETTINGS.streakThresholdMinutes);
    return merged;
  }

  loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      return this.sanitizeSettings(parsed);
    } catch (e) {
      console.warn("Failed to read settings from localStorage:", e);
      return { ...DEFAULT_SETTINGS };
    }
  }

  get(key) {
    return Object.prototype.hasOwnProperty.call(this.settings, key) ? this.settings[key] : undefined;
  }

  set(key, value) {
    if (key === "theme" || !Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key)) return;
    this.settings = this.sanitizeSettings({ ...this.settings, [key]: value });
    this.save();
  }

  update(partial) {
    if (!partial || typeof partial !== "object") return;
    this.settings = this.sanitizeSettings({ ...this.settings, ...partial });
    this.save();
  }

  reset() {
    this.settings = { ...DEFAULT_SETTINGS };
    this.save();
  }

  save() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch (e) {
      console.error("Failed to save settings to localStorage:", e);
    }
  }

  // --- Daily Streak Tracking ---

  getStreak() {
    try {
      const raw = localStorage.getItem(STREAK_KEY);
      if (!raw) return { current: 0, longest: 0, best: 0, lastDate: null, totalActiveDays: 0 };
      const parsed = JSON.parse(raw);
      const longest = parsed.longest ?? parsed.best ?? 0;
      return {
        current: parsed.current || 0,
        longest,
        best: longest, // preserve legacy alias
        lastDate: parsed.lastDate || null,
        totalActiveDays: parsed.totalActiveDays || (parsed.current > 0 ? 1 : 0)
      };
    } catch (e) {
      return { current: 0, longest: 0, best: 0, lastDate: null, totalActiveDays: 0 };
    }
  }

  saveStreak(streak) {
    try {
      const toSave = {
        current: streak.current || 0,
        longest: streak.longest ?? streak.best ?? 0,
        best: streak.longest ?? streak.best ?? 0,
        lastDate: streak.lastDate || null,
        totalActiveDays: streak.totalActiveDays || 0
      };
      localStorage.setItem(STREAK_KEY, JSON.stringify(toSave));
    } catch (e) {}
  }

  /**
   * Record qualifying daily practice activity
   * Uses client local calendar date (YYYY-MM-DD)
   * @param {string} [customDateStr] - Optional YYYY-MM-DD for deterministic testing
   * @returns {Object} Updated streak
   */
  recordDailyActivity(customDateStr) {
    const streak = this.getStreak();
    const d = customDateStr ? new Date(customDateStr) : new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const today = customDateStr || `${year}-${month}-${day}`;

    if (streak.lastDate === today) {
      return streak; // already recorded today
    }

    if (!streak.lastDate) {
      streak.current = 1;
      streak.longest = 1;
      streak.best = 1;
      streak.totalActiveDays = 1;
    } else {
      const [ly, lm, ld] = streak.lastDate.split("-").map(Number);
      const [ty, tm, td] = today.split("-").map(Number);
      const utcLast = Date.UTC(ly, lm - 1, ld);
      const utcToday = Date.UTC(ty, tm - 1, td);
      const diffDays = Math.round((utcToday - utcLast) / (1000 * 60 * 60 * 24));

      if (diffDays === 1) {
        streak.current += 1;
        streak.totalActiveDays = (streak.totalActiveDays || 0) + 1;
        if (streak.current > streak.longest) {
          streak.longest = streak.current;
          streak.best = streak.current;
        }
      } else if (diffDays > 1) {
        streak.current = 1; // streak reset after inactive gap
        streak.totalActiveDays = (streak.totalActiveDays || 0) + 1;
      }
      // If diffDays <= 0 (e.g. clock anomaly), leave streak intact
    }

    streak.lastDate = today;
    this.saveStreak(streak);
    return streak;
  }
}
