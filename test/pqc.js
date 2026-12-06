#!/usr/bin/env node
"use strict";

const path = require("path");

const packageJson = require("../package.json");
const modulePath = path.join(__dirname, "..", packageJson.main);

async function loadModule() {
  const stdout = [];
  const stderr = [];
  const factory = require(modulePath);
  const module = await factory({
    print: (text) => stdout.push(text),
    printErr: (text) => stderr.push(text),
  });
  return { module, stdout, stderr };
}

async function run(args) {
  const instance = await loadModule();
  let code;
  let error;
  try {
    code = instance.module.callMain(args);
  } catch (caught) {
    error = caught instanceof Error ? caught.message : String(caught);
  }
  return {
    code,
    error,
    stdout: instance.stdout.join("\n"),
    stderr: instance.stderr.join("\n"),
    module: instance.module,
  };
}

let checks = 0;
let failures = 0;

function pass(name) {
  checks += 1;
  console.log(`PASS ${name}`);
}

function fail(name, detail) {
  checks += 1;
  failures += 1;
  console.error(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
}

async function checkAlgorithms(name, args, expected) {
  try {
    const result = await run(args);
    if (result.code !== 0) {
      fail(name, `exit ${result.code}: ${result.stderr || result.error || ""}`);
      return;
    }
    const missing = expected.filter((algorithm) => !result.stdout.includes(algorithm));
    if (missing.length > 0) {
      fail(name, `missing ${missing.join(", ")}`);
      return;
    }
    pass(name);
  } catch (error) {
    fail(name, error instanceof Error ? error.message : String(error));
  }
}

async function invokeWithFiles(args, inputs, outputs) {
  const instance = await loadModule();
  for (const [name, data] of Object.entries(inputs)) instance.module.FS.writeFile(name, data);
  const code = instance.module.callMain(args);
  if (code !== 0) throw new Error(`${args.join(" ")} exited ${code}: ${instance.stderr.join("\n")}`);
  return Object.fromEntries(outputs.map((name) => [name, Buffer.from(instance.module.FS.readFile(name))]));
}

async function checkKemRoundTrip() {
  const name = "ML-KEM-768 encap/decap round trip";
  try {
    const key = await invokeWithFiles(["genpkey", "-algorithm", "ML-KEM-768", "-out", "kem-key.pem"], {}, ["kem-key.pem"]);
    const pub = await invokeWithFiles(["pkey", "-in", "kem-key.pem", "-pubout", "-out", "kem-pub.pem"], { "/kem-key.pem": key["kem-key.pem"] }, ["kem-pub.pem"]);
    const encapsulated = await invokeWithFiles(
      ["pkeyutl", "-encap", "-inkey", "kem-pub.pem", "-out", "kem-ciphertext", "-secret", "kem-secret.enc"],
      { "/kem-pub.pem": pub["kem-pub.pem"] },
      ["kem-ciphertext", "kem-secret.enc"],
    );
    const recovered = await invokeWithFiles(
      ["pkeyutl", "-decap", "-inkey", "kem-key.pem", "-in", "kem-ciphertext", "-out", "kem-secret.dec"],
      { "/kem-key.pem": key["kem-key.pem"], "/kem-ciphertext": encapsulated["kem-ciphertext"] },
      ["kem-secret.dec"],
    );
    if (!encapsulated["kem-secret.enc"].length || !encapsulated["kem-secret.enc"].equals(recovered["kem-secret.dec"])) {
      fail(name, "encapsulated and recovered secrets differ");
      return;
    }
    pass(name);
  } catch (error) {
    fail(name, error instanceof Error ? error.message : String(error));
  }
}

async function checkKeyGeneration(name, algorithm) {
  const output = `/pqc-${algorithm.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pem`;
  try {
    const result = await run(["genpkey", "-algorithm", algorithm, "-out", output]);
    if (result.code !== 0) {
      fail(name, `exit ${result.code}: ${result.stderr || result.error || ""}`);
      return;
    }
    const pathInfo = result.module.FS.analyzePath(output);
    if (!pathInfo.exists || result.module.FS.stat(output).size <= 0) {
      fail(name, `missing or empty ${output}`);
      return;
    }
    pass(name);
  } catch (error) {
    fail(name, error instanceof Error ? error.message : String(error));
  }
}

(async () => {
  await checkAlgorithms(
    "ML-KEM algorithms",
    ["list", "-kem-algorithms"],
    ["ML-KEM-512", "ML-KEM-768", "ML-KEM-1024", "X25519MLKEM768"],
  );
  await checkAlgorithms(
    "ML-DSA and SLH-DSA algorithms",
    ["list", "-signature-algorithms"],
    ["ML-DSA-44", "ML-DSA-65", "ML-DSA-87", "SLH-DSA-SHA2-128s"],
  );
  await checkKeyGeneration("ML-KEM-768 key generation", "ML-KEM-768");
  await checkKeyGeneration("ML-DSA-65 key generation", "ML-DSA-65");
  await checkKeyGeneration("SLH-DSA-128s key generation", "SLH-DSA-SHA2-128s");
  await checkKemRoundTrip();

  if (checks !== 6) {
    fail("PQC test count", `expected 6 checks, ran ${checks}`);
  }
  if (failures > 0) {
    console.error(`${failures} PQC test(s) failed`);
    process.exit(1);
  }
  console.log(`All ${checks} PQC tests passed`);
})();
