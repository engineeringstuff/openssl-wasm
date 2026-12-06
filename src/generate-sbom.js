#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const moduleDir = path.dirname(path.join(root, packageJson.main));
const outDir = path.join(root, "docs", "sbom");
const outFile = path.join(outDir, `openssl-wasm-${packageJson.version}.cdx.json`);
const artifactSbom = path.join(moduleDir, "sbom.json");

if (!fs.existsSync(artifactSbom)) {
  console.error(`missing artifact SBOM: ${artifactSbom}`);
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });
const tempFile = `${outFile}.tmp`;
fs.copyFileSync(artifactSbom, tempFile);
fs.renameSync(tempFile, outFile);
for (const file of fs.readdirSync(outDir)) {
  if (file.startsWith("openssl-wasm-") && file.endsWith(".cdx.json") && file !== path.basename(outFile)) {
    fs.unlinkSync(path.join(outDir, file));
  }
}
console.log(`Wrote ${path.relative(root, outFile)}`);
