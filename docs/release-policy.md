# Release policy

## Immutable published releases

A published npm version and its release tag are treated as immutable public API.

- Tag the final release commit only after `npm run preflight` and
  `src/release-guard.sh` pass.
- Never force-move a tag that has been pushed.
- Never reuse an npm version, even if its tarball is broken.
- If a release is broken, deprecate that version, restore the previous `latest`
  only if it is known good, and publish a new patch version.

If a tag is accidentally moved, preserve the original commit with an alias tag,
document the incident in `CHANGELOG.md`, and publish a follow-up version for any
content change. Do not silently retag again.

## `v3.1.2` retag record

The original `v3.1.2` tag pointed to the release commit `a55d0ff`
(`74680c9` as the annotated tag object). It was moved to the tested HEAD
`90ebbab` (`b627d46` as the annotated tag object) so the published package and
release commit would include the final test suite. The original target is
preserved by the `v3.1.2-pre-tests` alias tag.

Consumers who fetched the old tag should re-fetch tags and verify which commit
their resolver uses. Future releases must not repeat this retag operation.

## Signing and provenance

Release order: commit the final release tree, create the annotated
`v<version>` tag and signed `v<version>-signed` pointer locally, run
`preflight`, then publish and push the tags. The tag-dependent checks therefore
run against the exact commit being released.

Preferred release trust chain, in order of availability:

1. Signed annotated tag: `git tag -s v<version>`.
2. Detached artifact signatures from `src/sign-release.sh` for `SHA256SUMS`,
   `build.json`, `provenance.json`, and `sbom.json`.
3. npm provenance from an approved OIDC-capable publisher.
4. Committed checksums, provenance, and SBOM verified locally.

Release tags must be annotated; the release guard rejects lightweight tags
unless `ALLOW_LIGHTWEIGHT_RELEASE_TAG=1` is set for a documented legacy
exception. The project release key fingerprint is
`B2F8DF290EC002EAF073BA0A32499492B4926B1A`; its public key is committed at
`docs/keys/openssl-wasm-release.asc`. The original `v3.5.10` tag predates the key;
`v3.5.10-signed` is the signed pointer to the same release commit. Do not claim
npm provenance when it is absent, and do not move the original release tag to
retroactively add signatures.

## Post-release changes

Documentation, tests, and other non-package changes may be committed after a
release tag. Do not move the release tag to those commits. Any change that alters
the npm package contents, published metadata, or artifact bytes requires a new
version and a new tag.

## npm publication

- Publication requires an authenticated maintainer with publish rights and
  two-factor authentication.
- `prepublishOnly` runs the release guard and requires a clean tree with
  `v<package-version>` on `HEAD`.
- Use `npm publish --dry-run` before the real publish.
- Verify the registry result with `npm view`, then install the published
  tarball in a clean project and run the smoke suite.
- Published npm tarballs are immutable. Use `npm deprecate` for broken versions.
