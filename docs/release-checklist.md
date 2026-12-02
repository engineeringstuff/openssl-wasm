# Release checklist

This project uses on-demand verification only. There is no GitHub Actions
workflow.

## 1. Confirm the release decision

- [ ] Read `docs/supported-versions.md` and the current Phase 0 decision record.
- [ ] Confirm the target package version. Preferred: a genuine OpenSSL release
      version such as `3.1.1`; fallback: a non-prerelease rebuild.
- [ ] Confirm the supported artifact set contains no stale `linux-aarch64`
      binaries.

## 2. Build and test

- [ ] Rebuild the target ref:

  ```bash
  ./src/ci.sh openssl-3.1.1
  ```

- [ ] Verify the artifact reports `linux-generic32` and has embedded config.
- [ ] Run the full smoke suite against every retained artifact:

  ```bash
  node test/run.js bin/openssl-3.1.1
  ```

- [ ] Run the package tests:

  ```bash
  npm test
  ```

## 3. Validate packaging

- [ ] Update `package.json` `version`, `main`, and `files` if the target artifact
      is not `3.1.0`.
- [ ] Pack the package to a temporary directory.
- [ ] Install the tarball in a clean temporary project.
- [ ] Run `npm test` from the installed package.
- [ ] Confirm the tarball contains the intended files and no stale artifacts.
- [ ] Run `npm publish --dry-run`.

## 4. Publish

- [ ] Publish with the intended tag. `publishConfig.tag` defaults to `latest`.
- [ ] Deprecate the broken published version:

  ```bash
  npm deprecate openssl-wasm@3.1.0 "Broken key generation; use the current release"
  ```

- [ ] Tag the repository with the released version.
- [ ] Publish release notes from `CHANGELOG.md`.

## 5. Verify after publishing

- [ ] Run `npm view openssl-wasm version` and confirm the new version.
- [ ] Install from the registry in a clean temporary project.
- [ ] Run the version, RSA/EC keygen, config, and certificate smoke checks.
- [ ] Confirm `latest` resolves to the fixed artifact.
- [ ] Confirm no GitHub Actions workflow was added.

## 6. Follow-up

- [ ] Remove the legacy artifact directories approved for deletion in Phase 4.
- [ ] Update `docs/supported-versions.md` with the published version.
- [ ] Record any version that remains unsupported.
- [ ] Schedule Phase 5 browser/worker/WASM2JS verification.

## Rollback

If the new package is broken:

- Deprecate the new version with a clear message.
- Restore the previous `latest` dist-tag only if that version is known to work.
- Publish a follow-up patch once the fix is verified.
- Do not overwrite an existing npm version.
