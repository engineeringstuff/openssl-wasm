# Independent security review checklist

This checklist is for an external reviewer and should be completed against the
current deployed site and source.

- Threat model: XSS, compromised origin, malicious service worker, browser
  extensions, shared devices.
- Key handling: memory-only files, no accidental persistence, paste/clipboard,
  download confirmation, PKCS#12 and encrypted-key handling.
- Worker isolation: message boundaries, malformed input, timeouts, recovery.
- Service worker: cache scope, update/reload behavior, stale assets, offline
  failure modes.
- CSP: no inline script/eval, dependency loading, worker rules.
- File operations: path traversal, unsafe names, TAR/workspace import validation.
- Result rendering: untrusted text is not interpreted as HTML.
- Release verification: signed pointer, detached signatures, SBOM/provenance.
- Accessibility review: keyboard, screen reader, zoom, contrast, focus.
- Supply chain: pinned dependencies, lockfile, upstream release cadence.

Report findings privately via `SECURITY.md`; do not open a public issue with
exploit details.
