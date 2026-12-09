/* Service Worker FACTURE PRO — notifications Web Push. */
self.addEventListener("install", () => {
  self.skipWaiting();
});

/* Fetch handler (installabilité PWA + future mise en cache) : réseau d'abord,
   sans jamais masquer les erreurs ni transformer les erreurs en réponses vides. */
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "FACTURE PRO", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "FACTURE PRO";
  const options = {
    body: data.body || "Vous avez une nouvelle notification.",
    icon: "/logo.png",
    badge: "/logo.png",
    tag: data.tag || "facture-pro",
    renotify: true,
    data: { url: data.href || "/notifications" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/notifications", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
