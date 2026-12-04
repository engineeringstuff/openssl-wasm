# User validation guide

The project should be validated with real PKI users rather than feature count.

## Short task study

Ask 5–10 people to complete two tasks without guidance:

1. Inspect an uploaded certificate and identify its issuer, expiry, SANs, and chain status.
2. Generate a sample TLS certificate/key/chain and run TLS readiness.
3. Optional: create a local CA, issue a leaf, and verify the CRL.

Record:

- Where they hesitate or open the wrong tab.
- Whether they understand “Set up workflow inputs.”
- Whether Inspect output is discoverable.
- Whether the Files → Workflows relationship makes sense.
- Whether the Result modal actions are understandable.
- Any terminology they misinterpret.

Do not collect keys, certificates, or terminal output in feedback.

## Feedback loop

Use the repository issue tracker for non-sensitive feedback. Security issues must
follow `SECURITY.md`. Prefer concrete reproductions over broad feature requests.
