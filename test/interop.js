#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const matrix = JSON.parse(fs.readFileSync(path.join(root, "docs", "interop-matrix.json"), "utf8"));
const scripts = require(path.join(root, "package.json")).scripts;
let failures = 0;
if (matrix.kind !== "coverage-plan" || matrix.executed !== false) {
  failures += 1;
  console.error("FAIL interop matrix must be an explicit unexecuted coverage plan");
} else if (!Array.isArray(matrix.checks) || matrix.checks.length < 8) {
  failures += 1;
  console.error("FAIL interop coverage plan has too few checks");
} else {
  console.log("PASS interop coverage plan");
}
const markdown = fs.readFileSync(path.join(root, "docs", "interop-matrix.md"), "utf8");
if (markdown.startsWith("#!/") || markdown.includes("npm pack file list")) {
  failures += 1;
  console.error("FAIL interop matrix markdown is not a document");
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
if (!failures) console.log("Interop coverage plan validated");
process.exit(failures ? 1 : 0);
