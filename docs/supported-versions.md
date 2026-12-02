# Supported versions and artifact policy

This document is the Phase 0 support matrix for the checked-in artifacts in
`bin/`. It records the current state and the retention/rebuild decisions.

Baseline details and methodology are in
[`phase-0-baseline.md`](./phase-0-baseline.md). Raw probe data is in
[`artifact-inventory.json`](./artifact-inventory.json).

## Support tiers

| Tier | Ref | State | Action |
| --- | --- | --- | --- |
| Current package | `openssl-3.1.0` | `linux-generic32`, 13/13 smoke checks pass | Keep |
| Current 1.1.1 branch | `OpenSSL_1_1_1-stable` | `1.1.1x-dev`, 13/13 smoke checks pass | Keep for now; rebuild a release tag before publishing a 1.1.1 package |
| Supported 3.0 | `openssl-3.0.8` | old `linux-aarch64`, RSA/config fail | Rebuild |
| Candidate 1.0.2 | `OpenSSL_1_0_2u` | non-modularized legacy | Rebuild only if 1.0.2 support is required; otherwise remove |
| Planned | `openssl-3.1.1` | not present | Build as the next package release |
| Legacy | all other directories | non-modularized or old `linux-aarch64` | Remove or archive |

## Versioning decision

The next package release should be a non-prerelease version:

1. Preferred: build `openssl-3.1.1` and publish the package as `3.1.1`.
2. If that is not possible, publish a non-prerelease rebuild and deprecate
   `openssl-wasm@3.1.0`.

`3.1.0-1` is a prerelease and does not satisfy `^3.1.0`; it should not be the
only fix published for users pinned to the `3.1.x` range.

## Artifact retention

- Keep the supported artifacts in git for now.
- Remove or archive the 61 superseded/legacy directories.
- Do not introduce Git LFS at this stage. Revisit if the supported artifact set
  grows beyond roughly 20 MB.
- Do not keep branch artifacts (`openssl-3.0`, `openssl-3.1`) as release
  artifacts; rebuild tags instead.

## Runtime and CI targets

- Node.js 18 or newer for the smoke suite and package usage.
- Current evergreen browsers with WebAssembly BigInt support.
- Web workers and WASM2JS are verification targets, not yet release gates.
- CI remains on demand; no GitHub Actions workflow will be added.
- Byte-for-byte reproducibility is a goal in Phase 3, not a current guarantee.
  The base image and emsdk are pinned; apt packages and upstream refs still
  resolve at build time.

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
| `openssl-3.1.0` | 3.1.0 | modular | linux-generic32 | yes | pass | 2.6 MB | Keep (current package) |

## Resulting artifact set

After cleanup and the Phase 4 rebuild, the intended set is:

| Ref | Purpose |
| --- | --- |
| `openssl-3.1.0` | Current package fallback |
| `openssl-3.1.1` | Next package release (planned) |
| `openssl-3.0.8` | Supported 3.0 artifact |
| `OpenSSL_1_1_1-stable` | Current 1.1.1 branch; replace with a release tag before publishing 1.1.1 |
| `OpenSSL_1_0_2u` | Optional 1.0.2 support, only if it rebuilds and passes smoke tests |

The legacy removals reduce `bin/` from roughly 126 MB to roughly 9 MB.
