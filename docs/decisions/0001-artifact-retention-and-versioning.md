# ADR 0001: Artifact retention and versioning

- Status: Accepted
- Date: 2026-12-02
- Phase: 0

## Context

`bin/` contains 65 generated artifacts. The Phase 0 probe found:

- 34 artifacts are non-modularized and cannot be used through the current
  factory API.
- 29 modularized artifacts are stale `linux-aarch64` builds with no embedded
  config; RSA key generation fails.
- Only `openssl-3.1.0` and `OpenSSL_1_1_1-stable` were rebuilt with
  `linux-generic32`, embedded config, and working RSA key generation.
- The checked-in artifacts total 117.5 MB; `bin/` is 126 MB on disk.

The published `3.1.0` package contains the old broken artifact. The current
working tree has an unpublished `3.1.0-1` rebuild.

## Decisions

### 1. Supported artifact set

Supported or candidate artifacts:

| Ref | Decision |
| --- | --- |
| `openssl-3.1.0` | Keep as the current package fallback |
| `openssl-3.1.1` | Build and publish as the next package release |
| `openssl-3.0.8` | Rebuild and support as the 3.0 artifact |
| `OpenSSL_1_1_1-stable` | Keep as the current 1.1.1 branch artifact |
| `OpenSSL_1_0_2u` | Rebuild only if 1.0.2 support is required; otherwise remove |

### 2. Legacy artifact retirement

Remove or archive:

- All OpenSSL 1.0.1 artifacts.
- All OpenSSL 1.0.2 artifacts except the 1.0.2u candidate.
- All OpenSSL 1.1.1 patch artifacts except the selected 1.1.1 artifact.
- All OpenSSL 3.0.0–3.0.7 artifacts, superseded by 3.0.8.
- Branch artifacts `openssl-3.0`, `openssl-3.1`, and the legacy stable-branch
  copies that are not part of the supported set.

Branch artifacts are not release artifacts. Tags are the source of truth.

### 3. Package versioning

Prefer publishing `3.1.1` after building the corresponding OpenSSL tag. This
gives a clean semver bump and fixes users pinned to `^3.1.0`.

If `3.1.1` is not feasible:

- Publish a non-prerelease rebuild, or
- Use a prerelease suffix such as `3.1.1-2` and publish it as `latest`.

npm normalizes `+build` metadata to the base version, so build metadata cannot
create a distinct npm release. Prerelease ranges do not satisfy `^3.1.1`; users
should install the explicit rebuild or update the range.

### 4. Artifact storage

Keep the supported artifacts in git for now. Remove the legacy directories.
Do not introduce Git LFS until the supported set exceeds roughly 20 MB.

### 5. Runtime and CI targets

- Node.js 20 or newer.
- Current evergreen browsers with WebAssembly BigInt support.
- Web workers and WASM2JS are verification targets, not current release gates.
- CI remains on demand. No GitHub Actions workflow will be added.

### 6. Reproducibility

The base image and emsdk are pinned. Apt packages and the selected upstream ref
still resolve at build time. Byte-for-byte reproducibility is a Phase 3 goal, not
a current guarantee. (Superseded by the Phase 3 update below.)

## Consequences

- `bin/` should shrink from roughly 126 MB to roughly 9 MB after cleanup.
- Phase 4 must rebuild the retained artifacts and run the full smoke suite.
- `3.1.0` should be deprecated after the replacement package is published.
- The 1.1.1 branch artifact reports `1.1.1x-dev`; a release tag should be built
  before publishing a 1.1.1 npm version.
- Historical artifacts become unavailable from this repository unless archived
  separately.

## Follow-up validation

These are Phase 4 checks, not blockers to the policy decision:

- Verify `OpenSSL_1_0_2u` builds and passes the smoke suite. If not, remove it
  from the supported set.
- Choose and build the 1.1.1 release tag intended for npm publication.
- Decide whether `3.0.8` remains the supported 3.0 artifact or should be
  replaced by a newer 3.0 patch.
- Confirm the selected `3.1.1` tag builds and passes all smoke checks.

## Phase 3 update

Phase 3 supersedes the earlier partial-reproducibility statement:

- Ubuntu packages now come from the `20261201T000000Z` snapshot.
- `SOURCE_DATE_EPOCH=1796083200` is set for OpenSSL builds and metadata.
- Two `openssl-3.1.0` rebuilds produced identical `openssl.js`,
  `openssl.wasm`, `SHA256SUMS`, and `build.json` hashes.
- Cross-architecture reproducibility and full Docker image-layer reproducibility
  remain unverified.

See [`../phase-3-reproducibility.md`](../phase-3-reproducibility.md).

## Phase 4 update

Phase 4 applied the retention policy:

- Rebuilt `openssl-3.1.1`, `openssl-3.0.8`, `OpenSSL_1_1_1w`, and
  `OpenSSL_1_1_1-stable` with the hardened pipeline; all pass the 15-check smoke
  suite (1.1.1 skips the OpenSSL-3-only provider check).
- Retained `openssl-3.1.0` as the fallback artifact.
- `OpenSSL_1_0_2u` compiled, but the resulting module was not modularized and
  failed the factory API check. It is unsupported and was removed with the rest
  of 1.0.x.
- Removed 61 legacy artifact directories.
- Switched the package to `3.1.2` with `bin/openssl-3.1.2` as `main`.

Final supported set: `openssl-3.1.2`, `openssl-3.1.1`, `openssl-3.1.0`,
`openssl-3.0.8`, `OpenSSL_1_1_1w`, and `OpenSSL_1_1_1-stable`. The `w` tag is the 1.1.1 release;
the stable branch remains a development artifact. The package version is
`3.1.2`.
