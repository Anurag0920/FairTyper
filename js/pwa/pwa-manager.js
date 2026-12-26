/**
 * FairTyper - Progressive Web App (PWA) & Offline Lifecycle Manager
 * 100% Frontend-only. Pure JavaScript ES module.
 */

export class PWAManager {
  /**
   * @param {Object} options
   * @param {Object} [options.typingEngine] - Active typing engine instance to protect running sessions
   * @param {Function} [options.onUpdateAvailable] - Callback when service worker update is ready
   * @param {Function} [options.onInstallPromptAvailable] - Callback when install prompt is captured
   * @param {Function} [options.onAppInstalled] - Callback when PWA is installed
   * @param {Function} [options.onConnectivityChange] - Callback on online/offline state change
   * @param {Function} [options.onShowIosInstallGuide] - Callback to show iOS install instructions
   */
  constructor(options = {}) {
    this.typingEngine = options.typingEngine || null;
    this.onUpdateAvailable = options.onUpdateAvailable || (() => {});
    this.onInstallPromptAvailable = options.onInstallPromptAvailable || (() => {});
    this.onAppInstalled = options.onAppInstalled || (() => {});
    this.onConnectivityChange = options.onConnectivityChange || (() => {});
    this.onShowIosInstallGuide = options.onShowIosInstallGuide || (() => {});

    this.swRegistration = null;
    this.deferredPrompt = null;
    this.pendingUpdate = null;
    this.updateNotified = false;
    this.refreshing = false;
    this.reloadPending = false;

    this.isOnline = typeof navigator !== "undefined" ? Boolean(navigator.onLine) : true;
    this.isStandalone = this.checkStandalone();
    this.isIos = this.checkIos();

    this.initConnectivityListeners();
    this.initInstallListeners();
  }

  /**
   * Set or update active typing engine instance
   * @param {Object} engine
   */
  setTypingEngine(engine) {
    this.typingEngine = engine;
  }

  /**
   * Detect whether application is currently running in standalone display mode
   * @returns {boolean}
   */
  checkStandalone() {
    if (typeof window === "undefined") return false;
    const isStandaloneMedia = window.matchMedia && window.matchMedia("(display-mode: standalone)").matches;
    const isIosStandalone = Boolean(window.navigator && window.navigator.standalone);
    const isAndroidApp = typeof document !== "undefined" && Boolean(document.referrer && document.referrer.includes("android-app://"));
    return Boolean(isStandaloneMedia || isIosStandalone || isAndroidApp);
  }

  /**
   * Detect whether client device is running iOS / iPadOS
   * @returns {boolean}
   */
  checkIos() {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent || "";
    const isAppleDevice = /iPad|iPhone|iPod/.test(ua) && !(typeof window !== "undefined" && window.MSStream);
    // Also detect iPad on iPadOS 13+ which presents as MacIntel with touch points
    const isIpadTouch = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
    return Boolean(isAppleDevice || isIpadTouch);
  }

  /**
   * Check whether a typing test is currently actively running OR paused
   * An active session is protected from updates, interruptions, and background reloads.
   * A paused session is NOT a finished session and must be preserved until finished or reset.
   * @returns {boolean}
   */
  isTypingActive() {
    if (!this.typingEngine) return false;
    const state = this.typingEngine.state;
    return state === "running" || state === "paused";
  }

  /**
   * Register Service Worker with safe update detection
   * @param {string} [swPath='./sw.js']
   * @returns {Promise<ServiceWorkerRegistration|null>}
   */
  async registerServiceWorker(swPath = "./sw.js") {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return null;
    }

    try {
      const registration = await navigator.serviceWorker.register(swPath, { scope: "./" });
      this.swRegistration = registration;

      // 1. Check if a worker is already waiting in the background
      if (registration.waiting) {
        this.pendingUpdate = registration.waiting;
        this.queueOrDispatchUpdate();
      }

      // 2. Listen for newly discovered updates
      registration.addEventListener("updatefound", () => {
        const installingWorker = registration.installing;
        if (!installingWorker) return;

        installingWorker.addEventListener("statechange", () => {
          if (installingWorker.state === "installed" && navigator.serviceWorker.controller) {
            // New version installed and waiting
            this.pendingUpdate = installingWorker;
            this.queueOrDispatchUpdate();
          }
        });
      });

      // 3. Prevent reload loops and protect active/paused sessions when controller changes
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!this.refreshing) {
          if (this.isTypingActive()) {
            // Protect active or paused session from reload if triggered from another tab or worker
            this.reloadPending = true;
            return;
          }
          this.refreshing = true;
          window.location.reload();
        }
      });

      return registration;
    } catch (err) {
      console.warn("[PWAManager] Service Worker registration failed:", err);
      return null;
    }
  }

  /**
   * Check if an update is pending and dispatch unless typing session is active or paused
   */
  queueOrDispatchUpdate() {
    if (this.updateNotified) return;

    if (this.isTypingActive()) {
      // Hold update notification while user is typing actively or paused
      return;
    }

    this.notifyUpdateAvailable();
  }

  /**
   * Trigger the update notification UI
   */
  notifyUpdateAvailable() {
    if (this.updateNotified) return;
    this.updateNotified = true;
    this.onUpdateAvailable({
      apply: () => this.applyUpdate()
    });
  }

  /**
   * Called by typing engine state listener when a session finishes, pauses, or resets
   */
  onSessionStateChange() {
    if (this.isTypingActive()) {
      return;
    }

    // If an update reload was pending because session was active or paused, execute safely now
    if (this.reloadPending && !this.refreshing) {
      this.refreshing = true;
      window.location.reload();
      return;
    }

    // If an update is pending and hasn't been notified, show notification now that session ended/reset
    if (this.pendingUpdate && !this.updateNotified) {
      this.notifyUpdateAvailable();
    }
  }

  /**
   * Safely activate the waiting Service Worker
   * Refuses to reload if a typing session is currently running or paused.
   * @returns {boolean}
   */
  applyUpdate() {
    if (this.isTypingActive()) {
      console.warn("[PWAManager] Cannot apply update while typing session is active or paused.");
      return false;
    }

    const worker = this.pendingUpdate || this.swRegistration?.waiting;
    if (worker) {
      worker.postMessage({ type: "SKIP_WAITING" });
    } else {
      if (!this.refreshing) {
        this.refreshing = true;
        window.location.reload();
      }
    }
    return true;
  }

  /**
   * Initialize PWA install event listeners
   */
  initInstallListeners() {
    if (typeof window === "undefined") return;

    // A. Native beforeinstallprompt (Chromium / Edge / Android)
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this.onInstallPromptAvailable(e);
    });

    // B. App installed event
    window.addEventListener("appinstalled", (e) => {
      this.deferredPrompt = null;
      this.isStandalone = true;
      this.onAppInstalled(e);
    });

    // C. iOS Safari install support notification
    if (this.isIos && !this.isStandalone) {
      setTimeout(() => {
        if (!this.isStandalone) {
          this.onInstallPromptAvailable({ platform: "ios" });
        }
      }, 300);
    }
  }

  /**
   * Trigger user installation prompt
   * @returns {Promise<{ outcome: string }>}
   */
  async promptInstall() {
    if (this.deferredPrompt) {
      const promptEvent = this.deferredPrompt;
      this.deferredPrompt = null;
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      return { outcome: choice.outcome }; // 'accepted' | 'dismissed'
    }

    if (this.isIos && !this.isStandalone) {
      this.onShowIosInstallGuide();
      return { outcome: "ios-guide" };
    }

    return { outcome: "unsupported" };
  }

  /**
   * Initialize online/offline network listeners
   */
  initConnectivityListeners() {
    if (typeof window === "undefined") return;

    window.addEventListener("online", () => {
      this.isOnline = true;
      this.onConnectivityChange(true);
    });

    window.addEventListener("offline", () => {
      this.isOnline = false;
      this.onConnectivityChange(false);
    });
  }
}
