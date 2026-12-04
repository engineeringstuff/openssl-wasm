# Browser console

A static, local-only OpenSSL command console. It uses a Web Worker for each
command, keeps a small virtual filesystem under `/work`, and does not upload
files or keys.

## Build

From the repository root:

```bash
./site/build.sh
```

The build copies the current `bin/openssl-3.5.10` artifact into `site/dist`.
Serve that directory over HTTP:

```bash
python3 -m http.server 8080 --bind 127.0.0.1 --directory site/dist
```

Open `http://127.0.0.1:8080/`.

## Workflows

The sidebar runs complete local sequences for:

- ML-KEM and ML-DSA key generation, signing, and verification.
- CSR creation, self-signed certificate generation, and X.509 inspection.
- PEM/DER/PKCS#12 conversion and inspection.
- SHA-256 digest plus ML-DSA sign/verify.
- Certificate-chain verification.

## Local files

Use **Open files** or drag files onto the page to work with real certificates,
CSRs, keys, DER files, and PKCS#12 bundles. Files are read into this tab only;
they are not uploaded, cached by the service worker, or written to browser
storage. The limit is 10 MB per file and 25 MB total.

Use the optional password field for encrypted private keys or PKCS#12 bundles.
The value is passed to OpenSSL for the inspection command and is not written to
the terminal or command history. Private-key files trigger a visible warning.

## Scope

The console runs a single OpenSSL command per worker request. Commands that
need sockets, engines, hardware tokens, or an interactive TTY are unsupported.
Files are held in memory and are cleared on reload; download anything you need
to keep. PQC is presented as a readiness and interoperability workflow, not as
a claim of quantum resistance.

## Deployment

The `site/dist` directory is a static site and can be published from a
`gh-pages` branch. Include `.nojekyll`, serve over HTTPS, and keep all paths
relative to the site root.
