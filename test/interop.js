#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const matrix = JSON.parse(fs.readFileSync(path.join(root, "docs", "interop-matrix.json"), "utf8"));
const scripts = require(path.join(root, "package.json")).scripts;
let failures = 0;
if (!Array.isArray(matrix.checks) || matrix.checks.length < 8) {
  failures += 1;
  console.error("FAIL interop matrix has too few checks");
} else {
  console.log("PASS interop matrix coverage");
}
for (const check of matrix.checks) {
  const match = check.command.match(/^npm run ([a-z0-9:_-]+)/);
  if (!match || !scripts[match[1]]) {
    failures += 1;
    console.error(`FAIL interop command is not runnable: ${check.command}`);
  }
  if (check.command.includes("verify:evidence") && !check.command.includes("-- <file>")) {
    failures += 1;
    console.error(`FAIL evidence command is missing a file argument: ${check.command}`);
  }
}
if (!failures) console.log("All 8 interop matrix tests passed");
process.exit(failures ? 1 : 0);
