/**
 * FairTyper - Dedicated Input Pipeline & IME Coordinator
 * Pure Frontend Architecture. Zero Backend Dependencies.
 *
 * Coordinates compositionstart, compositionupdate, compositionend, beforeinput,
 * input, keydown, and paste across desktop, Android Gboard, iOS virtual keyboard,
 * Inscript keyboards, and external OTG/Bluetooth physical keyboards.
 */

import { UnicodeGrapheme } from "./unicode-grapheme.js";

export class InputPipeline {
  /**
   * @param {Object} options
   * @param {HTMLInputElement} options.hiddenInput - Captured text input element
   * @param {Function} options.onCommitText - Callback when text is committed: (text: string) => void
   * @param {Function} options.onBackspace - Callback on backspace: (wordDelete: boolean) => void
   * @param {Function} options.onSpace - Callback on spacebar: () => void
   * @param {Function} options.onCompositionUpdate - Optional callback for live composition preview
   * @param {Function} options.isModalOpen - Function returning boolean if a modal dialog is open
   * @param {Function} options.isSessionActive - Function returning boolean if session is running or paused
   * @param {Function} options.getExpectedGrapheme - Optional accessor for current expected grapheme in active word
   */
  constructor(options = {}) {
    this.hiddenInput = options.hiddenInput;
    this.onCommitText = options.onCommitText || (() => {});
    this.onBackspace = options.onBackspace || (() => {});
    this.onSpace = options.onSpace || (() => {});
    this.onCompositionUpdate = options.onCompositionUpdate || (() => {});
    this.isModalOpen = options.isModalOpen || (() => false);
    this.isSessionActive = options.isSessionActive || (() => true);
    this.getExpectedGrapheme = options.getExpectedGrapheme || (() => null);

    // IME Composition State
    this.isComposing = false;
    this.compositionText = "";
    this._awaitingCompositionInput = false;
    this._compositionCommittedText = "";

    // Physical key deduplication state (event-lifecycle state, strictly non-time-based)
    this._pendingPhysicalKeyHandled = false;
    this._pendingPhysicalKey = "";
    this._pendingPhysicalBackspace = false;

    // Inscript / Sequential Grapheme Accumulator
    this.pendingGrapheme = "";

    // Attachment lifecycle state
    this._isAttached = false;
  }

  /**
   * Safe focus on hidden input without stealing focus from modals or causing layout scrolling
   */
  focusSafely() {
    if (this.isModalOpen()) return;
    const active = document.activeElement;
    if (
      active &&
      active !== this.hiddenInput &&
      (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)
    ) {
      return;
    }
    if (!this.hiddenInput) return;
    try {
      this.hiddenInput.focus({ preventScroll: true });
    } catch (_) {}
  }

  /**
   * Maintain a non-empty buffer in hidden input so mobile virtual keyboards (e.g. Gboard)
   * reliably fire deleteContentBackward on backspace without input disabling.
   */
  resetHiddenInputValue() {
    if (!this.hiddenInput) return;
    this.hiddenInput.value = "  ";
    if (typeof this.hiddenInput.setSelectionRange === "function") {
      try {
        this.hiddenInput.setSelectionRange(2, 2);
      } catch (_) {}
    }
  }

  /**
   * Attach all DOM event listeners to hiddenInput and window
   */
  attach() {
    if (this._isAttached) return;
    this._isAttached = true;

    this._keydownHandler = (e) => this.handleKeyDown(e);
    this._compositionStartHandler = (e) => this.handleCompositionStart(e);
    this._compositionUpdateHandler = (e) => this.handleCompositionUpdate(e);
    this._compositionEndHandler = (e) => this.handleCompositionEnd(e);
    this._beforeInputHandler = (e) => this.handleBeforeInput(e);
    this._inputHandler = (e) => this.handleInput(e);
    this._pasteHandler = (e) => this.handlePaste(e);
    this._blurHandler = () => this.flushPendingGrapheme();

    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("keydown", this._keydownHandler);
    }

    if (this.hiddenInput) {
      this.hiddenInput.addEventListener("compositionstart", this._compositionStartHandler);
      this.hiddenInput.addEventListener("compositionupdate", this._compositionUpdateHandler);
      this.hiddenInput.addEventListener("compositionend", this._compositionEndHandler);
      this.hiddenInput.addEventListener("beforeinput", this._beforeInputHandler);
      this.hiddenInput.addEventListener("input", this._inputHandler);
      this.hiddenInput.addEventListener("paste", this._pasteHandler);
      this.hiddenInput.addEventListener("blur", this._blurHandler);
      this.resetHiddenInputValue();
    }
  }

  /**
   * Remove DOM event listeners cleanly to prevent memory leaks
   */
  detach() {
    if (!this._isAttached) return;
    this._isAttached = false;

    if (typeof window !== "undefined" && typeof window.removeEventListener === "function" && this._keydownHandler) {
      window.removeEventListener("keydown", this._keydownHandler);
    }

    if (this.hiddenInput) {
      if (this._compositionStartHandler) this.hiddenInput.removeEventListener("compositionstart", this._compositionStartHandler);
      if (this._compositionUpdateHandler) this.hiddenInput.removeEventListener("compositionupdate", this._compositionUpdateHandler);
      if (this._compositionEndHandler) this.hiddenInput.removeEventListener("compositionend", this._compositionEndHandler);
      if (this._beforeInputHandler) this.hiddenInput.removeEventListener("beforeinput", this._beforeInputHandler);
      if (this._inputHandler) this.hiddenInput.removeEventListener("input", this._inputHandler);
      if (this._pasteHandler) this.hiddenInput.removeEventListener("paste", this._pasteHandler);
      if (this._blurHandler) this.hiddenInput.removeEventListener("blur", this._blurHandler);
    }

    this._keydownHandler = null;
    this._compositionStartHandler = null;
    this._compositionUpdateHandler = null;
    this._compositionEndHandler = null;
    this._beforeInputHandler = null;
    this._inputHandler = null;
    this._pasteHandler = null;
    this._blurHandler = null;
  }

  // --------------------------------------------------------------------------
  // IME Composition Lifecycle
  // --------------------------------------------------------------------------

  handleCompositionStart(e) {
    if (this.isModalOpen()) return;
    this.isComposing = true;
    this.compositionText = "";
    this.flushPendingGrapheme();
    this.onCompositionUpdate(this.compositionText);
  }

  handleCompositionUpdate(e) {
    if (this.isModalOpen()) return;
    this.compositionText = e.data || "";
    // Rule: Never count intermediate composition updates as final typed characters.
    this.onCompositionUpdate(this.compositionText);
  }

  handleCompositionEnd(e) {
    if (this.isModalOpen()) return;
    this.isComposing = false;
    const committed = e.data !== undefined && e.data !== null ? e.data : "";
    this.compositionText = "";
    this.onCompositionUpdate("");

    // Composition cancellation check: empty data means composition was cancelled/discarded
    if (!committed) {
      this._awaitingCompositionInput = false;
      this._compositionCommittedText = "";
      this.resetHiddenInputValue();
      return;
    }

    // Set discrete state flag for the immediately following input event from this composition
    this._awaitingCompositionInput = true;
    this._compositionCommittedText = committed;

    this.processCommittedText(committed);
    this.resetHiddenInputValue();
  }

  // --------------------------------------------------------------------------
  // Input & BeforeInput Events
  // --------------------------------------------------------------------------

  handleBeforeInput(e) {
    // If browser is actively composing, ignore beforeinput
    if (e.isComposing || this.isComposing || e.inputType === "insertCompositionText") {
      return;
    }
  }

  handleInput(e) {
    if (this.isModalOpen()) return;

    // 1. If currently in composition, ignore intermediate updates
    if (e.isComposing || this.isComposing || e.inputType === "insertCompositionText") {
      return;
    }

    // 2. Backspace / Deletion Events
    if (e.inputType === "deleteContentBackward") {
      // Deduplicate against physical Backspace keydown that already executed
      if (this._pendingPhysicalBackspace) {
        this._pendingPhysicalBackspace = false;
        this.resetHiddenInputValue();
        return;
      }
      this.handleBackspaceAction(false);
      this.resetHiddenInputValue();
      return;
    }

    if (e.inputType === "deleteWordBackward") {
      if (this._pendingPhysicalBackspace) {
        this._pendingPhysicalBackspace = false;
        this.resetHiddenInputValue();
        return;
      }
      this.handleBackspaceAction(true);
      this.resetHiddenInputValue();
      return;
    }

    if (
      e.inputType === "deleteSoftLineBackward" ||
      e.inputType === "deleteHardLineBackward" ||
      e.inputType === "deleteContentForward"
    ) {
      this._pendingPhysicalBackspace = false;
      this.handleBackspaceAction(true);
      this.resetHiddenInputValue();
      return;
    }

    // 3. Text Insertion Events (insertText, insertFromComposition, or untyped virtual input)
    if (e.inputType === "insertText" || e.inputType === "insertFromComposition" || !e.inputType) {
      const inputData = e.data !== undefined && e.data !== null ? e.data : (this.hiddenInput?.value?.trim() || "");
      if (!inputData) {
        this.resetHiddenInputValue();
        return;
      }

      // A. Check duplicate completion event from compositionend
      if (
        this._awaitingCompositionInput &&
        (e.inputType === "insertFromComposition" || this._compositionCommittedText === inputData)
      ) {
        this._awaitingCompositionInput = false;
        this._compositionCommittedText = "";
        this.resetHiddenInputValue();
        return;
      }
      this._awaitingCompositionInput = false;
      this._compositionCommittedText = "";

      // B. Check duplicate input event following physical keydown
      if (this._pendingPhysicalKeyHandled && this._pendingPhysicalKey === inputData) {
        this._pendingPhysicalKeyHandled = false;
        this._pendingPhysicalKey = "";
        this.resetHiddenInputValue();
        return;
      }
      this._pendingPhysicalKeyHandled = false;
      this._pendingPhysicalKey = "";

      this.processCommittedText(inputData);
      this.resetHiddenInputValue();
      return;
    }

    this.resetHiddenInputValue();
  }

  // --------------------------------------------------------------------------
  // Physical Keyboard Handling (Desktop, Bluetooth, OTG)
  // --------------------------------------------------------------------------

  handleKeyDown(e) {
    // Ignore input if user is in another input/textarea or dialog
    const active = document.activeElement;
    if (
      (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.isContentEditable) &&
      e.target !== this.hiddenInput
    ) {
      return;
    }
    if (
      active &&
      active !== this.hiddenInput &&
      (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)
    ) {
      return;
    }
    if (this.isModalOpen()) return;

    // Ignore composition and legacy IME keycode 229 from virtual keyboards on keydown
    if (e.isComposing || this.isComposing || e.keyCode === 229 || e.key === "Unidentified") {
      return;
    }

    // Modifier combinations (Ctrl+K, Ctrl+Backspace, etc.)
    if (e.ctrlKey || e.metaKey) {
      if (e.key === "Backspace") {
        this._pendingPhysicalBackspace = true;
        this.focusSafely();
        this.handleBackspaceAction(true);
        return;
      }
      return; // Leave browser/app hotkeys unaffected
    }

    // Physical Backspace
    if (e.key === "Backspace") {
      this._pendingPhysicalBackspace = true;
      this.focusSafely();
      this.handleBackspaceAction(e.altKey);
      return;
    }

    // Physical Spacebar
    if (e.key === " ") {
      e.preventDefault();
      this._pendingPhysicalKey = " ";
      this._pendingPhysicalKeyHandled = true;
      this.focusSafely();
      this.flushPendingGrapheme();
      this.onSpace();
      return;
    }

    // Printable single character or Unicode character (English, Hindi Inscript, punctuation)
    if (e.key.length === 1 || UnicodeGrapheme.isDevanagari(e.key)) {
      e.preventDefault();
      this._pendingPhysicalKey = e.key;
      this._pendingPhysicalKeyHandled = true;
      this.focusSafely();
      this.processSingleKey(e.key);
    }
  }

  // --------------------------------------------------------------------------
  // Clipboard Paste Handling
  // --------------------------------------------------------------------------

  handlePaste(e) {
    e.preventDefault();
    if (this.isModalOpen()) return;

    const pastedText = (e.clipboardData || window.clipboardData)?.getData("text") || "";
    if (pastedText) {
      this.flushPendingGrapheme();
      this.processCommittedText(pastedText);
    }
    this.resetHiddenInputValue();
  }

  // --------------------------------------------------------------------------
  // Core Text Processing & Grapheme Assembly
  // --------------------------------------------------------------------------

  /**
   * Process a single character keystroke (handles direct English and Inscript Devanagari)
   * @param {string} char
   */
  processSingleKey(char) {
    const expected = this.getExpectedGrapheme();

    // 1. If English or no expected grapheme, or char exactly matches expected grapheme
    if (!UnicodeGrapheme.isDevanagari(char) && !UnicodeGrapheme.isDevanagari(expected || "")) {
      this.flushPendingGrapheme();
      this.onCommitText(char);
      return;
    }

    // 2. Devanagari Inscript multi-keystroke composition
    const candidate = this.pendingGrapheme + char;

    if (expected && candidate === expected) {
      // Exactly matches expected Devanagari grapheme (e.g. 'क' + 'ि' = 'कि')
      this.pendingGrapheme = "";
      this.onCommitText(candidate);
      return;
    }

    if (expected && expected.startsWith(candidate)) {
      // Candidate is a valid prefix of expected grapheme (e.g. user typed 'क' on Inscript for 'कि')
      this.pendingGrapheme = candidate;
      return;
    }

    // If candidate is a combining mark (matra, virama, nukta), it must attach to pending buffer
    if (UnicodeGrapheme.isCombiningMark(char) && this.pendingGrapheme) {
      this.pendingGrapheme = candidate;
      return;
    }

    // Otherwise, previous pending buffer is emitted and new char starts next grapheme
    this.flushPendingGrapheme();

    // Check if the single char matches or is a prefix of expected grapheme
    const newExpected = this.getExpectedGrapheme();
    if (newExpected && char !== newExpected && newExpected.startsWith(char)) {
      this.pendingGrapheme = char;
    } else {
      this.onCommitText(char);
    }
  }

  /**
   * Process a committed string (can contain multiple graphemes or words from IME or paste)
   * @param {string} text
   */
  processCommittedText(text) {
    if (!text) return;
    this.flushPendingGrapheme();

    // Segment input into indivisible graphemes
    const graphemes = UnicodeGrapheme.segment(text);

    for (const g of graphemes) {
      if (g === " " || g === "\n" || g === "\r" || g === "\t") {
        this.onSpace();
      } else {
        this.onCommitText(g);
      }
    }
  }

  /**
   * Handle backspace action, checking pending grapheme buffer first
   * @param {boolean} wordDelete
   */
  handleBackspaceAction(wordDelete = false) {
    if (this.pendingGrapheme) {
      this.pendingGrapheme = "";
      return;
    }
    this.onBackspace(wordDelete);
  }

  /**
   * Flush any accumulated pending grapheme to the typing engine
   */
  flushPendingGrapheme() {
    if (this.pendingGrapheme) {
      const g = this.pendingGrapheme;
      this.pendingGrapheme = "";
      this.onCommitText(g);
    }
  }

  /**
   * Reset all pipeline state (called on new test, restart, etc.)
   */
  reset() {
    this.isComposing = false;
    this.compositionText = "";
    this._awaitingCompositionInput = false;
    this._compositionCommittedText = "";
    this._pendingPhysicalKeyHandled = false;
    this._pendingPhysicalKey = "";
    this._pendingPhysicalBackspace = false;
    this.pendingGrapheme = "";
    this.resetHiddenInputValue();
  }
}
