# Policy packs and templates

Policy packs are local JSON files consumed by the certificate policy workflow.
They are not a compliance certification.

A minimal TLS server pack:

```json
{
  "name": "tls-server-baseline",
  "rules": {
    "minimumRsaBits": 2048,
    "allowSha1Signatures": false,
    "requireSan": true,
    "requireServerAuthEku": true,
    "maximumValidityDays": 397
  }
}
```

A PQC migration pack should record the algorithms currently in use, acceptable
hybrid combinations, and the migration owner. Keep policy packs in source
control; do not put private keys or passwords in them.

## Dual-control approval

Select the `dual-control` preset or set `requireDualApproval: true`.
`csr-sign` then requires `approval.json`, `approval.sig`, `approval-2.sig`, and
`approver2.pem`, and verifies both signatures before issuing.
