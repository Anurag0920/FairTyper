/**
 * FairTyper - Command Palette (Ctrl+K / Cmd+K)
 * Fast keyboard-first power navigation.
 */

export class CommandPalette {
  constructor(options = {}) {
    this.container = options.container;
    this.onExecute = options.onExecute || (() => {});
    this.isOpen = false;
    this.commands = [];
    this.selectedIndex = 0;
    this.filteredCommands = [];

    this.initCommands();
    this.render();
    this.initGlobalShortcuts();
  }

  initCommands() {
    this.commands = [
      // Test Modes & Durations
      { id: "mode_time_15", group: "Mode", title: "Time: 15 seconds", action: { type: "mode", mode: "time", param: 15 } },
      { id: "mode_time_30", group: "Mode", title: "Time: 30 seconds", action: { type: "mode", mode: "time", param: 30 } },
      { id: "mode_time_60", group: "Mode", title: "Time: 60 seconds", action: { type: "mode", mode: "time", param: 60 } },
      { id: "mode_time_120", group: "Mode", title: "Time: 120 seconds", action: { type: "mode", mode: "time", param: 120 } },
      { id: "mode_words_10", group: "Mode", title: "Words: 10 words", action: { type: "mode", mode: "words", param: 10 } },
      { id: "mode_words_25", group: "Mode", title: "Words: 25 words", action: { type: "mode", mode: "words", param: 25 } },
      { id: "mode_words_50", group: "Mode", title: "Words: 50 words", action: { type: "mode", mode: "words", param: 50 } },
      { id: "mode_words_100", group: "Mode", title: "Words: 100 words", action: { type: "mode", mode: "words", param: 100 } },
      { id: "mode_quote", group: "Mode", title: "Quote Mode (Curated Quotes)", action: { type: "mode", mode: "quote", param: "medium" } },
      { id: "mode_code", group: "Mode", title: "Code Mode (Programming Syntax)", action: { type: "mode", mode: "code", param: 40 } },
      { id: "mode_zen", group: "Mode", title: "Zen Mode (Free Infinite Typing)", action: { type: "mode", mode: "zen", param: 0 } },
      { id: "mode_custom", group: "Mode", title: "Custom Text Studio & Personal Library", action: { type: "mode", mode: "custom" } },
      { id: "mode_weak", group: "Mode", title: "Practice Weak Problem Keys", action: { type: "practice_weak" } },

      // Audio & Melody (Phase 8.2)
      { id: "sound_toggle", group: "Audio", title: "Toggle Mechanical Keyboard Sound", action: { type: "toggle_sound" } },
      { id: "music_toggle", group: "Audio", title: "Toggle Musical Typing Mode", action: { type: "toggle_music" } },
      { id: "music_celestial_carol", group: "Audio", title: "Music Theme: Celestial Carol", action: { type: "musical_instrument", value: "celestial_carol" } },
      { id: "music_dreamy_ambient", group: "Audio", title: "Music Theme: Dreamy Ambient", action: { type: "musical_instrument", value: "dreamy_ambient" } },
      { id: "music_gentle_piano_flow", group: "Audio", title: "Music Theme: Gentle Piano Flow", action: { type: "musical_instrument", value: "gentle_piano_flow" } },

      // Caret Styles
      { id: "caret_smooth", group: "Caret", title: "Caret Style: Smooth Line", action: { type: "caret", value: "smooth" } },
      { id: "caret_block", group: "Caret", title: "Caret Style: Block", action: { type: "caret", value: "block" } },
      { id: "caret_underline", group: "Caret", title: "Caret Style: Underline", action: { type: "caret", value: "underline" } },
      { id: "caret_outline", group: "Caret", title: "Caret Style: Outline Box", action: { type: "caret", value: "outline" } },

      // Windows & Dialogs
      { id: "open_stats", group: "Navigation", title: "View Lifetime Analytics & History", action: { type: "nav", view: "stats" } },
      { id: "open_calendar", group: "Navigation", title: "View Daily Goals & Streak Calendar", action: { type: "nav", view: "calendar" } },
      { id: "open_trends", group: "Navigation", title: "View Weekly & Monthly Progress Trends", action: { type: "nav", view: "trends" } },
      { id: "open_achievements", group: "Navigation", title: "View Achievements & Badges", action: { type: "nav", view: "achievements" } },
      { id: "open_settings", group: "Navigation", title: "Open Settings Preferences", action: { type: "nav", view: "settings" } },
      { id: "toggle_keyboard", group: "View", title: "Toggle Virtual Keyboard", action: { type: "toggle_keyboard" } },

      // Daily Goals (Phase 6)
      { id: "goal_5", group: "Daily Goal", title: "Set Daily Goal: 5 minutes", action: { type: "goal", value: 5 } },
      { id: "goal_10", group: "Daily Goal", title: "Set Daily Goal: 10 minutes", action: { type: "goal", value: 10 } },
      { id: "goal_15", group: "Daily Goal", title: "Set Daily Goal: 15 minutes (Default)", action: { type: "goal", value: 15 } },
      { id: "goal_30", group: "Daily Goal", title: "Set Daily Goal: 30 minutes", action: { type: "goal", value: 30 } }
    ];

    this.filteredCommands = [...this.commands];
  }

  initGlobalShortcuts() {
    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        this.toggle();
      } else if (e.key === "Escape" && this.isOpen) {
        e.preventDefault();
        this.close();
      }
    });
  }

  render() {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="cmd-palette-backdrop">
        <div class="cmd-palette-card" role="dialog" aria-modal="true" aria-label="Command Palette">
          <div class="cmd-palette-header">
            <span class="cmd-palette-search-icon" aria-hidden="true">🔍</span>
            <input type="text" class="cmd-palette-input" aria-label="Search FairTyper commands" placeholder="Type a command or search settings (e.g. 'quote', 'music', 'caret')..." />
            <span class="cmd-palette-esc" aria-hidden="true">ESC</span>
          </div>
          <div class="cmd-palette-list" role="listbox" aria-label="Available commands"></div>
          <div class="cmd-palette-footer">
            <span><kbd>↑</kbd> <kbd>↓</kbd> to navigate</span>
            <span><kbd>↵</kbd> to select</span>
            <span><kbd>esc</kbd> to dismiss</span>
          </div>
        </div>
      </div>
    `;

    this.backdropEl = this.container.querySelector(".cmd-palette-backdrop");
    this.inputEl = this.container.querySelector(".cmd-palette-input");
    this.listEl = this.container.querySelector(".cmd-palette-list");

    this.backdropEl.addEventListener("click", (e) => {
      if (e.target === this.backdropEl) this.close();
    });

    this.inputEl.addEventListener("input", () => this.handleFilter());
    this.inputEl.addEventListener("keydown", (e) => this.handleListKeydown(e));
  }

  handleFilter() {
    const q = this.inputEl.value.trim().toLowerCase();
    if (!q) {
      this.filteredCommands = [...this.commands];
    } else {
      this.filteredCommands = this.commands.filter(c =>
        c.title.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)
      );
    }
    this.selectedIndex = 0;
    this.renderList();
  }

  handleListKeydown(e) {
    const count = this.filteredCommands.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (count === 0) return;
      this.selectedIndex = (this.selectedIndex + 1) % count;
      this.renderList();
      this.scrollActiveIntoView();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (count === 0) return;
      this.selectedIndex = (this.selectedIndex - 1 + count) % count;
      this.renderList();
      this.scrollActiveIntoView();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const selected = this.filteredCommands[this.selectedIndex];
      if (selected) {
        this.executeCommand(selected);
      }
    }
  }

  scrollActiveIntoView() {
    const activeItem = this.listEl.querySelector(".cmd-item.active");
    if (activeItem) {
      activeItem.scrollIntoView({ block: "nearest" });
    }
  }

  renderList() {
    if (!this.listEl) return;
    this.listEl.innerHTML = "";

    if (this.filteredCommands.length === 0) {
      this.listEl.innerHTML = `<div class="cmd-empty">No commands match your search.</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    this.filteredCommands.forEach((cmd, idx) => {
      const item = document.createElement("div");
      const isActive = idx === this.selectedIndex;
      item.className = `cmd-item ${isActive ? "active" : ""}`;
      item.setAttribute("role", "option");
      item.setAttribute("aria-selected", String(isActive));
      item.innerHTML = `
        <span class="cmd-group-tag">${cmd.group}</span>
        <span class="cmd-title">${cmd.title}</span>
      `;
      item.addEventListener("click", () => this.executeCommand(cmd));
      frag.appendChild(item);
    });

    this.listEl.appendChild(frag);
  }

  executeCommand(cmd) {
    this.close(false);
    this.onExecute(cmd.action);
  }

  open() {
    this._previousFocus = typeof document !== "undefined" ? document.activeElement : null;
    this.isOpen = true;
    this.container.style.display = "block";
    this.inputEl.value = "";
    this.filteredCommands = [...this.commands];
    this.selectedIndex = 0;
    this.renderList();
    setTimeout(() => this.inputEl.focus(), 50);
  }

  close(restoreFocus = true) {
    this.isOpen = false;
    this.container.style.display = "none";
    if (restoreFocus && this._previousFocus && typeof this._previousFocus.focus === "function") {
      try { this._previousFocus.focus(); } catch (_) {}
      this._previousFocus = null;
    }
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }
}
