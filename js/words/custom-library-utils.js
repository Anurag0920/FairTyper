/**
 * FairTyper - Custom Text Studio & Personal Library Utilities (Phase 9)
 * Pure helper functions for passage analysis, language detection,
 * reading length, filtering/sorting, and UTF-8 .txt import/export.
 * Zero DOM or backend dependencies.
 */

import { UnicodeGrapheme } from "../engine/unicode-grapheme.js";

/**
 * Normalize line endings cleanly while preserving paragraph breaks, spacing, and Unicode.
 * @param {string} rawText
 * @returns {string}
 */
export function normalizeLineEndings(rawText) {
  return String(rawText || "").replace(/\r\n?/g, "\n");
}

/**
 * Compute deterministic lightweight FNV-1a hash for passage deduplication.
 * @param {string} text
 * @returns {string}
 */
export function computeContentHash(text) {
  const normalized = normalizeLineEndings(text).trim();
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `h_${(hash >>> 0).toString(16)}_${normalized.length}`;
}

/**
 * Analyze a custom passage (counts, language classification, approximate reading length).
 * Uses UnicodeGrapheme.classifyText so English, Hindi Devanagari, and Mixed passages are accurately labeled.
 *
 * @param {string} rawText
 * @param {string} [selectedLanguage="auto"] - 'auto' | 'en' | 'hi' | 'mixed'
 * @returns {{
 *   text: string,
 *   detectedLanguage: 'en' | 'hi' | 'mixed',
 *   language: 'en' | 'hi' | 'mixed',
 *   wordCount: number,
 *   charCount: number,
 *   graphemeCount: number,
 *   paragraphCount: number,
 *   readingMinutes: number,
 *   readingLabel: string,
 *   contentHash: string
 * }}
 */
export function analyzeCustomPassage(rawText, selectedLanguage = "auto") {
  const text = normalizeLineEndings(rawText);
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(w => w.length > 0) : [];
  const wordCount = words.length;
  const charCount = text.length;
  const graphemeCount = trimmed ? UnicodeGrapheme.segment(text).length : 0;

  const paragraphs = trimmed
    ? trimmed.split(/\n+/).map(p => p.trim()).filter(p => p.length > 0)
    : [];
  const paragraphCount = paragraphs.length;

  const classification = UnicodeGrapheme.classifyText(trimmed);
  const detectedLanguage = classification.language;
  const language = ["en", "hi", "mixed"].includes(selectedLanguage)
    ? selectedLanguage
    : detectedLanguage;

  // Average reading pace ~180 WPM (slightly conservative for Hindi/technical reading)
  const readingMinutes = wordCount > 0 ? Math.max(1, Math.ceil(wordCount / 180)) : 0;
  const readingLabel = wordCount === 0
    ? "0 min read"
    : (wordCount < 90 ? "< 1 min read" : `~${readingMinutes} min read`);

  const contentHash = computeContentHash(text);

  return {
    text,
    detectedLanguage,
    language,
    wordCount,
    charCount,
    graphemeCount,
    paragraphCount,
    readingMinutes,
    readingLabel,
    contentHash
  };
}

/**
 * Derive a clean fallback title from the first few words of a passage if user left title blank.
 * @param {string} rawText
 * @returns {string}
 */
export function generateDefaultTitle(rawText) {
  const firstLine = normalizeLineEndings(rawText)
    .split("\n")
    .map(l => l.trim())
    .find(l => l.length > 0) || "";
  if (!firstLine) return "Untitled Passage";
  const words = firstLine.split(/\s+/).slice(0, 6).join(" ");
  return words.length > 48 ? `${words.slice(0, 45).trim()}...` : words;
}

/**
 * Format timestamp nicely for Personal Text Library display.
 * @param {number} timestampMs
 * @returns {string}
 */
export function formatLibraryDate(timestampMs) {
  if (!timestampMs || isNaN(Number(timestampMs))) return "Today";
  try {
    return new Date(Number(timestampMs)).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  } catch (_) {
    return new Date(Number(timestampMs)).toISOString().slice(0, 10);
  }
}

/**
 * Filter and sort saved passages cleanly without mutating the source array.
 *
 * @param {Object[]} passages
 * @param {{ search?: string, language?: string, sort?: 'recent_added' | 'recent_used' }} [options]
 * @returns {Object[]}
 */
export function filterAndSortPassages(passages = [], options = {}) {
  const {
    search = "",
    language = "all",
    sort = "recent_added"
  } = options;

  const q = String(search || "").trim().toLowerCase();

  const filtered = (Array.isArray(passages) ? passages : []).filter(p => {
    if (!p || typeof p.text !== "string") return false;
    if (language && language !== "all" && p.language !== language) {
      return false;
    }
    if (q) {
      const titleMatch = String(p.title || "").toLowerCase().includes(q);
      const textMatch = p.text.toLowerCase().includes(q);
      if (!titleMatch && !textMatch) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (sort === "recent_used") {
      const ua = Number(a.lastUsedAt || a.updatedAt || a.createdAt || 0);
      const ub = Number(b.lastUsedAt || b.updatedAt || b.createdAt || 0);
      if (ub !== ua) return ub - ua;
    }
    const ca = Number(a.createdAt || a.id || 0);
    const cb = Number(b.createdAt || b.id || 0);
    return cb - ca;
  });
}

/**
 * Validate a local .txt file import cleanly, handling empty/unsupported/duplicate files.
 *
 * @param {string} filename
 * @param {string} content
 * @param {Object[]} [existingPassages=[]]
 * @returns {{
 *   ok: boolean,
 *   error?: string,
 *   isDuplicate?: boolean,
 *   duplicatePassage?: Object,
 *   cleanText?: string,
 *   suggestedTitle?: string
 * }}
 */
export function validateTxtImport(filename, content, existingPassages = [], fileSizeBytes = null) {
  const MAX_BYTES = 2 * 1024 * 1024;
  if (typeof fileSizeBytes === "number" && fileSizeBytes > MAX_BYTES) {
    return {
      ok: false,
      error: "File is too large (maximum 2 MB for plain text passages)."
    };
  }

  const name = String(filename || "").trim();
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "";
  if (ext && ext !== ".txt") {
    return {
      ok: false,
      error: `Unsupported file format (${ext}). Please import a plain UTF-8 .txt file.`
    };
  }

  if (typeof content !== "string" || content.replace(/[\uFEFF\s]/g, "").length === 0) {
    return {
      ok: false,
      error: "The selected file is empty. Please choose a .txt file with readable text."
    };
  }

  if (content.length > 500000) {
    return {
      ok: false,
      error: "Text exceeds maximum supported length (500,000 characters)."
    };
  }

  // Strip optional UTF-8 BOM and check for binary/null bytes
  const withoutBom = content.charCodeAt(0) === 0xFEFF ? content.slice(1) : content;
  if (/\u0000/.test(withoutBom)) {
    return {
      ok: false,
      error: "This file appears to be binary rather than UTF-8 plain text."
    };
  }

  const cleanText = normalizeLineEndings(withoutBom);
  const hash = computeContentHash(cleanText);
  const duplicate = (existingPassages || []).find(p =>
    (p.contentHash && p.contentHash === hash) ||
    normalizeLineEndings(p.text || "").trim() === cleanText.trim()
  );

  const baseName = name.replace(/\.txt$/i, "").trim();
  const suggestedTitle = baseName || generateDefaultTitle(cleanText);

  if (duplicate) {
    return {
      ok: false,
      isDuplicate: true,
      duplicatePassage: duplicate,
      cleanText,
      suggestedTitle,
      error: `This passage already exists in your library as "${duplicate.title}".`
    };
  }

  return {
    ok: true,
    cleanText,
    suggestedTitle
  };
}

/**
 * Prepare a UTF-8 .txt export filename and exact content payload for a saved passage.
 * @param {Object} passage
 * @returns {{ filename: string, content: string, mimeType: string }}
 */
export function buildTxtExportPayload(passage) {
  const title = String(passage?.title || "fairtyper-passage").trim();
  const safeBase = title
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60) || "fairtyper-passage";

  return {
    filename: `${safeBase}.txt`,
    content: normalizeLineEndings(passage?.text || ""),
    mimeType: "text/plain;charset=utf-8"
  };
}
