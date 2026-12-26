/**
 * FairTyper - Interactive On-Screen Keyboard Visualizer
 * Real-time keypress lighting and ergonomic touch-typing finger guide.
 */

const KEYBOARD_LAYOUT = [
  [
    { key: "`", shift: "~", finger: "pinky-l" },
    { key: "1", shift: "!", finger: "pinky-l" },
    { key: "2", shift: "@", finger: "ring-l" },
    { key: "3", shift: "#", finger: "mid-l" },
    { key: "4", shift: "$", finger: "index-l" },
    { key: "5", shift: "%", finger: "index-l" },
    { key: "6", shift: "^", finger: "index-r" },
    { key: "7", shift: "&", finger: "index-r" },
    { key: "8", shift: "*", finger: "mid-r" },
    { key: "9", shift: "(", finger: "ring-r" },
    { key: "0", shift: ")", finger: "pinky-r" },
    { key: "-", shift: "_", finger: "pinky-r" },
    { key: "=", shift: "+", finger: "pinky-r" },
    { key: "Backspace", class: "key-backspace", finger: "pinky-r" }
  ],
  [
    { key: "Tab", class: "key-tab", finger: "pinky-l" },
    { key: "q", finger: "pinky-l" },
    { key: "w", finger: "ring-l" },
    { key: "e", finger: "mid-l" },
    { key: "r", finger: "index-l" },
    { key: "t", finger: "index-l" },
    { key: "y", finger: "index-r" },
    { key: "u", finger: "index-r" },
    { key: "i", finger: "mid-r" },
    { key: "o", finger: "ring-r" },
    { key: "p", finger: "pinky-r" },
    { key: "[", shift: "{", finger: "pinky-r" },
    { key: "]", shift: "}", finger: "pinky-r" },
    { key: "\\", shift: "|", finger: "pinky-r" }
  ],
  [
    { key: "Caps", class: "key-caps", finger: "pinky-l" },
    { key: "a", finger: "pinky-l", homeRow: true },
    { key: "s", finger: "ring-l", homeRow: true },
    { key: "d", finger: "mid-l", homeRow: true },
    { key: "f", finger: "index-l", homeRow: true, bump: true },
    { key: "g", finger: "index-l" },
    { key: "h", finger: "index-r" },
    { key: "j", finger: "index-r", homeRow: true, bump: true },
    { key: "k", finger: "mid-r", homeRow: true },
    { key: "l", finger: "ring-r", homeRow: true },
    { key: ";", shift: ":", finger: "pinky-r", homeRow: true },
    { key: "'", shift: '"', finger: "pinky-r" },
    { key: "Enter", class: "key-enter", finger: "pinky-r" }
  ],
  [
    { key: "Shift", class: "key-shift-l", finger: "pinky-l" },
    { key: "z", finger: "pinky-l" },
    { key: "x", finger: "ring-l" },
    { key: "c", finger: "mid-l" },
    { key: "v", finger: "index-l" },
    { key: "b", finger: "index-l" },
    { key: "n", finger: "index-r" },
    { key: "m", finger: "index-r" },
    { key: ",", shift: "<", finger: "mid-r" },
    { key: ".", shift: ">", finger: "ring-r" },
    { key: "/", shift: "?", finger: "pinky-r" },
    { key: "Shift", class: "key-shift-r", finger: "pinky-r" }
  ],
  [
    { key: "Space", class: "key-space", finger: "thumb" }
  ]
];

export class KeyboardVisualizer {
  /**
   * @param {HTMLElement} container
   */
  constructor(container) {
    this.container = container;
    this.keyElementsMap = new Map();
    this.render();
  }

  render() {
    if (!this.container) return;
    this.container.innerHTML = "";

    const keyboardWrapper = document.createElement("div");
    keyboardWrapper.className = "virtual-keyboard";

    KEYBOARD_LAYOUT.forEach((row) => {
      const rowDiv = document.createElement("div");
      rowDiv.className = "keyboard-row";

      row.forEach((item) => {
        const keyBtn = document.createElement("div");
        keyBtn.className = `key finger-${item.finger} ${item.class || ""}`;
        if (item.homeRow) keyBtn.classList.add("home-row");
        if (item.bump) keyBtn.classList.add("key-bump");

        keyBtn.textContent = item.key;
        keyBtn.dataset.key = item.key.toLowerCase();

        this.keyElementsMap.set(item.key.toLowerCase(), keyBtn);
        if (item.shift) {
          this.keyElementsMap.set(item.shift, keyBtn);
        }

        rowDiv.appendChild(keyBtn);
      });

      keyboardWrapper.appendChild(rowDiv);
    });

    this.container.appendChild(keyboardWrapper);
  }

  /**
   * Flash a key element when pressed
   * @param {string} rawKey
   */
  highlightKey(rawKey) {
    let lookup = rawKey.toLowerCase();
    if (rawKey === " ") lookup = "space";

    const el = this.keyElementsMap.get(lookup);
    if (el) {
      el.classList.add("key-active");
      setTimeout(() => {
        el.classList.remove("key-active");
      }, 150);
    }
  }

  show() {
    if (this.container) this.container.style.display = "block";
  }

  hide() {
    if (this.container) this.container.style.display = "none";
  }

  toggle(visible) {
    if (visible) this.show();
    else this.hide();
  }
}
