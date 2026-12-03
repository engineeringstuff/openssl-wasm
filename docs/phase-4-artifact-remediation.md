# Phase 4 artifact remediation

Date: 2026-12-02

## Rebuilt artifacts

| Ref | OpenSSL commit | Platform | Config | Smoke | Metadata |
| --- | --- | --- | --- | --- | --- |
| `openssl-3.1.1` | `2cf4e90eaaf7402bf038b158dbdacd0a15561fb7` | `linux-generic32` | yes | 13/13 pass | `SHA256SUMS`, `build.json` |
| `openssl-3.1.0` | `a92271e03a8d0dee507b6f1e7f49512568b2c7ad` | `linux-generic32` | yes | 13/13 pass | `SHA256SUMS`, `build.json` |
| `openssl-3.0.8` | `31157bc0b46e04227b8468d3e6915e4d0332777c` | `linux-generic32` | yes | 13/13 pass | `SHA256SUMS`, `build.json` |
| `OpenSSL_1_1_1-stable` | `b372b1f76450acdfed1e2301a39810146e28b02c` | `linux-generic32` | yes | 13/13 pass | `SHA256SUMS`, `build.json` |

All retained artifacts record the pinned emsdk version/commit, Ubuntu snapshot,
`SOURCE_DATE_EPOCH`, build timestamp, and artifact hashes.

## Removed artifacts

- 61 legacy directories were removed.
- `OpenSSL_1_0_2u` was built, but the output was not modularized and failed the
  factory API check. All 1.0.x artifacts are therefore unsupported and removed.
- Branch artifacts `openssl-3.0` and `openssl-3.1` were removed; tags are the
  release source of truth.

`bin/` now contains only:

```text
OpenSSL_1_1_1-stable/
openssl-3.0.8/
openssl-3.1.0/
openssl-3.1.1/
```

Total size is roughly 10 MB including metadata.

## Package changes

- `package.json` version: `3.1.1`
- `main`: `bin/openssl-3.1.1/openssl.js`
- npm `files`: `bin/openssl-3.1.1/openssl.js` and `.wasm`
- Default smoke-test artifact: `bin/openssl-3.1.1`
- Default `ci.sh` ref: `openssl-3.1.1`
- Default matrix: `openssl-3.1.1`, `openssl-3.1.0`, `openssl-3.0.8`,
  `OpenSSL_1_1_1-stable`

## Verification

- `npm test`: 17 build-system tests and 13 smoke checks pass.
- Every retained artifact passes the smoke suite.
- Example runner loads the 3.1.1 artifact.
- The packed 3.1.1 package installed in a clean temporary project and passed its
  tests.
- Reproducibility was re-verified for the release artifact: two consecutive
  `openssl-3.1.1` builds produced byte-identical `openssl.js`, `openssl.wasm`,
  `SHA256SUMS`, and `build.json`.
- `3.1.1` artifact hashes: `openssl.js`
  `997632167d414398ee3d6c9052e23a93cb72aacfd72c990310dd3a2267e09a4c`,
  `openssl.wasm`
  `7150cdc3a0edb49048a40b57248860161e61407c325d80ef6c8573a4e5e94d26`.

## Notes

- `OpenSSL_1_1_1-stable` reports `1.1.1x-dev`; a release tag should be selected
  before publishing an npm 1.1.1 package.
- The 1.0.2 build incompatibility is an API/modularization issue in the old
  OpenSSL build system, not the wasm32 BIGNUM issue.
