# Performance notes

## Budgets

- Cold app shell should load without compiling the WASM bundle.
- The browser worker compiles the OpenSSL module only when a command or
  workflow runs.
- The service worker caches `openssl.js`, `openssl.wasm`, and app assets for
  repeat visits and offline use.
- Avoid adding large UI dependencies or CDN assets.
- `npm run size` reports artifact, site, air-gap, and npm-package sizes.
- The site test enforces: app.js <= 250 KB, each artifact glue <= 200 KB, each
  WASM <= 5 MB, and DOMContentLoaded <= 10 seconds.

## What to measure

- First contentful paint and time to interactive.
- Command time versus module initialization time.
- WASM memory after large certificate or key operations.
- Mobile behavior for the Files tab, workflow modals, and result tables.
- Browser test runtime.

Capture screenshots: `npm run test:visual -- --update` after intended UI changes;
`npm run test:visual` is the regression check. The site test includes basic browser loading and interaction checks. Use browser
DevTools Performance and Memory panels for changes affecting the WASM bundle or
worker lifecycle.
