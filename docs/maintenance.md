# Maintenance policy

## Upstream and security

The retained OpenSSL artifacts are pinned historical releases. OpenSSL 3.1 and
the retained 1.1.1 artifacts are end-of-life upstream. This project does not
provide CVE backports or an upstream security-support commitment. See
`docs/supported-versions.md` and `SECURITY.md`.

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

- Release tags are annotated; use `git tag -a` for new releases and `git tag -s`
  when a signing key is supplied.
- Never force-move a published tag or reuse a published npm version. Follow
  `docs/release-policy.md`; preserve an accidental old target with an alias tag
  and publish a follow-up version.
- npm provenance is not generated because no OIDC-capable CI provider is in use.
- The project release key fingerprint is
  `B2F8DF290EC002EAF073BA0A32499492B4926B1A`; its public key is in
  `docs/keys/openssl-wasm-release.asc`. Sign future releases with
  `RELEASE_SIGNING_KEY=<key>` and the protected passphrase file; see
  `docs/release-signing.md`.
- Consumers should verify committed `SHA256SUMS`, `build.json`,
  `provenance.json`, `sbom.json`, and any available signatures before relying on
  an artifact.

## Architecture coverage

Both arm64 and amd64 image paths are verified. The build forces `Packages.xz`
and retries transient snapshot.ubuntu.com errors.

## CVE and upstream release monitoring

There is currently no automated CVE feed or scanner integration. Before release,
check the upstream OpenSSL security page and the release notes for the pinned
version. Security reports follow `SECURITY.md`; never disclose exploit details in
a public issue.

Cadence:

- Check OpenSSL release announcements monthly.
- Start a rebuild within one week of an OpenSSL 3.5.x security advisory.
- Rebuild and publish a patch wrapper for each security-relevant 3.5.x update.
- Re-run `npm run test:pqc` when changing the OpenSSL or emsdk version.
- Review the Ubuntu snapshot and committed CA bundle quarterly.
- Keep `3.1.2` and older artifacts marked historical/EOL; do not advertise them
  as security-supported.

If automated monitoring is required, add it as an on-demand script or an approved
external scanner; do not add a GitHub Actions workflow.
