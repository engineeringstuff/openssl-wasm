#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
const packageJson = require(path.join(repoRoot, "package.json"));
const smoke = path.join(__dirname, "smoke.js");
const moduleDir = path.resolve(
  process.argv[2] || path.join(repoRoot, path.dirname(packageJson.main)),
);

function expectedVersionForRef(ref) {
  let match = ref.match(/^openssl-([0-9]+\.[0-9]+\.[0-9]+)$/);
  if (match) return match[1];
  match = ref.match(/^OpenSSL_([0-9]+)_([0-9]+)_([0-9]+)-stable$/);
  if (match) return `${match[1]}.${match[2]}.${match[3]}`;
  match = ref.match(/^OpenSSL_([0-9]+)_([0-9]+)_([0-9]+)([a-z]+)$/);
  if (match) return `${match[1]}.${match[2]}.${match[3]}${match[4]}`;
  return "";
}

const env = { ...process.env };
if (!env.OPENSSL_EXPECTED_VERSION) {
  const buildJson = path.join(moduleDir, "build.json");
  if (fs.existsSync(buildJson)) {
    try {
      env.OPENSSL_EXPECTED_VERSION = expectedVersionForRef(
        JSON.parse(fs.readFileSync(buildJson, "utf8")).ref || "",
      );
    } catch (error) {
      console.error(`invalid build metadata ${buildJson}: ${error.message}`);
      process.exit(1);
    }
  }
}

const configuredTimeout = Number(process.env.SMOKE_TIMEOUT_MS || 120000);
const timeout =
  Number.isFinite(configuredTimeout) && configuredTimeout > 0
    ? configuredTimeout
    : 120000;
const result = spawnSync(process.execPath, [smoke, moduleDir, ...process.argv.slice(3)], {
  stdio: "inherit",
  env,
  timeout,
});

if (result.error) {
  console.error(`smoke tests failed to run: ${result.error.message}`);
  process.exit(1);
}
if (result.signal) {
  console.error(`smoke tests terminated by ${result.signal}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
