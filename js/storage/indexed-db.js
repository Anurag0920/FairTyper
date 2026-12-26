/**
 * FairTyper - IndexedDB Local Persistence Engine
 * Stores full typing sessions, personal bests (PBs), and custom word lists.
 * 100% Client-side. Zero server calls.
 */

import { validateBackupPayload } from "../security/sanitize.js";

const DB_NAME = "fairtyper_db";
const DB_VERSION = 2;

export class IndexedDBManager {
  constructor() {
    this.db = null;
    this.readyPromise = this.initDB();
  }

  async initDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        const transaction = event.target.transaction;

        // Sessions store
        let sessionStore;
        if (!db.objectStoreNames.contains("sessions")) {
          sessionStore = db.createObjectStore("sessions", {
            keyPath: "id",
            autoIncrement: true
          });
          sessionStore.createIndex("timestamp", "timestamp", { unique: false });
          sessionStore.createIndex("mode", "mode", { unique: false });
          sessionStore.createIndex("wpm", "wpm", { unique: false });
          sessionStore.createIndex("language", "language", { unique: false });
        } else {
          sessionStore = transaction.objectStore("sessions");
          if (!sessionStore.indexNames.contains("language")) {
            sessionStore.createIndex("language", "language", { unique: false });
          }
        }

        // Personal Bests store (key: "mode:modeParam" or "mode:modeParam:language")
        if (!db.objectStoreNames.contains("personal_bests")) {
          db.createObjectStore("personal_bests", { keyPath: "key" });
        }

        // Custom texts store
        if (!db.objectStoreNames.contains("custom_texts")) {
          db.createObjectStore("custom_texts", {
            keyPath: "id",
            autoIncrement: true
          });
        }
      };

      request.onsuccess = (event) => {
        this.db = event.target.result;
        resolve(this.db);
      };

      request.onerror = (event) => {
        console.error("IndexedDB open error:", event.target.error);
        reject(event.target.error);
      };
    });
  }

  async ensureReady() {
    if (!this.db) {
      await this.readyPromise;
    }
    return this.db;
  }

  /**
   * Save a completed test session and verify if it's a new Personal Best.
   * Language-aware: preserves English PBs (WPM) and Hindi PBs (APM) independently.
   *
   * @param {Object} session
   * @returns {Promise<{ id: number, isNewPB: boolean, pbDiff: number, pbMetric: string }>}
   */
  async saveSession(session) {
    const db = await this.ensureReady();
    const lang = session.language || (session.classification?.hasHindi ? "hi" : "en");
    const isHindi = lang === "hi";

    // Primary PB key is language-scoped e.g. "time:30:hi" or "time:30:en"
    const pbKey = `${session.mode}:${session.modeParam}:${lang}`;
    const legacyKey = `${session.mode}:${session.modeParam}`;

    // Speed metric to evaluate for PB
    const sessionSpeed = isHindi
      ? (session.hindiMetrics?.apm || session.apm || 0)
      : (session.wpm || 0);

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["sessions", "personal_bests"], "readwrite");
      const sessionStore = transaction.objectStore("sessions");
      const pbStore = transaction.objectStore("personal_bests");

      let savedId = null;
      let isNewPB = false;
      let pbDiff = 0;
      const pbMetric = isHindi ? "APM" : "WPM";

      // 1. Add session
      const addRequest = sessionStore.add({
        ...session,
        language: lang,
        timestamp: session.timestamp || Date.now()
      });

      addRequest.onsuccess = (e) => {
        savedId = e.target.result;
      };

      // 2. Check & Update PB
      const getPbReq = pbStore.get(pbKey);
      getPbReq.onsuccess = (e) => {
        let existingPB = e.target.result;

        // If no language-scoped PB exists yet, check legacy un-scoped PB for English
        if (!existingPB && lang === "en") {
          const getLegacyReq = pbStore.get(legacyKey);
          getLegacyReq.onsuccess = (ev) => {
            const legacyPB = ev.target.result;
            evaluatePB(legacyPB);
          };
          getLegacyReq.onerror = () => evaluatePB(null);
        } else {
          evaluatePB(existingPB);
        }
      };

      const evaluatePB = (existing) => {
        const oldSpeed = existing ? (isHindi ? (existing.apm || existing.speed || 0) : (existing.wpm || existing.speed || 0)) : 0;
        if (!existing || sessionSpeed > oldSpeed) {
          isNewPB = true;
          pbDiff = existing ? sessionSpeed - oldSpeed : sessionSpeed;

          // Save scoped PB record
          pbStore.put({
            key: pbKey,
            mode: session.mode,
            modeParam: session.modeParam,
            language: lang,
            metric: pbMetric,
            speed: sessionSpeed,
            wpm: session.wpm || 0,
            apm: session.hindiMetrics?.apm || session.apm || 0,
            gpm: session.hindiMetrics?.gpm || session.gpm || 0,
            accuracy: session.accuracy || 100,
            date: new Date().toISOString()
          });

          // Also mirror legacy key for English to maintain backward compatibility
          if (lang === "en") {
            pbStore.put({
              key: legacyKey,
              mode: session.mode,
              modeParam: session.modeParam,
              language: "en",
              metric: "WPM",
              speed: sessionSpeed,
              wpm: sessionSpeed,
              accuracy: session.accuracy || 100,
              date: new Date().toISOString()
            });
          }
        }
      };

      transaction.oncomplete = () => {
        resolve({
          id: savedId,
          isNewPB,
          pbDiff,
          pbMetric
        });
      };

      transaction.onerror = (e) => {
        console.error("Save session transaction error:", e.target.error);
        reject(e.target.error);
      };
    });
  }

  /**
   * Get recent completed sessions with optional language filter
   * @param {number} limit
   * @param {string} [language='all'] - 'all' | 'en' | 'hi'
   * @returns {Promise<Array>}
   */
  async getRecentSessions(limit = 20, language = "all") {
    const db = await this.ensureReady();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("sessions", "readonly");
      const store = transaction.objectStore("sessions");
      const request = store.getAll();

      request.onsuccess = () => {
        let results = request.result || [];
        if (language !== "all") {
          results = results.filter(s => {
            const sLang = s.language || (s.classification?.hasHindi ? "hi" : "en");
            return sLang === language;
          });
        }
        results.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        resolve(results.slice(0, limit));
      };

      request.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Get all completed sessions with optional language filter
   * @param {string} [language='all']
   * @returns {Promise<Array>}
   */
  async getAllSessions(language = "all") {
    const db = await this.ensureReady();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("sessions", "readonly");
      const store = transaction.objectStore("sessions");
      const request = store.getAll();

      request.onsuccess = () => {
        let results = request.result || [];
        if (language !== "all") {
          results = results.filter(s => {
            const sLang = s.language || (s.classification?.hasHindi ? "hi" : "en");
            return sLang === language;
          });
        }
        resolve(results);
      };

      request.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Get all personal bests filtered by language
   * @param {string} [language='all'] - 'all' | 'en' | 'hi'
   * @returns {Promise<Array>}
   */
  async getPersonalBests(language = "all") {
    const db = await this.ensureReady();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("personal_bests", "readonly");
      const store = transaction.objectStore("personal_bests");
      const request = store.getAll();
      request.onsuccess = () => {
        const all = request.result || [];
        const filtered = all.filter(pb => {
          if (!pb || !pb.key) return false;
          // Filter out non-PB keys such as daily summaries, achievements, and metadata
          if (
            pb.key.startsWith("daily_summary:") ||
            pb.key.startsWith("meta:") ||
            pb.key.startsWith("achievement:") ||
            pb.key.startsWith("streak:") ||
            pb.key.startsWith("goal:")
          ) {
            return false;
          }
          if (language === "all") return true;
          const pbLang = pb.language || (pb.key.endsWith(":hi") ? "hi" : "en");
          return pbLang === language;
        });

        // Deduplicate so explicitly scoped keys supersede legacy un-scoped keys
        const dedupedMap = new Map();
        for (const pb of filtered) {
          const pbLang = pb.language || (pb.key.endsWith(":hi") ? "hi" : "en");
          const baseKey = pb.key.replace(/:en$|:hi$/, "");
          const dedupeKey = `${baseKey}:${pbLang}`;
          const isScoped = pb.key.endsWith(":en") || pb.key.endsWith(":hi");

          if (!dedupedMap.has(dedupeKey)) {
            dedupedMap.set(dedupeKey, pb);
          } else if (isScoped) {
            // Language-scoped key takes precedence over un-scoped legacy key
            dedupedMap.set(dedupeKey, pb);
          }
        }

        resolve(Array.from(dedupedMap.values()));
      };
      request.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Get personal best for specific mode, param, and language
   * @param {string} mode
   * @param {number|string} modeParam
   * @param {string} [language='en']
   */
  async getPersonalBest(mode, modeParam, language = "en") {
    const db = await this.ensureReady();
    const pbKey = `${mode}:${modeParam}:${language}`;
    const legacyKey = `${mode}:${modeParam}`;

    return new Promise((resolve) => {
      const transaction = db.transaction("personal_bests", "readonly");
      const store = transaction.objectStore("personal_bests");
      const request = store.get(pbKey);
      request.onsuccess = () => {
        if (request.result) {
          resolve(request.result);
        } else if (language === "en") {
          // Fallback to legacy key
          const legacyReq = store.get(legacyKey);
          legacyReq.onsuccess = () => resolve(legacyReq.result || null);
          legacyReq.onerror = () => resolve(null);
        } else {
          resolve(null);
        }
      };
      request.onerror = () => resolve(null);
    });
  }

  /**
   * Save a daily summary record to IndexedDB
   * @param {Object} summary
   */
  async saveDailySummary(summary) {
    if (!summary || !summary.date) return;
    const db = await this.ensureReady();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("personal_bests", "readwrite");
      const store = transaction.objectStore("personal_bests");
      const record = {
        key: `daily_summary:${summary.date}`,
        ...summary
      };
      const req = store.put(record);
      req.onsuccess = () => resolve(true);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Get daily summary for a specific date (YYYY-MM-DD)
   * @param {string} dateStr
   */
  async getDailySummary(dateStr) {
    const db = await this.ensureReady();
    return new Promise((resolve) => {
      const transaction = db.transaction("personal_bests", "readonly");
      const store = transaction.objectStore("personal_bests");
      const req = store.get(`daily_summary:${dateStr}`);
      req.onsuccess = () => {
        if (req.result) {
          const res = { ...req.result };
          delete res.key;
          resolve(res);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  }

  /**
   * Get all stored daily summaries
   * @returns {Promise<Array<Object>>}
   */
  async getAllDailySummaries() {
    const db = await this.ensureReady();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("personal_bests", "readonly");
      const store = transaction.objectStore("personal_bests");
      const req = store.getAll();
      req.onsuccess = () => {
        const all = req.result || [];
        const summaries = all
          .filter(r => r && r.key && r.key.startsWith("daily_summary:"))
          .map(r => {
            const copy = { ...r };
            delete copy.key;
            return copy;
          });
        resolve(summaries);
      };
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Record unlocked achievement in IndexedDB
   * @param {string} id
   * @param {string} unlockedAt
   */
  async saveAchievementUnlock(id, unlockedAt = new Date().toISOString()) {
    const db = await this.ensureReady();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("personal_bests", "readwrite");
      const store = transaction.objectStore("personal_bests");
      const record = {
        key: `achievement:${id}`,
        id,
        unlockedAt
      };
      const req = store.put(record);
      req.onsuccess = () => resolve(true);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Get all unlocked achievements from IndexedDB
   * @returns {Promise<Array<Object>>}
   */
  async getUnlockedAchievements() {
    const db = await this.ensureReady();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("personal_bests", "readonly");
      const store = transaction.objectStore("personal_bests");
      const req = store.getAll();
      req.onsuccess = () => {
        const all = req.result || [];
        const achievements = all
          .filter(r => r && r.key && r.key.startsWith("achievement:"))
          .map(r => ({ id: r.id, unlockedAt: r.unlockedAt }));
        resolve(achievements);
      };
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Rebuild all daily summaries deterministically from session history
   * @param {Object} progressTracker - DailyProgressTracker instance
   * @param {string} [todayStr]
   * @returns {Promise<{ summaries: Map<string, Object>, streak: Object }>}
   */
  async rebuildDailySummaries(progressTracker, todayStr) {
    const db = await this.ensureReady();
    const sessions = await new Promise((res) => {
      db.transaction("sessions", "readonly").objectStore("sessions").getAll().onsuccess = (e) => res(e.target.result || []);
    });
    const existingDailyList = (await this.getAllDailySummaries()) || [];
    const existingDailyMap = new Map(existingDailyList.map(d => [d.date, d]));

    const { summaries, streak } = progressTracker.rebuildFromSessions(sessions, todayStr, existingDailyMap);

    // Persist all summaries to IndexedDB
    const transaction = db.transaction("personal_bests", "readwrite");
    const store = transaction.objectStore("personal_bests");
    for (const [dateStr, summary] of summaries.entries()) {
      store.put({
        key: `daily_summary:${dateStr}`,
        ...summary
      });
    }
    store.put({
      key: "streak:state",
      ...streak
    });

    await new Promise((res) => { transaction.oncomplete = () => res(true); });
    return { summaries, streak };
  }

  /**
   * Aggregate problem keys across recent sessions with language filter
   * @param {number} sessionCount - how many recent sessions to analyze
   * @param {string} [language='all'] - 'all' | 'en' | 'hi'
   * @returns {Promise<Array<{ key: string, count: number, isHindi: boolean }>>}
   */
  async getProblemKeys(sessionCount = 20, language = "all") {
    const recent = await this.getRecentSessions(sessionCount, language);
    const keyMap = {};

    for (const s of recent) {
      if (s.keyErrors) {
        for (const [k, count] of Object.entries(s.keyErrors)) {
          const isDevanagari = /[\u0900-\u097F]/.test(k);
          if (language === "hi" && !isDevanagari) continue;
          if (language === "en" && isDevanagari) continue;
          keyMap[k] = (keyMap[k] || 0) + count;
        }
      }
    }

    return Object.entries(keyMap)
      .map(([key, count]) => ({
        key,
        count,
        isHindi: /[\u0900-\u097F]/.test(key)
      }))
      .sort((a, b) => b.count - a.count);
  }

  /**
   * Calculate lifetime statistics, optionally segmented by language
   * @param {string} [language='all'] - 'all' | 'en' | 'hi'
   */
  async getSummaryStats(language = "all") {
    const db = await this.ensureReady();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("sessions", "readonly");
      const store = transaction.objectStore("sessions");
      const request = store.getAll();

      request.onsuccess = () => {
        let all = request.result || [];
        if (language !== "all") {
          all = all.filter(s => {
            const sLang = s.language || (s.classification?.hasHindi ? "hi" : "en");
            return sLang === language;
          });
        }

        if (all.length === 0) {
          resolve({
            totalTests: 0,
            totalTimeSeconds: 0,
            avgWpm: 0,
            highestWpm: 0,
            bestWpm: 0,
            avgApm: 0,
            highestApm: 0,
            bestApm: 0,
            avgAccuracy: 0,
            totalWordsTyped: 0,
            totalAksharasTyped: 0
          });
          return;
        }

        let totalTime = 0;
        let totalWpm = 0;
        let highestWpm = 0;
        let totalApm = 0;
        let highestApm = 0;
        let totalAcc = 0;
        let totalWords = 0;
        let totalAksharas = 0;

        for (const s of all) {
          totalTime += s.duration || 0;
          totalWpm += s.wpm || 0;
          if ((s.wpm || 0) > highestWpm) highestWpm = s.wpm;

          const sApm = s.hindiMetrics?.apm || s.apm || 0;
          totalApm += sApm;
          if (sApm > highestApm) highestApm = sApm;

          totalAcc += s.accuracy || 0;
          if (s.characters && s.characters.correct) {
            totalWords += Math.floor(s.characters.correct / 5);
          }
          if (s.hindiMetrics?.aksharas?.correct) {
            totalAksharas += s.hindiMetrics.aksharas.correct;
          }
        }

        resolve({
          totalTests: all.length,
          totalTimeSeconds: Math.round(totalTime),
          avgWpm: Math.round(totalWpm / all.length),
          highestWpm: Math.round(highestWpm),
          bestWpm: Math.round(highestWpm),
          avgApm: Math.round(totalApm / all.length),
          highestApm: Math.round(highestApm),
          bestApm: Math.round(highestApm),
          avgAccuracy: Math.round((totalAcc / all.length) * 10) / 10,
          totalWordsTyped: totalWords,
          totalAksharasTyped: totalAksharas
        });
      };

      request.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Save or update a custom practice passage in the existing 'custom_texts' store.
   * @param {Object} passage
   * @returns {Promise<Object>} saved passage including assigned id
   */
  async saveCustomText(passage) {
    if (!passage || typeof passage.text !== "string") {
      throw new Error("Invalid custom passage");
    }
    const db = await this.ensureReady();
    const now = Date.now();
    const safeLang = ["en", "hi", "mixed"].includes(passage.language) ? passage.language : "en";
    const safeText = passage.text.slice(0, 500000);
    const record = {
      title: String(passage.title || "Untitled Passage").trim().slice(0, 120) || "Untitled Passage",
      text: safeText,
      language: safeLang,
      wordCount: Number(passage.wordCount) || 0,
      charCount: Number(passage.charCount) || 0,
      readingMinutes: Number(passage.readingMinutes) || 1,
      contentHash: String(passage.contentHash || "").slice(0, 48),
      createdAt: Number(passage.createdAt) || now,
      updatedAt: now,
      lastUsedAt: passage.lastUsedAt || null
    };

    if (passage.id !== undefined && passage.id !== null) {
      record.id = Number(passage.id);
    }

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction("custom_texts", "readwrite");
        const store = tx.objectStore("custom_texts");
        const req = record.id !== undefined ? store.put(record) : store.add(record);
        req.onsuccess = (e) => {
          resolve({ ...record, id: e.target.result });
        };
        req.onerror = (e) => reject(e.target.error);
        tx.onerror = (e) => reject(e.target.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Retrieve all saved custom passages from 'custom_texts'.
   * @returns {Promise<Object[]>}
   */
  async getAllCustomTexts() {
    const db = await this.ensureReady();
    if (db.objectStoreNames && !db.objectStoreNames.contains("custom_texts")) {
      return [];
    }
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction("custom_texts", "readonly");
        const req = tx.objectStore("custom_texts").getAll();
        req.onsuccess = (e) => resolve(e.target.result || []);
        req.onerror = (e) => reject(e.target.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Retrieve a single saved custom passage by id.
   * @param {number} id
   * @returns {Promise<Object|null>}
   */
  async getCustomText(id) {
    const db = await this.ensureReady();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction("custom_texts", "readonly");
        const req = tx.objectStore("custom_texts").get(Number(id));
        req.onsuccess = (e) => resolve(e.target.result || null);
        req.onerror = (e) => reject(e.target.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Delete a saved custom passage by id.
   * @param {number} id
   * @returns {Promise<boolean>}
   */
  async deleteCustomText(id) {
    const db = await this.ensureReady();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction("custom_texts", "readwrite");
        const req = tx.objectStore("custom_texts").delete(Number(id));
        tx.oncomplete = () => resolve(true);
        req.onerror = (e) => reject(e.target.error);
        tx.onerror = (e) => reject(e.target.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Update lastUsedAt timestamp when user launches practice from a saved passage.
   * @param {number} id
   * @returns {Promise<Object|null>}
   */
  async markCustomTextUsed(id) {
    if (id === undefined || id === null) return null;
    const existing = await this.getCustomText(id);
    if (!existing) return null;
    return this.saveCustomText({
      ...existing,
      lastUsedAt: Date.now()
    });
  }

  /**
   * Export all user data as JSON backup
   */
  async exportData() {
    const db = await this.ensureReady();
    const sessions = await new Promise((res) => {
      db.transaction("sessions", "readonly").objectStore("sessions").getAll().onsuccess = (e) => res(e.target.result || []);
    });
    const allPbs = await new Promise((res) => {
      db.transaction("personal_bests", "readonly").objectStore("personal_bests").getAll().onsuccess = (e) => res(e.target.result || []);
    });
    const customTexts = (!db.objectStoreNames || db.objectStoreNames.contains("custom_texts"))
      ? await new Promise((res) => {
          try {
            db.transaction("custom_texts", "readonly").objectStore("custom_texts").getAll().onsuccess = (e) => res(e.target.result || []);
          } catch (_) {
            res([]);
          }
        })
      : [];

    const personalBests = allPbs.filter(p => p && p.key && !p.key.startsWith("daily_summary:") && !p.key.startsWith("achievement:") && !p.key.startsWith("streak:") && !p.key.startsWith("goal:"));
    const dailySummaries = allPbs.filter(p => p && p.key && p.key.startsWith("daily_summary:")).map(p => {
      const c = { ...p };
      delete c.key;
      return c;
    });
    const achievements = allPbs.filter(p => p && p.key && p.key.startsWith("achievement:")).map(p => ({ id: p.id, unlockedAt: p.unlockedAt }));

    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      sessions,
      personalBests,
      dailySummaries,
      achievements,
      customTexts
    };
  }

  /**
   * Import data from JSON backup with deduplication
   * @param {Object} data
   */
  async importData(rawData) {
    const data = validateBackupPayload(rawData);
    const db = await this.ensureReady();

    // 1. Fetch existing timestamps to prevent duplicate imports
    const existingSessions = await new Promise((res) => {
      db.transaction("sessions", "readonly").objectStore("sessions").getAll().onsuccess = (e) => res(e.target.result || []);
    });
    const existingTimestamps = new Set(
      existingSessions
        .filter(s => s && s.timestamp)
        .map(s => `${s.timestamp}_${s.mode}_${s.modeParam}`)
    );

    // 2. Fetch existing personal bests to prevent downgrading or overwriting newer records
    const existingPbs = await new Promise((res) => {
      db.transaction("personal_bests", "readonly").objectStore("personal_bests").getAll().onsuccess = (e) => res(e.target.result || []);
    });
    const pbMap = new Map();
    existingPbs.forEach(p => {
      if (p && p.key) pbMap.set(p.key, p);
    });

    const transaction = db.transaction(["sessions", "personal_bests"], "readwrite");
    const sessionStore = transaction.objectStore("sessions");
    const pbStore = transaction.objectStore("personal_bests");

    let importedCount = 0;
    for (const s of data.sessions) {
      if (!s || typeof s !== "object") continue;
      const sig = `${s.timestamp}_${s.mode}_${s.modeParam}`;
      if (!existingTimestamps.has(sig)) {
        const copy = { ...s };
        delete copy.id; // fresh autoIncrement
        if (!copy.language) {
          copy.language = /[\u0900-\u097F]/.test(JSON.stringify(copy)) ? "hi" : "en";
        }
        sessionStore.add(copy);
        existingTimestamps.add(sig);
        importedCount++;
      }
    }

    if (Array.isArray(data.personalBests)) {
      for (const pb of data.personalBests) {
        if (!pb || !pb.key) continue;
        const existing = pbMap.get(pb.key);
        const importedSpeed = Number(pb.speed ?? pb.wpm ?? pb.apm ?? 0);
        const currentSpeed = existing ? Number(existing.speed ?? existing.wpm ?? existing.apm ?? 0) : -1;

        // Only put if record is new or strictly faster than existing database PB
        if (!existing || importedSpeed > currentSpeed) {
          pbStore.put(pb);
          pbMap.set(pb.key, pb);
        }
      }
    }

    // Import daily summaries if present
    if (Array.isArray(data.dailySummaries)) {
      for (const ds of data.dailySummaries) {
        if (!ds || !ds.date) continue;
        pbStore.put({
          key: `daily_summary:${ds.date}`,
          ...ds
        });
      }
    }

    // Import achievements if present
    if (Array.isArray(data.achievements)) {
      for (const ach of data.achievements) {
        if (!ach || !ach.id) continue;
        pbStore.put({
          key: `achievement:${ach.id}`,
          id: ach.id,
          unlockedAt: ach.unlockedAt || new Date().toISOString()
        });
      }
    }

    return new Promise((resolve, reject) => {
      transaction.oncomplete = async () => {
        // Optional backward-compatible custom passages import with deduplication
        if (Array.isArray(data.customTexts) && data.customTexts.length > 0 && (!db.objectStoreNames || db.objectStoreNames.contains("custom_texts"))) {
          try {
            const existingCustom = await this.getAllCustomTexts();
            const existingHashes = new Set(existingCustom.map(c => c.contentHash || `${c.title}::${c.text}`));
            for (const ct of data.customTexts) {
              if (!ct || typeof ct.text !== "string" || !ct.text.trim()) continue;
              const sig = ct.contentHash || `${ct.title || ""}::${ct.text}`;
              if (!existingHashes.has(sig)) {
                const copy = { ...ct };
                delete copy.id;
                await this.saveCustomText(copy);
                existingHashes.add(sig);
              }
            }
          } catch (_) {}
        }

        resolve({
          success: true,
          count: importedCount,
          importedCount,
          totalInBackup: data.sessions.length
        });
      };
      transaction.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Clear all session data
   */
  async clearAll() {
    const db = await this.ensureReady();
    const transaction = db.transaction(["sessions", "personal_bests"], "readwrite");
    transaction.objectStore("sessions").clear();
    transaction.objectStore("personal_bests").clear();
    return new Promise((resolve) => {
      transaction.oncomplete = () => resolve(true);
    });
  }
}
