# Interoperability coverage plan

This is a planned coverage map, not executed interoperability evidence.

| Area | Check | Command |
| --- | --- | --- |
| SHA-256 | abc/empty/HMAC RFC 4231 | `npm run test:kat` |
| RSA | certificate fields and deterministic PKCS#1 signature | `npm run test:native-parity` |
| RSA | native to wasm and wasm to native verification | `npm run test:native-parity` |
| ML-DSA-65 | native to wasm and wasm to native verification | `npm run test:native-parity` |
| SLH-DSA-SHA2-128s | native to wasm and wasm to native verification | `npm run test:native-parity` |
| ML-KEM-768 | encapsulation/decapsulation round trip | `npm run test:pqc` |
| TLS | chain, hostname, EKU, validity, policy | `npm run test:site` |
| Evidence | detached signature and hash chain verification | `npm run test:site && npm run verify:evidence -- <file>` |

## Limitations
- Not a NIST CAVP/CMVP validation.
- Only published SHA/HMAC known answers are bundled.
- 4.1.1 artifact signatures are not present.
