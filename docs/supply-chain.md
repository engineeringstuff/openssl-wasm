# Supply-chain controls

## Pinned and verified inputs

| Input | Control |
| --- | --- |
| Ubuntu base | Pinned image digest |
| Ubuntu packages | Pinned `snapshot.ubuntu.com` timestamp |
| Snapshot TLS trust | Committed CA bundle (`src/docker/cacert.pem`) |
| emsdk scripts | Pinned commit |
| emsdk wasm binaries | Pinned release hash + SHA-256 of the linux archive |
| emsdk Node runtime | SHA-256 of the linux archive |
| OpenSSL source | Resolved ref/commit; expected hash support |
| Build timestamp | `SOURCE_DATE_EPOCH` |
| Artifact integrity | `SHA256SUMS` + `build.json` + `provenance.json` + `sbom.json` |
| Docker toolchain metadata | Image labels validated; image ID and SBOM reference recorded in `provenance.json` |
| Browser tests | Playwright pinned exactly with lockfile |

The image build fails on an emsdk archive checksum mismatch. `build-tag.sh`
refuses to proceed if the built image has missing or unexpected toolchain labels.

## Known limitations

- **Git tags are annotated only when created with `-a`/`-s`.** The recent
  `v3.1.1-1`/`v3.1.1-2` tags are lightweight; use `git tag -a` or `git tag -s`
  for future releases. A signing key is not configured here.
- **npm provenance attestation is not configured.** It requires an OIDC-capable
  CI provider, and this project intentionally has no GitHub Actions workflow. Use
  `npm publish --provenance` only from an approved OIDC provider if that policy
  changes.
- **Playwright browser binaries are not separately SHA-256-pinned.** Playwright
  is pinned to `1.65.2` with a lockfile; the browser revision is determined by
  that package. Use `npm ci` and the matching `playwright install` revision.
- **amd64 image coverage uses xz snapshot indexes.** The Dockerfile forces
  `Packages.xz` and retries transient snapshot errors; the amd64 image now
  builds. Arm64 remains the host used for the release artifacts.
- **No release-artifact signature bundle is published yet.** Consumers can verify
  the committed `SHA256SUMS`, `build.json`, `provenance.json`, `sbom.json`, and
  git tag. Maintainers with a key can run
  `RELEASE_SIGNING_KEY=<key> ./src/sign-release.sh <ref>`; signatures are
  verified, git-trackable, and included in the npm package when present.

## Verification commands

```bash
npm ci
npm test
npm run test:esm
npm run test:browser
npm run test:reproducibility
npm run check:supply-chain
npm run preflight
```

Release tags and npm publication remain on-demand and require an authorized
maintainer identity.
