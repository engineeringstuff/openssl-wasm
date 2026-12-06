# Guided workflows

The Workflows tab is organized into four accordions:

- **Validate & inspect** — chain doctor, key/cert match, policy, OCSP request,
  inventory, TLS readiness, chain building, self-signed verify demo, OCSP response verification.
- **Create & package** — CSR, CSR ceremony review, uploaded-CSR signing, local CA/CRL, renewal,
  PKCS#12 split/merge, conversion.
- **Sign & encrypt** — digest/sign, CMS sign/verify, CMS encrypt/decrypt.
- **PQC & key operations** — PQC keygen/signing, SLH-DSA, ML-KEM, hybrid
  encryption, interoperability checks, migration report.

Start with a certificate or CSR in Files, use **Workflow inputs** to map roles,
then choose the task with the closest output. Results open in a modal with guided next-step actions; Open Files selects
generated outputs. Advanced raw commands remain available in Console.
