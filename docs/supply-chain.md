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
| Browser tests | Playwright pinned exactly with lockfile; browser revisions checked |

The image build fails on an emsdk archive checksum mismatch. `build-tag.sh`
refuses to proceed if the built image has missing or unexpected toolchain labels.

## Known limitations

- **Release tags and signatures are not fully verifiable here.** Release tags are
  annotated, but a maintainer signing key is not configured. `v3.1.2` was moved
  after its original target; the original commit is preserved by the
  `v3.1.2-pre-tests` alias. Follow `docs/release-policy.md` and `docs/release-signing.md`; never
  force-move a published tag again.
- **npm provenance attestation is not configured.** It requires an OIDC-capable
  CI provider, and this project intentionally has no GitHub Actions workflow. Use
  `npm publish --provenance` only from an approved OIDC provider if that policy
  changes.
- **Playwright browser binaries are revision-pinned, not independently
  SHA-256-pinned.** Playwright is pinned to `1.65.2` with a lockfile, and
  `check-supply-chain.sh` asserts chromium/firefox/webkit revisions. The
  downloaded browser archives still rely on Playwright's transport security; do
  not treat this as a hash-pinned browser supply chain.
- **amd64 image coverage uses xz snapshot indexes.** The Dockerfile forces
  `Packages.xz` and retries transient snapshot errors; the amd64 image now
  builds. Arm64 remains the host used for the release artifacts.
- **No release-artifact signature bundle is published for 3.5.10.** Consumers can
  verify the committed `SHA256SUMS`, `build.json`, `provenance.json`,
  `sbom.json`, and annotated tag. Maintainers with a key can run
  `RELEASE_SIGNING_KEY=<key> ./src/sign-release.sh <ref>`; signatures are
  verified, git-trackable, and included in the npm package when present. Do not
  claim signing or provenance for this release.

## Verification commands

```bash
npm ci
npm test
npm run test:esm
npm run test:browser
npm run test:reproducibility
npm run check:supply-chain
npm run test:release
npm run preflight
```

Release tags and npm publication remain on-demand and require an authorized
maintainer identity.
