# openssl-wasm

OpenSSL compiled to WebAssembly, packaged as an npm module and a pinned
Docker build pipeline.

## What is this?

This repository holds the source files and generated WebAssembly (WASM) output
for OpenSSL compiled to WASM, plus a small build system for producing artifacts
for OpenSSL tags and branches.

> **Artifact status:** Only `bin/openssl-3.1.0` and
> `bin/OpenSSL_1_1_1-stable` were rebuilt with the current pipeline. The other
> directories under `bin/` are historical artifacts from the old toolchain and
> may fail key generation. See
> [`docs/supported-versions.md`](docs/supported-versions.md) before using or
> publishing them.

## Requirements

- Docker with a running daemon for builds.
- Node.js for the smoke tests and npm package usage.
- A modern browser or Node.js runtime with WebAssembly BigInt support for the
  generated module.

## Repository layout

- `bin/` — generated WASM artifacts and build logs.
- `src/` — Docker image, build scripts, embedded config, and a runnable example.
- `test/` — on-demand smoke tests and timeout wrapper.
- `docs/` — support matrix, Phase 0 baseline, and decision records.
- `index.d.ts` — TypeScript declarations.
- `LICENSE-OpenSSL` — license for the packaged OpenSSL binary.

See [`docs/supported-versions.md`](docs/supported-versions.md) for the current
support matrix and artifact retention policy.

## Versioning

The npm versions are linked to OpenSSL versions: installing `openssl-wasm@3.1.0`
gives you OpenSSL `3.1.0`. Wrapper-only rebuilds use a prerelease suffix, so
`3.1.0-1` is a rebuild of OpenSSL `3.1.0`. `publishConfig.tag` makes these
rebuilds the default `latest` package.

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
interop. If `openssl.wasm` is not served beside `openssl.js`, tell the module
where to find it:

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

The image pins the Ubuntu base image, emsdk version, and emsdk commit. Apt
package versions and the selected OpenSSL ref are still resolved at build time;
use a package snapshot or mirror if you need byte-for-byte reproducibility.

### 2. Build one tag or branch

```bash
./src/build-tag.sh OpenSSL_1_1_1-stable
```

The output is written to `bin/<sanitized-ref>/`. Slashes in a ref are replaced
with `-`, so `feature/foo` becomes `bin/feature-foo/`.

The equivalent raw Docker command is shown below. Prefer the script because it
adds locking, atomic replacement, cleanup, and artifact validation.

```bash
mkdir -p "$PWD/bin/OpenSSL_1_1_1-stable"
docker run --rm \
  --mount "type=bind,src=$PWD/bin/OpenSSL_1_1_1-stable,dst=/WASM" \
  -e HOST_UID="$(id -u)" \
  -e HOST_GID="$(id -g)" \
  -e JOBS="${JOBS:-2}" \
  openssl-wasm OpenSSL_1_1_1-stable
```

### 3. Build all tags and branches

```bash
./src/build-all-tags.sh
```

This takes a while and builds every OpenSSL tag plus the selected branches.
CI-only and historical branches (`dependabot/*`, `OpenSSL-fips*`,
`OpenSSL-engine*`, `SSLeay`) are skipped by default. Set
`BRANCH_EXCLUDE=''` to include every branch.

- `N` controls concurrent containers (default `8`).
- `JOBS` controls make parallelism (default `2` in batch mode).
- `SKIP_IMAGE=1` reuses an existing `openssl-wasm` image.

Some historical tags may not compile with the pinned toolchain; failed refs are
reported and do not receive completion markers.

## On-demand CI

There is no hosted CI configuration and no GitHub Actions workflow. Run the same
checks locally or from any runner on demand:

```bash
./src/ci.sh                    # build openssl-3.1.0 and run smoke tests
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
it automatically for refs such as `openssl-3.1.0`, `OpenSSL_1_1_1-stable`, and
`OpenSSL_1_0_2u`.

`npm test` runs the smoke suite against the checked-in `bin/openssl-3.1.0`
artifact; `npm run ci` invokes `src/ci.sh`. The npm package includes `src/` and
`test/`, so these scripts also work from an installed package.

## How does it work?

**tldr;** it uses Emscripten to build the requested OpenSSL tag or branch in a
container, and writes the WASM output to a mounted volume.

1. The `Dockerfile`
    - Pins the Ubuntu base image, emsdk version, and emsdk commit.
    - Installs dependencies and the Emscripten SDK.
    - Clones the OpenSSL repository with a blobless partial clone.
    - Copies the build script (`src/docker/emscripten.sh`) and embedded config
      (`src/docker/openssl.cnf`) into the image.
2. The `openssl-wasm` image
    - Fetches tags and branches, resolves the requested ref to an immutable
      commit, checks out that commit detached, and verifies `HEAD`.
    - Configures OpenSSL for `linux-generic32` so its BIGNUM assumptions match
      wasm32. This is the key fix for RSA/EC key generation.
    - Builds with `emmake make` and verifies both artifacts before publishing
      them to the mounted volume.
    - Uses `dlmalloc`, a larger stack, and `no-secure-memory` on OpenSSL 3.x as
      additional WASM hardening.
    - Changes ownership of produced files and logs to the host UID/GID.
3. `build-tag.sh`
    - Builds into a temporary directory and atomically replaces the previous
      artifact only after validation.
    - Uses a per-ref lock to prevent concurrent writes.
    - Cleans up containers, temp directories, and locks on success, failure, and
      interruption.
4. `build-all-tags.sh`
    - Runs builds with bounded concurrency.
    - Records every failed ref and exits non-zero.
    - Creates completion markers only after successful builds.

## Environment variables

| Variable | Used by | Meaning |
| --- | --- | --- |
| `IMAGE_NAME` | build scripts | Docker image tag; default `openssl-wasm` |
| `PULL` | `build-image.sh` | `1` passes `--pull` |
| `NO_CACHE` | `build-image.sh` | `1` passes `--no-cache` |
| `EMSDK_VERSION` | `build-image.sh` | emsdk version override |
| `EMSDK_COMMIT` | `build-image.sh` | emsdk commit override; requires `EMSDK_VERSION` |
| `UBUNTU_IMAGE` | `build-image.sh` | base image override |
| `OPENSSL_REPO` | `build-image.sh` | OpenSSL repository URL override |
| `N` | `build-all-tags.sh` | concurrent container count; default `8` |
| `JOBS` | build scripts | make parallelism; batch default `2` |
| `BRANCH_EXCLUDE` | `build-all-tags.sh` | awk regex for excluded branches; empty includes all |
| `SKIP_IMAGE` | `ci.sh`, `build-all-tags.sh` | `1` reuses the existing image |
| `OPENSSL_EXPECTED_VERSION` | `ci.sh`, `test/run.js` | expected version assertion |
| `SMOKE_TIMEOUT_MS` | `test/run.js` | smoke-suite timeout; default `120000` |

## Output layout

```text
bin/
  <sanitized-ref>/
    openssl.js       Emscripten module factory
    openssl.wasm     OpenSSL WebAssembly binary
    build.hash       completion marker used by build-all-tags.sh
    output-*.txt     build logs
```

Temporary build directories and lock directories are hidden and removed
automatically. Interrupted builds leave the previous artifact intact.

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

The files under `bin/` are build outputs. The checked-in `3.1.0` and
`OpenSSL_1_1_1-stable` artifacts were rebuilt with the current flags. Other
directories are historical; see the artifact-status warning above. After
changing flags or the toolchain, rebuild and test before publishing:

```bash
./src/ci.sh openssl-3.1.0
npm test
npm publish --dry-run
```

The package uses `publishConfig.tag: "latest"`; the current wrapper version is
`3.1.0-1`. Follow [`docs/release-checklist.md`](docs/release-checklist.md) for
the full release sequence.

## License

The wrapper code in this repository is MIT licensed. The npm package ships the
OpenSSL 3.1.0 artifact under the Apache 2.0 license; see `LICENSE-OpenSSL`.
Older OpenSSL artifacts under `bin/` remain subject to the license of their
corresponding upstream OpenSSL release.
