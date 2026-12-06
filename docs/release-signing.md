# Release signing

A dedicated project release key was created on 2026-12-04:

```text
openssl-wasm release signing <release@openssl-wasm.invalid>
Fingerprint: B2F8DF290EC002EAF073BA0A32499492B4926B1A
Public key: docs/keys/openssl-wasm-release.asc
```

The original `v3.5.10` tag was already published before the key existed and
remains an unsigned annotated tag. A signed pointer tag, `v3.5.10-signed`, points
at the same release commit. Detached artifact signatures are committed under
`bin/openssl-3.5.10/`. The npm tarball was published before this key existed and
still has no npm provenance.

## Trust policy

Use a dedicated project release key, preferably stored offline or on a hardware
token. Do not use a personal day-to-day key. Publish the public key and its
fingerprint in the repository and attach signatures to the GitHub release and,
when the package is built, the npm tarball.

The preferred order is:

1. Signed annotated tag (`git tag -s`).
2. Detached signatures for `SHA256SUMS`, `build.json`, `provenance.json`, and
   `sbom.json`.
3. npm provenance from an approved OIDC publisher, if the project later adopts
   one.
4. Local verification of hashes, metadata, and the annotated tag.

## One-time key setup

Create the key on a controlled maintainer machine, not in CI:

```bash
gpg --full-generate-key
gpg --armor --export <fingerprint> > docs/keys/openssl-wasm-release.asc
gpg --fingerprint <fingerprint>
```

Commit the public key and fingerprint, and record the key owner and rotation
process in `docs/release-policy.md`. Keep the secret key and its passphrase file
out of the repository and out of CI logs. The project key passphrase is stored
outside the repository with mode `0600`; never copy it into the package.

## Signing a future release

The release tag must point at the final release commit. Never move an existing
tag to add a signature.

```bash
git tag -s v<version> -m "Release <version>"
git tag -v v<version>

RELEASE_SIGNING_KEY=<fingerprint> \
EXPECTED_SHA256SUMS=/secure/path/trusted-SHA256SUMS \
./src/sign-release.sh openssl-<version>
```

The signing script requires an out-of-band trusted `SHA256SUMS` file, pins the
signer to the documented project fingerprint, validates the artifact and
provenance, signs the four metadata files, and verifies each detached
signature. `ALLOW_UNPINNED_SIGNING=1` is only for local test signing. Attach the `.asc` files and
the public key to the GitHub release.

## Verification

```bash
gpg --import docs/keys/openssl-wasm-release.asc
git tag -v v<version>
gpg --verify bin/openssl-<version>/SHA256SUMS.asc \
  bin/openssl-<version>/SHA256SUMS
sha256sum -c bin/openssl-<version>/SHA256SUMS
```

Consumers who need a verifiable release before a maintainer key is established
must treat `3.5.10` as unsigned and rely on the committed hashes and provenance
limitations documented in `docs/supply-chain.md`.
