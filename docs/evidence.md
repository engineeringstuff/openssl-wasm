# Local evidence and hash chain

Every completed workflow can produce a local Markdown report containing:

- OpenSSL version and artifact ref/commit.
- Artifact JS/WASM SHA-256 hashes.
- Output file SHA-256 hashes.
- Commands with passwords redacted.
- Result checks/text.

The browser session also maintains a hash-chained recent-results list and can
download the chain as JSON evidence. With mapped `cert.pem` and `key.pem`, the
result modal can write the report as `evidence.md` and sign it as the detached
signature `evidence.sig` (raw ML-DSA/Ed25519, or RSA/SHA-256 fallback). The
signature is verified against the mapped certificate before it is accepted. The chain is tamper-evident within the
session when the downloaded head hash is stored separately; it is not a
cryptographic timestamp or signature; reports include the latest chain hash, and the JSON download waits for
pending hashes. it is not a trusted timestamp, HSM signature, or compliance
certification. Files remain local. Verify a downloaded chain with
`npm run verify:evidence -- openssl-wasm-evidence.json [--head <hash>]`.
