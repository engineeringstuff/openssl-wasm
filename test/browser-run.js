#!/usr/bin/env node
"use strict";

const fs = require("fs");
const http = require("http");
const path = require("path");

let playwright;
function loadPlaywright() {
  if (!playwright) {
    try {
      playwright = require("playwright");
    } catch {
      console.error(
        "Playwright is required for browser tests. Run `npm install` and `npx playwright install chromium`, or set the browser channel explicitly.",
      );
      process.exit(2);
    }
  }
  return playwright;
}

const root = path.resolve(__dirname, "..");
const packageJson = require("../package.json");
const artifactDir = process.env.ARTIFACT_DIR
  ? path.resolve(root, process.env.ARTIFACT_DIR)
  : path.join(root, path.dirname(packageJson.main));
const artifactBase = `/${path.relative(root, artifactDir).replace(/\\/g, "/")}/`;
let expectedVersion = packageJson.version;
try {
  const build = JSON.parse(fs.readFileSync(path.join(artifactDir, "build.json"), "utf8"));
  const ref = String(build.ref || "");
  let match = ref.match(/^openssl-(\d+\.\d+\.\d+)$/);
  if (!match) match = ref.match(/^OpenSSL_([0-9]+)_([0-9]+)_([0-9]+)([a-z]*)/);
  if (match) expectedVersion = match[4] !== undefined ? `${match[1]}.${match[2]}.${match[3]}${match[4]}` : match[1];
} catch {
  // Keep the package version when build metadata is unavailable.
}
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json; charset=utf-8",
};

function serveFile(request, response) {
  let pathname;
  try {
    pathname = (request.url || "/").split("?")[0];
    for (let i = 0; i < 2; i += 1) {
      const decoded = decodeURIComponent(pathname);
      if (decoded === pathname) break;
      pathname = decoded;
    }
  } catch {
    response.writeHead(400);
    response.end("bad request");
    return;
  }

  const segments = pathname.split("/");
  if (pathname.includes("\0") || segments.includes("..") || segments.includes(".")) {
    response.writeHead(403);
    response.end("forbidden");
    return;
  }

  let file;
  let allowedDir;
  if (pathname === "/test/browser/glue/openssl.js") {
    file = path.join(artifactDir, "openssl.js");
    allowedDir = artifactDir;
  } else if (pathname === "/test/browser/") {
    file = path.join(root, "test", "browser", "index.html");
    allowedDir = path.join(root, "test", "browser");
  } else if (pathname.startsWith("/test/browser/")) {
    file = path.resolve(root, pathname.replace(/^\/+/, ""));
    allowedDir = path.join(root, "test", "browser");
  } else if (pathname === "/examples/browser/") {
    file = path.join(root, "examples", "browser", "index.html");
    allowedDir = path.join(root, "examples", "browser");
  } else if (pathname.startsWith("/examples/browser/")) {
    file = path.resolve(root, pathname.replace(/^\/+/, ""));
    allowedDir = path.join(root, "examples", "browser");
  } else if (pathname.startsWith(artifactBase)) {
    file = path.resolve(root, pathname.replace(/^\/+/, ""));
    allowedDir = artifactDir;
  } else {
    response.writeHead(404);
    response.end("not found");
    return;
  }

  if (!file.startsWith(`${allowedDir}${path.sep}`) && file !== allowedDir) {
    response.writeHead(403);
    response.end("forbidden");
    return;
  }

  fs.readFile(file, (error, data) => {
    if (error) {
      response.writeHead(404);
      response.end("not found");
      return;
    }
    response.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
    response.end(data);
  });
}

async function launchBrowser() {
  const requested = process.env.BROWSER || "chromium";
  const { chromium, firefox, webkit } = loadPlaywright();
  const browsers = { chromium, firefox, webkit };
  const browserType = browsers[requested];

  if (!browserType) {
    throw new Error(`unsupported BROWSER '${requested}'; use chromium, firefox, or webkit`);
  }

  try {
    return await browserType.launch({ headless: true });
  } catch (defaultError) {
    if (requested !== "chromium") {
      throw defaultError;
    }
    try {
      return await chromium.launch({ headless: true, channel: "chrome" });
    } catch {
      throw defaultError;
    }
  }
}

async function main() {
  const server = http.createServer(serveFile);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  let browser;

  try {
    browser = await launchBrowser();
    const page = await browser.newPage();
    await page.addInitScript(({ base, wasm2js, version }) => {
      window.__OPENSSL_BASE__ = base;
      window.__OPENSSL_WASM2JS__ = wasm2js;
      window.__OPENSSL_VERSION__ = version;
    }, { base: artifactBase, wasm2js: Boolean(process.env.WASM2JS), version: expectedVersion });

    console.log(`BROWSER: ${process.env.BROWSER || "chromium"}`);
    console.log(`ARTIFACT: ${artifactBase}`);
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && !message.text().toLowerCase().includes("favicon")) {
        pageErrors.push(message.text());
      }
    });

    await page.goto(`http://127.0.0.1:${port}/test/browser/`, { waitUntil: "load" });
    await page.waitForFunction(() => Boolean(window.__TEST_RESULT__), null, { timeout: 120000 });
    const result = await page.evaluate(() => window.__TEST_RESULT__);

    for (const check of result.checks) {
      console.log(`${check.ok ? "PASS" : "FAIL"} ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
    }
    for (const error of pageErrors) {
      console.error(`PAGE ERROR: ${error}`);
    }

    const ok = result.ok && pageErrors.length === 0;
    console.log(ok ? "All browser tests passed" : "Browser tests failed");
    process.exitCode = ok ? 0 : 1;
  } catch (error) {
    console.error("Browser test run failed:", error);
    process.exitCode = 1;
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
}

module.exports = { serveFile };

if (require.main === module) {
  main();
}
