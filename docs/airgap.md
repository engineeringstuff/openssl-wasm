# Air-gapped bundle

Build a self-contained static bundle with both browser artifacts:

```bash
./src/build-airgap.sh
# or an explicit output directory
./src/build-airgap.sh /tmp/openssl-wasm-airgap
```

The result contains:

- `site/` — the browser workbench and both OpenSSL builds
- `bin/` — checked-in artifact metadata; 3.5.10 has detached signatures,
  while the optional 4.1.1 artifact is hash-checked but unsigned
- `docs/` — policies, trust model, browser support, and release notes
- `MANIFEST.sha256` — bundle integrity hashes
- `START-HERE.txt` — local serving instructions

Serve it locally with any static HTTP server. No backend, account, telemetry,
or network cryptographic service is required. The bundle is not a substitute for
an audited HSM or FIPS-validated cryptographic boundary.
