'use strict';
// Substituted by build_pages.py. Cache only the fixed owner interface for this scope.
const RELEASE = '900db1e3b91b4281';
const FILES = [
  "./manifest.webmanifest",
  "./static/agenda.css?v=6d7c399d8e92",
  "./static/agenda.js?v=3a33efab9c84",
  "./static/apple-touch-icon.png?v=2c3b3108d0d4",
  "./static/favicon.svg",
  "./static/favicon.svg?v=7aab92600f2a",
  "./static/fonts/IBMPlexSans_400Regular.ttf",
  "./static/fonts/IBMPlexSans_700Bold.ttf",
  "./static/fonts/Manrope_700Bold.ttf",
  "./static/gantt.css?v=9ebc8011aa71",
  "./static/gantt.js?v=2786b7ae39d8",
  "./static/icon-192.png",
  "./static/icon-512.png",
  "./static/icon-maskable-512.png",
  "./static/planner.css?v=2e182d98ecf5",
  "./static/planner.js?v=4a1767ede7ff",
  "./static/project-editor.css?v=87bc520aa4c5",
  "./static/project-editor.js?v=d1edecba4294",
  "./static/projects.css?v=8b803036c8fe",
  "./static/projects.js?v=2dc5ffba3feb",
  "./static/pwa.css?v=fc8471e120c6",
  "./static/pwa.js?v=1523554883a3",
  "./static/roadmap.css?v=99c8aeb02e3a",
  "./static/roadmap.js?v=ee332f5f5118",
  "./static/worklist.css?v=8aecf6fc2053",
  "./static/worklist.js?v=92a50cafa03d"
];
const base = new URL(self.registration.scope);
const prefix = 'coo-shell:' + base.pathname + ':';
const name = prefix + RELEASE;
const home = new URL('./index.html', base);
const assets = new Set(FILES.map(path => new URL(path, base).href));
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(name);
    try {
      // Reject a partially deployed build. No client switches until all assets exist.
      const options = {cache:'reload', credentials:'omit', redirect:'error'};
      const index = await fetch(base.href, options);
      if (!index.ok || !(await index.clone().text()).includes('name="coo-build" content="' + RELEASE + '"')) {
        throw Error('Incomplete planner release');
      }
      await cache.addAll([...assets].map(url => new Request(url, options)));
      await cache.put(home.href, index);
    } catch (error) {
      await caches.delete(name);
      throw error;
    }
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== name)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type !== 'ACTIVATE_UPDATE' || !event.source?.url) return;
  const from = new URL(event.source.url);
  if (from.origin === base.origin && [base.pathname, home.pathname].includes(from.pathname)) {
    event.waitUntil(self.skipWaiting());
  }
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('authorization') || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== base.origin) return;
  const launch = request.mode === 'navigate' && (url.pathname === base.pathname || url.pathname === home.pathname);
  if (!launch && !assets.has(url.href)) return;
  // Never create cache entries from a runtime request or a user's URL.
  event.respondWith((async () => {
    const cached = await caches.match(launch ? home.href : url.href, {cacheName:name});
    return cached || fetch(request);
  })());
});
