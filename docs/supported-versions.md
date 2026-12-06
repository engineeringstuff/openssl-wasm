# Supported versions and artifact policy

This document records the Phase 0 inventory and the current artifact policy
after the Phase 4 rebuild. The inventory table below is historical; the current
artifact set is summarized at the end of this document.

> **Security support:** “Supported” on this page means built and tested by this
> project, not upstream security support. The retained releases are historical:
> OpenSSL 3.1 is end-of-life upstream, the 3.0 and 1.1.1 branches are historical
> or end-of-life, and no CVE-backport commitment is implied. Build a currently
> supported upstream OpenSSL release if you need current security fixes. See
> [`SECURITY.md`](../SECURITY.md) for private vulnerability reporting.

Baseline details and methodology are in
[`phase-0-baseline.md`](./phase-0-baseline.md). Raw probe data is in
[`artifact-inventory.json`](./artifact-inventory.json).

## Support tiers

| Tier | Ref | State | Action |
| --- | --- | --- | --- |
| **Published package** | **`openssl-3.5.10`** (OpenSSL 3.5 LTS) | `linux-generic32`, 15/15 smoke checks pass | Keep / current |
| Browser optional track | `openssl-4.1.1` (OpenSSL 4.1 non-LTS) | `linux-generic32`, 15/15 smoke checks pass | Optional; npm `next` |
| Deprecated fallback | `openssl-3.1.1` | `linux-generic32`, 15/15 smoke checks pass; upstream EOL | Keep, do not use |
| Historical fallback | `openssl-3.1.2` | `linux-generic32`, 15/15 smoke checks pass; upstream EOL | Keep, do not use for security-sensitive work |
| Fallback (pinned) | `openssl-3.1.0` | `linux-generic32`, 15/15 smoke checks pass; upstream EOL | Keep |
| Pinned 3.0 | `openssl-3.0.8` | `linux-generic32`, 15/15 smoke checks pass; upstream EOL | Keep as historical fallback |
| Pinned 1.1.1 release (EOL upstream) | `OpenSSL_1_1_1w` | `1.1.1w`, 14 pass + 1 skip | Keep |
| Pinned 1.1.1 branch | `OpenSSL_1_1_1-stable` | `1.1.1x-dev`, 14 pass + 1 skip | Keep as development branch |
| Removed | `OpenSSL_1_0_2u` | rebuilt but not modularized | Unsupported; removed |
| Legacy | all other directories | non-modularized or old `linux-aarch64` | Removed |

## Versioning decision

The current package version is `3.5.10`; registry `latest` and `lts` both point to
`3.5.10`. The browser workspace also offers an optional `4.1.1` non-LTS build
through its version selector; it is not the default and is not shipped in the
npm tarball. The `3.1.0` through `3.1.2` releases, including the `3.1.1-1` and
`3.1.1-2` prereleases, are deprecated with a migration notice. `3.1.0-1` was an
intermediate prerelease.

## Artifact retention

- Keep the eight retained artifacts in git.
- The 61 superseded/legacy directories have been removed.
- Do not introduce Git LFS at this stage. Revisit if the retained artifact set
  grows beyond roughly 20 MB.
- Do not keep branch artifacts (`openssl-3.0`, `openssl-3.1`) as release
  artifacts; rebuild tags instead.

## Runtime and CI targets

- Node.js 20 or newer for the smoke suite and package usage.
- Chromium/Chrome, Firefox, and WebKit (Playwright) with WebAssembly BigInt
  support are verified. The Safari application has a manual checklist but is not automated.
- Web workers and WASM2JS are verified on demand but are not release gates.
- CI remains on demand; no GitHub Actions workflow will be added. Contributors
  follow [`CONTRIBUTING.md`](../CONTRIBUTING.md) and the pull request checklist.
- Artifact reproducibility is verified for a fixed snapshot/toolchain/ref; see
  `docs/phase-3-reproducibility.md`. The base image, apt snapshot, emsdk, and
  source date are pinned.

## Inventory

`API` is `modular` when `openssl.js` exports a factory, and `legacy` when the
artifact only auto-runs through the old global `Module` API. `RSA` is the
result of a fresh `genrsa -out /rsa.pem 1024` probe; non-modularized artifacts
were not probeable through the factory API.

| Artifact | OpenSSL | API | Platform | Config | RSA | Size | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `OpenSSL_1_0_1-stable` | 1.0.1 | legacy | — | no | not tested | 1.4 MB | Remove (legacy 1.0.1) |
| `OpenSSL_1_0_1m` | 1.0.1m | legacy | — | no | not tested | 1.4 MB | Remove (legacy 1.0.1) |
| `OpenSSL_1_0_1n` | 1.0.1n | legacy | — | no | not tested | 1.4 MB | Remove (legacy 1.0.1) |
| `OpenSSL_1_0_1o` | 1.0.1o | legacy | — | no | not tested | 1.4 MB | Remove (legacy 1.0.1) |
| `OpenSSL_1_0_1p` | 1.0.1p | legacy | — | no | not tested | 1.4 MB | Remove (legacy 1.0.1) |
| `OpenSSL_1_0_1q` | 1.0.1q | legacy | — | no | not tested | 1.4 MB | Remove (legacy 1.0.1) |
| `OpenSSL_1_0_1r` | 1.0.1r | legacy | — | no | not tested | 1.4 MB | Remove (legacy 1.0.1) |
| `OpenSSL_1_0_1s` | 1.0.1s | legacy | — | no | not tested | 1.4 MB | Remove (legacy 1.0.1) |
| `OpenSSL_1_0_1t` | 1.0.1t | legacy | — | no | not tested | 1.4 MB | Remove (legacy 1.0.1) |
| `OpenSSL_1_0_1u` | 1.0.1u | legacy | — | no | not tested | 1.4 MB | Remove (legacy 1.0.1) |
| `OpenSSL_1_0_2-stable` | 1.0.2 | legacy | — | no | not tested | 1.5 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2a` | 1.0.2a | legacy | — | no | not tested | 1.5 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2b` | 1.0.2b | legacy | — | no | not tested | 1.5 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2c` | 1.0.2c | legacy | — | no | not tested | 1.5 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2d` | 1.0.2d | legacy | — | no | not tested | 1.5 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2e` | 1.0.2e | legacy | — | no | not tested | 1.5 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2f` | 1.0.2f | legacy | — | no | not tested | 1.5 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2g` | 1.0.2g | legacy | — | no | not tested | 1.4 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2h` | 1.0.2h | legacy | — | no | not tested | 1.4 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2i` | 1.0.2i | legacy | — | no | not tested | 1.4 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2j` | 1.0.2j | legacy | — | no | not tested | 1.4 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2k` | 1.0.2k | legacy | — | no | not tested | 1.4 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2l` | 1.0.2l | legacy | — | no | not tested | 1.4 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2m` | 1.0.2m | legacy | — | no | not tested | 1.5 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2n` | 1.0.2n | legacy | — | no | not tested | 1.5 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2o` | 1.0.2o | legacy | — | no | not tested | 1.4 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2q` | 1.0.2q | legacy | — | no | not tested | 1.4 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2r` | 1.0.2r | legacy | — | no | not tested | 1.4 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2s` | 1.0.2s | legacy | — | no | not tested | 1.4 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2t` | 1.0.2t | legacy | — | no | not tested | 1.5 MB | Remove (superseded by 1.0.2u) |
| `OpenSSL_1_0_2u` | 1.0.2u | legacy | — | no | not tested | 1.5 MB | Rebuild candidate (only if 1.0.2 support required) |
| `OpenSSL_1_1_1` | 1.1.1 | legacy | — | no | not tested | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1-stable` | 1.1.1x-dev | modular | linux-generic32 | yes | pass | 1.9 MB | Keep (current branch); rebuild release tag before 1.1.1 publish |
| `OpenSSL_1_1_1a` | 1.1.1a | legacy | — | no | not tested | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1b` | 1.1.1b | legacy | — | no | not tested | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1c` | 1.1.1c | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1d` | 1.1.1d | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1e` | 1.1.1e | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1f` | 1.1.1f | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1g` | 1.1.1g | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1h` | 1.1.1h | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1i` | 1.1.1i | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1j` | 1.1.1j | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1k` | 1.1.1k | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1l` | 1.1.1l | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1m` | 1.1.1m | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1n` | 1.1.1n | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1o` | 1.1.1o | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1p` | 1.1.1p | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1q` | 1.1.1q | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1r` | 1.1.1r | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1s` | 1.1.1s | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `OpenSSL_1_1_1t` | 1.1.1t | modular | linux-aarch64 | no | fail | 1.9 MB | Remove (superseded by 1.1.1-stable) |
| `openssl-3.0` | 3.0.9-dev | modular | linux-aarch64 | no | fail | 2.6 MB | Remove (branch artifact; use tags) |
| `openssl-3.0.0` | 3.0.0 | modular | linux-aarch64 | no | fail | 2.6 MB | Remove (superseded by 3.0.8) |
| `openssl-3.0.1` | 3.0.1 | modular | linux-aarch64 | no | fail | 2.6 MB | Remove (superseded by 3.0.8) |
| `openssl-3.0.2` | 3.0.2 | modular | linux-aarch64 | no | fail | 2.6 MB | Remove (superseded by 3.0.8) |
| `openssl-3.0.3` | 3.0.3 | modular | linux-aarch64 | no | fail | 2.6 MB | Remove (superseded by 3.0.8) |
| `openssl-3.0.4` | 3.0.4 | modular | linux-aarch64 | no | fail | 2.6 MB | Remove (superseded by 3.0.8) |
| `openssl-3.0.5` | 3.0.5 | modular | linux-aarch64 | no | fail | 2.6 MB | Remove (superseded by 3.0.8) |
| `openssl-3.0.6` | 3.0.6 | modular | linux-aarch64 | no | fail | 2.6 MB | Remove (superseded by 3.0.8) |
| `openssl-3.0.7` | 3.0.7 | modular | linux-aarch64 | no | fail | 2.6 MB | Remove (superseded by 3.0.8) |
| `openssl-3.0.8` | 3.0.8 | modular | linux-aarch64 | no | fail | 2.6 MB | Rebuild (supported 3.0) |
| `openssl-3.1` | 3.1.1-dev | modular | linux-aarch64 | no | fail | 2.6 MB | Remove (branch artifact; use tags) |
| `openssl-3.1.0` | 3.1.0 | modular | linux-generic32 | yes | pass | 2.6 MB | Keep (fallback) |

## Phase 4 result

| Ref | Result |
| --- | --- |
| `openssl-3.5.10` | Current package artifact; built from `938b2b47eb2a7c2d12fd0f23aa14b560249883ca`; 15/15 smoke checks pass |
| `openssl-3.1.2` | Historical package artifact; 15/15 smoke checks pass; upstream EOL |
| `openssl-3.1.1` | Previous package artifact; 15/15 smoke checks pass |
| `openssl-3.1.0` | Retained fallback; 15/15 smoke checks pass |
| `openssl-3.0.8` | Rebuilt, metadata recorded, 15/15 smoke checks pass |
| `OpenSSL_1_1_1w` | Rebuilt, metadata recorded, 14 pass + 1 skip (`providers` is OpenSSL 3.x only) |
| `OpenSSL_1_1_1-stable` | Development branch artifact; 14 pass + 1 skip |
| `OpenSSL_1_0_2u` | Build succeeded but output was not modularized; removed and unsupported |
| Legacy set | 61 directories removed |

Final `bin/` set: `openssl-3.5.10`, `openssl-4.1.1`, `openssl-3.1.2`,
`openssl-3.1.1`, `openssl-3.1.0`, `openssl-3.0.8`, `OpenSSL_1_1_1w`, and
`OpenSSL_1_1_1-stable`. The default npm package ships `openssl-3.5.10`; the optional 4.1.1 package ships its own artifact under `next`.
