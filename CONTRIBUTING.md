# Contributing

Thanks for improving `openssl-wasm`. This project builds and tests artifacts on
demand; there is intentionally no GitHub Actions workflow.

## Before you start

- Read [`SECURITY.md`](SECURITY.md) before reporting a vulnerability.
- Use Node.js 20 or newer.
- Install dependencies with `npm ci`.
- Install Playwright browsers for browser tests if needed:
  `npx playwright install chromium firefox webkit`.
- GnuPG is required for the release-tooling tests.

## Development checks

Run the normal suite before opening a pull request:

```bash
npm test
```

For build/release changes, also run:

```bash
npm run test:esm
npm run test:browser
npm run preflight
```

`preflight` needs Docker for the reproducibility gate. If Docker is unavailable,
state which checks were not run in the pull request.

You can enable the optional local pre-commit hook:

```bash
git config core.hooksPath .githooks
```

The hook checks staged whitespace plus shell and JavaScript syntax. It is a convenience, not a
substitute for `npm test`.

## Pull request expectations

- Keep each change focused and explain user-visible behavior.
- Add or update tests for build, packaging, release, or security behavior.
- Update `README.md`, `CHANGELOG.md`, and relevant `docs/` when behavior changes.
- Do not commit tokens, private keys, `node_modules/`, generated tarballs, or
  local build output.
- Do not force-move a published tag or reuse a published npm version. See
  [`docs/release-policy.md`](docs/release-policy.md).
- Do not add a GitHub Actions workflow without an explicit project decision.

## Release ownership

Maintainers listed in [`.github/CODEOWNERS`](.github/CODEOWNERS) review release
changes. At least one maintainer must run the release guard and verify the
published tarball before publishing. Security reports are handled through the
private channel in [`SECURITY.md`](SECURITY.md).

## License

By contributing, you agree that your contribution is licensed under the
project's MIT license, and that bundled OpenSSL material remains subject to its
own license terms in `LICENSE-OpenSSL` and `LICENSE-OpenSSL-1.1.1`.
