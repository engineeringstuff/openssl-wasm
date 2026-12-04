#!/usr/bin/env node
"use strict";

const http = require("http");

let playwright;
try {
  playwright = require("playwright");
} catch {
  console.error("Playwright is required for browser example tests.");
  process.exit(2);
}

const { serveFile } = require("./browser-run.js");

async function main() {
  const requested = process.env.BROWSER || "chromium";
  const browserType = playwright[requested];
  if (!browserType) {
    throw new Error(`unsupported BROWSER '${requested}'`);
  }

  const server = http.createServer(serveFile);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  let browser;
  try {
    browser = await browserType.launch({ headless: true });
    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && !message.text().toLowerCase().includes("favicon")) {
        pageErrors.push(message.text());
      }
    });

    await page.goto(`http://127.0.0.1:${port}/examples/browser/`, { waitUntil: "load" });
    await page.waitForFunction(() => Boolean(window.__EXAMPLE_RESULT__), null, { timeout: 120000 });
    const result = await page.evaluate(() => window.__EXAMPLE_RESULT__);

    let failures = 0;
    for (const check of result.checks) {
      console.log(`${check.ok ? "PASS" : "FAIL"} example ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
      if (!check.ok) failures += 1;
    }
    for (const error of pageErrors) {
      console.error(`PAGE ERROR: ${error}`);
      failures += 1;
    }
    if (!result.ok || failures > 0) {
      console.error(`Browser example failed in ${requested}`);
      process.exitCode = 1;
    } else {
      console.log(`Browser example passed in ${requested}`);
    }
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error("Browser example run failed:", error);
  process.exit(1);
});
