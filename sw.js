// Service worker of the installed app. It only makes the site installable and opens a simple «no connection» page
// when the phone is offline; everything else (screens, market data) always comes fresh from the network.
const OFFLINE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0A0A08;color:#eee;font:16px system-ui;text-align:center"><div><b style="font-size:20px">Нет связи</b><p>Проверьте интернет и откройте приложение снова.</p></div></body>';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'content-type': 'text/html; charset=utf-8' } })));
});
