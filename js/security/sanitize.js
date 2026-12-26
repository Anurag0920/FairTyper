/**
 * FairTyper - Security & Input Validation Utilities
 * Prevents stored/reflected XSS in dynamic UI fragments, strips prototype-pollution keys,
 * and validates imported backup JSON payloads before persistence.
 */

export const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_TXT_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_IMPORTED_SESSIONS = 25000;
export const MAX_IMPORTED_CUSTOM_TEXTS = 5000;

const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "/": "&#x2F;"
};

/**
 * Escape unsafe HTML metacharacters before interpolating values into HTML strings.
 * @param {*} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"'/]/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

/**
 * Check whether value is a non-null plain object (excluding arrays).
 * @param {*} val
 * @returns {boolean}
 */
export function isPlainObject(val) {
  if (!val || typeof val !== "object" || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Recursively copy a JSON object while stripping prototype-pollution keys.
 * @param {*} input
 * @param {number} [maxDepth=5]
 * @returns {*}
 */
export function stripDangerousKeys(input, maxDepth = 5) {
  if (maxDepth < 0) return null;
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item, maxDepth - 1));
  }
  if (isPlainObject(input)) {
    const clean = {};
    for (const key of Object.keys(input)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      clean[key] = stripDangerousKeys(input[key], maxDepth - 1);
    }
    return clean;
  }
  return input;
}

function clampFinite(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function safeEnum(val, allowed, fallback) {
  return allowed.includes(val) ? val : fallback;
}

function safeShortString(val, maxLen, fallback = "") {
  if (typeof val !== "string") return fallback;
  return val.slice(0, maxLen);
}

/**
 * Sanitize and validate a complete JSON backup payload before IndexedDB import.
 * Rejects malformed root objects, missing sessions array, prototype pollution,
 * invalid key namespaces, and oversized arrays.
 *
 * @param {*} rawData
 * @returns {Object} Clean validated backup object
 */
export function validateBackupPayload(rawData) {
  if (!isPlainObject(rawData) || !Array.isArray(rawData.sessions)) {
    throw new Error("Invalid backup format: sessions array missing");
  }

  if (rawData.sessions.length > MAX_IMPORTED_SESSIONS) {
    throw new Error(`Backup exceeds maximum supported session limit (${MAX_IMPORTED_SESSIONS})`);
  }

  const data = stripDangerousKeys(rawData, 5);
  const cleanSessions = [];

  for (const rawS of data.sessions) {
    if (!isPlainObject(rawS)) continue;
    const timestamp = Number(rawS.timestamp);
    if (!Number.isFinite(timestamp) || timestamp <= 0) continue;

    const cleanKeyErrors = {};
    if (isPlainObject(rawS.keyErrors)) {
      let keyCount = 0;
      for (const k of Object.keys(rawS.keyErrors)) {
        if (keyCount >= 200) break;
        if (typeof k !== "string" || k.length === 0 || k.length > 16) continue;
        const cnt = clampFinite(rawS.keyErrors[k], 0, 100000, 0);
        if (cnt > 0) {
          cleanKeyErrors[k] = cnt;
          keyCount++;
        }
      }
    }

    const cleanSession = {
      timestamp,
      mode: safeShortString(rawS.mode, 32, "time") || "time",
      modeParam: typeof rawS.modeParam === "number"
        ? clampFinite(rawS.modeParam, 0, 86400, 30)
        : safeShortString(rawS.modeParam, 32, "30"),
      language: safeEnum(rawS.language, ["en", "hi", "mixed"], ""),
      wpm: clampFinite(rawS.wpm, 0, 1000, 0),
      rawWpm: clampFinite(rawS.rawWpm, 0, 1000, 0),
      accuracy: clampFinite(rawS.accuracy, 0, 100, 100),
      consistency: clampFinite(rawS.consistency, 0, 100, 100),
      duration: clampFinite(rawS.duration, 0, 86400, 0),
      pausedDuration: clampFinite(rawS.pausedDuration, 0, 86400, 0),
      correctChars: clampFinite(rawS.correctChars, 0, 1000000, 0),
      incorrectChars: clampFinite(rawS.incorrectChars, 0, 1000000, 0),
      extraChars: clampFinite(rawS.extraChars, 0, 1000000, 0),
      missedChars: clampFinite(rawS.missedChars, 0, 1000000, 0),
      cpm: clampFinite(rawS.cpm, 0, 5000, 0),
      kpm: clampFinite(rawS.kpm, 0, 5000, 0),
      keyErrors: cleanKeyErrors
    };

    if (typeof rawS.apm === "number") cleanSession.apm = clampFinite(rawS.apm, 0, 1000, 0);
    if (typeof rawS.gpm === "number") cleanSession.gpm = clampFinite(rawS.gpm, 0, 1000, 0);
    if (isPlainObject(rawS.hindiMetrics)) {
      cleanSession.hindiMetrics = {
        apm: clampFinite(rawS.hindiMetrics.apm, 0, 1000, 0),
        gpm: clampFinite(rawS.hindiMetrics.gpm, 0, 1000, 0),
        accuracy: clampFinite(rawS.hindiMetrics.accuracy, 0, 100, 100),
        errorRate: clampFinite(rawS.hindiMetrics.errorRate, 0, 100, 0),
        aksharas: isPlainObject(rawS.hindiMetrics.aksharas)
          ? {
              correct: clampFinite(rawS.hindiMetrics.aksharas.correct, 0, 1000000, 0),
              incorrect: clampFinite(rawS.hindiMetrics.aksharas.incorrect, 0, 1000000, 0),
              total: clampFinite(rawS.hindiMetrics.aksharas.total, 0, 1000000, 0)
            }
          : { correct: 0, incorrect: 0, total: 0 }
      };
    }
    if (isPlainObject(rawS.classification)) {
      cleanSession.classification = {
        hasHindi: Boolean(rawS.classification.hasHindi),
        language: safeEnum(rawS.classification.language, ["en", "hi", "mixed"], "en")
      };
    }
    if (!cleanSession.language) {
      cleanSession.language = /[\u0900-\u097F]/.test(JSON.stringify(cleanSession)) ? "hi" : "en";
    }

    cleanSessions.push(cleanSession);
  }

  const cleanPbs = [];
  if (Array.isArray(data.personalBests)) {
    const PB_KEY_RE = /^(?:time|words|quote|code|zen|custom|weak_keys):[a-z0-9_-]{1,24}(?::(?:en|hi|mixed))?$/i;
    for (const pb of data.personalBests) {
      if (!isPlainObject(pb) || typeof pb.key !== "string" || !PB_KEY_RE.test(pb.key)) continue;
      const entry = {
        key: pb.key,
        speed: clampFinite(pb.speed ?? pb.wpm ?? pb.apm ?? 0, 0, 1000, 0),
        accuracy: clampFinite(pb.accuracy, 0, 100, 100),
        timestamp: Number.isFinite(Number(pb.timestamp)) ? Number(pb.timestamp) : Date.now()
      };
      if (pb.wpm !== undefined) entry.wpm = clampFinite(pb.wpm, 0, 1000, entry.speed);
      if (pb.apm !== undefined) entry.apm = clampFinite(pb.apm, 0, 1000, entry.speed);
      if (pb.language) entry.language = safeEnum(pb.language, ["en", "hi", "mixed"], "en");
      cleanPbs.push(entry);
    }
  }

  const cleanDailySummaries = [];
  if (Array.isArray(data.dailySummaries)) {
    const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
    for (const ds of data.dailySummaries) {
      if (!isPlainObject(ds) || typeof ds.date !== "string" || !DATE_RE.test(ds.date)) continue;
      cleanDailySummaries.push({
        date: ds.date,
        activeSeconds: clampFinite(ds.activeSeconds, 0, 86400 * 31, 0),
        sessionsCount: clampFinite(ds.sessionsCount, 0, 10000, 0),
        goalCompleted: Boolean(ds.goalCompleted),
        qualifying: Boolean(ds.qualifying),
        goalMinutes: clampFinite(ds.goalMinutes, 1, 720, 15),
        enActiveSeconds: clampFinite(ds.enActiveSeconds, 0, 86400 * 31, 0),
        hiActiveSeconds: clampFinite(ds.hiActiveSeconds, 0, 86400 * 31, 0)
      });
    }
  }

  const cleanAchievements = [];
  if (Array.isArray(data.achievements)) {
    const ACH_ID_RE = /^[a-z0-9_-]{1,64}$/i;
    for (const ach of data.achievements) {
      if (!isPlainObject(ach) || typeof ach.id !== "string" || !ACH_ID_RE.test(ach.id)) continue;
      cleanAchievements.push({
        id: ach.id,
        unlockedAt: safeShortString(ach.unlockedAt, 48, new Date().toISOString())
      });
    }
  }

  const cleanCustomTexts = [];
  if (Array.isArray(data.customTexts)) {
    if (data.customTexts.length > MAX_IMPORTED_CUSTOM_TEXTS) {
      throw new Error(`Backup exceeds maximum supported custom passages (${MAX_IMPORTED_CUSTOM_TEXTS})`);
    }
    for (const ct of data.customTexts) {
      if (!isPlainObject(ct) || typeof ct.text !== "string") continue;
      const text = ct.text.slice(0, 250000);
      if (!text.trim()) continue;
      cleanCustomTexts.push({
        title: safeShortString(ct.title, 120, "Untitled Passage").trim() || "Untitled Passage",
        text,
        language: safeEnum(ct.language, ["en", "hi", "mixed"], "en"),
        wordCount: clampFinite(ct.wordCount, 0, 100000, 0),
        charCount: clampFinite(ct.charCount, 0, 500000, text.length),
        readingMinutes: clampFinite(ct.readingMinutes, 0, 1000, 1),
        contentHash: safeShortString(ct.contentHash, 48, ""),
        createdAt: Number.isFinite(Number(ct.createdAt)) ? Number(ct.createdAt) : Date.now(),
        lastUsedAt: Number.isFinite(Number(ct.lastUsedAt)) ? Number(ct.lastUsedAt) : null
      });
    }
  }

  return {
    version: Number.isFinite(Number(data.version)) ? Number(data.version) : 2,
    sessions: cleanSessions,
    personalBests: cleanPbs,
    dailySummaries: cleanDailySummaries,
    achievements: cleanAchievements,
    customTexts: cleanCustomTexts
  };
}
