const CACHE_NAME = "my-dance-techniques-v392-director-messenger-measurements";
const CORE_ASSETS = [
  "./director-family-messenger.js",
  "./director-family-messenger.css",
  "./boutique-payment-reviews.js",
  "./photo-frame-library.js",
  "./photo-frame-gallery.css",
  "./assets/photo-frames/christmas-group.png",
  "./staff-messages.css",
  "./resource-library.css",
  "./resource-library.mjs",
  "./resource-bulk-import.css",
  "./resource-bulk-import.mjs",
  "./vendor/fflate-0.8.2.mjs",
  "./communication-personalization.mjs",
  "./assets/search-input.css",
  "./assets/action-icons.css",
  "./assets/action-view.png",
  "./assets/action-download.png",
  "./assets/search-magnifying-glass.png",
  "./newsletter.html",
  "./newsletter-web.css",
  "./newsletter-web-shared.mjs",
  "./newsletter-web-editor.mjs",
  "./newsletter-web-reader.mjs",
  "./newsletter-email-images.mjs?v=20261030",
  "./newsletter-email-logo.mjs",
  "./newsletter-history.js?v=20261030-shared-images",
  "./student-photo-save.mjs?v=20261025",
  "./attendance-storage.js?v=student-storage-20261020",
  "./attendance-preview.js?v=attendance-workflows-20261020",
  "./attendance-preview.css?v=attendance-workflows-20261020",
  "./assets/teacher-class-action-deliveries.png",
  "./assets/teacher-class-actions.png",
  "./assets/teacher-measurements.png",
  "./teacher-work-clock.js",
  "./assets/event-check-in-out.png",
  "./payroll-statements.js",
  "./enrollment-tuition-confirmation.js",
  "./vendor/pdf-lib-1.17.1.min.js",
  "./assets/director-open-shape-magic.png",
  "./director-corner.js?v=20261020-shared-status",
  "./director-corner.css?v=20260908",
  "./director-duet.js?v=20260918",
  "./director-task-sync.js?v=20260908",
  "./assets/photo-frames/butterflies.png",
  "./assets/photo-frames/boutique-delivery.png",
  "./assets/photo-frames/dance-besties.png",
  "./assets/photo-frames/hispanic-heritage.png",
  "./assets/photo-frames/first-position.png",
  "./assets/photo-frames/christmas-tree.png",
  "./assets/photo-frames/santa-hat.png",
  "./assets/photo-frames/thanksgiving.png",
  "./assets/photo-frames/last-day-of-dance.webp",
  "./assets/photo-frames/last-day-of-dance-2027.png",
  "./assets/photo-frames/group-thankful.png",
  "./assets/photo-frames/twinkle-toes-group.png",
  "./assets/photo-frames/measurements.png",

  "./roster-care.js?v=20260908",
  "./roster-care.css?v=20260908",
  "./",
  "./index.html",
  "./web-submissions.mjs",
  "./web-submissions.css",
  "./inquiry-age.mjs",
  "./dt-touch/writing-fields.mjs?v=20261028-notes-optout",
  "./dt-touch/writing-fields.css",
  "./dt-touch/behavior-interview.mjs",
  "./manifest.webmanifest",
  "./supabase-auth.js?v=20261113-resource-analysis",
  "./data/partner-schools.js",
  "./dt-touch/dt-touch.js?v=20260722c",
  "./config/dt-touch-voice.json",
  "./assets/app-icon-192.png?v=20260723-full-bleed-icon",
  "./assets/app-icon-512.png?v=20260723-full-bleed-icon",
  "./assets/apple-touch-icon.png?v=20260723-full-bleed-icon",
  "./assets/favicon-64.png?v=20260723-full-bleed-icon",
  "./assets/app-icon-my-day.png",
  "./assets/app-icon-rosters.png",
  "./assets/app-icon-music.png",
  "./assets/app-icon-curriculum.png",
  "./assets/app-icon-schedule.png",
  "./assets/app-icon-messages.png",
  "./assets/dance-techniques-logo-only.png",
  "./assets/boutique-label-logo.png",
  "./assets/app-icon-payday.png",
  "./assets/app-icon-partner-schools.png",
  "./assets/dance-techniques-blush-logo.png",
  "./assets/dance-techniques-logo-only.png",
  "./assets/team-talk-blush-logo.png",
  "./assets/director-dashboard-title.png",
  "./assets/birthday-crown-ring.png",
  "./assets/birthday-crown-ring-sage.png",
  "./assets/teacher-tools-sign-in-background.png",
  "./assets/my-dance-techniques/dt-main-logo.png",
  "./assets/my-dance-techniques/blush-logo-exact.png",
  "./assets/my-dance-techniques/floral-corner-top-left.png",
  "./assets/my-dance-techniques/ballet-shoes-top-right.png",
  "./assets/my-dance-techniques/floral-corner-bottom-left.png",
  "./assets/my-dance-techniques/floral-corner-bottom-right.png",
  "./assets/my-dance-techniques/gold-sparkles.png",
  "./assets/my-dance-techniques/parent-portal-illustration.png",
  "./assets/my-dance-techniques/teacher-tools-illustration.png",
  "./assets/my-dance-techniques/director-dashboard-illustration.png",
  "./assets/my-dance-techniques/director-center-logo-exact.png",
  "./assets/my-dance-techniques/coming-soon-banner.png",
  "./assets/my-dance-techniques/coming-soon-banner-v2.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        CORE_ASSETS
          .filter((asset) => asset !== "./" && asset !== "./index.html")
          .map((asset) => cache.add(asset))
      );
      try {
        const response = await fetch("./index.html", { cache: "no-store" });
        if (response.ok) await cache.put("./index.html", response);
      } catch (error) {
        console.warn("Dashboard navigation shell will be cached after the next successful load.", error);
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
          }
          return response;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  const mustBeFresh = ["script", "style", "document"].includes(event.request.destination)
    || /\.(?:js|css|html)$/i.test(requestUrl.pathname)
    || /\/assets\/(?:search-magnifying-glass|action-view|action-download)\.png$/.test(requestUrl.pathname);

  if (mustBeFresh) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .then((response) => {
          if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put(event.request, response.clone()));
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request).then((response) => {
      if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put(event.request, response.clone()));
      return response;
    }))
  );
});

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data?.json() || {}; } catch (error) { payload = { body: event.data?.text() || "" }; }
  const title = payload.title || "Dance Techniques";
  const options = {
    body: payload.body || "You have a new notification.",
    icon: "./assets/app-icon-192.png?v=20260723-full-bleed-icon",
    badge: "./assets/favicon-64.png?v=20260723-full-bleed-icon",
    data: { url: payload.url || "./?open=notifications", notificationId: payload.notificationId || "" },
    tag: payload.tag || payload.notificationId || "dance-techniques",
    renotify: Boolean(payload.urgent)
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "./?open=notifications", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    const existing = clients.find((client) => client.url.startsWith(self.location.origin));
    if (existing) return existing.focus().then(() => existing.navigate(target));
    return self.clients.openWindow(target);
  }));
});
