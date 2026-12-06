# Guided workflows

The Workflows tab is organized into four accordions:

- **Validate & inspect** — certificate diff, revocation check, chain doctor,
  key/cert match, policy, OCSP request/response, inventory, TLS readiness, chain
  building, and self-signed verification.
- **Create & package** — batch/ZIP/Kubernetes/AWS/Azure/GCP-export import, enrollment
  handoff, native ACME/EST/SCEP helpers, single or dual approval records, CSR
  ceremony review, uploaded-CSR signing, local CA/CRL, renewal, trust-store
  packaging, PKCS#12 split/merge, and conversion.
- **Sign & encrypt** — digest/sign, CMS sign/verify, CMS encrypt/decrypt.
- **PQC & key operations** — PQC keygen/signing, SLH-DSA, ML-KEM, hybrid
  encryption, interoperability checks, migration report.

Start with a certificate or CSR in Files, use **Workflow inputs** to map roles,
then choose the task with the closest output. Results open in a modal with guided next-step actions; Open Files selects
generated outputs. Advanced raw commands remain available in Console.
