// BayarenRek! Service Worker for Web Push Notifications

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {
    title: 'BayarenRek!',
    body: 'Ada pembaruan baru di BayarenRek!',
    url: '/notifications',
  };

  try {
    const parsed = event.data.json();
    payload = {
      title: parsed.title || 'BayarenRek!',
      body: parsed.body || payload.body,
      url: parsed.url || '/notifications',
    };
  } catch {
    payload.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: payload.url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/notifications';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    }),
  );
});
