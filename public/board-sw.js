/*
 * Bonna staff board service worker.
 * Push notifications and notification clicks ONLY: there is deliberately no `fetch` handler,
 * so nothing is cached and pages (public menus with ISR included) always come from the network.
 */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: event.data ? event.data.text() : "Bonna" };
  }
  const title = data.title || "Bonna";
  const options = {
    body: data.body || "",
    icon: "/pwa/icon-192.png",
    badge: "/pwa/badge-96.png",
    tag: data.tag || undefined,
    renotify: Boolean(data.tag && data.renotify),
    requireInteraction: true,
    vibrate: [200, 100, 200, 100, 400],
    data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || "/";
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      // Focus an open board for this restaurant if there is one, else open it.
      for (const w of windows) {
        if (w.url.split("?")[0] === target && "focus" in w) return w.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
