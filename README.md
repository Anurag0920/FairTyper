# FairTyper

FairTyper is an offline-capable bilingual (English and Hindi Devanagari) typing speed studio built with Vanilla JavaScript ES modules, CSS3, IndexedDB, LocalStorage, and the Web Audio API. Styled with a single permanent **Forest & Ivory** dark Neumorphic visual system, all typing calculation, acoustic feedback, custom passage curation, and long-term analytics run locally in the browser with zero backend servers or external runtime dependencies.

---

## Project Overview

FairTyper is designed as a calm, distraction-free typing instrument rather than a cluttered dashboard:

- **Focused Workspace:** Recessed typing surface, subtle dual-direction Soft UI controls, and high-contrast Forest & Ivory states (subdued untyped text, bright Ivory Cream correct letters, and Warm Sand caret/error highlights).
- **Accurate Metrics & Honest Accounting:** Separates raw physical keystrokes from net speed, excludes paused intervals, prevents backspace speed inflation, and treats Hindi Devanagari aksharas separately from English WPM.
- **Zero Build Step or Runtime Frameworks:** Native ES modules, local typography fallbacks with Devanagari support, procedural Web Audio synthesis, and Progressive Web App offline caching.

---

## Features

### Bilingual Typing Engine & Practice Modes
- **English & Hindi Input Support:** Full Unicode grapheme segmentation (`Intl.Segmenter` with UAX #29-aware Devanagari fallback) handling dependent vowel signs (matras), virama/halant conjuncts, nukta combinations, and mobile Gboard / Inscript IME composition.
- **Practice Modes:**
  - **Time:** `15s`, `30s`, `60s`, `120s` countdown tests using `performance.now()`.
  - **Words:** `10`, `25`, `50`, `100` words.
  - **Quote & Code:** Curated quotes with author attribution and programming syntax practice (`JavaScript`, `Python`, `CSS`, `HTML`).
  - **Zen Practice:** Untimed continuous typing with pause/resume (`Esc`) and safe session finish.
  - **Weak Keys Drill:** Targeted practice generated from your most frequent keystroke or grapheme errors.
- **Modifiers:** Toggle `@ punct` punctuation and `# nums` numeric tokens on word sessions.

### Custom Text Studio & Personal Library
- Paste or compose long-form English, Hindi, or mixed-language passages while preserving paragraph breaks and punctuation.
- Live word, character, grapheme, and estimated reading-time preview.
- Save passages locally in IndexedDB with search by title/content, language filters, and sorting by recently added or recently used.
- UTF-8 `.txt` import (up to `2 MB` with duplicate detection and binary guards) and `.txt` export.
- Practice any saved passage in full-passage untimed mode or `30s` / `60s` / `120s` timed mode.

### Analytics, Goals, Streaks & Achievements
- **English Metrics:** Net WPM, Raw WPM, CPM, KPM, Accuracy %, and Interval Consistency %.
- **Hindi Metrics:** Estimated Aksharas Per Minute (APM), Graphemes Per Minute (GPM), correct/incorrect akshara counts, Hindi Accuracy, Error Rate, plus mixed-language metric separation.
- **Rhythm & Diagnostics:** Inter-key latency (mean, median, min/max range, standard deviation, Burstiness Index), Canvas 2D WPM timeline chart, and problem-key breakdown.
- **Daily Progress & Streak Calendar:** Configurable daily goal presets (`5m`, `10m`, `15m`, `30m`, custom) with timezone-consistent local calendar date tracking (`YYYY-MM-DD`), monthly calendar inspector, and weekly/monthly bilingual trends.
- **38 Local Achievements:** Unlockable milestones across consistency, practice duration, typing performance, Hindi accuracy/volume, and mode exploration with non-blocking notification toasts.

### Tactile & Musical Audio
- **Mechanical Switch Synthesizer:** Realistic real-time tactile switch acoustics synthesized via Web Audio API without blocking input or double-firing on intermediate IME compositions.
- **Optional Musical Typing Mode:** Continuous seamless loop tracks (`Celestial Carol`, `Dreamy Ambient`, `Gentle Piano Flow`) with settings preview, smooth inactivity fade-out, and resume response.

### Power Tools & PWA Support
- **Command Palette (`Ctrl+K` / `Cmd+K`):** Keyboard-first quick launcher for modes, daily goals, audio toggles, and modals.
- **Virtual Keyboard:** Responsive on-screen touch-typing layout with real-time active key presses and home-row bump markers.
- **Installable Offline-First PWA:** Safe Service Worker lifecycle that protects running and paused typing sessions from unexpected reloads.

---

## Technology Stack

- **Markup & Styles:** Semantic HTML5, modular CSS3 custom properties (`Forest & Ivory` Neumorphic design system), responsive Grid/Flexbox, `prefers-reduced-motion`, `:focus-visible`, and ARIA dialog/tablist semantics.
- **Application Logic:** Vanilla JavaScript (ES Modules, zero frameworks or external npm dependencies).
- **Browser APIs:** IndexedDB (`fairtyper_db` v2), LocalStorage, Web Audio API, Canvas 2D API, Intl.Segmenter, Service Worker API, Cache Storage API, File API, Clipboard API, VisualViewport API.
- **Tooling:** Node.js (local static HTTP server and zero-dependency `node:assert` regression test suites).

---

## Project Structure

```text
FairTyper/
├── index.html                  # Application entry point and modal mount containers
├── manifest.webmanifest        # PWA metadata and standalone display config
├── sw.js                       # Offline-first Service Worker (origin-guarded, versioned caches)
├── netlify.toml                # Netlify security headers, MIME types & cache rules
├── _redirects                  # Static host SPA routing fallback
├── package.json                # Project metadata & npm scripts
├── assets/
│   ├── favicon.svg             # Forest & Ivory SVG icon
│   ├── icon-*.png              # Standard & maskable PWA icons (192x192, 512x512)
│   └── audio/*.wav             # Local seamless stereo background music loops
├── css/
│   ├── themes.css              # Permanent Forest & Ivory tokens, Soft UI shadows & typography scale
│   ├── main.css                # Base typography, Neumorphic utilities, tactile buttons & toasts
│   ├── header-footer.css       # Header, goal widget, mode bar tray, footer & PWA banner
│   ├── typing.css              # Recessed typing workspace, letter states, caret & pause overlay
│   ├── keyboard.css            # Virtual keyboard deck & pressed key styles
│   ├── results.css             # Results hero, metrics grid, chart container & rhythm breakdown
│   ├── modal.css               # Stats, calendar, settings sliders/switches & Custom Studio styles
│   └── command-palette.css     # Command Palette overlay & inset search input
├── js/
│   ├── main.js                 # App controller, lifecycle wiring, results & notification queue
│   ├── audio/
│   │   ├── sound-synthesizer.js
│   │   └── musical-sound-engine.js
│   ├── components/
│   │   ├── achievements.js
│   │   ├── command-palette.js
│   │   ├── custom-studio-modal.js
│   │   ├── keyboard-visualizer.js
│   │   ├── results-chart.js
│   │   ├── settings-modal.js
│   │   └── stats-modal.js
│   ├── engine/
│   │   ├── caret-manager.js
│   │   ├── daily-progress.js
│   │   ├── input-pipeline.js
│   │   ├── rhythm-tracker.js
│   │   ├── timer.js
│   │   ├── typing-engine.js
│   │   └── unicode-grapheme.js
│   ├── pwa/
│   │   └── pwa-manager.js
│   ├── security/
│   │   └── sanitize.js         # HTML escaping, prototype-pollution stripping & JSON import validation
│   ├── storage/
│   │   ├── indexed-db.js       # IndexedDB v2 store management & validated backup import/export
│   │   └── local-storage.js    # Type-safe & allowlist-sanitized settings/streak persistence
│   └── words/
│       ├── custom-library-utils.js
│       ├── english-200.js
│       ├── english-1000.js
│       ├── hindi-library.js
│       ├── programming.js
│       ├── quotes.js
│       └── word-generator.js
├── scripts/
│   ├── serve.js                # Local static dev server (port 3000) with CSP & no-cache headers
│   ├── generate-icons.js       # Pure-Node PNG icon generator
│   └── generate-music-tracks.js# Pure-Node WAV loop generator
└── tests/                      # 17 automated Node.js verification and audit test suites
```

---

## Getting Started

### Requirements
- **Node.js** v18+ (for the local static HTTP server and running test suites)
- Any modern Chromium, Firefox, or Safari browser (ES modules and IndexedDB required; do not open via `file://`, as ES modules and Service Workers require HTTP/HTTPS)

### Run Locally
```bash
git clone https://github.com/Anurag0920/FairTyper.git
cd FairTyper
node scripts/serve.js
```
Open **`http://localhost:3000/`** in your browser. (`npm start` and `npm run dev` also run `node scripts/serve.js`.)

### Run Automated Tests
Run the core script defined in `package.json` (`npm test` runs Phases 1–4):
```bash
npm test
```

Run all **17** automated verification and audit suites across the codebase:

```powershell
# PowerShell (Windows)
Get-ChildItem tests -Filter *.js | Sort-Object Name | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }
```

```bash
# Bash / macOS / Linux
for f in tests/*.js; do node "$f" || exit 1; done
```

---

## Offline & Data Storage

- **Offline Functionality:** Once loaded online a single time, `sw.js` caches the application shell, CSS, ES modules, icons, and local WAV music tracks under a versioned Cache Storage namespace (`fairtyper-v1.0.4`). Code/CSS/manifest assets use **Network-First with Cache fallback** so online updates apply cleanly, while offline launches fall back to cached assets.
- **IndexedDB (`fairtyper_db`, v2):** Stores completed sessions (`sessions`), personal bests & daily summaries (`personal_bests`), and saved custom passages (`custom_texts`). Clearing browser site data removes local history unless exported first via JSON backup.
- **LocalStorage:** Stores preferences (`fairtyper_settings_v1`), daily streaks (`fairtyper_streak_v1`), and achievement unlock timestamps (`fairtyper_achievements_v1`).
- **Browser Limitations:** First-visit load requires network access so the Service Worker can precache assets. iOS Safari does not support `beforeinstallprompt` and displays a built-in manual **Add to Home Screen** guide instead.

---

## Deployment

FairTyper requires no build step and can be deployed to any static web host:

1. Point the static host publish directory to `.` (the root directory containing `index.html`).
2. Leave any build command empty.
3. For Netlify, [netlify.toml](./netlify.toml) and [_redirects](./_redirects) configure security headers, MIME types, `Service-Worker-Allowed: /`, cache revalidation, and SPA fallback automatically.

---

## Privacy & Security

- **Local Processing:** Typing input, keystroke timing, custom text, analytics, and audio synthesis stay inside the browser with zero network transmission or third-party trackers (no external font or CDN requests).
- **XSS & Import Defenses:** Dynamic strings rendered into HTML fragments pass through `escapeHtml()` in `js/security/sanitize.js`. Imported JSON backups undergo schema validation, prototype-pollution key stripping (`__proto__`, `constructor`, `prototype`), personal-best namespace allowlisting, and a `10 MB` cap; `.txt` uploads enforce UTF-8 validation and a `2 MB` size limit.
- **Browser Security Headers:** `netlify.toml` and `scripts/serve.js` configure `Content-Security-Policy` (`default-src 'self'; script-src 'self'; ...`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`. `sw.js` ignores cross-origin requests.
- **Scope Note:** `style-src` permits `'unsafe-inline'` strictly for runtime element layout/caret transforms and dynamic progress bars; `script-src` disallows `'unsafe-inline'` scripts. No formal external third-party security audit certification is claimed.

---

## Project Status

Active client-side release verified by **17 automated Node.js test suites (576 assertions)** and desktop/mobile headless Chromium visual checks. Physical mobile hardware testing (Android Gboard / iOS Safari touch and OTG keyboards) and live production Netlify header verification remain environment-dependent manual checks.

---

## License

No standalone `LICENSE` file has been specified in the repository root yet (note that `package.json` includes a `"license": "MIT"` metadata field). Licensing terms are not formally established until a `LICENSE` file is added.
