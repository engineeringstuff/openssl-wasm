# openssl-wasm

OpenSSL compiled to WebAssembly, packaged as an npm module and a pinned
Docker build pipeline.

## What is this?

This repository holds the source files and generated WebAssembly (WASM) output
for OpenSSL compiled to WASM, plus a small build system for producing artifacts
for OpenSSL tags and branches.

> **Artifact status:** The npm package ships `bin/openssl-3.5.10`. The repository
> also retains `bin/openssl-4.1.1`, `bin/openssl-3.1.2`, `bin/openssl-3.1.1`,
> `bin/openssl-3.1.0`, `bin/openssl-3.0.8`, `bin/OpenSSL_1_1_1w`, and
> `bin/OpenSSL_1_1_1-stable`. The 4.1.1 artifact is optional and unsigned;
> the 3.1/3.0/1.1.1 artifacts are historical fallbacks.
>
> **Security support:** “Supported” here means built and tested by this project,
> not upstream-supported. OpenSSL 3.5 is the current LTS line; the 3.1, 3.0, and
> 1.1.1 artifacts are historical or end-of-life. Build a current upstream
> release for current security fixes. See
> [`docs/supported-versions.md`](docs/supported-versions.md) for the policy and
> [`SECURITY.md`](SECURITY.md) for vulnerability reporting.
>
> The default npm package (`latest`/`lts`) ships `bin/openssl-3.5.10`. An
> optional non-LTS `openssl-wasm@4.1.1` release ships its own 4.1.1 artifact
> under the `next` dist-tag. The browser workspace serves both.

## Try it in the browser

**[Open the live OpenSSL WASM console](https://engineeringstuff.github.io/openssl-wasm/#console)**

[![openssl-wasm browser console](docs/images/console.png)](https://engineeringstuff.github.io/openssl-wasm/#console)

The console runs OpenSSL locally in the browser. Use the version selector to
switch between **3.5.10 LTS** and the optional **4.1.1 non-LTS** build; LTS
remains the default. The selected artifact is hash-checked against its `build.json` before the UI
reports it as hash-matched. This is not a signature verification; only the
3.5.10 metadata currently has detached signatures. It supports command execution, file upload/download,
workflow setup, certificate and CSR inspection, CMS, PKCS#12, TLS readiness,
local CA/CRL, and post-quantum key and signing workflows. Files never leave the browser tab, and the PWA can reload offline.

## Documentation

- [Product overview](docs/overview.md)
- [Browser support](docs/browser-support.md)
- [Threat model](docs/threat-model.md)
- [Security maintenance](docs/security-maintenance.md)
- [Release trust and verification](docs/release-trust.md)
- [Performance notes](docs/performance.md)
- [User validation guide](docs/user-validation.md)
- [Security review checklist](docs/security-review.md)
- [Deployment](docs/deployment.md)
- [API and embedding](docs/api.md)
- [Workspace persistence](docs/workspace.md)
- [Common use cases](docs/use-cases.md)
- [Architecture](docs/architecture.md)
- [Air-gapped bundle](docs/airgap.md)
- [Policy packs](docs/policy-packs.md)
- [Evidence and hash chain](docs/evidence.md)
- [HSM-adjacent workflows](docs/hsm.md)
- [Guided workflows](docs/guided-workflows.md)
- [Interoperability matrix](docs/interop-matrix.md)
- [Audit readiness](docs/audit-readiness.md)
- [Roadmap](ROADMAP.md)

## Requirements

- Docker with a running daemon for builds.
- Node.js 20+ for builds, smoke tests, and npm package usage.
- GnuPG for signing regression tests (`npm run test:release`).
- Native `openssl` for native-parity, signature, and HSM tests
  (`REQUIRE_NATIVE_OPENSSL=1` is used by the release test scripts).
- A modern browser or Node.js runtime with WebAssembly BigInt support for the
  generated module.

## Repository layout

- `bin/` — generated WASM artifacts and build logs.
- `src/` — Docker image, build scripts, embedded config, and a runnable example.
- `test/` — on-demand smoke, browser, worker, ESM, build, package, release, and supply-chain tests.
- `docs/` — overview, threat model, browser support, security maintenance, performance, release trust, support matrix, policy packs, evidence, and release policy.
- `deploy/` — header-capable hosting examples for the generated site.
- `ROADMAP.md` — current priorities and non-goals.
- `site/` — static PWA console and its GitHub Pages build output (`site/dist` is generated).
- `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` — project governance.
- `.github/` — issue/PR templates and maintainer ownership.
- `index.d.ts` — TypeScript declarations.
- `LICENSE-OpenSSL` — license for the packaged OpenSSL binary.

See [`docs/supported-versions.md`](docs/supported-versions.md) for the current
support matrix and artifact retention policy.

## Versioning

The npm versions are linked to OpenSSL versions: installing `openssl-wasm@3.5.10`
gives you OpenSSL `3.5.10`. Use `npm install openssl-wasm@lts` for the current
LTS line. The optional non-LTS `openssl-wasm@4.1.1` is published under `next`:

```bash
npm install openssl-wasm@next
```

`bin/openssl-3.1.2`, `bin/openssl-3.1.1`, and `bin/openssl-3.1.0` are retained
as historical fallback artifacts. Wrapper-only prereleases use a suffix such as
`3.1.1-2` and are published with `publishConfig.tag`. Published npm
versions and release tags are immutable. See
[`docs/release-policy.md`](docs/release-policy.md) before retagging or
publishing a follow-up release.

## Security

OpenSSL 3.1 is end-of-life upstream, and retained 1.1.1/3.0 artifacts are
historical. This project does not backport OpenSSL CVEs. Report vulnerabilities
privately using [`SECURITY.md`](SECURITY.md); never put exploit details in a
public issue.

## Post-quantum readiness

The 3.5.10 LTS artifact includes ML-KEM, ML-DSA, SLH-DSA, and hybrid TLS groups.
The package is useful for offline or browser-side PQC tooling where WebCrypto
does not yet expose these algorithms. The WASM build is not audited or
FIPS-validated, so treat this as a migration capability rather than a security
certification. See [`docs/post-quantum.md`](docs/post-quantum.md) and run
`npm run test:pqc`.

## Install and use

```bash
npm install openssl-wasm
```

```javascript
import opensslWASM from 'openssl-wasm';

const openSSL = await opensslWASM({
    print: (text) => console.log(text),
    printErr: (text) => console.error(text),
});

const exitCode = openSSL.callMain(['version']);
if (exitCode !== 0) {
    throw new Error(`OpenSSL exited with code ${exitCode}`);
}
```

`callMain` returns the OpenSSL process exit code. A runnable CommonJS example is
available at `src/example-test.js`.

### One command per module instance

The OpenSSL CLI calls `exit()`, so an instance is intended for one command.
Do not call `callMain()` repeatedly on the same instance; create a new instance
for each command. The smoke tests follow this model.

### Browser and bundler usage

The generated Emscripten glue is CommonJS (`EXPORT_ES6=0`). Use it through a
bundler that handles CommonJS, or load the factory with your bundler's CJS
interop. A standalone example is in [`examples/browser/`](examples/browser/):
serve the repository root and open `/examples/browser/`. It covers classic
script loading, `locateFile`, the filesystem, digest, and a Web Worker.

A full command console is available in [`site/`](site/). Build and serve it
locally with:

```bash
./site/build.sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory site/dist
```

It supports OpenSSL commands, uploads/downloads, file persistence across
commands in the current tab, and a service worker for offline reloads. Open or
drag in local certificate, CSR, key, DER, and PKCS#12 files for inspection and
conversion; files remain in the tab and are not uploaded. The guided workflows cover PQC key generation and signing, ML-KEM encapsulation,
CSR/certificate issuance, PEM/DER/PKCS#12 conversion, CMS signing, local CA
issuance, uploaded-CSR signing, TLS readiness checks, certificate inventory,
chain building, CMS encryption, digest/file signing, and certificate-chain
validation. Workflow results can be inspected in structured checks/tables, and
files can be exported as a TAR archive or an explicit workspace JSON. The [deployed console](https://engineeringstuff.github.io/openssl-wasm/#console)
is the same static build. The
browser harness in `test/browser/` additionally verifies key generation,
certificates, and all three browser engines. If
`openssl.wasm` is not served beside `openssl.js`, tell the module where to find
it:

```javascript
const openSSL = await opensslWASM({
    locateFile: (file) => `/wasm/${file}`,
    print: (text) => console.log(text),
    printErr: (text) => console.error(text),
});
```

### Filesystem and configuration

OpenSSL uses an in-memory Emscripten filesystem. Write inputs before running a
command and read outputs afterwards:

```javascript
openSSL.FS.writeFile('/message.txt', 'hello wasm');
openSSL.callMain(['dgst', '-sha256', '/message.txt']);
```

A minimal default config is embedded at `/usr/local/ssl/openssl.cnf`. Replace it
before running a command if you need different settings:

```javascript
openSSL.FS.mkdirTree('/usr/local/ssl');
openSSL.FS.writeFile('/usr/local/ssl/openssl.cnf', myConfig);
```

### TypeScript

Types are included in the package. The runtime module is CommonJS, so the
declaration uses `export =`:

```typescript
import opensslWASM = require('openssl-wasm');

type OpenSSLModule = opensslWASM.OpenSSLModule;

const openSSL: OpenSSLModule = await opensslWASM({
    print: (text) => console.log(text),
    printErr: (text) => console.error(text),
});
```

With `esModuleInterop` or `allowSyntheticDefaultImports`, the default import
form also works:

```typescript
import opensslWASM from 'openssl-wasm';
```

For an older release without bundled types, declare only the calls you use:

```typescript
declare module 'openssl-wasm' {
    interface OpenSSLModule {
        callMain(args: string[]): number;
    }
}
```

## Building from source

The scripts are path-independent and can be run from the repository root.

### 1. Build the Docker image

```bash
./src/build-image.sh
```

The image pins the Ubuntu base image, the Ubuntu apt snapshot, emsdk version,
emsdk commit, and `SOURCE_DATE_EPOCH`. Builds also record the resolved OpenSSL
commit. The first image build downloads packages from the slow Ubuntu snapshot;
subsequent builds reuse the cached layers.

### 2. Build one tag or branch

```bash
./src/build-tag.sh OpenSSL_1_1_1w
```

The output is written to `bin/<sanitized-ref>/`. Slashes in a ref are replaced
with `-`; if that would collide with another ref, a short hash suffix is added,
so `feature/foo` becomes something like `bin/feature-foo-1a2b3c4d/`.

The equivalent raw Docker command is shown below. Prefer the script because it
adds locking, staged replacement with rollback/recovery, cleanup, and artifact validation.

```bash
mkdir -p "$PWD/bin/OpenSSL_1_1_1w"
docker run --rm \
  --mount "type=bind,src=$PWD/bin/OpenSSL_1_1_1w,dst=/WASM" \
  -e HOST_UID="$(id -u)" \
  -e HOST_GID="$(id -g)" \
  -e JOBS="${JOBS:-2}" \
  openssl-wasm OpenSSL_1_1_1w
```

### 3. Build all tags and branches

```bash
./src/build-all-tags.sh
```

This takes a while. By default it builds final `openssl-3.x` release tags and
active release branches (`master`, `openssl-<major>.<minor>`, and
`OpenSSL_1_1_1-stable`). CI-only and historical branches (`dependabot/*`,
`OpenSSL-fips*`, `OpenSSL-engine*`, `SSLeay`) are excluded. Set
`TAG_INCLUDE=''` and `BRANCH_INCLUDE=''` to attempt every tag and branch.

- `N` controls concurrent containers (default `8`).
- `JOBS` controls make parallelism (default `2` in batch mode).
- `SKIP_IMAGE=1` reuses an existing `openssl-wasm` image.
- `LIST_ONLY=1` (or `npm run list:refs`) prints the selected refs without building.
- `TAG_INCLUDE` / `TAG_EXCLUDE` and `BRANCH_INCLUDE` / `BRANCH_EXCLUDE` are
  awk regex filters.
- `./src/build-matrix.sh` rebuilds and smoke-tests the default supported set:
  `openssl-3.5.10`, `openssl-4.1.1`, `openssl-3.1.2`, `openssl-3.1.1`,
  `openssl-3.1.0`, `openssl-3.0.8`, `OpenSSL_1_1_1w`, and
  `OpenSSL_1_1_1-stable`. Pass refs to override the set.

Some historical tags may not compile with the pinned toolchain; failed refs are
reported and do not receive completion markers.

## On-demand CI

There is no hosted CI configuration and no GitHub Actions workflow. Run the same
checks locally or from any runner on demand:

```bash
./src/ci.sh                    # build openssl-3.5.10 and run smoke tests
./src/ci.sh openssl-3.0.8      # build and test a specific ref
./src/ci.sh OpenSSL_1_1_1-stable
SKIP_IMAGE=1 ./src/ci.sh       # reuse an existing openssl-wasm image
```

`src/ci.sh` builds the image, builds each requested ref, and runs the smoke
suite through `test/run.js`. The suite asserts the OpenSSL version, tests
providers on OpenSSL 3.x, random generation, digests, encryption and decryption,
RSA/EC key generation and validation, and self-signed certificate creation and
subject. It is bounded by `SMOKE_TIMEOUT_MS` (default `120000`).

Set `OPENSSL_EXPECTED_VERSION` to assert a specific version. `src/ci.sh` derives
it automatically for refs such as `openssl-3.5.10`, `OpenSSL_1_1_1-stable`, and
`OpenSSL_1_0_2u`.

`npm test` runs the 33 workflow-manifest, build-system, build-tag, build-all,
browser-traversal, KAT, evidence, HSM, signature, interop, PQC, native-parity,
package-integrity, release-tooling, and air-gap tests, then the smoke suite
against the checked-in `bin/openssl-3.5.10` artifact. `npm run test:build-system` runs only
the hardening tests; `npm run ci` invokes `src/ci.sh`. The npm package includes
`src/`, `test/`, and `docs/`, so `test:smoke`, `test:esm`, and
`test:build-system` work from an installed package. `test:browser` needs the
Playwright dev dependency, and `ci` needs Docker. Add the optional local hook
with `git config core.hooksPath .githooks`; see
[`CONTRIBUTING.md`](CONTRIBUTING.md).

Additional on-demand verification:

```bash
npm run test:esm                  # CommonJS/ESM import interop
npm ci
npx playwright install chromium   # or use the installed Chrome channel
npm run test:browser              # Chromium browser + worker
npm run test:browser:example      # standalone examples/browser/ page
npm run test:site                 # PWA console in Chromium
npm run test:site:all             # PWA console in Chromium, Firefox, and WebKit
npm run test:browser:all          # browser harness in Chromium, Firefox, and WebKit

./src/build-wasm2js.sh openssl-3.5.10
node test/run.js bin/openssl-3.5.10-wasm2js

npm run test:reproducibility    # two builds, compare artifacts + metadata
npm run check:supply-chain      # snapshot/CA/SBOM/Playwright/audit checks
npm run sbom                    # regenerate the CycloneDX document
npm run preflight               # tests/site/ESM/repro/supply gate
npm run publish:provenance     # only from OIDC-capable CI
npm run verify:evidence -- <file> # verify a downloaded evidence chain
npm run interop:matrix         # regenerate docs/interop-matrix.json
npm run size                   # report artifact/package sizes
npm run test:visual            # screenshot regression check
```

WASM2JS is a verification-only artifact and is not part of the npm package.
`docs/phase-5-verification.md` is historical evidence; current artifact
verification is covered by the reproducibility and smoke tests.

## How does it work?

**tldr;** it uses Emscripten to build the requested OpenSSL tag or branch in a
container, and writes the WASM output to a mounted volume.

1. The `Dockerfile`
    - Pins the Ubuntu base image, Ubuntu apt snapshot, emsdk version, emsdk
      commit, and `SOURCE_DATE_EPOCH`.
    - Installs dependencies from the snapshot and the Emscripten SDK.
    - Clones the OpenSSL repository with a blobless partial clone.
    - Copies the build script (`src/docker/emscripten.sh`) and embedded config
      (`src/docker/openssl.cnf`) into the image.
2. The `openssl-wasm` image
    - Fetches tags and branches, resolves the requested ref to an immutable
      commit, checks out that commit detached, and verifies `HEAD`.
    - Configures OpenSSL for `linux-generic32` so its BIGNUM assumptions match
      wasm32. This is the key fix for RSA/EC key generation.
    - Builds with `emmake make` under a fixed `SOURCE_DATE_EPOCH` and verifies
      both artifacts before publishing them to the mounted volume.
    - Uses `dlmalloc`, a larger stack, and `no-secure-memory` on OpenSSL 3.x as
      additional WASM hardening.
    - Changes ownership of produced files and logs to the host UID/GID.
3. `build-tag.sh`
    - Builds into a temporary directory, verifies checksums, and promotes the
      staged artifact with rollback/recovery.
    - Uses a per-ref lock to prevent concurrent writes.
    - Cleans up containers, temp directories, and locks on success, failure, and
      interruption.
4. `build-all-tags.sh`
    - Runs builds with bounded concurrency.
    - Records every failed ref and exits non-zero.
    - Creates completion markers only after successful builds.

## Reproducibility

For a fixed Ubuntu snapshot, emsdk, OpenSSL commit, and `SOURCE_DATE_EPOCH`,
supported artifacts are expected to be byte-for-byte reproducible. The Phase 3
verification rebuilt `openssl-3.1.0` twice and matched both artifacts and
`build.json` hashes. The current release artifact `openssl-3.5.10` was also
rebuilt twice and matched byte-for-byte. See
[`docs/phase-3-reproducibility.md`](docs/phase-3-reproducibility.md),
[`docs/phase-4-artifact-remediation.md`](docs/phase-4-artifact-remediation.md),
and [`docs/reproducibility-evidence.json`](docs/reproducibility-evidence.json).
Run the gate with `npm run test:reproducibility` (two builds plus reference
comparison). Supply-chain controls and known limitations are documented in
[`docs/supply-chain.md`](docs/supply-chain.md) and
[`docs/maintenance.md`](docs/maintenance.md).

The first image build with the snapshot is significantly slower because
`snapshot.ubuntu.com` serves arm64 packages at low throughput. The image is
cached afterward; normal version builds reuse it. A committed CA bundle trusts
the snapshot endpoint, and the emsdk wasm-binaries and Node archives are
SHA-256-verified before use.

## Environment variables

| Variable | Used by | Meaning |
| --- | --- | --- |
| `IMAGE_NAME` | build scripts | Docker image tag; default `openssl-wasm` |
| `PULL` | `build-image.sh` | `1` passes `--pull` |
| `NO_CACHE` | `build-image.sh` | `1` passes `--no-cache` |
| `EMSDK_VERSION` | `build-image.sh` | emsdk version override; non-default versions require the hash variables below |
| `EMSDK_COMMIT` | `build-image.sh` | emsdk commit override; requires `EMSDK_VERSION` |
| `EMSDK_RELEASE_HASH` | `build-image.sh` | emsdk release hash for non-default versions |
| `EMSDK_BINARIES_SHA256_ARM64` / `_X64` | `build-image.sh` | wasm-binaries archive hashes |
| `EMSDK_NODE_SHA256_ARM64` / `_X64` | `build-image.sh` | Node archive hashes |
| `EXPECTED_EMSDK_VERSION` / `EXPECTED_EMSDK_COMMIT` | `build-tag.sh` | allow a deliberately different image toolchain |
| `EXPECTED_UBUNTU_SNAPSHOT` / `EXPECTED_SOURCE_DATE_EPOCH` | `build-tag.sh` | expected image labels |
| `UBUNTU_IMAGE` | `build-image.sh` | base image override |
| `UBUNTU_SNAPSHOT` | `build-image.sh` | Ubuntu snapshot timestamp override |
| `SOURCE_DATE_EPOCH` | build scripts | deterministic build date; default `1796083200` |
| `OPENSSL_REPO` | `build-image.sh` | OpenSSL repository URL override |
| `N` | `build-all-tags.sh` | concurrent container count; default `8` |
| `JOBS` | build scripts | make parallelism; batch default `2` |
| `TAG_INCLUDE` | `build-all-tags.sh` | included-tag regex; default final `3.x` tags |
| `TAG_EXCLUDE` | `build-all-tags.sh` | excluded-tag regex; default empty |
| `BRANCH_INCLUDE` | `build-all-tags.sh` | included-branch regex; default active release branches |
| `BRANCH_EXCLUDE` | `build-all-tags.sh` | excluded-branch regex; default historical/CI branches |
| `SKIP_IMAGE` | `ci.sh`, `build-matrix.sh`, `build-all-tags.sh` | `1` reuses the existing image |
| `OPENSSL_EXPECTED_VERSION` | `ci.sh`, `build-matrix.sh`, `test/run.js` | expected version assertion |
| `SMOKE_TIMEOUT_MS` | `test/run.js` | smoke-suite timeout; default `120000` |
| `OUTPUT_ROOT` | build-tag/build-all | alternate artifact output root |
| `TEMP_MAX_AGE_MINUTES` | build scripts | stale temp cleanup age; default `1440`; minimum `60` |
| `LOCK_STALE_SECONDS` | build scripts | stale lock timeout when no PID is available; default `86400` |

## Output layout

```text
bin/
  <sanitized-ref>/
    openssl.js       Emscripten module factory
    openssl.wasm     OpenSSL WebAssembly binary
    SHA256SUMS       checksums for both artifacts
    build.json       ref/commit, variant/platform/config, toolchain, source date, and hashes
    provenance.json  image ID and SBOM reference
    sbom.json        artifact-bound CycloneDX SBOM
    build.hash       build-all completion marker (repository only)
    output-*.txt     build logs (repository only)
```

The npm package ships the default runtime, checksums, build metadata,
provenance, and SBOM, plus `src/`, `test/`, `docs/`, and `deploy/`; completion markers and
logs stay in the repository. Add `OUTPUT_ROOT`
to point bulk builds at a different output root.

Temporary build directories and lock directories are hidden and removed
automatically. Promotion uses a staged directory swap with a backup and recovery;
there is a brief window where the output path can be absent during the swap. A
hard kill in that window leaves the backup for the next build to recover.

## Troubleshooting

- **`the Docker daemon is not reachable`**: start Docker Desktop/colima and make
  sure `DOCKER_HOST` points at the daemon.
- **`another build is already running for this ref`**: wait for the other build,
  or remove a stale `bin/.lock-<sanitized-ref>` directory after confirming no
  process is running.
- **`did not resolve to expected commit`**: the ref moved between `git ls-remote`
  and checkout; rerun the build to pick up the new commit.
- **`build did not produce ...`**: inspect `bin/<sanitized-ref>/output-*.txt`.
- **A historical tag fails**: it may not build with the pinned toolchain. Build
  the required ref explicitly or adjust `EMSDK_VERSION`/`EMSDK_COMMIT`.
- **`callMain()` fails after the first command**: create a new module instance;
  the CLI is not reentrant.
- **A command cannot find `openssl.cnf`**: write a config to
  `/usr/local/ssl/openssl.cnf` with `FS.mkdirTree()` + `FS.writeFile()`, or use a
  build that embeds the default config.

## Rebuilding and publishing

The files under `bin/` are build outputs. The retained set includes
`3.5.10`, `4.1.1`, `3.1.2`, `3.1.1`, `3.1.0`, `3.0.8`,
`OpenSSL_1_1_1w`, and `OpenSSL_1_1_1-stable`; all were built with the current
pipeline. After changing
flags or the toolchain, rebuild and test before publishing:

```bash
./src/ci.sh openssl-3.5.10
npm test
npm publish --dry-run
```

The package uses `publishConfig.tag: "latest"`. The current LTS wrapper is
`3.5.10`, and registry `latest`/`lts` resolve to `3.5.10`. The optional 4.1.1
package is published separately with `--tag next`. Run `npm run preflight` before
tagging;
the `prepublishOnly` guard skips the Docker reproducibility gate by default.
Follow [`docs/release-checklist.md`](docs/release-checklist.md) and
[`docs/release-policy.md`](docs/release-policy.md) for the full sequence.

## License

The wrapper code in this repository is MIT licensed. The npm package ships the
OpenSSL 3.5.10 artifact under the Apache 2.0 license; see `LICENSE-OpenSSL`.
The retained OpenSSL 1.1.1 artifact is covered by
`LICENSE-OpenSSL-1.1.1`. Other retained artifacts remain subject to the license
of their corresponding upstream OpenSSL release.
