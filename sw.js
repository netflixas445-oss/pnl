// Service worker: เก็บไฟล์หน้าเว็บ + ไลบรารี ไว้ในเครื่อง → เปิดได้เร็วและเปิดได้แม้สัญญาณไม่ดี
const CACHE = 'ma3-v23';
const FILES = ['./', 'index.html', 'css/style.css', 'js/config.js', 'js/store.js', 'js/app.js',
  'icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'manifest.webmanifest'];
// ไลบรารีจาก CDN (ระบุเวอร์ชันตายตัว จึงแคชได้เลย)
const CDN_HOSTS = ['cdn.jsdelivr.net', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  // ไฟล์ของแอปเอง: network-first (ได้เวอร์ชันล่าสุดเสมอเมื่อออนไลน์ ออฟไลน์ใช้ของที่เก็บไว้)
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(e.request)
        .then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
        .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
    );
    return;
  }

  // ไลบรารี CDN: cache-first (ไม่เกี่ยวกับข้อมูล Firebase ซึ่งไปที่ googleapis.com โดยตรง)
  if (CDN_HOSTS.includes(url.hostname)) {
    e.respondWith(
      caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
        if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return r;
      }))
    );
  }
});

// แตะการแจ้งเตือนข่าว: เปิด/สลับกลับมาที่แอป
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});
