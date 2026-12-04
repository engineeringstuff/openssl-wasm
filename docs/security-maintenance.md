# Security maintenance

The package tracks the OpenSSL 3.5 LTS line. This project does not backport
upstream OpenSSL CVEs.

## Cadence

- Check OpenSSL 3.5.x security releases monthly with `./src/check-openssl-release.sh`.
- Start a rebuild within one week of a 3.5.x security advisory.
- Publish a patch wrapper for each security-relevant upstream patch.
- Rebuild and re-test PQC operations whenever OpenSSL or emsdk changes.
- Review the Ubuntu snapshot and committed CA bundle quarterly.

## Inputs to check

- Upstream OpenSSL security advisories and release notes.
- The pinned OpenSSL ref and commit in `build.json`.
- SBOM, `SHA256SUMS`, provenance, and signatures.
- Browser workspace tests, especially offline and worker behavior.

## Updating

Use `src/ci.sh openssl-<version>` for a new artifact, update the package
version/main/files, regenerate the SBOM, run `npm test`, run
`npm run test:site`, and follow `docs/release-checklist.md`.

Do not add a GitHub Actions workflow without an explicit project decision.
