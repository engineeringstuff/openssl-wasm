#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const moduleDir = path.dirname(path.join(root, packageJson.main));
const metadata = JSON.parse(fs.readFileSync(path.join(moduleDir, "build.json"), "utf8"));
const outDir = path.join(root, "docs", "sbom");
const outFile = path.join(outDir, `openssl-wasm-${packageJson.version}.cdx.json`);

fs.mkdirSync(outDir, { recursive: true });
for (const file of fs.readdirSync(outDir)) {
  if (file.startsWith("openssl-wasm-") && file.endsWith(".cdx.json") && file !== path.basename(outFile)) {
    fs.unlinkSync(path.join(outDir, file));
  }
}

const sbom = {
  bomFormat: "CycloneDX",
  specVersion: "1.5",
  version: 1,
  metadata: {
    component: {
      type: "application",
      name: packageJson.name,
      version: packageJson.version,
    },
  },
  components: [
    {
      type: "library",
      name: "openssl",
      version: metadata.ref,
      hashes: [
        { alg: "SHA-256", content: metadata.opensslJsSha256 },
        { alg: "SHA-256", content: metadata.opensslWasmSha256 },
      ],
      properties: [
        { name: "openssl:commit", value: metadata.commit },
        { name: "openssl:platform", value: metadata.platform },
        { name: "openssl:config", value: metadata.config },
      ],
    },
    {
      type: "application",
      name: "emsdk",
      version: metadata.emsdkVersion,
      properties: [
        { name: "emsdk:commit", value: metadata.emsdkCommit },
        { name: "ubuntu:snapshot", value: metadata.ubuntuSnapshot },
      ],
    },
  ],
};

fs.writeFileSync(outFile, `${JSON.stringify(sbom, null, 2)}\n`);
console.log(`Wrote ${path.relative(root, outFile)}`);
