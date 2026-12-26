/**
 * FairTyper - Comprehensive Settings Preferences Modal
 */

export class SettingsModal {
  constructor(options = {}) {
    this.container = options.container;
    this.settingsManager = options.settingsManager;
    this.soundSynth = options.soundSynth;
    this.musicalEngine = options.musicalEngine || null;
    this.pwaManager = options.pwaManager || null;
    this.onSettingsChange = options.onSettingsChange || (() => {});
    this.isOpen = false;

    this.render();
  }

  render() {
    if (!this.container) return;
    const s = this.settingsManager.settings;

    this.container.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card settings-modal-card" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title">
          <div class="modal-header">
            <div class="modal-title-group">
              <span class="modal-icon" aria-hidden="true">⚙️</span>
              <h2 id="settings-modal-title">Settings & Preferences</h2>
            </div>
            <button class="modal-close-btn" aria-label="Close settings modal">✕</button>
          </div>
          <div class="modal-body settings-modal-body">

            <!-- Typography & Caret -->
            <div class="settings-group">
              <div class="settings-group-header">
                <h3>Typography &amp; Caret</h3>
                <p>Customize typing typography and cursor behavior.</p>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Font Family</label>
                  <span>Monospace coding and typing typefaces</span>
                </div>
                <select class="setting-select" id="setting-font-family">
                  <option value="JetBrains Mono" ${s.fontFamily === "JetBrains Mono" ? "selected" : ""}>JetBrains Mono</option>
                  <option value="Fira Code" ${s.fontFamily === "Fira Code" ? "selected" : ""}>Fira Code</option>
                  <option value="Roboto Mono" ${s.fontFamily === "Roboto Mono" ? "selected" : ""}>Roboto Mono</option>
                  <option value="monospace" ${s.fontFamily === "monospace" ? "selected" : ""}>System Monospace</option>
                </select>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Font Size (<span id="font-size-val">${s.fontSize}px</span>)</label>
                  <span>Adjust size for readability</span>
                </div>
                <input type="range" class="setting-range" id="setting-font-size" min="18" max="32" value="${s.fontSize}" />
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Caret Style</label>
                  <span>How the cursor indicates your typing target</span>
                </div>
                <div class="button-toggle-group" id="group-caret-style">
                  <button class="toggle-btn ${s.caretStyle === 'smooth' ? 'active' : ''}" data-val="smooth">Smooth Line</button>
                  <button class="toggle-btn ${s.caretStyle === 'block' ? 'active' : ''}" data-val="block">Block</button>
                  <button class="toggle-btn ${s.caretStyle === 'line' ? 'active' : ''}" data-val="line">Line</button>
                  <button class="toggle-btn ${s.caretStyle === 'underline' ? 'active' : ''}" data-val="underline">Underline</button>
                  <button class="toggle-btn ${s.caretStyle === 'outline' ? 'active' : ''}" data-val="outline">Outline</button>
                </div>
              </div>
            </div>

            <!-- Web Audio API Synthesizer -->
            <div class="settings-group">
              <div class="settings-group-header">
                <h3>Mechanical Keyboard Audio</h3>
                <p>Authentic tactile mechanical switch acoustics synthesized via Web Audio API.</p>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Mechanical Switch Sound</label>
                  <span>Realistic mechanical switch acoustics with tactile clack and bottom-out thump</span>
                </div>
                <div class="setting-badge-active" style="padding: 6px 14px; border-radius: 6px; font-size: 13px; font-weight: 500; background: var(--bg-surface); border: 1px solid var(--border-subtle); color: var(--accent);">
                  Standard Mechanical Switch
                </div>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Volume (<span id="sound-volume-val">${Math.round(s.soundVolume * 100)}%</span>)</label>
                  <span>Sound effect loudness</span>
                </div>
                <div style="display:flex; align-items:center; gap:12px;">
                  <input type="range" class="setting-range" id="setting-sound-volume" min="0" max="100" value="${Math.round(s.soundVolume * 100)}" />
                  <button class="btn btn-secondary btn-sm" id="btn-test-sound">🔊 Test Sound</button>
                </div>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Play Error Warning Sound</label>
                  <span>Subtle audible cue when mistyping a character</span>
                </div>
                <input type="checkbox" class="setting-toggle" id="setting-error-sound" ${s.playErrorSound ? "checked" : ""} />
              </div>
            </div>

            <!-- Musical Typing Mode (Phase 8.2: Continuous Background Music) -->
            <div class="settings-group">
              <div class="settings-group-header">
                <h3>Musical Typing Mode</h3>
                <p>Relaxing instrumental background music that begins when you type and fades gently when you pause.</p>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Musical Mode</label>
                  <span>Enable continuous background music during typing sessions</span>
                </div>
                <input type="checkbox" class="setting-toggle" id="setting-musical-typing" ${s.musicalTyping ? "checked" : ""} />
              </div>

              <div class="setting-row" style="flex-direction: column; align-items: stretch; gap: 10px;">
                <div class="setting-info">
                  <label>Music Theme</label>
                  <span>Choose one of three original soundscapes or preview before selecting</span>
                </div>
                <div class="musical-theme-list" id="musical-theme-list">
                  ${this.renderMusicalThemes(s.musicalInstrument)}
                </div>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Music Volume (<span id="musical-volume-val">${Math.round((s.musicalVolume !== undefined ? s.musicalVolume : 0.5) * 100)}%</span>)</label>
                  <span>Independent background music volume</span>
                </div>
                <input type="range" class="setting-range" id="setting-musical-volume" min="0" max="100" value="${Math.round((s.musicalVolume !== undefined ? s.musicalVolume : 0.5) * 100)}" />
              </div>
            </div>

            <!-- Behavior & Rules -->
            <div class="settings-group">
              <div class="settings-group-header">
                <h3>Typing Behavior & Difficulty</h3>
                <p>Confidence mode, restart shortcuts, and dictionary size.</p>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Quick Restart Shortcut</label>
                  <span>Key that restarts the test immediately</span>
                </div>
                <select class="setting-select" id="setting-restart-key">
                  <option value="tab" ${s.quickRestartKey === "tab" ? "selected" : ""}>Tab</option>
                  <option value="esc" ${s.quickRestartKey === "esc" ? "selected" : ""}>Escape (Esc)</option>
                  <option value="enter" ${s.quickRestartKey === "enter" ? "selected" : ""}>Enter</option>
                </select>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Confidence Mode</label>
                  <span>Prevent correcting past mistakes</span>
                </div>
                <select class="setting-select" id="setting-confidence-mode">
                  <option value="off" ${s.confidenceMode === "off" ? "selected" : ""}>Off (Normal Backspace)</option>
                  <option value="on" ${s.confidenceMode === "on" ? "selected" : ""}>On (Cannot edit previous words)</option>
                  <option value="max" ${s.confidenceMode === "max" ? "selected" : ""}>Max (No backspace allowed!)</option>
                </select>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Blind Mode</label>
                  <span>Hide all error markings until test finishes</span>
                </div>
                <input type="checkbox" class="setting-toggle" id="setting-blind-mode" ${s.blindMode ? "checked" : ""} />
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Vocabulary Pool</label>
                  <span>Size of English dictionary used</span>
                </div>
                <select class="setting-select" id="setting-word-pool">
                  <option value="english200" ${s.wordPool === "english200" ? "selected" : ""}>English Top 200 (Standard)</option>
                  <option value="english1000" ${s.wordPool === "english1000" ? "selected" : ""}>English Top 1000 (Expanded)</option>
                </select>
              </div>
            </div>

            <!-- HUD & Live Displays -->
            <div class="settings-group">
              <div class="settings-group-header">
                <h3>Live HUD & Displays</h3>
                <p>Toggle in-test floating counters and guides.</p>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Live WPM Counter</label>
                  <span>Show instantaneous WPM while typing</span>
                </div>
                <input type="checkbox" class="setting-toggle" id="setting-show-wpm" ${s.showLiveWpm ? "checked" : ""} />
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Live Accuracy Counter</label>
                  <span>Show percentage accuracy during test</span>
                </div>
                <input type="checkbox" class="setting-toggle" id="setting-show-acc" ${s.showLiveAccuracy ? "checked" : ""} />
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Live Timer / Progress Bar</label>
                  <span>Show countdown timer while typing</span>
                </div>
                <input type="checkbox" class="setting-toggle" id="setting-show-timer" ${s.showTimer ? "checked" : ""} />
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Live CPM Counter</label>
                  <span>Show net characters per minute while typing</span>
                </div>
                <input type="checkbox" class="setting-toggle" id="setting-show-cpm" ${s.showLiveCpm ? "checked" : ""} />
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Live KPM Counter</label>
                  <span>Show motor keystrokes per minute while typing</span>
                </div>
                <input type="checkbox" class="setting-toggle" id="setting-show-kpm" ${s.showLiveKpm ? "checked" : ""} />
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Virtual On-Screen Keyboard</label>
                  <span>Visual layout with finger position guides</span>
                </div>
                <input type="checkbox" class="setting-toggle" id="setting-show-keyboard" ${s.showVirtualKeyboard ? "checked" : ""} />
              </div>
            </div>

            <!-- Daily Practice Goals & Streak Settings (Phase 6) -->
            <div class="settings-group">
              <div class="settings-group-header">
                <h3>Daily Practice Goals & Streaks</h3>
                <p>Configure your target daily typing practice time and streak threshold.</p>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Daily Practice Goal</label>
                  <span>Target active typing time each day</span>
                </div>
                <div class="button-toggle-group" id="group-daily-goal">
                  <button class="toggle-btn ${s.dailyGoalMinutes === 5 ? 'active' : ''}" data-val="5">5m</button>
                  <button class="toggle-btn ${s.dailyGoalMinutes === 10 ? 'active' : ''}" data-val="10">10m</button>
                  <button class="toggle-btn ${s.dailyGoalMinutes === 15 ? 'active' : ''}" data-val="15">15m</button>
                  <button class="toggle-btn ${s.dailyGoalMinutes === 30 ? 'active' : ''}" data-val="30">30m</button>
                </div>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Streak Qualifying Threshold</label>
                  <span>Active time required for a day to count towards your daily streak</span>
                </div>
                <div class="button-toggle-group" id="group-streak-thresh">
                  <button class="toggle-btn ${s.streakThresholdMinutes === 3 ? 'active' : ''}" data-val="3">3m</button>
                  <button class="toggle-btn ${s.streakThresholdMinutes === 5 ? 'active' : ''}" data-val="5">5m</button>
                  <button class="toggle-btn ${s.streakThresholdMinutes === 10 ? 'active' : ''}" data-val="10">10m</button>
                </div>
              </div>
            </div>

            <!-- Progressive Web App & Offline Experience (Phase 7.1) -->
            <div class="settings-group">
              <div class="settings-group-header">
                <h3>App Installation & Offline Support</h3>
                <p>FairTyper runs as an offline-first Progressive Web App with zero backend dependencies.</p>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Application Mode</label>
                  <span id="setting-pwa-status-desc">${this.pwaManager?.isStandalone ? "Installed Standalone Application" : "Web Browser"}</span>
                </div>
                <span class="mode-badge" style="color:var(--main-color);">${this.pwaManager?.isStandalone ? "✓ Installed" : "Offline Ready"}</span>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>Offline Capabilities</label>
                  <span>Typing tests, English & Hindi libraries, analytics, and audio synthesizers</span>
                </div>
                <span class="mode-badge" style="color:var(--main-color);">✓ 100% Offline Ready</span>
              </div>

              <div class="setting-row">
                <div class="setting-info">
                  <label>App Cache Storage</label>
                  <span>Precached application assets and offline storage</span>
                </div>
                <span class="mode-badge" id="setting-cache-version">v1.0.0</span>
              </div>
            </div>

            <!-- Reset -->
            <div class="settings-group" style="text-align:right;">
              <button class="btn btn-danger-outline" id="btn-reset-settings">Reset All Settings to Defaults</button>
            </div>

          </div>
        </div>
      </div>
    `;

    this.backdropEl = this.container.querySelector(".modal-backdrop");
    this.closeBtn = this.container.querySelector(".modal-close-btn");

    this.backdropEl.addEventListener("click", (e) => {
      if (e.target === this.backdropEl) this.close();
    });
    this.closeBtn.addEventListener("click", () => this.close());

    this.bindEvents();
  }

  renderMusicalThemes(currentTheme) {
    const musicThemes = [
      {
        id: "celestial_carol",
        name: "Celestial Carol",
        desc: "Warm strings, soft piano sway & delicate carol shimmer"
      },
      {
        id: "dreamy_ambient",
        name: "Dreamy Ambient",
        desc: "Spacious sustained synth pads & gentle floating piano"
      },
      {
        id: "gentle_piano_flow",
        name: "Gentle Piano Flow",
        desc: "Mellow felt-piano melody, warm bass & calm cinematic chords"
      }
    ];
    const activeId = musicThemes.some(m => m.id === currentTheme) ? currentTheme : "celestial_carol";
    const previewingId = this.musicalEngine?.isPreviewing ? this.musicalEngine.previewThemeId : null;

    return musicThemes.map(m => {
      const isSelected = m.id === activeId;
      const isPreviewing = m.id === previewingId;
      return `
        <div class="musical-theme-item ${isSelected ? "active" : ""}" data-musical-theme="${m.id}" role="button" tabindex="0">
          <div class="musical-theme-meta">
            <span class="musical-theme-name">${m.name}</span>
            <span class="musical-theme-desc">${m.desc}</span>
          </div>
          <button type="button" class="musical-preview-btn ${isPreviewing ? "playing" : ""}" data-preview-theme="${m.id}" aria-label="Preview ${m.name}">
            ${isPreviewing ? "⏹ Stop" : "▶ Preview"}
          </button>
        </div>
      `;
    }).join("");
  }

  updatePreviewButtons(activePreviewId) {
    if (!this.container) return;
    this.container.querySelectorAll(".musical-preview-btn").forEach(btn => {
      const isThis = btn.dataset.previewTheme === activePreviewId;
      btn.classList.toggle("playing", isThis);
      btn.textContent = isThis ? "⏹ Stop" : "▶ Preview";
    });
  }

  bindEvents() {
    // Font family
    const fontSelect = this.container.querySelector("#setting-font-family");
    fontSelect.addEventListener("change", () => {
      this.updateSetting("fontFamily", fontSelect.value);
    });

    // Font size
    const sizeRange = this.container.querySelector("#setting-font-size");
    const sizeVal = this.container.querySelector("#font-size-val");
    sizeRange.addEventListener("input", () => {
      const val = Number(sizeRange.value);
      sizeVal.textContent = `${val}px`;
      this.updateSetting("fontSize", val);
    });

    // Caret style
    this.container.querySelectorAll("#group-caret-style .toggle-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        this.container.querySelectorAll("#group-caret-style .toggle-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.updateSetting("caretStyle", btn.dataset.val);
      });
    });

    // Sound pack
    const soundSelect = this.container.querySelector("#setting-sound-pack");
    // Sound volume
    const volRange = this.container.querySelector("#setting-sound-volume");
    const volVal = this.container.querySelector("#sound-volume-val");
    if (volRange && volVal) {
      volRange.addEventListener("input", () => {
        const pct = Number(volRange.value);
        volVal.textContent = `${pct}%`;
        const ratio = pct / 100;
        this.updateSetting("soundVolume", ratio);
        if (this.soundSynth) this.soundSynth.setVolume(ratio);
      });
    }

    // Test sound button
    const testBtn = this.container.querySelector("#btn-test-sound");
    if (testBtn) {
      testBtn.addEventListener("click", () => {
        if (this.soundSynth) {
          this.soundSynth.playKey("a");
        }
      });
    }

    // Error sound toggle
    const errCheck = this.container.querySelector("#setting-error-sound");
    if (errCheck) {
      errCheck.addEventListener("change", () => {
        this.updateSetting("playErrorSound", errCheck.checked);
        if (this.soundSynth) this.soundSynth.playErrorSound = errCheck.checked;
      });
    }

    // Musical typing toggle (Continuous Background Music)
    const musicCheck = this.container.querySelector("#setting-musical-typing");
    if (musicCheck) {
      musicCheck.addEventListener("change", () => {
        if (musicCheck.checked && this.musicalEngine) {
          this.musicalEngine.initContext();
        }
        this.updateSetting("musicalTyping", musicCheck.checked);
        if (this.musicalEngine) this.musicalEngine.setEnabled(musicCheck.checked);
      });
    }

    // Musical theme selection & dedicated per-theme preview
    if (this.musicalEngine) {
      this.musicalEngine.onPreviewChange = (activePreviewId) => {
        this.updatePreviewButtons(activePreviewId);
      };
    }

    this.container.querySelectorAll(".musical-theme-item").forEach(item => {
      const selectTheme = () => {
        const themeId = item.dataset.musicalTheme;
        this.container.querySelectorAll(".musical-theme-item").forEach(el => el.classList.remove("active"));
        item.classList.add("active");
        if (this.musicalEngine && this.musicalEngine.isPreviewing && this.musicalEngine.previewThemeId !== themeId) {
          this.musicalEngine.stopPreview();
        }
        this.updateSetting("musicalInstrument", themeId);
        if (this.musicalEngine) {
          this.musicalEngine.setInstrument(themeId);
        }
      };

      item.addEventListener("click", (e) => {
        if (e.target.closest(".musical-preview-btn")) return;
        selectTheme();
      });
      item.addEventListener("keydown", (e) => {
        if (e.target.closest(".musical-preview-btn")) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectTheme();
        }
      });
    });

    this.container.querySelectorAll(".musical-preview-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const themeId = btn.dataset.previewTheme;
        if (this.musicalEngine) {
          this.musicalEngine.previewTheme(themeId);
        }
      });
    });

    // Musical volume
    const musicVolRange = this.container.querySelector("#setting-musical-volume");
    const musicVolVal = this.container.querySelector("#musical-volume-val");
    if (musicVolRange && musicVolVal) {
      musicVolRange.addEventListener("input", () => {
        const pct = Number(musicVolRange.value);
        musicVolVal.textContent = `${pct}%`;
        const ratio = pct / 100;
        this.updateSetting("musicalVolume", ratio);
        if (this.musicalEngine) this.musicalEngine.setVolume(ratio);
      });
    }

    // Quick restart key
    const restartSelect = this.container.querySelector("#setting-restart-key");
    restartSelect.addEventListener("change", () => {
      this.updateSetting("quickRestartKey", restartSelect.value);
    });

    // Confidence mode
    const confSelect = this.container.querySelector("#setting-confidence-mode");
    confSelect.addEventListener("change", () => {
      this.updateSetting("confidenceMode", confSelect.value);
    });

    // Blind mode
    const blindCheck = this.container.querySelector("#setting-blind-mode");
    blindCheck.addEventListener("change", () => {
      this.updateSetting("blindMode", blindCheck.checked);
    });

    // Vocabulary pool
    const poolSelect = this.container.querySelector("#setting-word-pool");
    poolSelect.addEventListener("change", () => {
      this.updateSetting("wordPool", poolSelect.value);
    });

    // Live display toggles
    const wpmCheck = this.container.querySelector("#setting-show-wpm");
    wpmCheck.addEventListener("change", () => this.updateSetting("showLiveWpm", wpmCheck.checked));

    const accCheck = this.container.querySelector("#setting-show-acc");
    accCheck.addEventListener("change", () => this.updateSetting("showLiveAccuracy", accCheck.checked));

    const timerCheck = this.container.querySelector("#setting-show-timer");
    timerCheck.addEventListener("change", () => this.updateSetting("showTimer", timerCheck.checked));

    const cpmCheck = this.container.querySelector("#setting-show-cpm");
    if (cpmCheck) cpmCheck.addEventListener("change", () => this.updateSetting("showLiveCpm", cpmCheck.checked));

    const kpmCheck = this.container.querySelector("#setting-show-kpm");
    if (kpmCheck) kpmCheck.addEventListener("change", () => this.updateSetting("showLiveKpm", kpmCheck.checked));

    const kbCheck = this.container.querySelector("#setting-show-keyboard");
    kbCheck.addEventListener("change", () => this.updateSetting("showVirtualKeyboard", kbCheck.checked));

    // Daily goal minutes toggle
    const goalBtns = this.container.querySelectorAll("#group-daily-goal .toggle-btn");
    goalBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        goalBtns.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.updateSetting("dailyGoalMinutes", Number(btn.dataset.val));
      });
    });

    // Streak threshold toggle
    const threshBtns = this.container.querySelectorAll("#group-streak-thresh .toggle-btn");
    threshBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        threshBtns.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.updateSetting("streakThresholdMinutes", Number(btn.dataset.val));
      });
    });

    // Reset settings button
    const resetBtn = this.container.querySelector("#btn-reset-settings");
    resetBtn.addEventListener("click", () => {
      if (confirm("Reset all settings to default values?")) {
        this.settingsManager.reset();
        this.render();
        this.onSettingsChange(this.settingsManager.settings);
      }
    });
  }

  updateSetting(key, val) {
    this.settingsManager.set(key, val);
    this.onSettingsChange({ [key]: val, ...this.settingsManager.settings });
  }

  open() {
    this._previousFocus = typeof document !== "undefined" ? document.activeElement : null;
    this.isOpen = true;
    this.container.style.display = "block";
    if (this.closeBtn && typeof this.closeBtn.focus === "function") {
      setTimeout(() => this.closeBtn.focus(), 30);
    }
  }

  close() {
    this.isOpen = false;
    this.container.style.display = "none";
    if (this.musicalEngine) {
      this.musicalEngine.stopPreview();
    }
    if (this._previousFocus && typeof this._previousFocus.focus === "function") {
      try { this._previousFocus.focus(); } catch (_) {}
      this._previousFocus = null;
    }
  }
}
