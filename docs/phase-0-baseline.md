# Phase 0 baseline — artifact inventory

Date: 2026-12-02

## Scope

`bin/` contains 65 generated artifact directories. This baseline records their
API shape, reported OpenSSL version, target platform, embedded config, and
whether RSA key generation works.

The machine-readable probe output is in
[`artifact-inventory.json`](./artifact-inventory.json). The policy and per-artifact
decisions are in [`supported-versions.md`](./supported-versions.md).

## Method

For each `bin/<ref>/` directory:

1. Detect whether `openssl.js` exports a factory (`module.exports = Module`).
   Older artifacts that do not are recorded as **non-modularized**.
2. For modularized artifacts, load the module and run `version -a`.
3. Check whether `/usr/local/ssl/openssl.cnf` exists in the Emscripten FS.
4. In a fresh module instance, run:
   `genrsa -out /rsa.pem 1024`
   and verify that `/rsa.pem` exists and is non-empty.
5. Record the combined size of `openssl.js` and `openssl.wasm`.

Full smoke tests were also run for representative artifacts:

- `openssl-3.1.0`
- `OpenSSL_1_1_1-stable`
- `openssl-3.0.8`

## Results

| Measure | Count |
| --- | ---: |
| Artifact directories | 65 |
| Non-modularized (legacy API) | 34 |
| Modularized | 31 |
| Modularized, `linux-generic32` | 2 |
| Modularized, `linux-aarch64` | 29 |
| Embedded `openssl.cnf` | 2 |
| RSA key generation passes | 2 |
| Total artifact size | 117.5 MB |
| Total `bin/` size on disk | 126 MB |

### Current, working artifacts

Only these two artifacts were rebuilt with the current pipeline:

| Artifact | Version | Platform | Config | RSA | Smoke suite |
| --- | --- | --- | --- | --- | --- |
| `openssl-3.1.0` | 3.1.0 | `linux-generic32` | yes | pass | 15/15 pass |
| `OpenSSL_1_1_1-stable` | 1.1.1x-dev | `linux-generic32` | yes | pass | 14 pass + 1 skip |

### Broken or incompatible artifacts

- **34 artifacts are non-modularized legacy builds.** Requiring them does not
  return a factory; they auto-run the OpenSSL CLI and are incompatible with the
  current README/npm API. This includes all 1.0.1 and 1.0.2 artifacts, plus
  `OpenSSL_1_1_1`, `OpenSSL_1_1_1a`, and `OpenSSL_1_1_1b`.
- **29 modularized artifacts are stale `linux-aarch64` builds.** They have no
  embedded config and RSA key generation fails.
  `OpenSSL_1_1_1c` and `OpenSSL_1_1_1d` additionally abort with a `dlopen`
  error.
- **`openssl-3.0.8` fails 7 of the then-13 smoke checks**, including RSA/EC key
  generation, self-signed certificate creation, and certificate validation. It
  also reports `platform: linux-aarch64` and has no embedded config.
- **`openssl-3.0` and `openssl-3.1` are stale branch builds** reporting
  `3.0.9-dev` and `3.1.1-dev` respectively. They are not release artifacts.
- **`OpenSSL_1_0_2u`** is the latest 1.0.2 directory but is non-modularized. It
  is not usable through the current factory API without rebuilding.

## Why this looks different by artifact family

OpenSSL 1.0.x and early 1.1.1 builds were produced before the Emscripten module
was modularized. Later builds added `MODULARIZE=1`/`module.exports`, so their
API shape changed even though all of them share the same old target-selection
bug.

The old builds also configured against the host architecture. On the ARM64
build host, that selected `linux-aarch64` and 64-bit BIGNUM assumptions that do
not match wasm32. That is why key generation and EC group setup fail.

## Limitations

- The probe checks RSA key generation and config presence, not every algorithm.
- Full smoke coverage was run only for the three representative artifacts above.
- Non-modularized artifacts cannot be probed through the factory API; their
  version labels come from the directory names.
- The probe output reflects the checked-in artifacts, not a fresh rebuild.

## Follow-up

Phase 4 should rebuild the retained refs and rerun the full smoke suite plus
checksum verification. Unsupported legacy directories should be removed or
archived as decided in the Phase 0 decision record.
