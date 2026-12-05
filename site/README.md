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

- **PQC keygen + signing:** generate ML-KEM-768 and ML-DSA-65 keypairs, sign a message, and verify it. Outputs `mlkem.pem`, `mldsa.pem`, public keys, and `message.sig`.
- **CSR + certificate:** create an ML-DSA CSR, self-sign a certificate, and inspect its algorithm, subject, and validity. Outputs `request.csr` and `cert.pem`.
- **PEM / DER / PKCS#12:** convert a certificate and key to DER and an encrypted PKCS#12 bundle, then inspect the bundle. Outputs `cert.der` and `bundle.p12`.
- **Digest + sign/verify:** compute a SHA-256 digest, sign the file with ML-DSA, and verify the signature. Outputs digest text and `message.sig`.
- **Certificate chain verify:** generate a self-signed certificate and validate it with `openssl verify` against a CA file. Output `cert.pem: OK`.
- **ML-KEM encap/decap:** generate an ML-KEM keypair, encapsulate a secret, decapsulate it, and compare both digests.
- **CMS sign + verify:** sign a message with a certificate, verify the CMS envelope, and compare the recovered content.
- **Local CA + CRL:** create a local CA, issue a leaf certificate with SAN/EKU, verify the chain, and generate a CRL.
- **TLS readiness check:** use `cert.pem`, `key.pem`, and a required root/chain file; CA CRLs are checked when present to check key match, certificate fields, and chain verification.
- **Certificate inventory:** inspect all uploaded certificates and export CSV metadata.
- **Chain builder:** combine mapped leaf, intermediate, and root files, verify the chain, and export `chain-built.pem`.
- **Sign uploaded CSR:** sign a mapped CSR with a mapped CA certificate/key and verify `signed.pem`.
- **CMS encrypt/decrypt:** encrypt a message for a certificate, decrypt it with the matching key, and compare digests.

Workflow inputs can be mapped to uploaded files from the **Workflow inputs** selectors. The canonical names are `cert.pem`, `key.pem`, `intermediate.pem`, `root.pem`, `chain.pem`, `request.csr`, and `message.txt`.

Results are shown in a structured panel where workflows produce checks or tables. Workflow cards show inline running, success, and failure status. **Download all (.tar)**, **Export workspace**, and **Import workspace** are explicit actions. Workspace export is password-encrypted with AES-GCM and includes canonical files plus internal CA state; archives and imported data can still contain private keys, so store them securely. Private-key log viewing, copying, and downloading also require confirmation.

## Workspace persistence

Use **Download all**, **Export workspace**, **Save to browser**, or **Restore from browser**. Browser saves are opt-in and password-encrypted; clearing the workspace removes the active files, but the saved browser copy must be cleared separately by the browser/user.

## Local files and mobile access

Console, Workflows, and Files are workspace tabs. The Files tab is full-width on desktop and mobile; DER certificates can be mapped into PEM certificate slots and are converted with `openssl x509`.

## Local files

Use **Open files** or drag files onto the page to work with real certificates,
CSRs, keys, DER files, and PKCS#12 bundles. Files are read into this tab only;
they are not uploaded, cached by the service worker, or written to browser
storage. The limit is 10 MB per file and 25 MB total.

Use the optional password field for encrypted private keys or PKCS#12 bundles.
It is also used when the conversion workflow creates `bundle.p12`. The value is
passed to OpenSSL but is not written to the terminal or command history.
Private-key files trigger a visible warning.

Reset requires confirmation from the button, removes all files, clears the
terminal, clears command history, and clears the password field.

## Workflow readiness and results

Workflow cards show **Ready** or a missing-input requirement. Workflow inputs and role mappings are visible above the workflow grid; blocked cards take you to the relevant input. TLS, inventory, chain building, and CSR signing are disabled until their mapped inputs are available. Results are shown in structured checks/tables; inventory is sorted by expiry and supports DER certificates.

## Console examples and install

Examples are available directly below the console. The app warns before leaving with unsaved in-memory files. If an install prompt is dismissed, the Install button remains available for retry with browser-menu guidance.

## PWA and log actions

Once the service worker is ready, the header shows `Offline-ready`.
Use **Copy log** or **Download log** to retain terminal output. When the browser
offers installation, an **Install app** button appears. Command errors are shown
with a distinct error style.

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
