# Audit readiness

This is the handoff package for an independent security, accessibility, or
user-validation review. It does not claim that an external audit has occurred.

## Scope

- Browser workbench: `site/`
- WASM runtime and artifacts: `bin/openssl-3.5.10/`, `bin/openssl-4.1.1/`
- Build/release tooling: `src/`
- Evidence: test output, detached signatures, provenance, SBOM, air-gap manifest

## Reproduce

```bash
npm ci
npx playwright install chromium
npm test
npm run test:site
npm run test:site:firefox
npm run test:site:webkit
STRICT_SUPPLY_CHAIN=1 npm run check:supply-chain
npm run test:reproducibility
./src/build-airgap.sh /tmp/openssl-wasm-airgap
```

## Evidence to review

- `npm test` transcript and exit status
- `npm run test:site` transcript, including offline reload
- signed 3.5.10 metadata and `docs/keys/openssl-wasm-release.asc`
- `bin/openssl-4.1.1` is explicitly unsigned and must not be described as signed
- air-gap `MANIFEST.sha256` verification
- threat model, release policy, evidence, HSM, and deployment docs

## Known limits

- No external audit, CAVP/CMVP validation, FIPS claim, HSM boundary, or browser
  secure-enclave claim is made.
- The full historical 84-ref build sweep has not been completed.
- GitHub Pages cannot enforce response-header security policies.
