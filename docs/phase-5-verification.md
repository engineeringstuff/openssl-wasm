# Phase 5 verification

Date: 2026-12-03

## Browser test harness

Added `test/browser/` and `test/browser-run.js`:

- Serves the repository over HTTP with the correct `application/wasm` MIME type.
- Loads `bin/openssl-3.1.2/openssl.js` as a classic browser script.
- Passes a custom `locateFile()` so the WASM binary is fetched from the artifact
  directory.
- Exercises version, digest, encryption/decryption, RSA/EC key generation and
  validation.
- Starts a web worker that loads the same module and runs `version`.

Playwright is pinned to `1.65.2` and locked in `package-lock.json`. Run on
demand:

```bash
npm ci
npx playwright install chromium    # or use the installed Chrome channel
npm run test:browser
```

The runner falls back to `channel: "chrome"` when the bundled Chromium is not
installed.

### Result

Verified with Playwright 1.65.2 in Chromium/Chrome, Firefox, and WebKit:

```text
PASS platform: linux-generic32
PASS embedded config
PASS version
PASS locateFile: /bin/openssl-3.1.2/
PASS digest
PASS encryption
PASS decryption
PASS RSA key generation
PASS RSA key validation
PASS EC key generation
PASS EC key validation
PASS self-signed certificate
PASS certificate subject
PASS certificate key validation
PASS web worker: OpenSSL 3.1.1; digest ok
All browser tests passed
```

Run all engines with `npm run test:browser:all`, or a specific engine with `BROWSER=chromium|firefox|webkit npm run test:browser`.
The Safari application has a separate manual checklist in `test/browser/safari.md`.

## Node ESM interop

`test/esm-run.mjs` imports the CommonJS factory as an ESM default import:

```bash
npm run test:esm
```

Result:

```text
ESM import passed: OpenSSL 3.1.2 30 May 2023 (Library: OpenSSL 3.1.2 30 May 2023)
```

## WASM2JS

Added `src/build-wasm2js.sh` and a `wasm2js` build variant:

```bash
npm run test:wasm2js -- openssl-3.1.2
```

The build uses `-s WASM=0` and produces a single `openssl.js` artifact. It is a
verification-only artifact and is not part of the npm package.

Result:

- OpenSSL 3.1.1 commit `2cf4e90eaaf7402bf038b158dbdacd0a15561fb7`
- `openssl.js` size: approximately 5.0 MB
- SHA-256: `85e8ab6b2e687a8c5f13ea0e60d09e828b81d5da087a716b9ff57feb439cf022`
- All 15 smoke checks passed under Node.
- The WASM2JS artifact also passed the full browser/worker suite in Chromium.
- Evidence record: [`wasm2js-evidence.json`](./wasm2js-evidence.json).
- Reproduce with `npm run test:wasm2js -- openssl-3.1.2`; browser-check it with
  `ARTIFACT_DIR=bin/openssl-3.1.2-wasm2js WASM2JS=1 npm run test:browser`.

The generated WASM2JS directory was removed after verification so the supported
`bin/` set stays limited to the release artifacts. Rebuild it on demand with the
command above.

## OpenSSL 1.0.x

`OpenSSL_1_0_2u` compiled, but the output was not modularized and could not be
used through the factory API. It remains unsupported, as decided in Phase 4.

## Supported runtime matrix

| Runtime | Status |
| --- | --- |
| Node.js 20+ | Verified with the checked-in 3.1.2 artifact |
| Node ESM default import | Verified |
| Chromium / Chrome | Verified |
| Firefox | Verified |
| WebKit (Playwright) | Verified |
| Web worker | Verified |
| WASM2JS under Node | Verified |
| Safari application | Manual checklist provided; not automated |
| OpenSSL 1.0.x | Unsupported |

No GitHub Actions workflow was added. All checks remain on-demand.
