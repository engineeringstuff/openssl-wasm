#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const packageRoot = path.join(__dirname, "..");
const packageJson = require(path.join(packageRoot, "package.json"));
const moduleDir = path.join(packageRoot, path.dirname(packageJson.main));
const factory = require(path.join(moduleDir, "openssl.js"));

const vectors = JSON.parse(fs.readFileSync(path.join(__dirname, "vectors", "kat.json"), "utf8"));


let checks = 0;
let failures = 0;

function pass(name) {
  checks += 1;
  console.log(`PASS ${name}`);
}

function fail(name, detail) {
  checks += 1;
  failures += 1;
  console.error(`FAIL ${name}`);
  if (detail) console.error(detail);
}

async function run(vector) {
  const stdout = [];
  const stderr = [];
  const module = await factory({ print: (text) => stdout.push(text), printErr: (text) => stderr.push(text) });
  for (const [name, data] of Object.entries(vector.files)) module.FS.writeFile(name, Buffer.from(data));
  let code;
  try {
    code = module.callMain(vector.args);
  } catch (error) {
    fail(vector.name, `runtime error: ${error}`);
    return;
  }
  if (code !== 0) {
    fail(vector.name, `exit ${code}: ${stderr.join("\n")}`);
    return;
  }
  const match = stdout.join("\n").match(new RegExp(vector.match));
  if (!match) {
    fail(vector.name, `no digest in output: ${stdout.join("\n")}`);
    return;
  }
  if (match[1] !== vector.expected) {
    fail(vector.name, `expected ${vector.expected}, got ${match[1]}`);
    return;
  }
  pass(vector.name);
}

async function main() {
  if (vectors.length === 0) {
    console.error("KAT vector set is empty");
    process.exit(1);
  }
  for (const vector of vectors) await run(vector);
  if (checks !== vectors.length) {
    failures += 1;
    console.error(`expected ${vectors.length} KAT checks, ran ${checks}`);
  }
  if (failures > 0) {
    console.error(`${failures} KAT test(s) failed`);
    process.exitCode = 1;
    return;
  }
  console.log(`All ${checks} KAT checks passed`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
