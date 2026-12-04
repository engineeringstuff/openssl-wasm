# Browser support

The browser workspace requires a modern browser with WebAssembly BigInt and
service-worker support.

- Chromium-based browsers: supported and tested.
- Firefox: supported and tested.
- Safari/WebKit: supported and tested for the console, workflows, files,
  dialogs, worker, and offline reload.
- Mobile browsers: use the Files dialog and workflow modals; very small screens
  may require scrolling inside long result tables.
- Private/incognito windows may restrict service-worker storage; offline reload
  may not work there.
- PWA installation is browser-dependent. If the install prompt is unavailable,
  use the browser’s Install/Add to Home Screen menu.

The npm module has separate requirements: Node.js 20+ and WebAssembly BigInt
support.
