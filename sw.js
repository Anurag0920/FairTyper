/**
 * FairTyper - Production-Ready Progressive Web App Service Worker
 * Versioned Offline-First Architecture. 100% Client-Side.
 */

const CACHE_VERSION = "v1.0.4";
const CACHE_NAME = `fairtyper-${CACHE_VERSION}`;

// Essential application shell and static assets
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/favicon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-192.png",
  "./assets/icon-maskable-512.png",
  "./assets/audio/celestial-carol.wav",
  "./assets/audio/dreamy-ambient.wav",
  "./assets/audio/gentle-piano-flow.wav",
  "./css/themes.css",
  "./css/main.css",
  "./css/header-footer.css",
  "./css/typing.css",
  "./css/results.css",
  "./css/modal.css",
  "./css/keyboard.css",
  "./css/command-palette.css",
  "./js/main.js",
  "./js/audio/sound-synthesizer.js",
  "./js/audio/musical-sound-engine.js",
  "./js/components/achievements.js",
  "./js/components/command-palette.js",
  "./js/components/custom-studio-modal.js",
  "./js/components/keyboard-visualizer.js",
  "./js/components/results-chart.js",
  "./js/components/settings-modal.js",
  "./js/components/stats-modal.js",
  "./js/engine/caret-manager.js",
  "./js/engine/daily-progress.js",
  "./js/engine/input-pipeline.js",
  "./js/engine/rhythm-tracker.js",
  "./js/engine/timer.js",
  "./js/engine/typing-engine.js",
  "./js/engine/unicode-grapheme.js",
  "./js/pwa/pwa-manager.js",
  "./js/security/sanitize.js",
  "./js/storage/indexed-db.js",
  "./js/storage/local-storage.js",
  "./js/words/custom-library-utils.js",
  "./js/words/english-200.js",
  "./js/words/english-1000.js",
  "./js/words/hindi-library.js",
  "./js/words/programming.js",
  "./js/words/quotes.js",
  "./js/words/word-generator.js"
];

// 1. INSTALL LIFECYCLE
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    }).catch((err) => {
      console.warn("[FairTyper SW] Pre-caching asset error:", err);
    })
  );
});

// 2. ACTIVATE LIFECYCLE: Safe cache cleanup for obsolete versions
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          // Delete obsolete FairTyper caches, preserve unrelated caches
          if (key.startsWith("fairtyper-") && key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return Promise.resolve();
        })
      );
    }).then(() => {
      return self.clients.claim();
    })
  );
});

// 3. FETCH LIFECYCLE: Intelligent caching strategies per request type
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Only handle same-origin HTTP/HTTPS GET requests; never intercept or cache external origins
  if (request.method !== "GET" || !url.protocol.startsWith("http") || url.origin !== self.location.origin) {
    return;
  }

  // A. Navigation Requests (HTML document) -> Network-First with Fast Timeout & Cache Fallback
  if (request.mode === "navigate") {
    event.respondWith(
      new Promise((resolve) => {
        let isSettled = false;
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timeoutId = setTimeout(() => {
          if (!isSettled) {
            isSettled = true;
            if (controller) {
              try { controller.abort(); } catch (_) {}
            }
            // Degraded network timeout: immediately serve cached shell without hanging
            caches.open(CACHE_NAME).then((cache) => {
              cache.match("./index.html").then((cached) => {
                if (cached) return resolve(cached);
                cache.match("./").then((cachedRoot) => resolve(cachedRoot || caches.match("./index.html")));
              });
            }).catch(() => caches.match("./index.html").then(resolve));
          }
        }, 2500);

        fetch(request, controller ? { signal: controller.signal } : {})
          .then((networkResponse) => {
            if (!isSettled) {
              isSettled = true;
              clearTimeout(timeoutId);
              if (networkResponse && networkResponse.status === 200) {
                const responseClone = networkResponse.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", responseClone));
              }
              resolve(networkResponse);
            }
          })
          .catch(() => {
            if (!isSettled) {
              isSettled = true;
              clearTimeout(timeoutId);
              caches.open(CACHE_NAME).then((cache) => {
                cache.match("./index.html").then((cachedIndex) => {
                  if (cachedIndex) return resolve(cachedIndex);
                  cache.match("./").then((cachedRoot) => resolve(cachedRoot || caches.match("./index.html")));
                });
              }).catch(() => caches.match("./index.html").then(resolve));
            }
          });
      })
    );
    return;
  }

  // B. Static Assets (CSS, JS, Audio, Images)
  // Code & style assets use Network-First (updating cache cleanly) with offline Cache fallback;
  // heavy media/audio uses Cache-First with background refresh.
  const isCodeOrStyle =
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".webmanifest") ||
    url.pathname.endsWith(".svg");

  if (isCodeOrStyle) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        return fetch(request, { cache: "no-cache" })
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200 && networkResponse.type === "basic") {
              try {
                cache.put(request, networkResponse.clone());
              } catch (e) {
                console.warn("[FairTyper SW] Dynamic cache put error (quota?):", e);
              }
            }
            return networkResponse;
          })
          .catch((err) => {
            return cache.match(request).then((cachedResponse) => {
              if (cachedResponse) return cachedResponse;
              if (request.destination === "image") return cache.match("./assets/favicon.svg");
              return Promise.reject(err);
            });
          });
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }

        return fetch(request).then((networkResponse) => {
          if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== "basic") {
            return networkResponse;
          }

          const responseClone = networkResponse.clone();
          try {
            cache.put(request, responseClone);
          } catch (e) {
            console.warn("[FairTyper SW] Dynamic cache put error (quota?):", e);
          }

          return networkResponse;
        }).catch((err) => {
          if (request.destination === "image") {
            return cache.match("./assets/favicon.svg");
          }
          return Promise.reject(err);
        });
      });
    })
  );
});

// 4. MESSAGE EVENT: Handle client communication (skip waiting, version inspection)
self.addEventListener("message", (event) => {
  if (!event.data) return;

  if (event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (event.data.type === "GET_VERSION") {
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage({ version: CACHE_VERSION, cacheName: CACHE_NAME });
    }
  }
});
