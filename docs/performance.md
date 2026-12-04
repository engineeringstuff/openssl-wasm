# Performance notes

## Budgets

- Cold app shell should load without compiling the WASM bundle.
- The browser worker compiles the OpenSSL module only when a command or
  workflow runs.
- The service worker caches `openssl.js`, `openssl.wasm`, and app assets for
  repeat visits and offline use.
- Avoid adding large UI dependencies or CDN assets.

## What to measure

- First contentful paint and time to interactive.
- Command time versus module initialization time.
- WASM memory after large certificate or key operations.
- Mobile behavior for the Files tab, workflow modals, and result tables.
- Browser test runtime.

The site test includes basic browser loading and interaction checks. Use browser
DevTools Performance and Memory panels for changes affecting the WASM bundle or
worker lifecycle.
