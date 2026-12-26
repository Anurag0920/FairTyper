/**
 * FairTyper - Unicode Grapheme Cluster Segmentation & Devanagari Utilities
 * Pure Frontend Architecture. Zero Backend Dependencies.
 *
 * Uses Intl.Segmenter('hi', { granularity: 'grapheme' }) as the primary standard,
 * with a comprehensive Unicode Devanagari regex fallback for legacy/restricted environments.
 */

// Devanagari Unicode Character Range
const DEVANAGARI_BLOCK_REGEX = /[\u0900-\u097F\u1CD0-\u1CFF\uA8E0-\uA8FF]/;

// Devanagari Combining Marks (Matras, Virama/Halant, Anusvara, Chandrabindu, Visarga, Nukta, ZWJ/ZWNJ)
const DEVANAGARI_COMBINING_REGEX = /^[\u0901-\u0903\u093C\u093E-\u094F\u0955-\u0957\u0962\u0963\u200C\u200D]+$/;

// Fallback Devanagari Grapheme Cluster Regex (Indic cluster rules conforming to Unicode standard)
// Matches: (Consonant + Nukta? + Virama + ZWJ?)* + (Base + Nukta? + CombiningMarks* | SurrogatePair | AnySingleChar)
// Note: Only ZWJ (\u200D) permits conjunct continuation; ZWNJ (\u200C) explicitly terminates the cluster.
const FALLBACK_GRAPHEME_REGEX = /(?:[\u0915-\u0939\u0958-\u095F]\u093C?[\u094D]\u200D?)*(?:[\u0915-\u0939\u0958-\u095F\u0904-\u0914\u0960\u0961\u0972-\u097F]\u093C?[\u093E-\u094F\u0951-\u0957\u0962\u0963\u0901-\u0903\u200C\u200D]*|[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S])/gu;

// High-performance LRU-like Map cache for segmented words and phrases
const SEGMENT_CACHE = new Map();
const MAX_CACHE_ENTRIES = 2000;

export class UnicodeGrapheme {
  /**
   * Internal Intl.Segmenter singleton instance
   */
  static _segmenter = null;

  /**
   * Retrieve or initialize Intl.Segmenter instance
   * @returns {Intl.Segmenter|null}
   */
  static getSegmenter() {
    if (this._segmenter !== null) return this._segmenter;
    if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      try {
        this._segmenter = new Intl.Segmenter("hi", { granularity: "grapheme" });
      } catch (_) {
        this._segmenter = null;
      }
    }
    return this._segmenter;
  }

  /**
   * Check whether a string contains any Devanagari Unicode characters
   * @param {string} text
   * @returns {boolean}
   */
  static isDevanagari(text) {
    if (!text || typeof text !== "string") return false;
    return DEVANAGARI_BLOCK_REGEX.test(text);
  }

  /**
   * Check whether a character is a Devanagari combining mark (matra, virama, nukta, etc.)
   * @param {string} char
   * @returns {boolean}
   */
  static isCombiningMark(char) {
    if (!char || typeof char !== "string") return false;
    return DEVANAGARI_COMBINING_REGEX.test(char);
  }

  /**
   * Check whether a character is punctuation or whitespace (including Hindi danda '।')
   * @param {string} char
   * @returns {boolean}
   */
  static isPunctuationOrSpace(char) {
    if (!char) return false;
    if (char === " " || char === "\n" || char === "\r" || char === "\t") return true;
    return /^[\s.,!?;:()\[\]{}"'—–…।॥\-_\/\\]+$/.test(char);
  }

  /**
   * Segment any text (Hindi, English, or mixed) into an array of grapheme cluster strings.
   * Cached to prevent repeated segmentation across the same passage.
   *
   * @param {string} text
   * @returns {string[]} Array of indivisible grapheme cluster strings
   */
  static segment(text) {
    if (!text || typeof text !== "string") return [];

    // Check fast cache (refresh entry to maintain true LRU recency)
    const cached = SEGMENT_CACHE.get(text);
    if (cached) {
      SEGMENT_CACHE.delete(text);
      SEGMENT_CACHE.set(text, cached);
      return cached;
    }

    let result;
    const segmenter = this.getSegmenter();

    if (segmenter) {
      // Primary standard: browser-native Intl.Segmenter
      result = Array.from(segmenter.segment(text), s => s.segment);
    } else {
      // Documented fallback: Unicode UAX #29 Indic cluster regex
      result = text.match(FALLBACK_GRAPHEME_REGEX) || [];
    }

    // Cache management
    if (SEGMENT_CACHE.size >= MAX_CACHE_ENTRIES) {
      // Remove oldest 20% entries to prevent unbounded memory growth
      const keysToDelete = Array.from(SEGMENT_CACHE.keys()).slice(0, 400);
      keysToDelete.forEach(k => SEGMENT_CACHE.delete(k));
    }
    SEGMENT_CACHE.set(text, result);

    return result;
  }

  /**
   * Return the grapheme cluster count of a string (safe replacement for .length)
   * @param {string} text
   * @returns {number}
   */
  static graphemeLength(text) {
    if (!text) return 0;
    return this.segment(text).length;
  }

  /**
   * Clear cache (useful for testing or memory pressure)
   */
  static clearCache() {
    SEGMENT_CACHE.clear();
  }

  /**
   * Direct read-only access to cache Map for testing and introspection
   */
  static get SEGMENT_CACHE() {
    return SEGMENT_CACHE;
  }

  /**
   * Get current segment cache size
   * @returns {number}
   */
  static getCacheSize() {
    return SEGMENT_CACHE.size;
  }

  /**
   * Check whether a grapheme cluster constitutes a linguistic/orthographic Akshara unit.
   * In Devanagari, an Akshara is a syllabic unit containing a base vowel or consonant,
   * along with any dependent matras, virama/conjunct components, and modifiers.
   * Punctuation (।), numerals (०-९), whitespace, and Latin letters are NOT aksharas.
   *
   * @param {string} cluster
   * @returns {boolean}
   */
  static isAkshara(cluster) {
    if (!cluster || typeof cluster !== "string") return false;
    // Disallow Latin letters, ASCII digits, whitespace, or punctuation
    if (/[a-zA-Z0-9\s.,!?;:()\[\]{}"'—–…।॥\-_\/\\]/.test(cluster)) return false;
    // Must contain at least one Devanagari vowel, consonant, or Om
    return /[\u0904-\u0939\u0950\u0958-\u0961\u0972-\u097F]/.test(cluster);
  }

  /**
   * Check whether a character or cluster is a Devanagari numeral (० to ९)
   * @param {string} cluster
   * @returns {boolean}
   */
  static isDevanagariNumeral(cluster) {
    if (!cluster || typeof cluster !== "string") return false;
    return /^[\u0966-\u096F]+$/.test(cluster);
  }

  /**
   * Check whether a character or cluster is Devanagari punctuation (Danda । or Double Danda ॥)
   * @param {string} cluster
   * @returns {boolean}
   */
  static isDevanagariPunctuation(cluster) {
    if (!cluster || typeof cluster !== "string") return false;
    return /^[।॥]+$/.test(cluster);
  }

  /**
   * Count the number of Devanagari Aksharas (syllabic units) in a string
   * @param {string} text
   * @returns {number}
   */
  static countAksharas(text) {
    if (!text || typeof text !== "string") return 0;
    const clusters = this.segment(text);
    let count = 0;
    for (let i = 0; i < clusters.length; i++) {
      if (this.isAkshara(clusters[i])) count++;
    }
    return count;
  }

  /**
   * Classify language composition of a string or array of words.
   * Returns 'hi' (pure Hindi), 'en' (pure English/Latin), or 'mixed' (bilingual).
   *
   * @param {string|string[]} input
   * @returns {{
   *   language: 'en' | 'hi' | 'mixed',
   *   hasHindi: boolean,
   *   hasEnglish: boolean,
   *   hindiAksharas: number,
   *   hindiGraphemes: number,
   *   englishChars: number,
   *   englishWords: number
   * }}
   */
  static classifyText(input) {
    const text = Array.isArray(input) ? input.join(" ") : String(input || "");
    const hasHindi = this.isDevanagari(text);
    const hasEnglish = /[a-zA-Z]/.test(text);

    let language = "en";
    if (hasHindi && hasEnglish) language = "mixed";
    else if (hasHindi) language = "hi";
    else language = "en";

    const clusters = this.segment(text);
    let hindiAksharas = 0;
    let hindiGraphemes = 0;
    let englishChars = 0;

    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      if (this.isAkshara(c)) {
        hindiAksharas++;
        hindiGraphemes++;
      } else if (this.isDevanagari(c)) {
        hindiGraphemes++;
      } else if (/[a-zA-Z0-9]/.test(c)) {
        englishChars++;
      }
    }

    const words = text.trim().split(/\s+/).filter(w => w.length > 0);
    const englishWords = words.filter(w => /[a-zA-Z]/.test(w)).length;

    return {
      language,
      hasHindi,
      hasEnglish,
      hindiAksharas,
      hindiGraphemes,
      englishChars,
      englishWords
    };
  }
}
