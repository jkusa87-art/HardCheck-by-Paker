/* Service worker: aplikacja działa offline (poza testem prędkości sieci) */
const CACHE = 'hardcheck-v17-sdk-pilot';
const FILES = ['./', 'index.html', 'style.css', 'helpers.js', 'modules.js', 'native.js', 'app.js', 'paker-ads.js', 'paker-theme.js', 'paker-settings-sdk.js', 'settings-profile-ui.js', 'settings-profile.css', 'i18n.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'img/tarcza.webp', 'img/info.webp', 'img/screen.webp', 'img/touch.webp', 'img/keyboard.webp', 'img/camera.webp', 'img/mic.webp', 'img/speakers.webp', 'img/battery.webp', 'img/sensors.webp', 'img/cpu.webp', 'img/gpu.webp', 'img/storage.webp', 'img/net.webp', 'img/spec.webp', 'img/smart.webp', 'img/ports.webp'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hardcheck-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(e.request))
  );
});
