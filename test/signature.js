#!/usr/bin/env node
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const native = process.env.OPENSSL_BIN || "openssl";
if (spawnSync(native, ["version"], { stdio: "ignore" }).status !== 0) {
  if (process.env.REQUIRE_NATIVE_OPENSSL === "1") {
    console.error("FAIL signature test: native OpenSSL is required but unavailable");
    process.exit(1);
  }
  console.log("SKIP signature test: native openssl unavailable");
  process.exit(0);
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "openssl-wasm-signature-"));
const key = path.join(temp, "key.pem");
const pub = path.join(temp, "pub.pem");
const data = path.join(temp, "data.txt");
const sig = path.join(temp, "sig.bin");
fs.writeFileSync(data, "signature verification fixture\n");
const run = (args) => spawnSync(native, args, { stdio: "ignore" });
if (run(["genpkey", "-algorithm", "EC", "-pkeyopt", "ec_paramgen_curve:P-256", "-out", key]).status !== 0 ||
    run(["pkey", "-in", key, "-pubout", "-out", pub]).status !== 0 ||
    run(["dgst", "-sha256", "-sign", key, "-out", sig, data]).status !== 0) {
  console.error("FAIL signature fixture setup");
  process.exit(1);
}
let failures = 0;
if (run(["dgst", "-sha256", "-verify", pub, "-signature", sig, data]).status === 0) {
  console.log("PASS valid signature");
} else {
  failures += 1;
  console.error("FAIL valid signature");
}
const bytes = fs.readFileSync(sig);
bytes[Math.floor(bytes.length / 2)] ^= 0xff;
fs.writeFileSync(sig, bytes);
if (run(["dgst", "-sha256", "-verify", pub, "-signature", sig, data]).status !== 0) {
  console.log("PASS tampered signature is rejected");
} else {
  failures += 1;
  console.error("FAIL tampered signature was accepted");
}
fs.rmSync(temp, { recursive: true, force: true });
if (failures) process.exit(1);
console.log("All 2 signature tests passed");
