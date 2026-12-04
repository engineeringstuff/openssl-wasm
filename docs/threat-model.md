# Browser workspace threat model

## Protected assets

- Private keys and certificates loaded by the user.
- Generated keys, CSRs, certificates, CRLs, and CMS messages.
- The integrity of the local-only and reproducible-build claims.

## Trust boundaries

- The browser page is the security boundary. WebAssembly is not a separate
  security sandbox from the page.
- Files remain in page memory unless the user explicitly downloads or exports
  them.
- Service-worker caches contain application assets and artifact bytes, never
  user files.
- Password fields are passed to OpenSSL or WebCrypto for the requested
  operation; they are not written to terminal history.
- Imported workspaces and downloaded signatures are untrusted until verified.

## Explicit non-goals

- Protection from XSS, a compromised browser, or malicious extensions.
- HSM-backed key custody or FIPS validation.
- Protection from a compromised GitHub Pages origin or service worker.
- Safe storage of production private keys in a browser.

## User-facing rules

- Prefer test keys; do not assume the page is a vault.
- Treat downloaded archives and workspace exports as sensitive.
- Verify signed tags and artifact signatures when available.
- Report vulnerabilities privately as described in `SECURITY.md`.
