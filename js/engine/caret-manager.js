/**
 * FairTyper - Smooth Animated Caret Manager
 */
export class CaretManager {
  /**
   * @param {HTMLElement} caretElement
   * @param {HTMLElement} wordsContainer
   */
  constructor(caretElement, wordsContainer) {
    this.caretEl = caretElement;
    this.containerEl = wordsContainer;
    this.style = "smooth"; // 'smooth' | 'block' | 'line' | 'underline' | 'outline'
    this.smoothTransition = true;
    this.idleTimer = null;
    this.init();
  }

  init() {
    this.setStyle(this.style);
    this.startBlink();
  }

  setStyle(style) {
    this.style = style;
    this.caretEl.className = "typing-caret";
    this.caretEl.classList.add(`caret-${style}`);
    if (this.smoothTransition) {
      this.caretEl.classList.add("caret-smooth");
    }
  }

  setSmooth(enabled) {
    this.smoothTransition = enabled;
    if (enabled) {
      this.caretEl.classList.add("caret-smooth");
    } else {
      this.caretEl.classList.remove("caret-smooth");
    }
  }

  /**
   * Update caret position relative to the current active letter or word
   * @param {HTMLElement|null} letterEl
   * @param {HTMLElement|null} wordEl
   */
  updatePosition(letterEl, wordEl) {
    if (!this.caretEl || !this.containerEl) return;

    this.resetBlink();

    const containerRect = this.containerEl.getBoundingClientRect();
    let targetX = 0;
    let targetY = 0;
    let targetHeight = 32;
    let targetWidth = 2;

    if (letterEl) {
      const rect = letterEl.getBoundingClientRect();
      targetX = rect.left - containerRect.left;
      targetY = rect.top - containerRect.top;
      targetHeight = rect.height;
      targetWidth = rect.width;
    } else if (wordEl) {
      // Past the last letter of word: place after last child
      const lastChild = wordEl.lastElementChild;
      if (lastChild) {
        const rect = lastChild.getBoundingClientRect();
        targetX = rect.right - containerRect.left;
        targetY = rect.top - containerRect.top;
        targetHeight = rect.height;
      } else {
        const rect = wordEl.getBoundingClientRect();
        targetX = rect.left - containerRect.left;
        targetY = rect.top - containerRect.top;
        targetHeight = rect.height;
      }
    }

    if (this.style === "block" || this.style === "outline") {
      this.caretEl.style.width = `${Math.max(12, targetWidth)}px`;
    } else if (this.style === "underline") {
      this.caretEl.style.width = `${Math.max(14, targetWidth)}px`;
    } else {
      this.caretEl.style.width = "2.5px";
    }

    this.caretEl.style.height = `${targetHeight * 0.85}px`;
    this.caretEl.style.transform = `translate3d(${targetX}px, ${targetY + targetHeight * 0.08}px, 0)`;
  }

  hide() {
    this.caretEl.style.opacity = "0";
  }

  show() {
    this.caretEl.style.opacity = "1";
  }

  startBlink() {
    this.caretEl.classList.add("caret-blinking");
  }

  stopBlink() {
    this.caretEl.classList.remove("caret-blinking");
  }

  resetBlink() {
    this.stopBlink();
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this.startBlink();
    }, 600);
  }
}
