// Makes the app installable and shows a page when there is no internet.
// It must never keep a copy of pages or API answers: they hold data of students and payments,
// and would stay on a shared computer after the logout.
// lib/private-data.ts deletes every cache except this one.
const OFFLINE_CACHE = 'sos-offline-v1';
const OFFLINE_PAGE = '/offline.html';

self.addEventListener('install', (event) => {
  // Do not wait until all tabs are closed: an older version kept copies of everything
  self.skipWaiting();
  event.waitUntil(caches.open(OFFLINE_CACHE).then((cache) => cache.add(new Request(OFFLINE_PAGE, { cache: 'reload' }))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== OFFLINE_CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // Only opening a page. The browser does everything else as if this file was not there.
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_PAGE)));
});
