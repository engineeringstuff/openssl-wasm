#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const matrix = {
  generatedAt: new Date().toISOString(),
  kind: "coverage-plan",
  executed: false,
  checks: [
    { area: "SHA-256", check: "abc/empty/HMAC RFC 4231", command: "npm run test:kat" },
    { area: "RSA", check: "certificate fields and deterministic PKCS#1 signature", command: "npm run test:native-parity" },
    { area: "RSA", check: "native to wasm and wasm to native verification", command: "npm run test:native-parity" },
    { area: "ML-DSA-65", check: "native to wasm and wasm to native verification", command: "npm run test:native-parity" },
    { area: "SLH-DSA-SHA2-128s", check: "native to wasm and wasm to native verification", command: "npm run test:native-parity" },
    { area: "ML-KEM-768", check: "encapsulation/decapsulation round trip", command: "npm run test:pqc" },
    { area: "TLS", check: "chain, hostname, EKU, validity, policy", command: "npm run test:site" },
    { area: "Evidence", check: "detached signature and hash chain verification", command: "npm run test:site && npm run verify:evidence -- <file>" },
  ],
  limitations: [
    "Not a NIST CAVP/CMVP validation.",
    "Only published SHA/HMAC known answers are bundled.",
    "4.1.1 artifact signatures are not present.",
  ],
};
fs.writeFileSync(path.join(root, "docs", "interop-matrix.json"), `${JSON.stringify(matrix, null, 2)}\n`);
const markdown = [
  "# Interoperability coverage plan",
  "",
  "This is a planned coverage map, not executed interoperability evidence.",
  "",
  "| Area | Check | Command |",
  "| --- | --- | --- |",
  ...matrix.checks.map((check) => `| ${check.area} | ${check.check} | \`${check.command}\` |`),
  "",
  "## Limitations",
  ...matrix.limitations.map((item) => `- ${item}`),
  "",
].join("\n");
fs.writeFileSync(path.join(root, "docs", "interop-matrix.md"), markdown);
console.log("Wrote docs/interop-matrix.{md,json}");
