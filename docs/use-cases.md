# Common use cases

## Inspect a certificate or CSR

Open **Files**, load the certificate or CSR, then use **Inspect**. Output appears
in the Console. For a certificate chain, use **Chain builder** or upload the
chain in Workflow Inputs.

## Check TLS readiness

Load `cert.pem`, `key.pem`, and a root/chain, optionally enter the hostname, and
run **TLS readiness check**. The result reports key match, SAN/EKU, validity,
chain verification, and CRL status when a CRL is present.

## Build a local test CA

Run **Local CA + CRL** to generate a CA, issue a leaf, revoke it, and produce a
CRL. Treat the generated keys as test material.

## Sign or encrypt a message

Load a message and run **CMS sign + verify** or **CMS encrypt/decrypt**. Run
**Digest + sign/verify** for a digest-plus-signature flow.

## Exercise PQC

Use **PQC keygen + signing** or **ML-KEM encap/decap**. Treat these as readiness
and interoperability tests, not a claim of quantum resistance.

## Convert formats

Map a certificate/key and run **PEM / DER / PKCS#12**. Enter a bundle password in
Workflow Inputs first.
