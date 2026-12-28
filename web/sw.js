'use strict';
// Substituted by build_pages.py. Cache only the fixed owner interface for this scope.
const RELEASE = 'd154caed22dcd3fc';
const FILES = [
  "./manifest.webmanifest",
  "./static/agenda.css?v=30ad0ad867a2",
  "./static/agenda.js?v=d4f3ced6d314",
  "./static/apple-touch-icon.png?v=2c3b3108d0d4",
  "./static/favicon.svg",
  "./static/favicon.svg?v=7aab92600f2a",
  "./static/fonts/IBMPlexSans_400Regular.ttf",
  "./static/fonts/IBMPlexSans_700Bold.ttf",
  "./static/fonts/Manrope_700Bold.ttf",
  "./static/gantt.css?v=1aa18c8bcca9",
  "./static/gantt.js?v=aadda873b992",
  "./static/generic-metrics.js?v=ffb36ed8e7c2",
  "./static/icon-192.png",
  "./static/icon-512.png",
  "./static/icon-maskable-512.png",
  "./static/notifications.css?v=8517d08228a2",
  "./static/notifications.js?v=a7ba25e28c11",
  "./static/planner.css?v=f5edd3740e09",
  "./static/planner.js?v=95a9b2eb6947",
  "./static/project-editor.css?v=8694d81a56dd",
  "./static/project-editor.js?v=2d27175f9f70",
  "./static/projects.css?v=0dc3cf74b730",
  "./static/projects.js?v=e540f8998cdb",
  "./static/pwa.css?v=14b5eebd0047",
  "./static/pwa.js?v=1523554883a3",
  "./static/roadmap.css?v=2b492361ca2a",
  "./static/roadmap.js?v=447ea1d6f941",
  "./static/worklist.css?v=6866f52f2963",
  "./static/worklist.js?v=50c9524d4fc7"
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

// The payload carries only a short label and an internal route. Browser push
// endpoints and owner credentials never appear in notification URLs.
function notificationRoute(route) {
  return typeof route==='string' && /^#(?:overview|tasks|calendar|projects)(?:\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})?$/.test(route) ? route : '#overview';
}
self.addEventListener('push', event => {
  let payload={};
  try {payload=event.data?.json() || {}} catch { /* Show a generic, safe notification. */ }
  const route=notificationRoute(payload.route);
  const title=typeof payload.title==='string' && payload.title.trim() ? payload.title.slice(0,100) : 'Плановик COO';
  const options={
    body:typeof payload.body==='string' ? payload.body.slice(0,300) : 'Открыть обзор',
    icon:new URL('./static/icon-192.png',base).href,lang:'ru',
    data:{route},actions:[{action:'open',title:route.startsWith('#calendar/')?'Открыть встречу':
      route.startsWith('#tasks/')?'Открыть задачу':route.startsWith('#projects/')?'Открыть проект':'Открыть плановик'}]
  };
  if(/^coo-[a-z0-9-]{1,48}$/.test(payload.tag||''))options.tag=payload.tag;
  event.waitUntil(self.registration.showNotification(title,options).catch(()=>{
    delete options.actions;
    return self.registration.showNotification(title,options);
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const route=notificationRoute(event.notification.data?.route);
  event.waitUntil((async()=>{
    const tabs=await self.clients.matchAll({type:'window'});
    for(const tab of tabs) {
      const current=new URL(tab.url);
      if(current.origin!==base.origin || ![base.pathname,home.pathname].includes(current.pathname)) continue;
      try {
        await tab.focus();
        tab.postMessage({type:'COO_NOTICE',route});
        return;
      } catch { /* The phone may have closed this window. */ }
    }
    await self.clients.openWindow(new URL(route,base).href);
  })());
});
