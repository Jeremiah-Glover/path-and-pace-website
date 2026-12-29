// Shows "your move" when the game is closed. It keeps no copies of the site.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'House Glover Chess', { body: d.body || 'Your move.', icon: 'icon.png', badge: 'icon.png', tag: 'chess', renotify: true }),
    self.navigator.setAppBadge?.(1).catch(() => {}),
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => { const open = all.find((c) => c.url.startsWith(self.registration.scope)); return open ? open.focus() : self.clients.openWindow(self.registration.scope); }));
});
