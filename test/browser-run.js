#!/usr/bin/env node
"use strict";

const fs = require("fs");
const http = require("http");
const path = require("path");

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error(
    "Playwright is required for browser tests. Run `npm install` and `npx playwright install chromium`, or set the browser channel explicitly.",
  );
  process.exit(2);
}

const root = path.resolve(__dirname, "..");
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json; charset=utf-8",
};

function serveFile(request, response) {
  const pathname = decodeURIComponent((request.url || "/").split("?")[0]);
  const relative = pathname === "/test/browser/" ? "test/browser/index.html" : pathname.replace(/^\/+/, "");
  const file = path.resolve(root, relative);

  if (!file.startsWith(`${root}${path.sep}`) && file !== root) {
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
  try {
    return await chromium.launch({ headless: true });
  } catch (defaultError) {
    try {
      return await chromium.launch({ headless: true, channel: "chrome" });
    } catch {
      throw defaultError;
    }
  }
}

(async () => {
  const server = http.createServer(serveFile);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  let browser;

  try {
    browser = await launchBrowser();
    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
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
})();
