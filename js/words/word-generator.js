import { ENGLISH_200 } from "./english-200.js";
import { ENGLISH_1000 } from "./english-1000.js";
import { QUOTES } from "./quotes.js";
import { CODE_WORDS } from "./programming.js";
import {
  HindiLibrary,
  HINDI_BEGINNER_WORDS,
  HINDI_INTERMEDIATE_WORDS,
  HINDI_ADVANCED_WORDS
} from "./hindi-library.js";

/**
 * Word Generator Utility for FairTyper
 * Supports English, Hindi, and Mixed Bilingual Content
 */
export class WordGenerator {
  /**
   * Tokenize custom text into word array while tracking line/paragraph breaks cleanly.
   * Preserves exact word order, Unicode characters, and punctuation.
   *
   * @param {string} rawText
   * @returns {{ words: string[], paragraphBreakAfter: Set<number> }}
   */
  static tokenizeCustomText(rawText) {
    const normalized = String(rawText || "").replace(/\r\n?/g, "\n").trim();
    if (!normalized) {
      return { words: ["Paste", "your", "custom", "text", "here."], paragraphBreakAfter: new Set() };
    }

    const lines = normalized.split("\n");
    const words = [];
    const paragraphBreakAfter = new Set();

    for (let i = 0; i < lines.length; i++) {
      const lineWords = lines[i].trim().split(/\s+/).filter(w => w.length > 0);
      if (lineWords.length > 0) {
        words.push(...lineWords);
        // Mark the final word of this line if any non-empty line follows
        if (i < lines.length - 1) {
          const hasRemainingWords = lines.slice(i + 1).some(l => l.trim().length > 0);
          if (hasRemainingWords) {
            paragraphBreakAfter.add(words.length - 1);
          }
        }
      }
    }

    return { words, paragraphBreakAfter };
  }

  /**
   * Generate words array based on configuration
   * @param {Object} options
   * @param {string} [options.language='en'] - 'en' | 'hi' | 'mixed'
   * @param {string} [options.mode='time'] - 'time' | 'words' | 'quote' | 'zen' | 'custom' | 'weak_keys' | 'code' | 'practice'
   * @param {number|string} [options.modeParam=30] - count, time seconds, or quote/category filter
   * @param {string} [options.hindiCategory='all'] - 'all' | 'sentences' | 'matra_drills' | 'conjunct_drills' | 'nasal_drills' | 'punctuation_numerals' | 'short_paragraphs' | 'long_paragraphs' | 'quotes' | 'educational'
   * @param {string} [options.hindiDifficulty='intermediate'] - 'beginner' | 'intermediate' | 'advanced'
   * @param {boolean} [options.punctuation=false] - include punctuation marks
   * @param {boolean} [options.numbers=false] - include numbers
   * @param {string[]} [options.weakKeys] - array of chars user struggles with
   * @param {string} [options.customText] - user supplied custom text
   * @param {string} [options.wordPool='english200'] - 'english200' | 'english1000'
   * @returns {{ words: string[], quoteAuthor?: string, title?: string, language?: string }}
   */
  static generate(options = {}) {
    const {
      language = "en",
      mode = "time",
      modeParam = 30,
      hindiCategory = "all",
      hindiDifficulty = "intermediate",
      punctuation = false,
      numbers = false,
      weakKeys = [],
      customText = "",
      wordPool = "english200"
    } = options;

    // Handle Custom Text Mode (preserves paragraph breaks and auto-detects language)
    if (mode === "custom") {
      const clean = (customText || "Paste your custom text here to practice.").trim();
      return WordGenerator.tokenizeCustomText(clean);
    }

    // -------------------------------------------------------------
    // HINDI CONTENT GENERATION
    // -------------------------------------------------------------
    if (language === "hi") {
      // 1. Hindi Quote Mode
      if (mode === "quote") {
        const passage = HindiLibrary.getRandomPassage({ category: "quotes" });
        return {
          words: passage.words,
          quoteAuthor: passage.quoteAuthor,
          title: passage.title
        };
      }

      // 2. Specific Hindi Practice Category (Passages/Drills)
      if (hindiCategory !== "all" && hindiCategory !== "common_words") {
        const passage = HindiLibrary.getRandomPassage({
          category: hindiCategory,
          difficulty: hindiDifficulty !== "all" ? hindiDifficulty : undefined
        });
        return {
          words: passage.words,
          quoteAuthor: passage.quoteAuthor,
          title: passage.title
        };
      }

      // 3. Hindi Weak Keys / Graphemes Drill
      if (mode === "weak_keys" && weakKeys && weakKeys.length > 0) {
        const combined = [...HINDI_BEGINNER_WORDS, ...HINDI_INTERMEDIATE_WORDS, ...HINDI_ADVANCED_WORDS];
        const matching = combined.filter(w => weakKeys.some(k => w.includes(k)));
        const pool = matching.length > 10 ? matching : combined;
        const count = typeof modeParam === "number" && modeParam > 0 ? modeParam : 40;
        const result = [];
        for (let i = 0; i < count; i++) {
          result.push(pool[Math.floor(Math.random() * pool.length)]);
        }
        return { words: result };
      }

      // 4. Hindi Words / Time / Zen Mode
      let targetCount = 50;
      if (mode === "words") {
        targetCount = typeof modeParam === "number" ? modeParam : 25;
      } else if (mode === "time") {
        const sec = typeof modeParam === "number" ? modeParam : 30;
        targetCount = Math.max(50, Math.ceil(sec * 2.5));
      } else if (mode === "zen") {
        targetCount = 40;
      }

      const words = WordGenerator.generateBatch(targetCount, {
        language: "hi",
        hindiDifficulty,
        punctuation,
        numbers
      });

      return { words };
    }

    // -------------------------------------------------------------
    // BILINGUAL MIXED CONTENT GENERATION
    // -------------------------------------------------------------
    if (language === "mixed") {
      let targetCount = 40;
      if (mode === "words") targetCount = typeof modeParam === "number" ? modeParam : 30;
      else if (mode === "time") targetCount = Math.max(50, Math.ceil((Number(modeParam) || 30) * 3));

      const hiWords = HindiLibrary.generateWords(Math.ceil(targetCount / 2), "intermediate");
      const enBase = wordPool === "english1000" ? ENGLISH_1000 : ENGLISH_200;
      const enWords = [];
      for (let i = 0; i < Math.ceil(targetCount / 2); i++) {
        enWords.push(enBase[Math.floor(Math.random() * enBase.length)]);
      }

      // Interleave Hindi and English
      const mixed = [];
      for (let i = 0; i < Math.ceil(targetCount / 2); i++) {
        if (i < hiWords.length) mixed.push(hiWords[i]);
        if (i < enWords.length) mixed.push(enWords[i]);
      }
      return { words: mixed.slice(0, targetCount) };
    }

    // -------------------------------------------------------------
    // ENGLISH CONTENT GENERATION (Original Logic Preserved)
    // -------------------------------------------------------------
    // Handle Quote Mode
    if (mode === "quote") {
      let filteredQuotes = QUOTES;
      if (modeParam === "short" || modeParam === "medium" || modeParam === "long") {
        filteredQuotes = QUOTES.filter(q => q.category === modeParam);
      }
      if (filteredQuotes.length === 0) filteredQuotes = QUOTES;
      const selected = filteredQuotes[Math.floor(Math.random() * filteredQuotes.length)];
      return {
        words: selected.text.trim().split(/\s+/),
        quoteAuthor: selected.author
      };
    }

    // Handle Weak Keys Mode
    if (mode === "weak_keys" && weakKeys && weakKeys.length > 0) {
      const combined = [...ENGLISH_200, ...ENGLISH_1000];
      const targetKeys = weakKeys.map(k => k.toLowerCase());
      
      const matching = combined.filter(w => targetKeys.some(k => w.includes(k)));
      const pool = matching.length > 20 ? matching : combined;
      
      const count = typeof modeParam === "number" && modeParam > 0 ? modeParam : 50;
      const result = [];
      for (let i = 0; i < count; i++) {
        result.push(pool[Math.floor(Math.random() * pool.length)]);
      }
      return { words: result };
    }

    // Handle Code Mode
    if (mode === "code") {
      const count = typeof modeParam === "number" && modeParam > 0 ? modeParam : 50;
      const result = [];
      for (let i = 0; i < count; i++) {
        result.push(CODE_WORDS[Math.floor(Math.random() * CODE_WORDS.length)]);
      }
      return { words: result };
    }

    // Standard English Words or Time Mode
    let targetCount = 60;
    if (mode === "words") {
      targetCount = typeof modeParam === "number" ? modeParam : 25;
    } else if (mode === "time") {
      const sec = typeof modeParam === "number" ? modeParam : 30;
      targetCount = Math.max(70, Math.ceil(sec * 3.5));
    } else if (mode === "zen") {
      targetCount = 50;
    }

    const words = WordGenerator.generateBatch(targetCount, {
      language: "en",
      punctuation,
      numbers,
      wordPool
    });

    return { words };
  }

  /**
   * Generate an incremental batch of words for untimed continuous practice
   * Supports both English and Hindi.
   *
   * @param {number} [count=30]
   * @param {Object} [options={}]
   * @param {string} [options.language='en']
   * @param {string} [options.hindiDifficulty='intermediate']
   * @param {boolean} [options.punctuation=false]
   * @param {boolean} [options.numbers=false]
   * @param {string} [options.wordPool='english200']
   * @returns {string[]}
   */
  static generateBatch(count = 30, options = {}) {
    const {
      language = "en",
      hindiDifficulty = "intermediate",
      punctuation = false,
      numbers = false,
      wordPool = "english200"
    } = options;

    if (language === "hi") {
      const words = HindiLibrary.generateWords(count, hindiDifficulty);
      const hindiPunctuation = ["।", ",", "!", "?"];
      const hindiNumerals = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];

      return words.map((w, idx) => {
        let word = w;
        // Occasional Devanagari numerals
        if (numbers && Math.random() < 0.12) {
          const num = hindiNumerals[Math.floor(Math.random() * 10)] + hindiNumerals[Math.floor(Math.random() * 10)];
          word = num;
        }
        // Occasional punctuation (danda or comma)
        if (punctuation && !/^[०-९]+$/.test(word) && Math.random() < 0.2) {
          const p = hindiPunctuation[Math.floor(Math.random() * hindiPunctuation.length)];
          word = word + p;
        }
        return word;
      });
    }

    const baseList = wordPool === "english1000" ? ENGLISH_1000 : ENGLISH_200;
    const words = [];
    const punctuationMarks = [".", ",", "!", "?", ";", ":", "-", '"', "'"];

    for (let i = 0; i < count; i++) {
      let word = baseList[Math.floor(Math.random() * baseList.length)];

      // Inject numbers randomly if enabled (about 1 in 8 words)
      if (numbers && Math.random() < 0.14) {
        word = String(Math.floor(Math.random() * 900) + 10);
      }

      // Inject punctuation if enabled
      if (punctuation && !/^\d+$/.test(word)) {
        if (Math.random() < 0.2) {
          word = word.charAt(0).toUpperCase() + word.slice(1);
        }
        if (Math.random() < 0.25) {
          const mark = punctuationMarks[Math.floor(Math.random() * punctuationMarks.length)];
          word = word + mark;
        }
      }

      words.push(word);
    }

    return words;
  }
}
