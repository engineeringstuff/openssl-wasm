#!/usr/bin/env node
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const native = process.env.OPENSSL_BIN || "openssl";
if (spawnSync(native, ["version"], { stdio: "ignore" }).status !== 0) {
  if (process.env.REQUIRE_NATIVE_OPENSSL === "1") {
    console.error("FAIL HSM helper: native OpenSSL is required but unavailable");
    process.exit(1);
  }
  console.log("SKIP HSM helper: native openssl not available");
  process.exit(0);
}
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "openssl-wasm-hsm-"));
const key = path.join(temp, "key.pem");
const csr = path.join(temp, "request.csr");
const out = path.join(temp, "out");
let failures = 0;
const gen = spawnSync(native, ["genpkey", "-algorithm", "EC", "-pkeyopt", "ec_paramgen_curve:P-256", "-out", key], { stdio: "ignore" });
const req = spawnSync(native, ["req", "-new", "-key", key, "-subj", "/CN=hsm.example", "-out", csr], { stdio: "ignore" });
if (gen.status !== 0 || req.status !== 0) {
  console.error("FAIL HSM fixture generation");
  process.exit(1);
}
const run = spawnSync(path.join(root, "src", "hsm-ceremony.sh"), [csr, out], { encoding: "utf8" });
if (run.status === 0 && fs.existsSync(path.join(out, "hsm-ceremony-review.md"))) {
  console.log("PASS HSM CSR review");
} else {
  failures += 1;
  console.error(`FAIL HSM CSR review: ${run.stderr}`);
}
const bad = path.join(temp, "bad.csr");
fs.writeFileSync(bad, "not a csr");
if (spawnSync(path.join(root, "src", "hsm-ceremony.sh"), [bad, out], { stdio: "ignore" }).status !== 0) {
  console.log("PASS invalid CSR is rejected");
} else {
  failures += 1;
  console.error("FAIL invalid CSR was accepted");
}
fs.rmSync(temp, { recursive: true, force: true });
if (failures) process.exit(1);
console.log("All 2 HSM tests passed");
