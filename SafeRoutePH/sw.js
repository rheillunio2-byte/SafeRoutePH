"use strict";
// Offline support: cache the app shell and data so plans, checklists and contacts open without internet.
// Map tiles and live official sites are never cached here.
const CACHE = "saferoute-v5";
const SHELL = ["./", "index.html", "styles.css", "app.js", "lib.js", "manifest.webmanifest", "icons/icon.svg", "icons/logo.svg",
  "data/contacts.json", "data/sources.json", "data/advisories.json", "data/facilities.json", "data/checklists.json", "data/guides.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first so emergency data is fresh when online; fall back to cache offline.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || caches.match("index.html")))
  );
});
