## 4.1.1 — 2026-12-05

### Added

- Optional non-LTS OpenSSL 4.1.1 npm release. OpenSSL 3.5.10 remains the
  `latest` and `lts` default; 4.1.1 is published under the `next` dist-tag.

# Changelog

All notable changes to this project are documented here.

## Unreleased

### Added

- Added an optional OpenSSL 4.1.1 non-LTS build to the browser workspace version
  selector, with 3.5.10 LTS remaining the default. The npm package still ships
  only 3.5.10.
- Added browser-side SHA-256 verification of the selected OpenSSL artifact.
- Added downloadable workflow scripts, result reports, certificate expiry
  summaries, encrypted browser workspace save/restore, and non-sensitive
  workflow settings presets.
- Expanded site tests to cover both OpenSSL versions, accessibility checks, the
  file manager, setup modal, and load budget.

### Added

- Added `docs/release-signing.md`, a `sign:release` script alias, and an explicit
  OpenSSL 3.5.x security-release monitoring cadence.
- Deprecated the OpenSSL 3.1 npm range (`3.1.0` through `3.1.2`, including the
  `3.1.1-1`/`3.1.1-2` prereleases) with a migration notice and added the `lts`
  dist-tag pointing to `3.5.10`.
- Added PQC regression coverage for ML-KEM/ML-DSA algorithm availability and
  key generation, plus `docs/post-quantum.md` migration guidance.
- Added standalone `examples/browser/` classic-script and Web Worker examples,
  fixed the stale Safari manual page, and verified the examples in Chromium,
  Firefox, and WebKit.
- Created the project release key
  `B2F8DF290EC002EAF073BA0A32499492B4926B1A`, signed `v3.5.10` artifact metadata,
  and published the public key and a `v3.5.10-signed` pointer.

## 3.5.10 — 2026-12-04

### Changed

- Rebuilt the npm package for OpenSSL `3.5.10` LTS from commit
  `938b2b47eb2a7c2d12fd0f23aa14b560249883ca`.
- Updated the package `version`, `main`, files, SBOM, support matrix, and
  smoke/browser/release tests to the 3.5.10 artifact.
- Added `docs/phase-6-3.5.10.md` and reproducibility evidence for the new
  artifact.

### Added

- Added `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, maintainer
  ownership, issue/PR templates, and an optional local pre-commit hook.
- Added `docs/release-policy.md` covering immutable tags, signing/provenance
  limitations, post-release commits, and npm deprecation/rollback.
- Added Playwright browser revision checks to the supply-chain gate.

### Security

- Preserved the original `v3.1.2` release commit as `v3.1.2-pre-tests` after the
  tag was moved to include the final test suite. Future releases must not
  force-move a published tag; use a follow-up version instead.
- Documented that OpenSSL 3.1 is end-of-life upstream, that retained artifacts
  are not security-supported, and that releases currently have neither a signed
  tag/artifact bundle nor npm provenance.

## 3.1.2 — 2026-12-03

This section covers the stable `3.1.2` package. `3.1.1-1` and `3.1.1-2` were
earlier prereleases with subsets of these changes.

### Fixed

- Bundled artifact updated to OpenSSL `3.1.2`; package version is now stable
  rather than a prerelease.
- Release guard skips the Docker reproducibility gate by default; run
  `npm run preflight` explicitly before tagging/publishing.

- Regenerated retained-artifact `build.json` files with the current metadata
  generator, including the `variant` field.
- Added `src/check-reproducibility.sh` for a two-build artifact/metadata
  comparison and wired it as `npm run test:reproducibility`.
- Added a full smoke gate before `build-all-tags.sh` writes completion markers.
- Defaulted bulk builds to final 3.x tags and active release branches.
- Added the OpenSSL 1.1.1 license text for the retained 1.1.1 artifact.
- Added an explicit security-support/EOL disclaimer for retained OpenSSL
  versions.
- Pinned Playwright to `1.65.2` and added a lockfile.
- Known historical issue: the immutable published 3.1.0 tarball says `ISC` in
  package metadata while its `LICENSE` file is MIT. It is deprecated and cannot
  be overwritten.
- Made artifact verification require both checksum entries and matching
  `build.json` hashes; added regression tests.
- Fixed the lock-initialization/release ownership race.
- Hardened the browser test server (allowlist, malformed URL handling) and made
  the `locateFile` check meaningful.
- Added platform, embedded-config, and exact-version assertions to the smoke
  suite and tightened the expected-version boundary.
- Added a WASM2JS build-and-smoke verification script.
- Added automated build-tag/build-all, package-integrity, browser-traversal,
  supply-chain, release-guard, and GPG-signing regression tests.
- Added an `index.d.ts` TypeScript compile check and a reviewed `npm pack` file
  list check; TypeScript is pinned as a dev dependency.
- Added a prepublish release guard, prerelease versioning guidance, and shipped
  artifact metadata/docs in the npm package.
- Normalized WASM file modes to `0644`, added `engines`, and clarified
  `builtAt` and metadata semantics.
- Replaced the live CA bootstrap with a committed CA bundle; all apt packages,
  including `ca-certificates`, now come from the snapshot.
- Pre-download and SHA-256-verify the emsdk wasm-binaries and Node archives.
- Validate Docker toolchain labels against expected emsdk/snapshot values.
- Verified browser tests in Chromium, Firefox, and WebKit, including
  certificates and worker digest tests.
- Added `docs/supply-chain.md`, `docs/maintenance.md`, a CycloneDX SBOM
  generator, supply-chain freshness checks, and a `provenance.json` with image
  ID/SBOM reference.
- Added an optional GPG release-signing script and documented unsigned
  tags/npm provenance and Playwright browser-hash limitations.

## 3.1.1 — 2026-12-03

- Published the OpenSSL 3.1.1 package. Superseded by 3.1.2.

## 3.1.1-1 — 2026-12-03

### Fixed

- Rebuilt `openssl-3.1.1`, `openssl-3.1.0`, `openssl-3.0.8`, and
  `OpenSSL_1_1_1-stable` with `linux-generic32`, the target that matches wasm32
  BIGNUM assumptions.
- RSA/EC key generation and self-signed certificate creation now work in the
  rebuilt artifacts.
- Added the embedded OpenSSL configuration at `/usr/local/ssl/openssl.cnf`.
- Build failures now propagate, stale markers are retried, and expected commit
  hashes prevent wrong-ref artifacts.
- Failed rebuilds preserve the previous artifact; builds use temporary
  directories and staged replacement with rollback/recovery.
- Added per-ref locks, signal cleanup, and Docker daemon detection.
- Added branch/tag filtering to avoid noisy historical builds.

### Hardened

- Locks now record the owning PID and process start time; dead/PID-reused locks
  are reclaimed and stale locks can be cleaned in bulk.
- Temporary, staging, and failed-log directories are garbage-collected by age.
- Artifact replacement uses a staged directory promotion with rollback and
  crash recovery instead of two independent file renames.
- Artifacts include `SHA256SUMS` and `build.json`; completion markers require
  checksum verification.
- Sanitized output names include a short ref hash when needed to prevent
  collisions.
- Added tag/branch include-exclude filters and `src/build-matrix.sh`.
- Added `test/build-system.sh` for lock, cleanup, checksum, promotion, and
  recovery regression tests.

### Reproducibility

- Ubuntu packages now come from the `20261201T000000Z` apt snapshot.
- Added pinned `SOURCE_DATE_EPOCH=1796083200` for deterministic OpenSSL build
  timestamps.
- `build.json` records the resolved OpenSSL commit, emsdk version/commit, Ubuntu
  snapshot, source date, timestamp, and artifact hashes.
- Verified consecutive `openssl-3.1.0` and `openssl-3.1.1` builds produced
  identical artifacts and metadata; see `docs/phase-3-reproducibility.md` and
  `docs/phase-4-artifact-remediation.md`.

### Verification

- Added an on-demand Playwright browser harness covering version, `locateFile`,
  filesystem writes, digest, encryption/decryption, RSA/EC keygen, and a web
  worker. Verified with Chrome/headless Chrome.
- Added `test/esm-run.mjs` for CommonJS/ESM interop.
- Added `src/build-wasm2js.sh` and verified the WASM2JS artifact with the full
  smoke suite under Node.
- Added `npm run test:esm`, `npm run test:browser`, and
  `npm run build:wasm2js`.

### Added

- On-demand CI via `src/ci.sh` with version-aware smoke tests, decryption and key
  validation, and a configurable timeout.
- TypeScript declarations, OpenSSL license text, changelog, release checklist,
  and Phase 0 support inventory.
- Filesystem/config guidance and one-command-per-instance documentation.

### Changed

- Package version is `3.1.1-1` with `main` pointing at `bin/openssl-3.1.1` and
  `publishConfig.tag: "latest"`.
- The npm package now includes `src/` and `test/` so its scripts work after
  installation.
- License metadata is MIT for the wrapper; the bundled OpenSSL artifact remains
  under its own license.

### Artifacts

- Rebuilt and tested `openssl-3.1.1`, `openssl-3.0.8`, `OpenSSL_1_1_1w`, and
  `OpenSSL_1_1_1-stable`; retained `openssl-3.1.0` as a fallback.
- Removed 61 legacy directories and all 1.0.x artifacts.
- `bin/` now contains five retained artifacts with checksums and metadata.

### Known issues

- 61 legacy artifact directories have been removed. The retained set is
  `openssl-3.1.1`, `openssl-3.1.0`, `openssl-3.0.8`, `OpenSSL_1_1_1w`, and
  `OpenSSL_1_1_1-stable`.
- OpenSSL 1.0.x is unsupported: `OpenSSL_1_0_2u` produced a non-modularized
  artifact.
- `OpenSSL_1_1_1-stable` reports `1.1.1x-dev`; build a release tag before
  publishing a 1.1.1 package.
- The Safari application is not separately verified; Chromium, Firefox, and WebKit engine tests pass.
- WASM2JS is verification-only and is not shipped in the npm package.
- Cross-architecture reproducibility and full Docker image-layer reproducibility
  are not yet verified.
- The pinned apt snapshot is slow on arm64 for the first image build.
