#!/usr/bin/env node
"use strict";

const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "openssl-wasm-evidence-"));
const file = path.join(temp, "evidence.json");
const chain = [];
for (const title of ["first", "second", "third"]) {
  const entry = {
    workflow: "sign",
    title,
    at: "2026-01-01T00:00:00.000Z",
    version: "OpenSSL 3.5.10",
    outputs: ["message.sig"],
    commands: ["openssl dgst -sha256 message.txt"],
    previousHash: chain[0]?.hash || "",
  };
  entry.hash = crypto.createHash("sha256").update(`${entry.previousHash}${JSON.stringify(entry)}`).digest("hex");
  chain.unshift(entry);
}
fs.writeFileSync(file, JSON.stringify({ generatedAt: new Date().toISOString(), entryCount: chain.length, headHash: chain[0].hash, results: chain }));

function verify(target) {
  return spawnSync(process.execPath, [path.join(root, "src", "verify-evidence.js"), target], { encoding: "utf8" });
}

let failures = 0;
const valid = verify(file);
if (valid.status !== 0 || !valid.stdout.includes("Evidence verified")) {
  failures += 1;
  console.error(`FAIL valid evidence: ${valid.stderr || valid.stdout}`);
} else {
  console.log("PASS valid evidence");
}

const tampered = JSON.parse(fs.readFileSync(file, "utf8"));
tampered.results[0].title = "tampered";
fs.writeFileSync(file, JSON.stringify(tampered));
const invalid = verify(file);
if (invalid.status === 0) {
  failures += 1;
  console.error("FAIL tampered evidence was accepted");
} else {
  console.log("PASS tampered evidence is rejected");
}

fs.writeFileSync(file, JSON.stringify({ results: [] }));
if (verify(file).status === 0) {
  failures += 1;
  console.error("FAIL empty evidence was accepted");
} else {
  console.log("PASS empty evidence is rejected");
}

function writeTampered(mutator) {
  const copy = JSON.parse(JSON.stringify(chain));
  mutator({ results: copy });
  fs.writeFileSync(file, JSON.stringify({ results: copy }));
  return verify(file);
}

for (const [name, mutate] of [
  ["missing hash", (copy) => { delete copy.results[0].hash; }],
  ["broken link", (copy) => { copy.results[0].previousHash = "0".repeat(64); }],
  ["reordered entries", (copy) => { [copy.results[0], copy.results[1]] = [copy.results[1], copy.results[0]]; }],
  ["deleted middle entry", (copy) => { copy.results.splice(1, 1); }],
]) {
  const result = writeTampered(mutate);
  if (result.status === 0) {
    failures += 1;
    console.error(`FAIL ${name} was accepted`);
  } else {
    console.log(`PASS ${name} is rejected`);
  }
}
fs.writeFileSync(file, JSON.stringify({ entryCount: chain.length, headHash: chain[0].hash, results: chain.slice(0, 2) }));
if (verify(file).status === 0) {
  failures += 1;
  console.error("FAIL truncated evidence was accepted");
} else {
  console.log("PASS truncated evidence is rejected");
}
fs.rmSync(temp, { recursive: true, force: true });
if (failures) process.exit(1);
console.log("All 8 evidence tests passed");
