import { PrecisionTimer } from "./timer.js";
import { RhythmTracker } from "./rhythm-tracker.js";
import { WordGenerator } from "../words/word-generator.js";
import { UnicodeGrapheme } from "./unicode-grapheme.js";

/**
 * FairTyper - Core Typing State Machine & Metrics Engine
 */
export class TypingEngine {
  constructor(options = {}) {
    this.wordsContainer = options.wordsContainer;
    this.caretManager = options.caretManager;
    this.soundSynth = options.soundSynth;
    this.musicalEngine = options.musicalEngine || null;
    this.onStateChange = options.onStateChange || (() => {});
    this.onTick = options.onTick || (() => {});
    this.onFinish = options.onFinish || (() => {});
    this.onKeyTyped = options.onKeyTyped || (() => {});

    // Engine settings
    this.settings = options.settings || {};

    // State
    this.state = "idle"; // 'idle' | 'running' | 'paused' | 'finished'
    this.words = [];
    this.wordGraphemes = [];
    this.quoteAuthor = null;
    this.currentWordIndex = 0;
    this.currentCharIndex = 0;
    this.mode = "time"; // 'time' | 'words' | 'quote' | 'zen' | 'custom' | 'code' | 'weak_keys'
    this.modeParam = 30;
    this.isUntimed = false;

    // Metric tracking
    // 1. Raw Keystroke Activity (historical evaluation counts)
    this.totalKeystrokes = 0;
    this.correctKeystrokes = 0;
    this.incorrectKeystrokes = 0;
    this.extraCharacters = 0;
    this.missedCharacters = 0;
    this.keyErrors = {}; // { 'e': 2, 'a': 1 }
    this.missedWords = []; // [ { expected: 'hello', typed: 'helo' } ]

    // 2. Net Text Progress (currently valid characters in the document)
    this.currentCorrectChars = 0;

    // 3. Accepted Key Actions (for KPM - characters, spaces, and backspaces)
    this.acceptedKeyEvents = 0;

    // 4. Rhythm & Latency Tracker (Inter-key intervals, median, burstiness)
    this.rhythmTracker = new RhythmTracker();

    // 5. Per-second Interval Velocity Tracking (for Consistency & Chart)
    this.wpmTimeline = []; // [ { second, wpm, rawWpm, errors } ]
    this.lastRecordedSecond = 0;
    this.errorsThisSecond = 0;
    this.intervalCorrectChars = 0;
    this.intervalKeystrokes = 0;
    this.intervalErrors = 0;

    // 6. Bilingual & Hindi Akshara Metrics State (Phase 5.2)
    this.language = "en"; // 'en' | 'hi' | 'mixed'
    this.classification = { language: "en", hasHindi: false, hasEnglish: true };
    this.currentCorrectHindiAksharas = 0;
    this.currentCorrectHindiGraphemes = 0;
    this.correctHindiUnits = 0;
    this.incorrectHindiUnits = 0;
    this.missedHindiUnits = 0;
    this.currentCorrectEnglishChars = 0;
    this.correctEnglishKeystrokes = 0;
    this.incorrectEnglishKeystrokes = 0;
    this.missedEnglishChars = 0;

    // High precision timer
    this.timer = null;
  }

  /**
   * Return currently expected grapheme cluster in the active word
   * @returns {string|null}
   */
  getExpectedGrapheme() {
    const graphemes = this.getWordGraphemes(this.currentWordIndex);
    return (graphemes && graphemes[this.currentCharIndex]) || null;
  }

  /**
   * Return graphemes for a given word index (cached)
   * @param {number} wordIndex
   * @returns {string[]}
   */
  getWordGraphemes(wordIndex) {
    if (!this.wordGraphemes) this.wordGraphemes = [];
    if (!this.wordGraphemes[wordIndex]) {
      const wStr = this.words[wordIndex] || "";
      this.wordGraphemes[wordIndex] = UnicodeGrapheme.segment(wStr);
    }
    return this.wordGraphemes[wordIndex];
  }

  /**
   * Initialize a new test with given words
   * @param {string[]} words
   * @param {Object} options
   */
  loadTest(words, options = {}) {
    this.words = words;
    this.wordGraphemes = this.words.map(w => UnicodeGrapheme.segment(w));
    this.quoteAuthor = options.quoteAuthor || null;
    this.paragraphBreakAfter = options.paragraphBreakAfter instanceof Set
      ? options.paragraphBreakAfter
      : new Set(Array.isArray(options.paragraphBreakAfter) ? options.paragraphBreakAfter : []);
    this.mode = options.mode || "time";
    this.modeParam = options.modeParam !== undefined ? options.modeParam : 30;
    this.settings = options.settings || this.settings;
    this.isUntimed = (this.mode === "zen");

    // Classify language composition of active passage
    this.classification = UnicodeGrapheme.classifyText(this.words);
    this.language = options.language || this.classification.language;

    this.state = "idle";
    this.currentWordIndex = 0;
    this.currentCharIndex = 0;
    this.totalKeystrokes = 0;
    this.correctKeystrokes = 0;
    this.incorrectKeystrokes = 0;
    this.extraCharacters = 0;
    this.missedCharacters = 0;
    this.keyErrors = {};
    this.missedWords = [];
    this.currentCorrectChars = 0;
    this.acceptedKeyEvents = 0;
    this.wpmTimeline = [];
    this.lastRecordedSecond = 0;
    this.errorsThisSecond = 0;
    this.intervalCorrectChars = 0;
    this.intervalKeystrokes = 0;
    this.intervalErrors = 0;

    // Reset Hindi & Bilingual metric accumulators
    this.currentCorrectHindiAksharas = 0;
    this.currentCorrectHindiGraphemes = 0;
    this.correctHindiUnits = 0;
    this.incorrectHindiUnits = 0;
    this.missedHindiUnits = 0;
    this.currentCorrectEnglishChars = 0;
    this.correctEnglishKeystrokes = 0;
    this.incorrectEnglishKeystrokes = 0;
    this.missedEnglishChars = 0;

    // Reset rhythm tracker
    this.rhythmTracker.reset();
    if (this.musicalEngine) {
      this.musicalEngine.stopAllVoices();
    }

    // Build DOM representation
    this.renderWordsDOM();

    // Prepare timer (supports timed countdown in 'time' mode and timed custom practice)
    const timedCustomSeconds = (this.mode === "custom" && Number(this.modeParam) > 0) ? Number(this.modeParam) : 0;
    const isCountdown = this.mode === "time" || timedCustomSeconds > 0;
    const duration = this.mode === "time" ? (Number(this.modeParam) || 30) : timedCustomSeconds;

    if (this.timer) {
      this.timer.reset();
    }

    this.timer = new PrecisionTimer({
      duration,
      isCountdown,
      onTick: (timerState) => this.handleTimerTick(timerState),
      onFinish: () => this.finishTest()
    });

    // Reset container scroll & caret
    if (this.wordsContainer) {
      this.wordsContainer.scrollTop = 0;
    }
    this.updateCaret();
    this.onStateChange(this.state);
  }

  /**
   * Pause the active typing session (Task 1)
   */
  pause() {
    if (this.state !== "running") return;
    this.state = "paused";
    if (this.timer) this.timer.pause();
    if (this.rhythmTracker) this.rhythmTracker.pause();
    if (this.musicalEngine) this.musicalEngine.pause();
    if (this.caretManager) this.caretManager.hide();
    this.onStateChange(this.state);
  }

  /**
   * Resume the paused typing session (Task 1)
   */
  resume() {
    if (this.state !== "paused") return;
    this.state = "running";
    if (this.timer) this.timer.resume();
    if (this.rhythmTracker) this.rhythmTracker.resume();
    if (this.musicalEngine) this.musicalEngine.resume();
    if (this.caretManager) this.caretManager.show();
    this.updateCaret();
    this.onStateChange(this.state);
  }

  /**
   * Toggle between pause and resume
   */
  togglePause() {
    if (this.state === "running") this.pause();
    else if (this.state === "paused") this.resume();
  }

  /**
   * Dynamically generate and append more words for continuous untimed practice (Task 1)
   */
  appendMoreWords() {
    const lang = this.classification?.hasHindi ? "hi" : (this.settings.language || "en");
    const newWords = WordGenerator.generateBatch(30, {
      language: lang,
      punctuation: !!this.settings.punctuation,
      numbers: !!this.settings.numbers,
      wordPool: this.settings.wordPool || "english200",
      hindiDifficulty: this.settings.hindiDifficulty || "intermediate"
    });

    const frag = document.createDocumentFragment();
    const startIndex = this.words.length;

    newWords.forEach((wordStr, idx) => {
      const wIdx = startIndex + idx;
      this.words.push(wordStr);
      const graphemes = UnicodeGrapheme.segment(wordStr);
      this.wordGraphemes.push(graphemes);

      if (this.wordsContainer) {
        const wordDiv = document.createElement("div");
        wordDiv.className = "word";
        wordDiv.dataset.wordIndex = String(wIdx);

        for (let gIdx = 0; gIdx < graphemes.length; gIdx++) {
          const letterSpan = document.createElement("span");
          letterSpan.className = "letter";
          letterSpan.textContent = graphemes[gIdx];
          letterSpan.dataset.charIndex = String(gIdx);
          wordDiv.appendChild(letterSpan);
        }
        frag.appendChild(wordDiv);
      }
    });

    if (this.wordsContainer) {
      this.wordsContainer.appendChild(frag);
    }
  }

  /**
   * Render words and letters into DOM with spans
   */
  renderWordsDOM() {
    if (!this.wordsContainer) return;
    this.wordsContainer.innerHTML = "";

    const frag = document.createDocumentFragment();

    this.words.forEach((wordStr, wIdx) => {
      const wordDiv = document.createElement("div");
      wordDiv.className = "word";
      if (this.paragraphBreakAfter && this.paragraphBreakAfter.has(wIdx)) {
        wordDiv.classList.add("word-line-end");
      }
      wordDiv.dataset.wordIndex = String(wIdx);
      if (wIdx === 0) wordDiv.classList.add("active");

      const graphemes = this.getWordGraphemes(wIdx);
      for (let gIdx = 0; gIdx < graphemes.length; gIdx++) {
        const letterSpan = document.createElement("span");
        letterSpan.className = "letter";
        letterSpan.textContent = graphemes[gIdx];
        letterSpan.dataset.charIndex = String(gIdx);
        wordDiv.appendChild(letterSpan);
      }

      frag.appendChild(wordDiv);
    });

    this.wordsContainer.appendChild(frag);
  }

  /**
   * Start timer and transition to 'running' state on first typing activity
   * Supports both physical keydown and mobile virtual keyboard input events
   */
  _ensureRunning() {
    if (this.state === "idle") {
      this.state = "running";
      if (this.timer) {
        this.timer.start();
      }
      this.onStateChange(this.state);
    }
  }

  /**
   * Handle physical key input from user
   * @param {KeyboardEvent} e
   */
  handleKeyDown(e) {
    if (this.state === "finished") return;

    // In paused state, Escape resumes the session
    if (this.state === "paused") {
      if (e.key === "Escape") {
        e.preventDefault();
        this.resume();
      }
      return;
    }

    // Ignore standalone modifier keys
    if (["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab"].includes(e.key)) {
      return;
    }

    const currentWordStr = this.words[this.currentWordIndex] || "";
    const wordEl = this.wordsContainer.children[this.currentWordIndex];
    if (!wordEl) return;

    // 1. Backspace
    if (e.key === "Backspace") {
      e.preventDefault();
      this._ensureRunning();
      this.handleBackspace(e.ctrlKey || e.altKey);
      return;
    }

    // 2. Spacebar (submit current word)
    if (e.key === " ") {
      e.preventDefault();
      this._ensureRunning();
      this.handleSpacebar();
      return;
    }

    // 3. Regular printable character
    if (e.key.length === 1 || UnicodeGrapheme.isDevanagari(e.key)) {
      e.preventDefault();
      this._ensureRunning();
      this.handleCharacterInput(e.key);
    }
  }

  /**
   * Process letter/character keystroke
   * @param {string} inputChar
   */
  handleCharacterInput(inputChar) {
    if (this.state === "finished" || this.state === "paused") return;
    this._ensureRunning();

    const graphemes = this.getWordGraphemes(this.currentWordIndex);
    const wordEl = this.wordsContainer ? this.wordsContainer.children[this.currentWordIndex] : null;
    if (!wordEl) return;

    this.totalKeystrokes++;
    this.intervalKeystrokes++;
    this.acceptedKeyEvents++;
    this.rhythmTracker.recordKeystroke(performance.now());
    this.onKeyTyped(inputChar);

    // Typing beyond word boundary: append extra letter
    if (this.currentCharIndex >= graphemes.length) {
      this.extraCharacters++;
      this.incorrectKeystrokes++;
      this.errorsThisSecond++;
      this.intervalErrors++;

      const wordStr = this.words[this.currentWordIndex] || "";
      const isCurrentWordHindi = UnicodeGrapheme.isDevanagari(wordStr);
      if (isCurrentWordHindi) {
        this.incorrectHindiUnits++;
      } else {
        this.incorrectEnglishKeystrokes++;
      }

      const extraSpan = document.createElement("span");
      extraSpan.className = "letter letter-extra";
      extraSpan.textContent = inputChar;
      wordEl.appendChild(extraSpan);
      this.currentCharIndex++;

      if (this.soundSynth) {
        this.soundSynth.playError();
      }
      if (this.musicalEngine) {
        this.musicalEngine.playError(inputChar);
      }
      this.updateCaret();
      return;
    }

    // Normal character comparison
    const expectedChar = graphemes[this.currentCharIndex];
    const letterEl = wordEl.querySelector(`[data-char-index="${this.currentCharIndex}"]`);
    const isExpectedHindi = UnicodeGrapheme.isDevanagari(expectedChar);
    const isExpectedAkshara = UnicodeGrapheme.isAkshara(expectedChar);

    if (inputChar === expectedChar) {
      this.correctKeystrokes++;
      this.currentCorrectChars++;
      this.intervalCorrectChars++;

      if (isExpectedHindi) {
        this.correctHindiUnits++;
        this.currentCorrectHindiGraphemes++;
        if (isExpectedAkshara) {
          this.currentCorrectHindiAksharas++;
        }
      } else {
        this.correctEnglishKeystrokes++;
        this.currentCorrectEnglishChars++;
      }

      if (letterEl && !this.settings.blindMode) {
        letterEl.classList.add("letter-correct");
        letterEl.classList.remove("letter-incorrect");
      }
      if (this.soundSynth) {
        this.soundSynth.playKey(inputChar);
      }
      if (this.musicalEngine) {
        this.musicalEngine.playNote(inputChar, this.acceptedKeyEvents);
      }
    } else {
      this.incorrectKeystrokes++;
      this.errorsThisSecond++;
      this.intervalErrors++;
      this.keyErrors[expectedChar] = (this.keyErrors[expectedChar] || 0) + 1;

      if (isExpectedHindi) {
        this.incorrectHindiUnits++;
      } else {
        this.incorrectEnglishKeystrokes++;
      }

      if (letterEl && !this.settings.blindMode) {
        letterEl.classList.add("letter-incorrect");
        letterEl.classList.remove("letter-correct");
      }
      if (this.soundSynth) {
        this.soundSynth.playError();
      }
      if (this.musicalEngine) {
        this.musicalEngine.playError(inputChar);
      }
    }

    this.currentCharIndex++;

    // Check if Quote / Words mode reached the very end (Zen mode is untimed and endless)
    if (
      this.currentWordIndex === this.words.length - 1 &&
      this.currentCharIndex === graphemes.length
    ) {
      if (!this.isUntimed && this.mode !== "zen") {
        this.finishTest();
        return;
      }
    }

    this.updateCaret();
  }

  /**
   * Handle Backspace with confidence mode rules
   * @param {boolean} wordDelete - Ctrl+Backspace
   */
  handleBackspace(wordDelete = false) {
    if (this.state === "finished" || this.state === "paused") return;
    this._ensureRunning();

    this.acceptedKeyEvents++;
    this.rhythmTracker.recordKeystroke(performance.now());

    // Confidence mode check
    if (this.settings.confidenceMode === "max") {
      return; // Cannot backspace at all
    }

    const wordEl = this.wordsContainer.children[this.currentWordIndex];
    if (!wordEl) return;

    if (this.currentCharIndex === 0) {
      // In 'on' confidence mode: cannot go back to previous word
      if (this.settings.confidenceMode === "on") return;

      // Allow backspacing to previous word if not first word
      if (this.currentWordIndex > 0) {
        wordEl.classList.remove("active");
        this.currentWordIndex--;
        const prevWordEl = this.wordsContainer.children[this.currentWordIndex];
        prevWordEl.classList.add("active");

        // If the previous word had no errors, its space was credited to currentCorrectChars.
        // Returning to that word undos the trailing space credit.
        const hadError = prevWordEl.querySelector(".letter-incorrect, .letter-extra, .letter-missed") || prevWordEl.classList.contains("word-error");
        if (!hadError) {
          this.currentCorrectChars = Math.max(0, this.currentCorrectChars - 1);
          const prevWordStr = this.words[this.currentWordIndex] || "";
          if (!UnicodeGrapheme.isDevanagari(prevWordStr)) {
            this.currentCorrectEnglishChars = Math.max(0, this.currentCorrectEnglishChars - 1);
          }
        }
        prevWordEl.classList.remove("word-error");

        // Set char index to end of previous word
        this.currentCharIndex = prevWordEl.children.length;
        this.updateCaret();
        this.scrollIfNeeded();
      }
      return;
    }

    const steps = wordDelete ? this.currentCharIndex : 1;

    for (let i = 0; i < steps; i++) {
      if (this.currentCharIndex <= 0) break;

      this.currentCharIndex--;
      const targetChild = wordEl.children[this.currentCharIndex];

      if (targetChild) {
        if (targetChild.classList.contains("letter-extra")) {
          // Remove extra character
          wordEl.removeChild(targetChild);
          this.extraCharacters = Math.max(0, this.extraCharacters - 1);
        } else {
          // If deleting a character that was correct, decrement currentCorrectChars
          // to prevent backspace-retype Net WPM/APM inflation!
          if (targetChild.classList.contains("letter-correct")) {
            this.currentCorrectChars = Math.max(0, this.currentCorrectChars - 1);
            const charText = targetChild.textContent;
            if (UnicodeGrapheme.isDevanagari(charText)) {
              this.currentCorrectHindiGraphemes = Math.max(0, this.currentCorrectHindiGraphemes - 1);
              if (UnicodeGrapheme.isAkshara(charText)) {
                this.currentCorrectHindiAksharas = Math.max(0, this.currentCorrectHindiAksharas - 1);
              }
            } else {
              this.currentCorrectEnglishChars = Math.max(0, this.currentCorrectEnglishChars - 1);
            }
          }
          // Reset character state classes
          targetChild.classList.remove("letter-correct", "letter-incorrect", "letter-missed");
        }
      }
    }

    if (this.soundSynth) {
      this.soundSynth.playKey("Backspace");
    }
    if (this.musicalEngine) {
      this.musicalEngine.playBackspace(wordDelete);
    }

    this.updateCaret();
  }

  /**
   * Handle Spacebar to advance to the next word
   */
  handleSpacebar() {
    if (this.state === "finished" || this.state === "paused") return;
    this._ensureRunning();

    this.acceptedKeyEvents++;
    this.rhythmTracker.recordKeystroke(performance.now());

    const wordStr = this.words[this.currentWordIndex] || "";
    const graphemes = this.getWordGraphemes(this.currentWordIndex);
    const wordEl = this.wordsContainer ? this.wordsContainer.children[this.currentWordIndex] : null;
    if (!wordEl) return;

    // Count missed letters if user skipped before typing all letters
    if (this.currentCharIndex < graphemes.length) {
      const missed = graphemes.length - this.currentCharIndex;
      this.missedCharacters += missed;
      this.errorsThisSecond += missed;
      this.intervalErrors += missed;

      // Mark missed letters
      for (let i = this.currentCharIndex; i < graphemes.length; i++) {
        const missEl = wordEl.querySelector(`[data-char-index="${i}"]`);
        if (missEl && !this.settings.blindMode) {
          missEl.classList.add("letter-missed");
        }
        const expChar = graphemes[i];
        this.keyErrors[expChar] = (this.keyErrors[expChar] || 0) + 1;
        if (UnicodeGrapheme.isDevanagari(expChar)) {
          this.missedHindiUnits++;
        } else {
          this.missedEnglishChars++;
        }
      }
    }

    // Check if word had any errors (incorrect letter, extra letter, or missed letter)
    const hasError = wordEl.querySelector(".letter-incorrect, .letter-extra, .letter-missed");
    const isWordHindi = UnicodeGrapheme.isDevanagari(wordStr);

    if (hasError) {
      wordEl.classList.add("word-error");
      this.missedWords.push({
        expected: wordStr,
        typed: Array.from(wordEl.children).map(c => c.textContent).join("")
      });
      // Word had errors: space counts as evaluation attempt, but an incorrect submission
      this.incorrectKeystrokes++;
      this.errorsThisSecond++;
      this.intervalErrors++;
      if (!isWordHindi) {
        this.incorrectEnglishKeystrokes++;
      }
    } else {
      // Space counted as correct keystroke and credited to current correct text progress
      this.correctKeystrokes++;
      this.currentCorrectChars++;
      this.intervalCorrectChars++;
      if (!isWordHindi) {
        this.correctEnglishKeystrokes++;
        this.currentCorrectEnglishChars++;
      }
    }

    this.totalKeystrokes++;
    this.intervalKeystrokes++;

    if (this.soundSynth) {
      this.soundSynth.playKey(" ");
    }
    if (this.musicalEngine) {
      this.musicalEngine.playNote(" ", this.acceptedKeyEvents);
    }

    wordEl.classList.remove("active");
    this.currentWordIndex++;

    // Continuous word generation for Untimed / Zen practice (Task 1)
    if (this.isUntimed || this.mode === "zen") {
      if (this.currentWordIndex >= this.words.length - 15) {
        this.appendMoreWords();
      }
    } else {
      // Check if words mode or quote mode reached target
      if (this.currentWordIndex >= this.words.length) {
        this.finishTest();
        return;
      }
    }

    const nextWordEl = this.wordsContainer.children[this.currentWordIndex];
    if (nextWordEl) {
      nextWordEl.classList.add("active");
    }
    this.currentCharIndex = 0;

    this.updateCaret();
    this.scrollIfNeeded();
  }

  /**
   * Keep active word inside visible viewing area (dynamically adapting to mobile/desktop line heights)
   */
  scrollIfNeeded() {
    if (!this.wordsContainer) return;
    const wordEl = this.wordsContainer.children[this.currentWordIndex];
    if (!wordEl) return;

    const containerTop = this.wordsContainer.scrollTop;
    const wordOffsetTop = wordEl.offsetTop;
    const lineHeight = wordEl.offsetHeight || 44; // dynamically measured line height

    if (wordOffsetTop - containerTop > lineHeight * 1.5) {
      this.wordsContainer.scrollTo({
        top: wordOffsetTop - lineHeight,
        behavior: "smooth"
      });
    } else if (wordOffsetTop < containerTop) {
      this.wordsContainer.scrollTo({
        top: Math.max(0, wordOffsetTop - lineHeight),
        behavior: "smooth"
      });
    }
  }

  /**
   * Handle viewport resize or orientation change safely
   * Updates caret coordinates and active word scroll alignment without altering metrics or timers
   */
  handleResize() {
    if (this.state === "finished") return;
    this.updateCaret();
    this.scrollIfNeeded();
  }

  /**
   * Update Caret element position to current letter/word
   */
  updateCaret() {
    if (!this.caretManager) return;
    const wordEl = this.wordsContainer.children[this.currentWordIndex];
    if (!wordEl) {
      this.caretManager.hide();
      return;
    }

    this.caretManager.show();
    const letterEl = wordEl.children[this.currentCharIndex] || null;
    this.caretManager.updatePosition(letterEl, wordEl);
  }

  /**
   * Timer periodic tick
   */
  handleTimerTick(timerState) {
    const elapsed = timerState.elapsed || 0.001;
    const currentSecond = Math.floor(elapsed);

    // Compute live metrics (overall session pace so far)
    const minutes = Math.max(0.001, elapsed / 60);
    const liveWpm = Math.max(0, Math.round((this.currentCorrectChars / 5) / minutes));
    const liveRawWpm = Math.max(0, Math.round((this.totalKeystrokes / 5) / minutes));
    const liveCpm = minutes > 0 ? Math.max(0, Math.round(this.currentCorrectChars / minutes)) : 0;
    const liveKpm = minutes > 0 ? Math.max(0, Math.round(this.acceptedKeyEvents / minutes)) : 0;
    const totalEvaluationPoints = this.totalKeystrokes + this.missedCharacters;
    const liveAcc = totalEvaluationPoints > 0
      ? Math.max(0, Math.min(100, Math.round((this.correctKeystrokes / totalEvaluationPoints) * 100)))
      : 100;

    // Hindi live metrics
    const liveApm = Math.max(0, Math.round(this.currentCorrectHindiAksharas / minutes));
    const liveGpm = Math.max(0, Math.round(this.currentCorrectHindiGraphemes / minutes));
    const totalEvaluatedHindi = this.correctHindiUnits + this.incorrectHindiUnits + this.missedHindiUnits;
    const liveHindiAcc = totalEvaluatedHindi > 0
      ? Math.max(0, Math.min(100, Math.round((this.correctHindiUnits / totalEvaluatedHindi) * 100)))
      : 100;

    // Record per-second interval velocity at each whole second boundary
    if (currentSecond > this.lastRecordedSecond) {
      // 1-second interval: WPM = (intervalChars / 5) / (1 / 60) = intervalChars * 12
      const intervalNetWpm = Math.max(0, Math.round(this.intervalCorrectChars * 12));
      const intervalRawWpm = Math.max(0, Math.round(this.intervalKeystrokes * 12));

      this.wpmTimeline.push({
        second: currentSecond,
        wpm: intervalNetWpm,
        rawWpm: intervalRawWpm,
        errors: this.intervalErrors
      });

      this.lastRecordedSecond = currentSecond;
      this.errorsThisSecond = 0;
      this.intervalCorrectChars = 0;
      this.intervalKeystrokes = 0;
      this.intervalErrors = 0;
    }

    this.onTick({
      elapsed,
      remaining: timerState.remaining,
      displayTime: timerState.displayTime,
      liveWpm,
      liveRawWpm,
      liveCpm,
      liveKpm,
      liveAcc,
      liveApm,
      liveGpm,
      liveHindiAcc,
      isHindi: this.classification.hasHindi,
      isMixed: this.classification.language === "mixed",
      language: this.language,
      wordsCompleted: this.currentWordIndex,
      totalWords: this.words.length
    });
  }

  /**
   * Finalize test and calculate official metrics
   */
  finishTest() {
    if (this.state === "finished") return;
    this.state = "finished";
    if (this.timer) this.timer.stop();
    if (this.caretManager) this.caretManager.hide();

    const elapsed = Math.max(0.5, this.timer ? this.timer.getExactElapsed() : 1);
    const minutes = elapsed / 60;

    // Standard Typing Formulas:
    // Net WPM: Based strictly on currently correct characters in the text (prevents backspace inflation)
    const wpm = Math.max(0, Math.round((this.currentCorrectChars / 5) / minutes));
    // Raw WPM: Based on total raw keypresses (measures raw physical keystroke speed)
    const rawWpm = Math.max(0, Math.round((this.totalKeystrokes / 5) / minutes));

    // CPM (Characters Per Minute): Accepted net correct document progress per active minute (Task 2)
    const cpm = minutes > 0 ? Math.max(0, Math.round(this.currentCorrectChars / minutes)) : 0;

    // KPM (Keystrokes Per Minute): Accepted physical & virtual key actions (including backspaces) per active minute (Task 3)
    const kpm = minutes > 0 ? Math.max(0, Math.round(this.acceptedKeyEvents / minutes)) : 0;

    // Accuracy Policy:
    // Total Evaluation Points = total keystrokes typed + untyped/missed characters skipped
    // Successful Points = correctKeystrokes
    // Bounded between 0% and 100%; defaults to 100% on empty sessions.
    const totalEvaluationPoints = this.totalKeystrokes + this.missedCharacters;
    const accuracy = totalEvaluationPoints > 0
      ? Math.max(0, Math.min(100, Math.round((this.correctKeystrokes / totalEvaluationPoints) * 1000) / 10))
      : 100;

    // Consistency Metric Policy:
    // Calculated using the standard Coefficient of Variation (CV) on completed 1-second interval speeds:
    // CV = StandardDeviation(intervalSpeeds) / Mean(intervalSpeeds)
    // Consistency % = max(0, min(100, round(100 * (1 - CV))))
    // - Uses true per-interval speeds rather than cumulative running averages.
    // - Requires at least 3 completed 1-second intervals for statistical validity (tests < 3s default to 100%).
    // - If mean speed is 0, consistency is 0%.
    let consistency = 100;
    const intervalSpeeds = this.wpmTimeline.map(t => t.wpm);

    if (intervalSpeeds.length >= 3) {
      const mean = intervalSpeeds.reduce((a, b) => a + b, 0) / intervalSpeeds.length;
      if (mean > 0) {
        const variance = intervalSpeeds.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / intervalSpeeds.length;
        const stdDev = Math.sqrt(variance);
        const cv = stdDev / mean;
        consistency = Math.max(0, Math.min(100, Math.round(100 * (1 - cv))));
      } else {
        consistency = 0;
      }
    } else {
      consistency = 100;
    }

    // Inter-Key Interval & Cadence Rhythm Metrics (Task 4)
    const rhythm = this.rhythmTracker ? this.rhythmTracker.getSummary() : {
      count: 0,
      mean: 0,
      median: 0,
      min: 0,
      max: 0,
      stdDev: 0,
      burstiness: 0,
      rhythmScore: 100
    };

    // Hindi Akshara & Grapheme Metrics (Phase 5.2)
    // APM: Correct Hindi akshara units / active minutes
    // GPM: Correct Hindi grapheme clusters / active minutes
    const apm = minutes > 0 ? Math.max(0, Math.round(this.currentCorrectHindiAksharas / minutes)) : 0;
    const gpm = minutes > 0 ? Math.max(0, Math.round(this.currentCorrectHindiGraphemes / minutes)) : 0;
    const totalEvaluatedHindi = this.correctHindiUnits + this.incorrectHindiUnits + this.missedHindiUnits;
    const hindiAccuracy = totalEvaluatedHindi > 0
      ? Math.max(0, Math.min(100, Math.round((this.correctHindiUnits / totalEvaluatedHindi) * 1000) / 10))
      : 100;
    const hindiErrorRate = totalEvaluatedHindi > 0
      ? Math.max(0, Math.min(100, Math.round((this.incorrectHindiUnits / totalEvaluatedHindi) * 1000) / 10))
      : 0;

    // English metrics in mixed text
    const totalEvaluatedEnglish = this.correctEnglishKeystrokes + this.incorrectEnglishKeystrokes + this.missedEnglishChars;
    const englishAccuracy = totalEvaluatedEnglish > 0
      ? Math.max(0, Math.min(100, Math.round((this.correctEnglishKeystrokes / totalEvaluatedEnglish) * 1000) / 10))
      : 100;
    const englishWpm = minutes > 0 ? Math.max(0, Math.round((this.currentCorrectEnglishChars / 5) / minutes)) : 0;

    // Clear lingering typing note voices before victory sound so they don't clash
    if (this.musicalEngine) {
      this.musicalEngine.stopAllVoices();
    }

    if (this.soundSynth) {
      this.soundSynth.playVictory();
    }
    if (this.musicalEngine) {
      this.musicalEngine.playCompletionChord();
    }

    const resultPayload = {
      wpm,
      rawWpm,
      cpm,
      kpm,
      accuracy,
      consistency,
      rhythm,
      duration: Math.round(elapsed * 10) / 10,
      mode: this.mode,
      modeParam: this.modeParam,
      language: this.language || this.classification.language,
      classification: this.classification,
      apm,
      gpm,
      hindiMetrics: {
        apm,
        gpm,
        accuracy: hindiAccuracy,
        errorRate: hindiErrorRate,
        aksharasCorrect: this.currentCorrectHindiAksharas,
        aksharasIncorrect: this.incorrectHindiUnits,
        aksharas: {
          correct: this.currentCorrectHindiAksharas,
          incorrect: this.incorrectHindiUnits,
          missed: this.missedHindiUnits,
          totalEvaluated: totalEvaluatedHindi
        },
        graphemes: {
          correct: this.currentCorrectHindiGraphemes
        }
      },
      englishMetrics: {
        wpm: englishWpm,
        rawWpm,
        accuracy: englishAccuracy,
        characters: {
          netCorrect: this.currentCorrectEnglishChars,
          correct: this.correctEnglishKeystrokes,
          incorrect: this.incorrectEnglishKeystrokes,
          missed: this.missedEnglishChars
        }
      },
      characters: {
        correct: this.correctKeystrokes,
        incorrect: this.incorrectKeystrokes,
        extra: this.extraCharacters,
        missed: this.missedCharacters,
        total: this.totalKeystrokes,
        netCorrect: this.currentCorrectChars,
        acceptedKeyEvents: this.acceptedKeyEvents
      },
      keyErrors: { ...this.keyErrors },
      missedWords: [...this.missedWords],
      wpmTimeline: [...this.wpmTimeline],
      quoteAuthor: this.quoteAuthor,
      timestamp: Date.now()
    };

    this.onStateChange(this.state);
    this.onFinish(resultPayload);
  }
}
