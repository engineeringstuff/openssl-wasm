#!/usr/bin/env node
"use strict";

const http = require("http");
const path = require("path");
const { serveFile } = require("./browser-run.js");
const packageJson = require("../package.json");
const artifactBase = `/${path.posix.dirname(packageJson.main)}/`;

const cases = [
  { path: "/test/browser/index.html", status: 200, name: "browser page" },
  { path: "/test/browser/glue/openssl.js", status: 200, name: "artifact glue" },
  { path: "/test/browser/", status: 200, name: "directory index" },
  { path: `${artifactBase}openssl.js`, status: 200, name: "artifact js" },
  { path: `${artifactBase}openssl.wasm`, status: 200, name: "artifact wasm", mime: "application/wasm" },
  { path: "/test/browser/../package.json", status: 403, name: "plain traversal" },
  { path: "/test/browser/%2e%2e/package.json", status: 403, name: "encoded traversal" },
  { path: "/test/browser/%2E%2E%2Fpackage.json", status: 403, name: "encoded slash traversal" },
  { path: "/test/browser/%252e%252e/package.json", status: 403, name: "double-encoded traversal" },
  { path: "/test/browser/%00/package.json", status: 403, name: "null-byte traversal" },
  { path: `${artifactBase}../package.json`, status: 403, name: "artifact traversal" },
  { path: "/%2e%2e/etc/passwd", status: 403, name: "root traversal" },
  { path: "/test/browser/missing.js", status: 404, name: "missing file" },
  { path: "/not-allowed/file.txt", status: 404, name: "outside root" },
];

function request(port, pathname) {
  return new Promise((resolve, reject) => {
    const request = http.get({ host: "127.0.0.1", port, path: pathname }, (response) => {
      response.resume();
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers }));
    });
    request.on("error", reject);
  });
}

(async () => {
  const server = http.createServer(serveFile);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  let failures = 0;
  try {
    for (const testCase of cases) {
      const result = await request(port, testCase.path);
      const mimeOk = !testCase.mime || result.headers["content-type"] === testCase.mime;
      if (result.status === testCase.status && mimeOk) {
        console.log(`PASS ${testCase.name}`);
      } else {
        failures += 1;
        console.error(`FAIL ${testCase.name}: expected ${testCase.status}${testCase.mime ? ` ${testCase.mime}` : ""}, got ${result.status} ${result.headers["content-type"] || ""}`);
      }
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  if (failures > 0) {
    console.error(`${failures} browser traversal test(s) failed`);
    process.exit(1);
  }
  console.log(`All ${cases.length} browser traversal tests passed`);
})();
