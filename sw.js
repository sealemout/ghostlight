"use strict";
/* Ghost Light service worker — present only so the studio is
   installable (Android's install prompt asks for one). It caches
   NOTHING and never answers a request itself: every fetch falls
   through to the network exactly as if the worker weren't here,
   so recordings, Supabase calls and page updates behave precisely
   as before. */
self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (event) => { event.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", () => { /* network passthrough, on purpose */ });
