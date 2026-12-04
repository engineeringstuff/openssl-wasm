# Phase 6: OpenSSL 3.5.10 LTS

The current npm package targets OpenSSL `3.5.10`, the 3.5 LTS line.

## Build inputs

| Input | Value |
| --- | --- |
| OpenSSL ref | `openssl-3.5.10` |
| OpenSSL commit | `938b2b47eb2a7c2d12fd0f23aa14b560249883ca` |
| Platform | `linux-generic32` |
| Embedded config | `/usr/local/ssl/openssl.cnf` |
| emsdk | `3.1.74` / `3d6d8ee910466516a53e665b86458faa81dae9ba` |
| Ubuntu snapshot | `20261201T000000Z` |
| `SOURCE_DATE_EPOCH` | `1796083200` (`2026-12-01T00:00:00Z`) |

## Artifact hashes

```text
openssl.js   19b21a1cde382f725223545cee1d7a4161b95b32490d6d37542d76ef1d7ec8fa
openssl.wasm 5b876788931900781760b63f52b0f95153488c9feaa69796c7b200b66768bc55
```

## Verification

- The pre-promotion smoke gate passed all 15 checks.
- The checked-in artifact passed the full smoke suite and ESM import.
- PQC regression checks passed for ML-KEM/ML-DSA availability and key generation; see `docs/post-quantum.md`.
- A second independent build matched the checked-in `openssl.js`,
  `openssl.wasm`, `build.json`, `SHA256SUMS`, and `sbom.json`.
- Evidence is recorded in `docs/reproducibility-evidence.json`.
- The artifact metadata has committed detached signatures and the signed pointer tag `v3.5.10-signed`; the original `v3.5.10` tag and npm tarball remain unsigned, and npm provenance is not available. See `docs/release-signing.md`.

## Upstream support

OpenSSL 3.5 is the current LTS line. This project still does not backport
OpenSSL CVEs; use a currently maintained upstream release or vendor if you need
upstream security support. See `SECURITY.md` and `docs/supported-versions.md`.
