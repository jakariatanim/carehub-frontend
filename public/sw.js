/* CareHub Service Worker — Privacy-safe generic background medicine reminders */
/* global self, URL */
'use strict';

const DEFAULT_TITLE = 'CareHub রিমাইন্ডার';
const DEFAULT_BODY = 'ওষুধ খাওয়ার সময় হয়েছে — CareHub খুলে দেখুন';
const ALLOWED_PATHS = new Set(['/patient/today', '/notifications']);

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let title = DEFAULT_TITLE;
  let body = DEFAULT_BODY;
  let targetUrl = '/patient/today';
  let tag = 'carehub-dose-reminder';

  if (event.data) {
    try {
      const data = event.data.json();
      if (data && typeof data.title === 'string' && data.title.trim()) {
        title = data.title.trim();
      }
      if (data && typeof data.body === 'string' && data.body.trim()) {
        body = data.body.trim();
      }
      if (data && typeof data.url === 'string' && ALLOWED_PATHS.has(data.url)) {
        targetUrl = data.url;
      }
      if (data && typeof data.tag === 'string' && data.tag.trim()) {
        tag = data.tag.trim();
      }
    } catch {
      // Fall back to generic Bengali reminder copy
    }
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag,
      renotify: true,
      data: { url: targetUrl },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification && event.notification.data && event.notification.data.url;
  const safePath = ALLOWED_PATHS.has(rawUrl) ? rawUrl : '/patient/today';
  const absoluteUrl = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          if ('navigate' in client) {
            return client.navigate(absoluteUrl).then((navigated) => (navigated || client).focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(absoluteUrl);
      }
      return undefined;
    }),
  );
});
