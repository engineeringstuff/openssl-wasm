# Phase 3 reproducibility verification

Date: 2026-12-02

## Controls

| Control | Value |
| --- | --- |
| Ubuntu base image | `ubuntu:22.04@sha256:b000e69a50ff940390233025e7a337fb8469b509e2334fa4d018ac30f3e18cdb` |
| Ubuntu apt snapshot | `20261201T000000Z` |
| emsdk version | `3.1.74` |
| emsdk commit | `3d6d8ee910466516a53e665b86458faa81dae9ba` |
| `SOURCE_DATE_EPOCH` | `1796083200` (`2026-12-01T00:00:00Z`) |
| OpenSSL ref | `openssl-3.1.0` |
| OpenSSL commit | `a92271e03a8d0dee507b6f1e7f49512568b2c7ad` |

The Docker image records the toolchain in labels, and each artifact records it
in `build.json`:

- `org.openssl-wasm.emsdk.version`
- `org.openssl-wasm.emsdk.commit`
- `org.openssl-wasm.ubuntu.snapshot`
- `org.openssl-wasm.source-date-epoch`

The OpenSSL build receives `SOURCE_DATE_EPOCH`, which OpenSSL uses for its
`built on:` string. The build container also writes `build.commit` so the host
records the exact commit in `build.json`.

## Method

1. Build the Docker image with the pinned snapshot and toolchain.
2. Build `openssl-3.1.0` in a temporary/staged directory.
3. Run the smoke suite.
4. Copy `openssl.js`, `openssl.wasm`, `SHA256SUMS`, and `build.json`.
5. Rebuild the same ref with the same image and controls.
6. Compare SHA-256 hashes and byte content.

## Result

Both builds matched:

| File | SHA-256 | Result |
| --- | --- | --- |
| `openssl.js` | `d28681700c0eb55670ad8efe7ddb6f1dd68e3c0e529f361c17a0442527a72e94` | match |
| `openssl.wasm` | `eec3ef4d1ed84c87095afda4c4c4df456f181500734de33e48ff66895c37f244` | match |
| `SHA256SUMS` | `2c03c39104b4fff02e7fb094d46926ac270549d36e18c909d82f91e7488f5100` | match |
| `build.json` | `22606ef2b04521cdf6844e3d32ec2ecf39222aa88328e7f57e22104b633bacd6` | match |

`cmp` confirmed the two `openssl.js` files were identical and the two
`openssl.wasm` files were identical. The full smoke suite passed in both builds.

The original `build.json` predates the current generator's `variant` field. It
was regenerated after Phase 4 with the current generator; the JS/WASM/SHA256SUMS
hashes are unchanged, and the current metadata hash is
`41053d4970c714b05a543f6bdbad3535b6d0314ed5c96a013e8cd16fd3d98ddc`.
Historical and current metadata hashes are recorded in
[`reproducibility-evidence.json`](./reproducibility-evidence.json).

Recorded metadata:

```json
{
  "ref": "openssl-3.1.0",
  "commit": "a92271e03a8d0dee507b6f1e7f49512568b2c7ad",
  "emsdkVersion": "3.1.74",
  "emsdkCommit": "3d6d8ee910466516a53e665b86458faa81dae9ba",
  "ubuntuSnapshot": "20261201T000000Z",
  "sourceDateEpoch": "1796083200",
  "builtAt": "2026-12-01T00:00:00Z"
}
```

`builtAt` is derived from `SOURCE_DATE_EPOCH` for reproducibility; it is not the
wall-clock time of the build.

## Remaining caveats

- The apt snapshot is very slow on arm64; the first image build took roughly
  18 minutes. Cached layers make subsequent builds normal speed.
- The base image has no CA certificates, so a committed CA bundle
  (`src/docker/cacert.pem`) is used to trust the snapshot HTTPS endpoint.
  `ca-certificates` and all other build packages are installed from the snapshot.
- The emsdk wasm-binaries and Node archives are pre-downloaded and verified
  against pinned SHA-256 hashes before `emsdk install`; the verified archives are
  used from the emsdk download cache.
- The verification was performed on an arm64 host. Cross-architecture
  reproducibility (amd64 vs arm64 host) has not been verified.
- Builds are reproducible for a fixed ref/commit; branches and moving tags still
  require passing or resolving an expected commit.
- Docker image-layer hashes and attestations are not byte-for-byte reproducible;
  the release artifacts and metadata are.

## Decision

Byte-for-byte artifact reproducibility is a release gate for supported refs
built from this exact image and snapshot. Any change to the base image, apt
snapshot, emsdk, `SOURCE_DATE_EPOCH`, or OpenSSL commit requires a new
verification run.
