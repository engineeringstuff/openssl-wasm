# Roadmap

## Now

- Keep the console, workflows, files, setup modal, and result modal stable.
- Maintain browser E2E coverage for tabs, dialogs, file-manager actions, offline
  reload, and mobile layout.
- Track OpenSSL 3.5.x security releases and publish patch wrappers.

## Next

- Expand workflow manifest-driven tests and documentation.
- Add optional visual/accessibility regression checks.
- Improve long-list performance and result-table ergonomics.
- Document and exercise signed release verification end-to-end.

## Later

- Evaluate an optional OpenSSL 4.x experimental track without changing the LTS
  default.
- Add more batch PKI workflows only when they have a clear user contract.
- Explore approved CI/OIDC provenance without weakening the on-demand model.

## Not goals

- A hosted service that receives keys or files.
- FIPS/HSM claims for the WASM artifact.
- Treating browser memory as a secure key vault.
