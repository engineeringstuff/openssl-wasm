---
name: Bug report
about: Report a reproducible package, build, or browser issue
title: ""
labels: bug
assignees: ""
---

## Important

Do not include secrets, private keys, or vulnerability details. Report security
issues privately using [`SECURITY.md`](../../SECURITY.md).

## Environment

- `openssl-wasm` version:
- OpenSSL version (`openssl version -a`):
- Node.js version:
- Browser and version (if applicable):
- OS and architecture:
- Installed from: npm registry / local tarball / source build

## Reproduction

Provide a minimal reproduction. Include the command, code, expected result, and
actual result.

## Artifact verification

If the issue may be artifact-related, include:

- `SHA256SUMS` output for `openssl.js` and `openssl.wasm`.
- The relevant `build.json` fields (`ref`, `commit`, `variant`, hashes).
- Whether `npm test` and the smoke suite pass locally.
