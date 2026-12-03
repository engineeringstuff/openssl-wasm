# Safari manual verification

Playwright WebKit is automated in `npm run test:browser:all` or `BROWSER=webkit npm run test:browser`, but the Safari
application is not safely automatable in this environment. Before release,
open this page in Safari:

1. Serve the repository locally, for example:
   `python3 -m http.server 8080 --bind 127.0.0.1`
2. Open `http://127.0.0.1:8080/test/browser/safari.html` in Safari.
3. Confirm the page reports `ALL PASS`.
4. Confirm the worker check reports a version and digest result.
5. Repeat with Web Inspector open and check for uncaught exceptions.

This manual check covers the same version, config, digest, encryption,
key-generation, certificate, and worker paths as the automated browsers.
