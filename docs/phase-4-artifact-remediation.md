# Phase 4 artifact remediation

Date: 2026-12-02

> **Historical snapshot:** This document records the Phase 4 state, not the
> current package contents. The current default is OpenSSL 3.5.10 with optional
> 4.1.1 artifacts. These are historical/pinned builds, not upstream-supported
> releases; see `docs/supported-versions.md` for the security-support disclaimer.

## Rebuilt artifacts

| Ref | OpenSSL commit | Platform | Config | Smoke | Metadata |
| --- | --- | --- | --- | --- | --- |
| `openssl-3.1.2` | `17a2c5111864d8e016c5f2d29c40a3746b559e9d` | `linux-generic32` | yes | 15/15 pass | `SHA256SUMS`, `build.json`, `sbom.json`, `provenance.json` |
| `openssl-3.1.1` | `2cf4e90eaaf7402bf038b158dbdacd0a15561fb7` | `linux-generic32` | yes | 15/15 pass | `SHA256SUMS`, `build.json`, `sbom.json`, `provenance.json` |
| `openssl-3.1.0` | `a92271e03a8d0dee507b6f1e7f49512568b2c7ad` | `linux-generic32` | yes | 15/15 pass | `SHA256SUMS`, `build.json` |
| `openssl-3.0.8` | `31157bc0b46e04227b8468d3e6915e4d0332777c` | `linux-generic32` | yes | 15/15 pass | `SHA256SUMS`, `build.json` |
| `OpenSSL_1_1_1w` | `e04bd3433fd84e1861bf258ea37928d9845e6a86` | `linux-generic32` | yes | 14 pass + 1 skip | `SHA256SUMS`, `build.json` |
| `OpenSSL_1_1_1-stable` | `b372b1f76450acdfed1e2301a39810146e28b02c` | `linux-generic32` | yes | 14 pass + 1 skip | `SHA256SUMS`, `build.json` |

All retained artifacts record the pinned emsdk version/commit, Ubuntu snapshot,
`SOURCE_DATE_EPOCH`, source-date timestamp (`builtAt`), variant, platform,
embedded config path, and artifact hashes. `provenance.json` records the Docker image ID and SBOM reference.

## Removed artifacts

- 61 legacy directories were removed.
- `OpenSSL_1_0_2u` was built, but the output was not modularized and failed the
  factory API check. All 1.0.x artifacts are therefore unsupported and removed.
- Branch artifacts `openssl-3.0` and `openssl-3.1` were removed; tags are the
  release source of truth.

At the end of Phase 4, `bin/` contained:

```text
OpenSSL_1_1_1-stable/
OpenSSL_1_1_1w/
openssl-3.0.8/
openssl-3.1.0/
openssl-3.1.1/
openssl-3.1.2/
```

Total size is roughly 15 MB including metadata.

## Package changes (Phase 4)

- `package.json` version: `3.1.2`
- `main`: `bin/openssl-3.1.2/openssl.js`
- npm `files`: the 3.1.2 artifact plus `SHA256SUMS`, `build.json`,
  `provenance.json`, `sbom.json`, docs, src, and tests
- Default smoke-test artifact: `bin/openssl-3.1.2`
- Default `ci.sh` ref: `openssl-3.1.2`
- Default matrix: `openssl-3.1.2`, `openssl-3.1.1`, `openssl-3.1.0`, `openssl-3.0.8`,
  `OpenSSL_1_1_1w`, `OpenSSL_1_1_1-stable`

## Verification

- `npm test`: 33 workflow-manifest, 34 build-system, 10 build-tag, 4 build-all,
  14 browser-traversal, 3 KAT, 8 evidence, 2 HSM, 2 signature, 8 interop, 6 PQC, 8 native-parity (when native
  PQC algorithms are available), 11 package, 24 release, an air-gap test, and
  15 smoke checks.
- A restricted `build-all-tags.sh` run completed end-to-end, wrote its marker,
  and passed the full smoke suite. The default selection contains 84 refs
  (73 tags + 11 branches); the full sweep has not been run.
- Every retained artifact passes the smoke suite.
- Example runner loads the 3.1.2 artifact.
- The packed 3.1.2 package installed in a clean temporary project and passed its
  tests.
- Reproducibility was re-verified for all six retained refs (`3.1.2`, `3.1.1`,
  `3.1.0`, `3.0.8`, `OpenSSL_1_1_1w`, and `OpenSSL_1_1_1-stable`) with the
  CA-bundle/emsdk-hash-hardened image. Artifact bytes and `SHA256SUMS` matched
  across builds; `build.json` was regenerated with the current generator, so its
  historical hash is not the comparison key. See
  `docs/reproducibility-evidence.json`.
- `3.1.1` artifact hashes: `openssl.js`
  `997632167d414398ee3d6c9052e23a93cb72aacfd72c990310dd3a2267e09a4c`,
  `openssl.wasm`
  `7150cdc3a0edb49048a40b57248860161e61407c325d80ef6c8573a4e5e94d26`.

## Notes

- `OpenSSL_1_1_1-stable` reports `1.1.1x-dev`; a release tag should be selected
  before publishing an npm 1.1.1 package.
- The 1.0.2 build incompatibility is an API/modularization issue in the old
  OpenSSL build system, not the wasm32 BIGNUM issue.
