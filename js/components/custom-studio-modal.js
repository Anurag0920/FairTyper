/**
 * FairTyper - Custom Text Studio & Personal Practice Library Modal (Phase 9)
 * Reuses existing #custom-text-modal container & IndexedDB 'custom_texts' store.
 * Pure Frontend Vanilla JS ES Module.
 */

import {
  analyzeCustomPassage,
  generateDefaultTitle,
  formatLibraryDate,
  filterAndSortPassages,
  validateTxtImport,
  buildTxtExportPayload
} from "../words/custom-library-utils.js";

const LANGUAGE_BADGE_MAP = {
  en: { label: "English", short: "EN" },
  hi: { label: "हिंदी Hindi", short: "HI" },
  mixed: { label: "Mixed", short: "EN+HI" }
};

export class CustomTextStudioModal {
  /**
   * @param {Object} options
   * @param {HTMLElement} options.container - Existing #custom-text-modal element
   * @param {import('../storage/indexed-db.js').IndexedDBManager} options.idb
   * @param {Function} options.onStartPractice - ({ text, title, language, timedSeconds, id }) => void
   * @param {Function} [options.onClose] - optional callback when closed without starting
   */
  constructor(options = {}) {
    this.container = options.container;
    this.idb = options.idb;
    this.onStartPractice = options.onStartPractice || (() => {});
    this.onClose = options.onClose || (() => {});

    this.isOpen = false;
    this.activeTab = "library"; // 'library' | 'studio'
    this.passages = [];
    this.editingId = null;
    this.previewVisible = false;
    this.practiceSeconds = 0; // 0 = Full Passage (Untimed), 30/60/120 = Timed

    // Library view state
    this.searchQuery = "";
    this.languageFilter = "all"; // 'all' | 'en' | 'hi' | 'mixed'
    this.sortBy = "recent_added"; // 'recent_added' | 'recent_used'

    this._draftText = "";
    this._draftTitle = "";
    this._draftLanguage = "auto";
    this._statusMessage = null;
    this._searchDebounce = null;
    this._metricsDebounce = null;

    this.renderShell();
  }

  renderShell() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card custom-studio-card" role="dialog" aria-modal="true" aria-labelledby="custom-studio-title">
          <div class="modal-header">
            <div class="modal-title-group">
              <span class="modal-icon" aria-hidden="true">✏️</span>
              <h2 id="custom-studio-title">Custom Text Studio & Library</h2>
            </div>
            <button class="modal-close-btn" id="btn-custom-studio-close" aria-label="Close custom studio modal">✕</button>
          </div>

          <div class="stats-modal-tabs" role="tablist" aria-label="Custom Studio sections">
            <button class="stats-tab-btn active" data-studio-tab="library" id="tab-studio-library" role="tab" aria-selected="true">
              📚 My Library (<span id="studio-library-count">0</span>)
            </button>
            <button class="stats-tab-btn" data-studio-tab="studio" id="tab-studio-editor" role="tab" aria-selected="false">
              ✏️ Studio Editor
            </button>
          </div>

          <div class="modal-body custom-studio-body">
            <div id="studio-status-banner" class="studio-status-banner" style="display:none;" role="status"></div>

            <!-- LIBRARY VIEW -->
            <div id="studio-view-library" class="studio-view-panel">
              <div class="library-toolbar">
                <div class="library-search-wrap">
                  <input type="text" id="lib-search-input" class="studio-input" placeholder="Search by title or passage text..." autocomplete="off" />
                </div>
                <div class="library-controls-row">
                  <div class="button-toggle-group" id="lib-lang-filter">
                    <button type="button" class="toggle-btn active" data-lang-filter="all">All</button>
                    <button type="button" class="toggle-btn" data-lang-filter="en">English</button>
                    <button type="button" class="toggle-btn" data-lang-filter="hi">हिंदी Hindi</button>
                    <button type="button" class="toggle-btn" data-lang-filter="mixed">Mixed</button>
                  </div>
                  <select id="lib-sort-select" class="setting-select">
                    <option value="recent_added">Recently Added</option>
                    <option value="recent_used">Recently Used</option>
                  </select>
                  <div class="library-quick-actions">
                    <button type="button" class="btn btn-secondary btn-sm" id="btn-lib-import">📂 Import .txt</button>
                    <button type="button" class="btn btn-sm" id="btn-lib-new">+ New Passage</button>
                  </div>
                </div>
              </div>

              <div id="library-list-container" class="library-list-container"></div>
            </div>

            <!-- STUDIO EDITOR VIEW -->
            <div id="studio-view-editor" class="studio-view-panel" style="display:none;">
              <div class="studio-editor-header-row">
                <div class="studio-field studio-field-title">
                  <label for="studio-title-input">Passage Title</label>
                  <input type="text" id="studio-title-input" class="studio-input" maxlength="100" placeholder="Enter a title (auto-generated if left blank)..." />
                </div>
                <div class="studio-field studio-field-lang">
                  <label for="studio-language-select">Language <span id="studio-detected-badge" class="studio-detected-pill">Auto: EN</span></label>
                  <select id="studio-language-select" class="setting-select">
                    <option value="auto">Auto-detect</option>
                    <option value="en">English</option>
                    <option value="hi">Hindi (हिंदी)</option>
                    <option value="mixed">Mixed (EN + हिंदी)</option>
                  </select>
                </div>
              </div>

              <div class="studio-textarea-bar">
                <div class="studio-metrics-bar">
                  <span><strong id="studio-word-count">0</strong> words</span>
                  <span>•</span>
                  <span><strong id="studio-char-count">0</strong> chars</span>
                  <span>•</span>
                  <span><strong id="studio-para-count">0</strong> paragraphs</span>
                  <span>•</span>
                  <span id="studio-read-time">0 min read</span>
                </div>
                <div class="studio-editor-tools">
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-studio-import">📂 Import .txt</button>
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-studio-preview">👁️ Preview</button>
                </div>
              </div>

              <textarea
                id="custom-text-input"
                class="studio-textarea"
                rows="8"
                placeholder="Paste or type English, Hindi (हिंदी), or mixed long-form text here. Paragraphs and line breaks are preserved..."
              ></textarea>

              <div id="studio-preview-pane" class="studio-preview-pane" style="display:none;"></div>

              <div class="studio-practice-timing-row">
                <span class="timing-label">Session Mode:</span>
                <div class="button-toggle-group" id="studio-timing-group">
                  <button type="button" class="toggle-btn active" data-seconds="0">Full Passage (Untimed)</button>
                  <button type="button" class="toggle-btn" data-seconds="30">30s Timed</button>
                  <button type="button" class="toggle-btn" data-seconds="60">60s Timed</button>
                  <button type="button" class="toggle-btn" data-seconds="120">120s Timed</button>
                </div>
              </div>

              <div class="studio-footer-actions">
                <div class="studio-footer-left">
                  <button type="button" class="btn btn-danger-outline btn-sm" id="btn-studio-delete" style="display:none;">🗑️ Delete</button>
                  <button type="button" class="btn btn-secondary" id="btn-custom-text-cancel">Cancel</button>
                </div>
                <div class="studio-footer-right">
                  <button type="button" class="btn btn-secondary" id="btn-studio-save">💾 Save to Library</button>
                  <button type="button" class="btn" id="btn-custom-text-confirm">▶ Start Practice</button>
                </div>
              </div>
            </div>

            <!-- Hidden UTF-8 file input reused for Library and Studio imports -->
            <input type="file" id="studio-file-input" accept=".txt,text/plain" style="display:none;" />
          </div>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  bindEvents() {
    if (!this.container) return;

    const backdrop = this.container.querySelector(".modal-backdrop");
    const closeBtn = this.container.querySelector("#btn-custom-studio-close");
    const cancelBtn = this.container.querySelector("#btn-custom-text-cancel");
    const confirmBtn = this.container.querySelector("#btn-custom-text-confirm");
    const saveBtn = this.container.querySelector("#btn-studio-save");
    const deleteBtn = this.container.querySelector("#btn-studio-delete");
    const previewBtn = this.container.querySelector("#btn-studio-preview");
    const importStudioBtn = this.container.querySelector("#btn-studio-import");
    const importLibBtn = this.container.querySelector("#btn-lib-import");
    const newLibBtn = this.container.querySelector("#btn-lib-new");
    const fileInput = this.container.querySelector("#studio-file-input");

    const titleInput = this.container.querySelector("#studio-title-input");
    const langSelect = this.container.querySelector("#studio-language-select");
    const textarea = this.container.querySelector("#custom-text-input");
    const searchInput = this.container.querySelector("#lib-search-input");
    const sortSelect = this.container.querySelector("#lib-sort-select");

    if (backdrop) {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) this.close();
      });
    }
    if (closeBtn) closeBtn.addEventListener("click", () => this.close());
    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => {
        if (this.editingId !== null) {
          this.resetEditor();
          this.switchTab("library");
        } else {
          this.close();
        }
      });
    }

    // Tab switching
    this.container.querySelectorAll("[data-studio-tab]").forEach(tab => {
      tab.addEventListener("click", () => {
        this.switchTab(tab.dataset.studioTab);
      });
    });

    // Library Search & Filter & Sort
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        this.searchQuery = searchInput.value;
        clearTimeout(this._searchDebounce);
        this._searchDebounce = setTimeout(() => this.renderLibraryList(), 100);
      });
    }

    this.container.querySelectorAll("[data-lang-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.container.querySelectorAll("[data-lang-filter]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.languageFilter = btn.dataset.langFilter;
        this.renderLibraryList();
      });
    });

    if (sortSelect) {
      sortSelect.addEventListener("change", () => {
        this.sortBy = sortSelect.value;
        this.renderLibraryList();
      });
    }

    if (newLibBtn) {
      newLibBtn.addEventListener("click", () => {
        this.resetEditor();
        this.switchTab("studio");
        setTimeout(() => textarea?.focus(), 20);
      });
    }

    // Editor inputs & live metrics
    if (titleInput) {
      titleInput.addEventListener("input", () => {
        this._draftTitle = titleInput.value;
      });
    }

    if (langSelect) {
      langSelect.addEventListener("change", () => {
        this._draftLanguage = langSelect.value;
        this.updateEditorMetrics();
      });
    }

    if (textarea) {
      textarea.addEventListener("input", () => {
        this._draftText = textarea.value;
        clearTimeout(this._metricsDebounce);
        this._metricsDebounce = setTimeout(() => {
          this.updateEditorMetrics();
          if (this.previewVisible) this.renderPreview();
        }, 60);
      });
    }

    // Preview Toggle
    if (previewBtn) {
      previewBtn.addEventListener("click", () => {
        this.previewVisible = !this.previewVisible;
        const pane = this.container.querySelector("#studio-preview-pane");
        if (this.previewVisible) {
          this.renderPreview();
          if (pane) pane.style.display = "block";
          if (textarea) textarea.style.display = "none";
          previewBtn.textContent = "✏️ Edit Text";
        } else {
          if (pane) pane.style.display = "none";
          if (textarea) textarea.style.display = "block";
          previewBtn.textContent = "👁️ Preview";
        }
      });
    }

    // Timing pills inside Studio
    this.container.querySelectorAll("#studio-timing-group .toggle-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        this.container.querySelectorAll("#studio-timing-group .toggle-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        this.practiceSeconds = Number(btn.dataset.seconds) || 0;
      });
    });

    // Save to Library
    if (saveBtn) {
      saveBtn.addEventListener("click", () => this.handleSaveFromEditor());
    }

    // Start Practice directly from Editor
    if (confirmBtn) {
      confirmBtn.addEventListener("click", () => this.handlePracticeFromEditor());
    }

    // Delete currently edited passage
    if (deleteBtn) {
      deleteBtn.addEventListener("click", async () => {
        if (this.editingId !== null) {
          await this.confirmAndDeletePassage(this.editingId);
        }
      });
    }

    // File Import (.txt UTF-8)
    const triggerImport = () => {
      if (fileInput) {
        fileInput.value = "";
        fileInput.click();
      }
    };
    if (importStudioBtn) importStudioBtn.addEventListener("click", triggerImport);
    if (importLibBtn) importLibBtn.addEventListener("click", triggerImport);

    if (fileInput) {
      fileInput.addEventListener("change", (e) => {
        const file = e.target.files?.[0];
        if (file) this.handleTxtFileImport(file);
      });
    }
  }

  switchTab(tabName) {
    this.activeTab = tabName;
    const libView = this.container.querySelector("#studio-view-library");
    const editView = this.container.querySelector("#studio-view-editor");
    const tabLib = this.container.querySelector("#tab-studio-library");
    const tabEdit = this.container.querySelector("#tab-studio-editor");

    if (tabName === "library") {
      if (libView) libView.style.display = "block";
      if (editView) editView.style.display = "none";
      if (tabLib) {
        tabLib.classList.add("active");
        tabLib.setAttribute("aria-selected", "true");
      }
      if (tabEdit) {
        tabEdit.classList.remove("active");
        tabEdit.setAttribute("aria-selected", "false");
      }
      this.renderLibraryList();
    } else {
      if (libView) libView.style.display = "none";
      if (editView) editView.style.display = "block";
      if (tabLib) {
        tabLib.classList.remove("active");
        tabLib.setAttribute("aria-selected", "false");
      }
      if (tabEdit) {
        tabEdit.classList.add("active");
        tabEdit.setAttribute("aria-selected", "true");
      }
      this.updateEditorMetrics();
    }
  }

  showStatus(message, type = "info") {
    const el = this.container?.querySelector("#studio-status-banner");
    if (!el) return;
    if (!message) {
      el.style.display = "none";
      return;
    }
    el.textContent = message;
    el.className = `studio-status-banner status-${type}`;
    el.style.display = "block";
    clearTimeout(this._statusTimer);
    this._statusTimer = setTimeout(() => {
      el.style.display = "none";
    }, 4500);
  }

  updateEditorMetrics() {
    if (!this.container) return;
    const textarea = this.container.querySelector("#custom-text-input");
    const langSelect = this.container.querySelector("#studio-language-select");
    const text = textarea ? textarea.value : this._draftText;
    const selLang = langSelect ? langSelect.value : this._draftLanguage;

    const analysis = analyzeCustomPassage(text, selLang);
    const wordEl = this.container.querySelector("#studio-word-count");
    const charEl = this.container.querySelector("#studio-char-count");
    const paraEl = this.container.querySelector("#studio-para-count");
    const readEl = this.container.querySelector("#studio-read-time");
    const badgeEl = this.container.querySelector("#studio-detected-badge");

    if (wordEl) wordEl.textContent = String(analysis.wordCount);
    if (charEl) charEl.textContent = String(analysis.charCount);
    if (paraEl) paraEl.textContent = String(analysis.paragraphCount);
    if (readEl) readEl.textContent = analysis.readingLabel;
    if (badgeEl) {
      const langMeta = LANGUAGE_BADGE_MAP[analysis.detectedLanguage] || LANGUAGE_BADGE_MAP.en;
      badgeEl.textContent = `Detected: ${langMeta.short}`;
    }
  }

  renderPreview() {
    const pane = this.container?.querySelector("#studio-preview-pane");
    const textarea = this.container?.querySelector("#custom-text-input");
    if (!pane) return;
    const text = (textarea ? textarea.value : this._draftText).trim();
    if (!text) {
      pane.textContent = "Nothing to preview yet. Paste or type text in the editor.";
      pane.classList.add("is-empty");
    } else {
      pane.textContent = text;
      pane.classList.remove("is-empty");
    }
  }

  resetEditor() {
    this.editingId = null;
    this.previewVisible = false;
    this._draftTitle = "";
    this._draftText = "";
    this._draftLanguage = "auto";

    if (!this.container) return;
    const titleInput = this.container.querySelector("#studio-title-input");
    const langSelect = this.container.querySelector("#studio-language-select");
    const textarea = this.container.querySelector("#custom-text-input");
    const pane = this.container.querySelector("#studio-preview-pane");
    const previewBtn = this.container.querySelector("#btn-studio-preview");
    const deleteBtn = this.container.querySelector("#btn-studio-delete");
    const saveBtn = this.container.querySelector("#btn-studio-save");

    if (titleInput) titleInput.value = "";
    if (langSelect) langSelect.value = "auto";
    if (textarea) {
      textarea.value = "";
      textarea.style.display = "block";
    }
    if (pane) pane.style.display = "none";
    if (previewBtn) previewBtn.textContent = "👁️ Preview";
    if (deleteBtn) deleteBtn.style.display = "none";
    if (saveBtn) saveBtn.textContent = "💾 Save to Library";
    this.updateEditorMetrics();
  }

  loadPassageIntoEditor(passage) {
    if (!passage) return;
    this.editingId = passage.id ?? null;
    this.previewVisible = false;
    this._draftTitle = passage.title || "";
    this._draftText = passage.text || "";
    this._draftLanguage = passage.language || "auto";

    const titleInput = this.container.querySelector("#studio-title-input");
    const langSelect = this.container.querySelector("#studio-language-select");
    const textarea = this.container.querySelector("#custom-text-input");
    const pane = this.container.querySelector("#studio-preview-pane");
    const previewBtn = this.container.querySelector("#btn-studio-preview");
    const deleteBtn = this.container.querySelector("#btn-studio-delete");
    const saveBtn = this.container.querySelector("#btn-studio-save");

    if (titleInput) titleInput.value = this._draftTitle;
    if (langSelect) langSelect.value = this._draftLanguage;
    if (textarea) {
      textarea.value = this._draftText;
      textarea.style.display = "block";
    }
    if (pane) pane.style.display = "none";
    if (previewBtn) previewBtn.textContent = "👁️ Preview";
    if (deleteBtn) deleteBtn.style.display = this.editingId !== null ? "inline-flex" : "none";
    if (saveBtn) saveBtn.textContent = this.editingId !== null ? "💾 Update Passage" : "💾 Save to Library";

    this.switchTab("studio");
    this.updateEditorMetrics();
  }

  async refreshPassages() {
    if (!this.idb) return [];
    try {
      this.passages = await this.idb.getAllCustomTexts();
    } catch (err) {
      console.error("Failed to load custom passages:", err);
      this.showStatus("Unable to read saved passages from local storage.", "error");
      this.passages = [];
    }
    const countEl = this.container?.querySelector("#studio-library-count");
    if (countEl) countEl.textContent = String(this.passages.length);
    return this.passages;
  }

  async handleSaveFromEditor() {
    const titleInput = this.container?.querySelector("#studio-title-input");
    const langSelect = this.container?.querySelector("#studio-language-select");
    const textarea = this.container?.querySelector("#custom-text-input");

    const rawText = textarea ? textarea.value : this._draftText;
    if (!rawText || !rawText.trim()) {
      this.showStatus("Please paste or type some text before saving.", "error");
      return null;
    }

    const selLang = langSelect ? langSelect.value : "auto";
    const analysis = analyzeCustomPassage(rawText, selLang);
    const title = (titleInput?.value || "").trim() || generateDefaultTitle(rawText);

    // Prevent accidental duplicate save when creating a brand-new passage
    if (this.editingId === null) {
      const duplicate = this.passages.find(p => p.contentHash && p.contentHash === analysis.contentHash);
      if (duplicate) {
        this.showStatus(`This text is already saved as "${duplicate.title}".`, "info");
        return duplicate;
      }
    }

    try {
      const existing = this.editingId !== null
        ? this.passages.find(p => Number(p.id) === Number(this.editingId))
        : null;

      const saved = await this.idb.saveCustomText({
        id: this.editingId !== null ? this.editingId : undefined,
        title,
        text: analysis.text,
        language: analysis.language,
        wordCount: analysis.wordCount,
        charCount: analysis.charCount,
        readingMinutes: analysis.readingMinutes,
        contentHash: analysis.contentHash,
        createdAt: existing?.createdAt || Date.now(),
        lastUsedAt: existing?.lastUsedAt || null
      });

      await this.refreshPassages();
      this.showStatus(
        this.editingId !== null ? `Updated "${saved.title}".` : `Saved "${saved.title}" to your library.`,
        "success"
      );
      this.resetEditor();
      this.switchTab("library");
      return saved;
    } catch (err) {
      console.error("Failed to save custom passage:", err);
      this.showStatus("Failed to save passage locally. Please check browser storage space.", "error");
      return null;
    }
  }

  async handlePracticeFromEditor() {
    const titleInput = this.container?.querySelector("#studio-title-input");
    const langSelect = this.container?.querySelector("#studio-language-select");
    const textarea = this.container?.querySelector("#custom-text-input");

    const rawText = (textarea ? textarea.value : this._draftText) || "";
    if (!rawText.trim()) {
      this.showStatus("Please paste or type text before starting practice.", "error");
      return;
    }

    const analysis = analyzeCustomPassage(rawText, langSelect ? langSelect.value : "auto");
    const title = (titleInput?.value || "").trim() || generateDefaultTitle(rawText);

    if (this.editingId !== null && this.idb) {
      try {
        await this.idb.markCustomTextUsed(this.editingId);
      } catch (_) {}
    }

    const timedSeconds = this.practiceSeconds || 0;
    this.close(true);
    this.onStartPractice({
      id: this.editingId,
      title,
      text: analysis.text,
      language: analysis.language,
      timedSeconds
    });
  }

  async launchSavedPassage(passage) {
    if (!passage) return;
    if (passage.id !== undefined && this.idb) {
      try {
        await this.idb.markCustomTextUsed(passage.id);
      } catch (_) {}
    }
    const timedSeconds = this.practiceSeconds || 0;
    this.close(true);
    this.onStartPractice({
      id: passage.id,
      title: passage.title,
      text: passage.text,
      language: passage.language,
      timedSeconds
    });
  }

  async confirmAndDeletePassage(id) {
    const target = this.passages.find(p => Number(p.id) === Number(id));
    const title = target ? `"${target.title}"` : "this passage";
    const confirmed = typeof window !== "undefined" && typeof window.confirm === "function"
      ? window.confirm(`Delete ${title} from your Personal Library?`)
      : true;
    if (!confirmed) return false;

    try {
      await this.idb.deleteCustomText(id);
      if (Number(this.editingId) === Number(id)) {
        this.resetEditor();
      }
      await this.refreshPassages();
      this.renderLibraryList();
      this.showStatus(`Deleted ${title}.`, "info");
      return true;
    } catch (err) {
      console.error("Delete passage failed:", err);
      this.showStatus("Unable to delete passage.", "error");
      return false;
    }
  }

  exportPassageAsTxt(passage) {
    if (!passage) return;
    const payload = buildTxtExportPayload(passage);
    const blob = new Blob([payload.content], { type: payload.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = payload.filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.showStatus(`Exported "${payload.filename}".`, "success");
  }

  async handleTxtFileImport(file) {
    try {
      if (typeof file.size === "number" && file.size > 2 * 1024 * 1024) {
        this.showStatus("File is too large (maximum 2 MB for plain text passages).", "error");
        return;
      }
      const content = await file.text();
      const validation = validateTxtImport(file.name, content, this.passages, file.size);

      if (!validation.ok) {
        if (validation.isDuplicate && validation.duplicatePassage) {
          this.showStatus(validation.error, "info");
          this.switchTab("library");
        } else {
          this.showStatus(validation.error, "error");
        }
        return;
      }

      const analysis = analyzeCustomPassage(validation.cleanText, "auto");
      const saved = await this.idb.saveCustomText({
        title: validation.suggestedTitle,
        text: analysis.text,
        language: analysis.language,
        wordCount: analysis.wordCount,
        charCount: analysis.charCount,
        readingMinutes: analysis.readingMinutes,
        contentHash: analysis.contentHash
      });

      await this.refreshPassages();
      this.loadPassageIntoEditor(saved);
      this.showStatus(`Imported "${saved.title}" (${analysis.wordCount} words).`, "success");
    } catch (err) {
      console.error("TXT import error:", err);
      this.showStatus("Could not read the selected file as UTF-8 text.", "error");
    }
  }

  renderLibraryList() {
    const listEl = this.container?.querySelector("#library-list-container");
    if (!listEl) return;

    const visible = filterAndSortPassages(this.passages, {
      search: this.searchQuery,
      language: this.languageFilter,
      sort: this.sortBy
    });

    if (visible.length === 0) {
      const hasAny = this.passages.length > 0;
      listEl.innerHTML = `
        <div class="library-empty-state">
          <p>${hasAny
            ? "No saved passages match your search or language filter."
            : "Your Personal Text Library is empty. Paste text in Studio Editor or import a UTF-8 .txt file to build your collection."}</p>
          ${hasAny ? "" : `<button type="button" class="btn btn-sm" id="btn-empty-create">+ Create Your First Passage</button>`}
        </div>
      `;
      const createBtn = listEl.querySelector("#btn-empty-create");
      if (createBtn) {
        createBtn.addEventListener("click", () => {
          this.resetEditor();
          this.switchTab("studio");
        });
      }
      return;
    }

    listEl.innerHTML = "";
    const frag = document.createDocumentFragment();

    visible.forEach(p => {
      const item = document.createElement("div");
      item.className = "library-passage-row";
      item.dataset.passageId = String(p.id);

      const langMeta = LANGUAGE_BADGE_MAP[p.language] || LANGUAGE_BADGE_MAP.en;
      const wc = Number(p.wordCount) || (p.text.trim().split(/\s+/).filter(Boolean).length);
      const readLabel = wc < 90 ? "< 1 min read" : `~${Math.max(1, Math.ceil(wc / 180))} min read`;
      const dateStr = formatLibraryDate(p.createdAt);

      const infoDiv = document.createElement("div");
      infoDiv.className = "library-passage-info";

      const titleRow = document.createElement("div");
      titleRow.className = "library-passage-title-row";

      const titleEl = document.createElement("span");
      titleEl.className = "library-passage-title";
      titleEl.textContent = p.title || "Untitled Passage";

      const langBadge = document.createElement("span");
      langBadge.className = `library-lang-badge lang-${p.language || "en"}`;
      langBadge.textContent = langMeta.label;

      titleRow.appendChild(titleEl);
      titleRow.appendChild(langBadge);

      const metaEl = document.createElement("div");
      metaEl.className = "library-passage-meta";
      metaEl.textContent = `${wc} words • ${readLabel} • Added ${dateStr}`;

      const snippetEl = document.createElement("div");
      snippetEl.className = "library-passage-snippet";
      const snippet = p.text.replace(/\s+/g, " ").trim();
      snippetEl.textContent = snippet.length > 120 ? `${snippet.slice(0, 117)}...` : snippet;

      infoDiv.appendChild(titleRow);
      infoDiv.appendChild(metaEl);
      infoDiv.appendChild(snippetEl);

      const actionsDiv = document.createElement("div");
      actionsDiv.className = "library-passage-actions";

      const btnPractice = document.createElement("button");
      btnPractice.type = "button";
      btnPractice.className = "btn btn-sm";
      btnPractice.textContent = "▶ Practice";
      btnPractice.addEventListener("click", () => this.launchSavedPassage(p));

      const btnEdit = document.createElement("button");
      btnEdit.type = "button";
      btnEdit.className = "btn btn-secondary btn-sm";
      btnEdit.title = "Edit passage";
      btnEdit.textContent = "✏️";
      btnEdit.addEventListener("click", () => this.loadPassageIntoEditor(p));

      const btnExport = document.createElement("button");
      btnExport.type = "button";
      btnExport.className = "btn btn-secondary btn-sm";
      btnExport.title = "Export as .txt";
      btnExport.textContent = "⬇️";
      btnExport.addEventListener("click", () => this.exportPassageAsTxt(p));

      const btnDelete = document.createElement("button");
      btnDelete.type = "button";
      btnDelete.className = "btn btn-danger-outline btn-sm";
      btnDelete.title = "Delete passage";
      btnDelete.textContent = "🗑️";
      btnDelete.addEventListener("click", () => this.confirmAndDeletePassage(p.id));

      actionsDiv.appendChild(btnPractice);
      actionsDiv.appendChild(btnEdit);
      actionsDiv.appendChild(btnExport);
      actionsDiv.appendChild(btnDelete);

      item.appendChild(infoDiv);
      item.appendChild(actionsDiv);
      frag.appendChild(item);
    });

    listEl.appendChild(frag);
  }

  async open(initialTab = null) {
    if (!this.container) return;
    this._previousFocus = typeof document !== "undefined" ? document.activeElement : null;
    this.isOpen = true;
    this.container.style.display = "block";
    await this.refreshPassages();

    const targetTab = initialTab || (this.passages.length > 0 ? "library" : "studio");
    this.switchTab(targetTab);

    setTimeout(() => {
      if (targetTab === "studio") {
        this.container.querySelector("#custom-text-input")?.focus();
      } else {
        this.container.querySelector("#lib-search-input")?.focus();
      }
    }, 30);
  }

  close(startedPractice = false) {
    if (!this.container) return;
    this.isOpen = false;
    this.container.style.display = "none";
    if (!startedPractice) {
      if (this._previousFocus && typeof this._previousFocus.focus === "function") {
        try { this._previousFocus.focus(); } catch (_) {}
      }
      this._previousFocus = null;
      this.onClose();
    } else {
      this._previousFocus = null;
    }
  }
}
