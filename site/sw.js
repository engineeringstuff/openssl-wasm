"use strict";

const VERSION = "3.5.10-101";
const CACHE = `openssl-wasm-console-${VERSION}`;
const ASSETS = [
  "./",
  "./index.html",
  "./app.js",
  "./workflows.js",
  "./worker.js",
  "./styles.css",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./assets/headshot.jpg",
  "./bin/openssl-3.5.10/openssl.js",
  "./bin/openssl-3.5.10/openssl.wasm",
  "./bin/openssl-3.5.10/build.json",
  "./bin/openssl-4.1.1/openssl.js",
  "./bin/openssl-4.1.1/openssl.wasm",
  "./bin/openssl-4.1.1/build.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith("openssl-wasm-console-") && key !== CACHE).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isAppAsset = /\.(?:html|js|css|json|webmanifest|wasm)$/.test(url.pathname);
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request, { cache: "no-store" }).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => caches.open(CACHE).then((cache) => cache.match(event.request)).then((cached) => cached || caches.open(CACHE).then((cache) => cache.match("./index.html")))),
    );
    return;
  }

  if (isAppAsset) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" }).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => caches.open(CACHE).then((cache) => cache.match(event.request)).then((cached) => cached || Response.error())),
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE).then((cache) => cache.match(event.request)).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      });
    }),
  );
});
