# HSM-adjacent workflows

The browser cannot operate an external HSM or PKCS#11 token directly. The safe
local-first pattern is:

1. Generate or obtain the key in the HSM/approved native environment.
2. Create a CSR or certificate request there.
3. Import the public certificate and chain into the browser workbench.
4. Use **CSR ceremony review** to validate the CSR and export review evidence,
   then inspect the chain, policy, SAN/EKU, and TLS readiness locally.
5. Sign documents or evidence with the HSM-backed native tool, not by importing
   the private key into the browser.

The native helper `npm run hsm:review -- request.csr [out-dir]` validates a CSR
and writes a ceremony-review record plus an external command template. It never
imports a private key.

Never import a production private key into a browser tab. The workbench is not
an HSM, secure enclave, or FIPS-validated module.
