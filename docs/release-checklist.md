# Release checklist

This project uses on-demand verification only. There is no GitHub Actions
workflow.

## 1. Confirm the release decision

- [ ] Read `docs/supported-versions.md` and the current Phase 0 decision record.
- [ ] Confirm the target package version is higher than the published `latest`.
      Prefer a supported stable/LTS OpenSSL release such as `3.5.10`.
- [ ] Confirm the retained artifact set contains no stale `linux-aarch64`
      binaries.

## 2. Build and test

- [ ] Rebuild the target ref:

  ```bash
  ./src/ci.sh openssl-3.5.10
  ```

- [ ] Verify the artifact reports `linux-generic32`, has embedded config, and
      contains `SHA256SUMS` / `build.json`.
- [ ] Verify `build.json` records the expected commit, emsdk version/commit,
      Ubuntu snapshot, `SOURCE_DATE_EPOCH`, and artifact hashes.
- [ ] For the release artifact, rebuild once more and confirm `openssl.js`,
      `openssl.wasm`, `SHA256SUMS`, and `build.json` are byte-identical.
- [ ] Run the full smoke suite against every retained artifact:

  ```bash
  node test/run.js bin/openssl-3.5.10
  ```

- [ ] The default bulk selection contains 84 refs. Run the full sweep only when
      changing the artifact matrix or toolchain; record the result and do not
      treat a partial sweep as full coverage.

- [ ] Run the supported matrix:

  ```bash
  ./src/build-matrix.sh
  ```

- [ ] Run the package tests (hardening plus smoke):

  ```bash
  npm test
  ```

- [ ] Run only the build-system regression tests when changing build code:

  ```bash
  npm run test:build-system
  npm run test:build-tag
  npm run test:build-all
  npm run test:package
  npm run test:release
  ```

- [ ] Run ESM and browser/worker verification when changing the glue or build:

  ```bash
  npm run test:esm
  npm run test:browser
  ```

- [ ] Optionally build and smoke-test WASM2JS:

  ```bash
  npm run test:wasm2js -- openssl-3.1.1
  ```

- [ ] Run the full pre-release gate before tagging or publishing:

  ```bash
  npm run preflight
  ```

  This runs the build-system/smoke tests, ESM test, two-build reproducibility
  gate, and strict supply-chain checks. The reproducibility gate needs Docker and
  is intentionally separate from `prepublishOnly`.

## 3. Validate packaging

- [ ] Confirm `package.json` `version`, `main`, and `files` match the intended
      release artifact. Root governance files and `docs/release-policy.md` are
      intentionally included.
- [ ] Regenerate the SBOM and update the support matrix before tagging:

  ```bash
  npm run sbom
  ```
- [ ] Pack the package to a temporary directory.
- [ ] Install the tarball in a clean temporary project.
- [ ] Run `npm run test:smoke` and the ESM check from the installed package.
- [ ] Confirm the tarball contains the intended files and no stale artifacts.

## 4. Publish

- [ ] Tag the repository before publishing; `prepublishOnly` requires a clean
      tree and `v<package-version>` on `HEAD`.
- [ ] Create an annotated tag for the next release (`git tag -a v<version>`).
      Use `git tag -s` when a signing key is available. Never force-move a
      published tag.
- [ ] Run `npm publish --dry-run` after tagging to validate the `prepublishOnly`
      guard and package contents.
- [ ] Do not rely on `prepublishOnly` for reproducibility; that gate is skipped by
      default. Run `npm run preflight` first.
- [ ] Never reuse a published version or tag. Bump the package version for a new
      release. If a tag was moved accidentally, preserve the original commit with
      an alias tag, document it, and publish a follow-up version; do not retag
      silently.
- [ ] Note: npm provenance attestation is not configured. If a signing key is
      available, create a signed tag (`git tag -s`) and run
      `src/sign-release.sh`; if an approved OIDC provider exists, publish with
      `npm publish --provenance`. This project does not use GitHub Actions.
- [ ] Publish with the intended tag. `publishConfig.tag` defaults to `latest`.
- [ ] If not already done, deprecate the broken published version:

  ```bash
  npm deprecate openssl-wasm@3.1.0 "Broken key generation; use the current release"
  ```

- [ ] Publish release notes from `CHANGELOG.md`, including any unsigned or
      non-provenance limitation.

## 5. Verify after publishing

- [ ] Run `npm view openssl-wasm version` and confirm the new version.
- [ ] Install from the registry in a clean temporary project.
- [ ] Run the version, RSA/EC keygen, config, and certificate smoke checks.
- [ ] Confirm `latest` resolves to the fixed artifact.
- [ ] Confirm no GitHub Actions workflow was added.
- [ ] Confirm the release tag and any signature bundle are present and
      verifiable, or record the explicit unsigned limitation.

## 6. Follow-up

- [ ] Legacy artifact directories were removed in Phase 4; verify none remain.
- [ ] Update `docs/supported-versions.md` before publishing, then confirm the packaged copy.
- [ ] Record any version that remains unsupported.
- [ ] Re-run browser/worker/WASM2JS verification when runtime targets change.

## Rollback

If the new package is broken:

- Deprecate the new version with a clear message.
- Restore the previous `latest` dist-tag only if that version is known to work.
- Publish a follow-up patch once the fix is verified.
- Do not overwrite an existing npm version.

## Release evidence record

Copy `docs/release-evidence-template.json`, fill it with the matrix, audit, and
signing evidence paths, and attach it to the release. Do not mark an item
complete without evidence.
