#!/usr/bin/env node
"use strict";

const crypto = require("crypto");
const fs = require("fs");

const file = process.argv[2] && process.argv[2] !== "--head" ? process.argv[2] : "";
if (!file || file === "--help" || file === "-h") {
  console.error("usage: node src/verify-evidence.js openssl-wasm-evidence.json [--head <hash>]");
  process.exit(file ? 0 : 2);
}

let payload;
try {
  payload = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (error) {
  console.error(`invalid evidence JSON: ${error.message}`);
  process.exit(1);
}
if (!Array.isArray(payload.results) || payload.results.length === 0) {
  console.error("invalid evidence JSON: missing or empty results array");
  process.exit(1);
}

let failures = 0;
const expectedHead = process.argv.includes("--head") ? process.argv[process.argv.indexOf("--head") + 1] : "";
if (payload.entryCount !== undefined && payload.entryCount !== payload.results.length) {
  failures += 1;
  console.error("entryCount does not match results length");
}
if (payload.headHash && payload.headHash !== payload.results[0].hash) {
  failures += 1;
  console.error("headHash does not match first entry");
}
if (expectedHead && expectedHead !== payload.results[0].hash) {
  failures += 1;
  console.error("head does not match --head anchor");
}
for (let index = 0; index < payload.results.length; index += 1) {
  const entry = payload.results[index];
  const { hash, ...body } = entry;
  const expected = crypto.createHash("sha256").update(`${entry.previousHash || ""}${JSON.stringify(body)}`).digest("hex");
  if (hash !== expected) {
    failures += 1;
    console.error(`entry ${index + 1}: hash mismatch`);
  }
  const nextHash = payload.results[index + 1]?.hash || "";
  if (index < payload.results.length - 1 && entry.previousHash !== nextHash) {
    failures += 1;
    console.error(`entry ${index + 1}: chain link mismatch`);
  }
}
if (failures) {
  console.error(`${failures} evidence verification failure(s)`);
  process.exit(1);
}
console.log(`Evidence verified: ${payload.results.length} entries`);
