# Security policy

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting for this repository
(**Security → Advisories → Report a vulnerability**). Do not open a public issue
that contains exploit details, credentials, private keys, or customer data.

If private reporting is unavailable, open a minimal public issue asking for a
private channel and include no sensitive details.

Include, where possible:

- The affected package and artifact version.
- The OpenSSL version reported by `openssl version -a`.
- A minimal reproduction, affected environment, and impact.
- Whether the issue is in this project's WASM glue/build or in upstream OpenSSL.

Maintainers will acknowledge reports on a best-effort basis, coordinate a fix,
and publish a patched release before public disclosure when practical. This is a
volunteer project and does not promise a fixed response deadline.

## Supported versions and security support

This project packages historical OpenSSL releases. "Tested" or "supported" in
this repository means built and tested by this project; it does **not** mean that
upstream OpenSSL still supports the version.

- **OpenSSL 3.5 is the current LTS line.** The `3.5.10` package is the current
  npm release; OpenSSL 3.1 is end-of-life upstream.
- OpenSSL 3.1, 3.0, 1.1.1, and other retained artifacts are historical and
  provided only for compatibility and reproduction.
- This project does not backport OpenSSL CVEs. For current security support,
  build a currently supported upstream OpenSSL release (3.3/3.4/3.5 LTS lines
  as applicable) or use an actively maintained distribution/package.
- Security fixes for this project's own glue, build scripts, or package
  metadata will be published as a new npm version; published versions are
  immutable.

Post-quantum algorithm availability is documented in
[`docs/post-quantum.md`](docs/post-quantum.md); it is a migration capability,
not a security certification. See
[`docs/supported-versions.md`](docs/supported-versions.md) and
[`docs/maintenance.md`](docs/maintenance.md) for the artifact policy and
refresh process.

## Release and supply-chain verification

- Release tags are annotated. The `3.5.10` release has a signed pointer tag
  (`v3.5.10-signed`), committed artifact signatures, and a published project
  public key; the original `v3.5.10` tag remains unsigned. The npm tarball has no
  npm provenance. See `docs/release-signing.md` and `docs/supply-chain.md`.
- Committed artifacts include `SHA256SUMS`, `build.json`, `provenance.json`, and
  `sbom.json`; verify them before relying on an artifact.
- npm provenance requires an OIDC-capable CI provider. This project does not use
  GitHub Actions, so provenance is not currently produced. Do not assume npm
  provenance is present.
- Report suspicious package contents, unexpected maintainers, or tag movement
  through private reporting.

## Out of scope

- Vulnerabilities that require disabling WebAssembly sandboxing or trusting
  untrusted JavaScript already executing in the same origin.
- Denial-of-service claims that affect only deliberately unbounded local calls
  without a security boundary.
- Upstream OpenSSL issues that are already documented as unfixed/EOL for the
  pinned version, unless this project's build introduces a new exposure.
