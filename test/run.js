#!/usr/bin/env node
"use strict";

const path = require("path");
const { spawnSync } = require("child_process");

const smoke = path.join(__dirname, "smoke.js");
const configuredTimeout = Number(process.env.SMOKE_TIMEOUT_MS || 120000);
const timeout =
  Number.isFinite(configuredTimeout) && configuredTimeout > 0
    ? configuredTimeout
    : 120000;
const result = spawnSync(process.execPath, [smoke, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: process.env,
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
