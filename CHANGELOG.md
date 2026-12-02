# Changelog

All notable changes to this project are documented here.

## Unreleased — package 3.1.0-1

### Fixed

- Rebuilt `openssl-3.1.0` and `OpenSSL_1_1_1-stable` with `linux-generic32`, the
  target that matches wasm32 BIGNUM assumptions.
- RSA/EC key generation and self-signed certificate creation now work in the
  rebuilt artifacts.
- Added the embedded OpenSSL configuration at `/usr/local/ssl/openssl.cnf`.
- Build failures now propagate, stale markers are retried, and expected commit
  hashes prevent wrong-ref artifacts.
- Failed rebuilds preserve the previous artifact; builds use temporary
  directories and atomic replacement.
- Added per-ref locks, signal cleanup, and Docker daemon detection.
- Added branch/tag filtering to avoid noisy historical builds.

### Added

- On-demand CI via `src/ci.sh` with version-aware smoke tests, decryption and key
  validation, and a configurable timeout.
- TypeScript declarations, OpenSSL license text, changelog, release checklist,
  and Phase 0 support inventory.
- Filesystem/config guidance and one-command-per-instance documentation.

### Changed

- Package version is `3.1.0-1` with `publishConfig.tag: "latest"`.
- The npm package now includes `src/` and `test/` so its scripts work after
  installation.
- License metadata is MIT for the wrapper; the bundled OpenSSL artifact remains
  under its own license.

### Known issues

- 61 historical artifact directories under `bin/` are not rebuilt with the
  current toolchain. They are documented in `docs/supported-versions.md` and are
  planned for removal or replacement in Phase 4.
- `OpenSSL_1_1_1-stable` reports `1.1.1x-dev`; build a release tag before
  publishing a 1.1.1 package.
- Browser, web-worker, and WASM2JS verification are planned for Phase 5.
- Byte-for-byte reproducibility is not yet guaranteed; apt packages and upstream
  refs still resolve at build time.
