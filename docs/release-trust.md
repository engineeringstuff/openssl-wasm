# Release trust and verification

## Current release identity

- Project release key fingerprint:
  `B2F8DF290EC002EAF073BA0A32499492B4926B1A`
- Public key: `docs/keys/openssl-wasm-release.asc`
- Current npm default: `openssl-wasm@3.5.10` (`latest`/`lts`)
- Optional npm track: `openssl-wasm@4.1.1` (`next`, non-LTS)
- Browser workspace serves both artifacts
- Release tag: `v3.5.10`
- Signed pointer tag: `v3.5.10-signed`

The original `v3.5.10` tag was created before the project key existed and remains
unsigned. `v3.5.10-signed` points to the same release commit and provides a
verifiable pointer. The npm tarball was published before the key existed, so it
does not contain the detached signatures and has no npm provenance.

The browser workspace verifies the selected artifact's `build.json` SHA-256
hashes before presenting a `Hash-matched` build state; this is not a detached-signature verification.

## Verify

```bash
gpg --import docs/keys/openssl-wasm-release.asc
git tag -v v3.5.10-signed
gpg --verify bin/openssl-3.5.10/SHA256SUMS.asc bin/openssl-3.5.10/SHA256SUMS
gpg --verify bin/openssl-3.5.10/build.json.asc bin/openssl-3.5.10/build.json
gpg --verify bin/openssl-3.5.10/provenance.json.asc bin/openssl-3.5.10/provenance.json
gpg --verify bin/openssl-3.5.10/sbom.json.asc bin/openssl-3.5.10/sbom.json
```

Then verify the artifact hashes against `SHA256SUMS`.

## Future releases

Use signed annotated tags and `src/sign-release.sh` from a final release commit.
Do not move an already-published tag to add signatures. Add npm provenance only
through an approved OIDC-capable publisher. Never reuse a published version or
claim a signature/provenance level that was not actually produced.

See `docs/release-policy.md` and `docs/release-signing.md`.
