/* Opens the site from the copy on this device and reads a newer one in the background. Only the sealed page is kept. */
'use strict';
const PAGE = self.registration.scope, BOX = 'stock-page';
const kept = async () => (await caches.open(BOX)).match(PAGE);
let busy = null, last = 0;

async function read() {
  const r = await fetch(PAGE, { cache: 'no-cache', credentials: 'omit' }), text = r.ok && !r.redirected ? await r.text() : '';
  if (!/"iv":"[^"]+"/.test(text)) return; /* an error page or the sign-in page of a public network */
  const had = await kept(); last = Date.now();
  if (!had || await had.text() !== text) await (await caches.open(BOX)).put(PAGE, new Response(text, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
}
const refresh = () => busy ||= read().catch(() => { /* offline: the copy stays */ }).finally(() => { busy = null; });

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(refresh()); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate' || e.request.method !== 'GET' || e.request.url.split(/[?#]/)[0] !== PAGE) return;
  e.respondWith(kept().catch(() => null).then(hit => hit || fetch(e.request))); e.waitUntil(refresh());
});
/* The page tells which version it is, and hears when the copy is another one. */
self.addEventListener('message', e => {
  const page = e.data?.page; if (typeof page !== 'string') return;
  e.waitUntil((async () => {
    if (busy || Date.now() - last > 60000) await refresh();
    const hit = await kept(); if (hit && !(await hit.text()).includes(`"iv":"${page}"`)) e.source?.postMessage('newer');
  })());
});
