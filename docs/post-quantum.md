# Post-quantum readiness

The current package targets OpenSSL 3.5.10 LTS, which includes the standardized
post-quantum algorithms. The WASM artifact exposes:

| Family | Algorithms |
| --- | --- |
| Key encapsulation | ML-KEM-512, ML-KEM-768, ML-KEM-1024 |
| Hybrid TLS groups | X25519MLKEM768, X448MLKEM1024, SecP256r1MLKEM768, SecP384r1MLKEM1024 |
| Signatures | ML-DSA-44, ML-DSA-65, ML-DSA-87 |
| Stateless hash signatures | SLH-DSA-SHA2-128s/128f/192s/192f/256s/256f and SLH-DSA-SHAKE variants |

The [CISA joint statement](https://www.cisa.gov/news-events/news/joint-statement-recent-advances-cryptographic-and-cybersecurity-capabilities) on recent advances in cryptographic capabilities calls
for accelerated post-quantum readiness while stating that current advances do
not present an immediate and widespread threat. The practical response for this
project is crypto-agility, not an emergency algorithm fork.

## Using the algorithms

The package is a CLI-style module; each module instance is intended for one
command, because the OpenSSL CLI is not reentrant. For example:

```js
const openssl = require("openssl-wasm");

const module = await openssl({
  print: (text) => process.stdout.write(text),
  printErr: (text) => process.stderr.write(text),
});

const code = module.callMain([
  "genpkey",
  "-algorithm",
  "ML-KEM-768",
  "-out",
  "/mlkem.pem",
]);
if (code !== 0) throw new Error(`OpenSSL exited with ${code}`);
```

Load a fresh module for the next command and read or write files through
`module.FS`.

## Migration guidance

- Prefer hybrid key exchange (`X25519MLKEM768`) where a protocol supports it.
- Plan for larger public keys, ciphertexts, and signatures than RSA/EC.
- Keep algorithm identifiers and certificate/config parsing configurable; do
  not hard-code RSA/EC assumptions.
- Test interoperability with the systems that will consume the keys and
  certificates.
- Treat post-quantum support as a migration capability, not a claim that an
  application is “quantum-safe.”

## Limits

- This project wraps upstream OpenSSL; it does not implement or audit the
  algorithms.
- The WASM artifact is not a FIPS-validated cryptographic module, even where an
  upstream OpenSSL release has a validated provider.
- WASM key material lives in process memory and is not backed by a hardware
  keystore.
- PQC operations may be slower and larger than classical operations; measure
  before using them on latency-sensitive paths.
- Browser WebCrypto does not expose these algorithms, so this package can fill a
  gap for offline or browser-side PKI tooling, subject to the limits above.

## Verification

```bash
npm run test:pqc
npm run test:smoke
```

`test/pqc.js` checks algorithm availability and key generation for ML-KEM and
ML-DSA. It is a regression check for the binary build, not a cryptographic
evaluation.
