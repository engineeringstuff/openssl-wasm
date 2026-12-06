#!/usr/bin/env node
"use strict";

const crypto = require("crypto");
const fs = require("fs");
const { execFileSync } = require("child_process");
const http = require("http");
const path = require("path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const site = path.join(root, "site", "dist");
const baselineFile = path.join(__dirname, "visual", "baseline.json");
const update = process.argv.includes("--update");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png" };

const server = http.createServer((request, response) => {
  const pathname = decodeURIComponent((request.url || "/").split("?")[0]);
  const file = path.resolve(site, pathname === "/" ? "index.html" : pathname.replace(/^\/+/, ""));
  if (file !== site && !file.startsWith(`${site}${path.sep}`)) { response.writeHead(403); response.end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    response.end(data);
  });
});

(async () => {
  if (!fs.existsSync(path.join(root, "site", "build.sh"))) {
    console.log("SKIP visual test: site source is not present in this package");
    return;
  }
  execFileSync("bash", [path.join(root, "site", "build.sh")], { stdio: "inherit" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" });
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.__CONSOLE_READY__ === true);
    await page.waitForFunction(() => !document.querySelector("#artifact-status").textContent.includes("Checking"));
    await page.emulateMedia({ reducedMotion: "reduce" });
    const image = await page.screenshot({ fullPage: true });
    const hash = crypto.createHash("sha256").update(image).digest("hex");
    if (update) {
      fs.mkdirSync(path.dirname(baselineFile), { recursive: true });
      fs.writeFileSync(baselineFile, `${JSON.stringify({ hash, width: 1280, height: 900, platform: process.platform }, null, 2)}\n`);
      console.log(`Updated visual baseline: ${hash}`);
      return;
    }
    const baseline = JSON.parse(fs.readFileSync(baselineFile, "utf8"));
    if (baseline.platform && baseline.platform !== process.platform) {
      console.log(`Visual baseline skipped: platform ${baseline.platform} != ${process.platform}`);
      return;
    }
    if (baseline.hash !== hash) throw new Error(`visual regression: expected ${baseline.hash}, got ${hash}`);
    console.log("Visual regression baseline matched");
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
