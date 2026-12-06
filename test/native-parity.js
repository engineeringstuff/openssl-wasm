#!/usr/bin/env node
"use strict";

const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const packageRoot = path.join(__dirname, "..");
const packageJson = require(path.join(packageRoot, "package.json"));
const moduleDir = path.join(packageRoot, path.dirname(packageJson.main));
const native = process.env.OPENSSL_BIN || "openssl";

const probe = spawnSync(native, ["version"], { encoding: "utf8" });
if (probe.error || probe.status !== 0) {
  if (process.env.REQUIRE_NATIVE_OPENSSL === "1") {
    console.error("FAIL native parity: native OpenSSL is required but unavailable");
    process.exit(1);
  }
  console.log("SKIP native parity: no native openssl found");
  process.exit(0);
}

let checks = 0;
let failures = 0;
let skipped = 0;

function pass(name, detail) {
  checks += 1;
  console.log(detail ? `PASS ${name}: ${detail}` : `PASS ${name}`);
}

function fail(name, detail) {
  checks += 1;
  failures += 1;
  console.error(`FAIL ${name}`);
  if (detail) console.error(detail);
}

function runNative(args, options = {}) {
  const result = spawnSync(native, args, { encoding: null, ...options });
  if (result.status !== 0) {
    throw new Error(`${native} ${args.join(" ")} failed: ${String(result.stderr || "")}`);
  }
  return result.stdout;
}

async function main() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "openssl-native-parity-"));
  const keyPath = path.join(temp, "key.pem");
  const certPath = path.join(temp, "cert.pem");
  const messagePath = path.join(temp, "message.txt");
  fs.writeFileSync(messagePath, "native parity message\n");
  runNative([
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-sha256",
    "-subj", "/CN=openssl-wasm native parity", "-days", "2",
    "-keyout", keyPath, "-out", certPath,
  ]);

  const key = fs.readFileSync(keyPath);
  const cert = fs.readFileSync(certPath);
  const message = fs.readFileSync(messagePath);

  const factory = require(path.join(moduleDir, "openssl.js"));
  const baseFiles = { "/key.pem": key, "/cert.pem": cert, "/message.txt": message };

  async function wasm(args, extraFiles = {}) {
    const stdout = [];
    const stderr = [];
    const module = await factory({ print: (text) => stdout.push(text), printErr: (text) => stderr.push(text) });
    for (const [name, data] of Object.entries({ ...baseFiles, ...extraFiles })) {
      module.FS.writeFile(name, data);
    }
    let code;
    try {
      code = module.callMain(args);
    } catch (error) {
      throw new Error(`wasm ${args.join(" ")} failed: ${stderr.join("\n") || error}`);
    }
    if (code !== 0) throw new Error(`wasm ${args.join(" ")} exited ${code}: ${stderr.join("\n")}`);
    return {
      stdout: Buffer.from(stdout.join("\n") + (stdout.length ? "\n" : "")),
      read: (name) => Buffer.from(module.FS.readFile(name)),
    };
  }

  const fields = ["-subject", "-issuer", "-serial", "-fingerprint", "-sha256", "-dates"];
  const nativeText = runNative(["x509", "-in", certPath, "-noout", ...fields]).toString().trim();
  const wasmText = (await wasm(["x509", "-in", "cert.pem", "-noout", ...fields])).stdout.toString().trim();
  if (nativeText === wasmText) pass("x509 field parity");
  else fail("x509 field parity", `native:\n${nativeText}\nwasm:\n${wasmText}`);

  const pubkeyPath = path.join(temp, "pubkey.pem");
  fs.writeFileSync(pubkeyPath, runNative(["x509", "-in", certPath, "-pubkey", "-noout"]));
  const pubkey = fs.readFileSync(pubkeyPath);

  const nativeSig = path.join(temp, "native.sig");
  runNative(["dgst", "-sha256", "-sign", keyPath, "-out", nativeSig, messagePath]);
  const wasmSign = await wasm(["dgst", "-sha256", "-sign", "key.pem", "-out", "wasm.sig", "message.txt"]);
  const wasmSig = wasmSign.read("/wasm.sig");
  const nativeSignature = fs.readFileSync(nativeSig);
  if (nativeSignature.equals(wasmSig)) pass("RSA/SHA-256 signature parity");
  else fail("RSA/SHA-256 signature parity", "native and wasm signatures differ");

  await wasm(["dgst", "-sha256", "-verify", "pubkey.pem", "-signature", "wasm.sig", "message.txt"], { "/pubkey.pem": pubkey, "/wasm.sig": wasmSig });
  pass("wasm signature verifies with native key material");

  await wasm(["dgst", "-sha256", "-verify", "pubkey.pem", "-signature", "native.sig", "message.txt"], { "/pubkey.pem": pubkey, "/native.sig": nativeSignature });
  pass("native signature verifies in wasm");

  async function checkPqc(label, algorithm, stem) {
    const keyPath = path.join(temp, `${stem}.pem`);
    const pubPath = path.join(temp, `${stem}-pub.pem`);
    const sigPath = path.join(temp, `${stem}.sig`);
    try {
      runNative(["genpkey", "-algorithm", algorithm, "-out", keyPath]);
    } catch (error) {
      skipped += 1;
      console.log(`SKIP ${label} parity: native OpenSSL lacks ${algorithm}`);
      return;
    }
    try {
      runNative(["pkey", "-in", keyPath, "-pubout", "-out", pubPath]);
      runNative(["pkeyutl", "-sign", "-rawin", "-inkey", keyPath, "-in", messagePath, "-out", sigPath]);
      await wasm(["pkeyutl", "-verify", "-rawin", "-pubin", "-inkey", `${stem}-pub.pem`, "-in", "message.txt", "-sigfile", `${stem}.sig`], { [`/${stem}-pub.pem`]: fs.readFileSync(pubPath), [`/${stem}.sig`]: fs.readFileSync(sigPath) });
      pass(`native ${label} signature verifies in wasm`);

      const wasmSign = await wasm(["pkeyutl", "-sign", "-rawin", "-inkey", `${stem}.pem`, "-in", "message.txt", "-out", `${stem}-wasm.sig`], { [`/${stem}.pem`]: fs.readFileSync(keyPath) });
      const wasmSigPath = path.join(temp, `${stem}-wasm.sig`);
      fs.writeFileSync(wasmSigPath, wasmSign.read(`/${stem}-wasm.sig`));
      runNative(["pkeyutl", "-verify", "-rawin", "-pubin", "-inkey", pubPath, "-in", messagePath, "-sigfile", wasmSigPath]);
      pass(`wasm ${label} signature verifies natively`);
    } catch (error) {
      fail(`${label} parity`, error instanceof Error ? error.stack || error.message : String(error));
    }
  }

  await checkPqc("ML-DSA-65", "ML-DSA-65", "ml-dsa");
  await checkPqc("SLH-DSA-SHA2-128s", "SLH-DSA-SHA2-128s", "slh-dsa");

  fs.rmSync(temp, { recursive: true, force: true });
  if (failures > 0) {
    console.error(`${failures} native parity check(s) failed`);
    process.exitCode = 1;
    return;
  }
  console.log(`All ${checks} native parity checks passed${skipped ? ` (${skipped} PQC checks skipped: native algorithm unavailable)` : ""}`);
}

main().catch((error) => {
  fail("native parity", error instanceof Error ? error.stack || error.message : String(error));
  console.log(`All ${checks} native parity checks attempted`);
  process.exitCode = 1;
});
