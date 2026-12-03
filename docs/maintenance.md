# Maintenance policy

## Upstream and security

The retained OpenSSL artifacts are pinned historical releases. This project does
not provide CVE backports or an upstream security-support commitment. See
`docs/supported-versions.md`.

Review the upstream OpenSSL release notes and security advisories before every
release. Build a newer upstream release when a security update is required.

## Snapshot and CA refresh

| Item | Refresh trigger |
| --- | --- |
| Ubuntu snapshot | Quarterly, or when a dependency must be updated |
| Committed CA bundle | At least annually, or when snapshot TLS trust fails |
| emsdk release/hash | Only with a deliberate toolchain upgrade |
| Playwright | Deliberate dev-tool upgrade |
| SBOM | Regenerate for every published version |

Run:

```bash
npm run check:supply-chain
```

`MAX_SNAPSHOT_AGE_DAYS` defaults to 180 and `MAX_CA_AGE_DAYS` to 365. Set
`STRICT_SUPPLY_CHAIN=1` in release automation to turn stale-input warnings into
failures.

## SBOM

Generate the CycloneDX document with:

```bash
npm run sbom
```

The file is written to `docs/sbom/openssl-wasm-<version>.cdx.json` and is included
in the npm package through the `docs/` entry.

## Release identity

- Tags are annotated only when created with `-a`; recent release tags are lightweight. Use `git tag -a` for new releases and `git tag -s` when a signing key is supplied.
- npm provenance is not generated because no OIDC-capable CI provider is in use.
- Detached artifact signatures can be created with
  `RELEASE_SIGNING_KEY=<key> ./src/sign-release.sh <ref>`.
- Consumers should verify committed `SHA256SUMS`, `build.json`, and
  `provenance.json` before relying on an artifact.

## Architecture coverage

The arm64 build path is verified. The amd64 image path has pinned x64 toolchain
hashes but was blocked by snapshot.ubuntu.com amd64 index errors during
verification. Re-run the amd64 image build when the snapshot service is healthy.

## CVE monitoring

There is currently no automated CVE feed or scanner integration. Before release,
check the upstream OpenSSL security page and the release notes for the pinned
version. If automated monitoring is required, add it as an on-demand script or an
approved external scanner; do not add a GitHub Actions workflow.
