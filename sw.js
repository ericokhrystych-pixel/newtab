/* держит страницу под рукой: вкладка открывается сразу и без интернета.
   меняешь файлы сайта — подними номер, иначе браузер покажет старые */
const V = 'start-1';
const FILES = ['./', 'css/app.css', 'css/ui.css', ...['boot', 'util', 'store', 'icons', 'live', 'scene', 'board', 'editor', 'dialog', 'settings', 'main'].map(n => `js/${n}.js`)];

addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(V);
  await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  await skipWaiting();
})()));
addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('start-') && k !== V) await caches.delete(k);
  await clients.claim();
})()));
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(V);
    return await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('./')) || fetch(e.request);
  })());
});
