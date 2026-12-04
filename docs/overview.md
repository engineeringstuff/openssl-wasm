# Product overview

`openssl-wasm` is a local-first OpenSSL workbench for the browser.

The deployed workspace has three tabs:

- **Console** — raw OpenSSL command execution, command history, examples, and logs.
- **Workflows** — task-grouped, readiness-aware workflows for TLS, PKI, CMS, PQC,
  inventory, and conversion.
- **Files** — upload/drop, file-manager actions, mappings, setup, export, and
  import.

Results open in a modal; setup opens in a modal. Nothing is uploaded to a server.

Use the browser workspace when you need OpenSSL CLI behavior, certificate/CSR
inspection, CMS, PKCS#12, TLS readiness, local CA operations, or post-quantum
tooling in a browser. Use `node:crypto` or WebCrypto for ordinary application
cryptography, and use an HSM/FIPS-validated module when those guarantees are
required.
