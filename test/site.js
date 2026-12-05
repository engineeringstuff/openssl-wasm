#!/usr/bin/env node
"use strict";

const fs = require("fs");
const http = require("http");
const path = require("path");
const { execFileSync } = require("child_process");

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is required for the site test.");
  process.exit(2);
}

const root = path.resolve(__dirname, "..");
const site = path.join(root, "site", "dist");
const axePath = require.resolve("axe-core/axe.min.js");
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
};

function serve(request, response) {
  const pathname = decodeURIComponent((request.url || "/").split("?")[0]);
  if (pathname === "/axe.min.js") {
    fs.readFile(axePath, (error, data) => {
      if (error) { response.writeHead(404); response.end("not found"); return; }
      response.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
      response.end(data);
    });
    return;
  }
  const file = path.resolve(site, pathname === "/" ? "index.html" : pathname.replace(/^\/+/, ""));
  if (!file.startsWith(`${site}${path.sep}`) && file !== site) {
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

(async () => {
  execFileSync("bash", [path.join(root, "site", "build.sh")], { stdio: "inherit" });
  const server = http.createServer(serve);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const pageErrors = [];
  const requestOrigins = new Set();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  page.on("request", (request) => requestOrigins.add(new URL(request.url()).origin));

  try {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__CONSOLE_READY__ === true);
    await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        const dialog = document.getElementById("app-dialog");
        if (dialog?.open) document.getElementById("app-dialog-confirm").click();
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    });
    await page.waitForFunction(() => document.querySelector("#artifact-status").textContent.includes("Verified"), { timeout: 60000 });
    await page.evaluate(() => window.__CONSOLE_RUN__("version"));
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("OpenSSL 3.5.10"));
    await page.selectOption("#openssl-version", "./bin/openssl-4.1.1/");
    await page.evaluate(() => window.__CONSOLE_RUN__("version"));
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("OpenSSL 4.1.1"));
    await page.selectOption("#openssl-version", "./bin/openssl-3.5.10/");
    await page.evaluate(() => window.__CONSOLE_RUN__("version"));

    await page.setInputFiles("#file-input", {
      name: "message.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hello from console"),
    });
    await page.evaluate(() => window.__CONSOLE_RUN__("dgst -sha256 message.txt"));
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("SHA2-256"));

    await page.evaluate(() => window.__CONSOLE_RUN__("genpkey -algorithm ML-KEM-768 -out mlkem.pem"));
    await page.evaluate(() => window.__CONSOLE_RUN__("ls"));
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("mlkem.pem"));

    const workflowLabels = {
      pqc: "PQC keygen + signing",
      csr: "CSR + certificate",
      convert: "PEM / DER / PKCS#12",
      sign: "Digest + sign/verify",
      chain: "Self-signed verify demo",
      kem: "ML-KEM encap/decap",
      cms: "CMS sign + verify",
      ca: "Local CA + CRL (revokes leaf)",
      "csr-sign": "Sign uploaded CSR",
      inventory: "Certificate inventory",
      "cms-encrypt": "CMS encrypt/decrypt",
    };
    await page.click("#tab-files");
    await page.click("#open-setup");
    await page.fill("#password", "test");
    await page.click("#setup-done");
    for (const [workflow, label] of Object.entries(workflowLabels)) {
      await page.evaluate((name) => window.__CONSOLE_WORKFLOW__(name), workflow);
      const text = await page.textContent("#terminal");
      if (!text.includes(`--- ${label} workflow ---`)) {
        throw new Error(`workflow ${workflow} did not start`);
      }
      if (text.includes("exit code: 1")) {
        throw new Error(`workflow ${workflow} contained a failed command`);
      }
    }

    const hashes = [...(await page.textContent("#terminal")).matchAll(/SHA2-256\((?:message|decrypted)\.txt\)= ([a-f0-9]+)/g)].map((match) => match[1]);
    if (hashes.length < 2 || hashes.at(-1) !== hashes.at(-2)) throw new Error("CMS encrypt/decrypt digests do not match");

    await page.evaluate(() => {
      if (document.querySelector("#result-panel").open) document.getElementById("result-dismiss").click();
    });
    await page.click("#open-setup");
    await page.selectOption("#map-cert", "signed.pem");
    await page.selectOption("#map-key", "mldsa.pem");
    await page.selectOption("#map-chain", "ca.pem");
    if (await page.inputValue("#map-cert") !== "cert.pem") throw new Error("certificate mapping was not applied");
    await page.click("#setup-done");
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("tls"));
    if (!(await page.textContent("#workflow-result")).includes("TLS readiness passed")) {
      throw new Error("TLS readiness did not pass with mapped CA chain");
    }
    if (!(await page.evaluate(() => document.querySelector("#result-panel").open))) throw new Error("structured result panel was not shown");
    await page.evaluate(() => document.getElementById("result-dismiss").click());
    await page.waitForFunction(() => !document.querySelector("#result-panel").open);
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("chain-builder"));
    if (!(await page.textContent("#workflow-result")).includes("Chain builder finished")) {
      throw new Error("chain builder did not finish after mapping");
    }
    await page.evaluate(() => document.getElementById("result-dismiss").click());
    await page.waitForFunction(() => !document.querySelector("#result-panel").open);
    await page.click("#tab-files");
    const filesText = await page.textContent("#file-list");
    for (const expected of ["inventory.csv", "chain-built.pem", "ca.crl", "message.p7m"]) {
      if (!filesText.includes(expected)) throw new Error(`missing workflow output ${expected}`);
    }

    await page.evaluate(() => window.__CONSOLE_INSPECT__("request.csr"));
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("Certificate Request"));
    await page.evaluate(() => window.__CONSOLE_INSPECT__("cert.pem"));
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("Signature Algorithm: ML-DSA-65"));
    await page.evaluate(() => window.__CONSOLE_INSPECT__("bundle.p12"));
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("PKCS7 Encrypted data"));
    await page.click("#tab-files");
    if (await page.isHidden("#key-warning")) throw new Error("private key warning did not appear");

    await page.click("#reset-button");
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("sign"));
    await page.waitForFunction(() => document.querySelector("#workflow-result").textContent.includes("finished"));
    if ((await page.textContent("#workflow-result")).includes("failed")) throw new Error("workflow failed after reset");

    await page.evaluate(() => window.__CONSOLE_RUN__("not-a-command"));
    await page.waitForFunction(() => document.querySelector(".terminal-entry.error"));
    if (!(await page.textContent("#offline-status")).includes("Offline-ready")) {
      throw new Error("offline status was not shown");
    }

    await page.evaluate(() => {
      const result = document.querySelector("#result-panel");
      if (result.open) document.getElementById("result-dismiss").click();
    });

    await page.click("#tab-files");
    const fileUi = await page.evaluate(() => ({
      dropzone: Boolean(document.querySelector("#dropzone")),
      search: Boolean(document.querySelector("#file-search")),
      filter: Boolean(document.querySelector("#file-filter")),
      sort: Boolean(document.querySelector("#file-sort")),
      selectAll: Boolean(document.querySelector("#select-all")),
      actions: document.querySelectorAll("#file-list .file-actions button").length,
      label: document.querySelector("#file-list").getAttribute("aria-label"),
    }));
    if (!fileUi.dropzone || !fileUi.search || !fileUi.filter || !fileUi.sort || fileUi.actions === 0) {
      throw new Error("file-manager controls are incomplete");
    }
    if (fileUi.label !== "Files") throw new Error("file list is not labelled");
    await page.click("#open-setup");
    if (!(await page.evaluate(() => document.querySelector("#setup-dialog").open))) {
      throw new Error("setup dialog did not open");
    }
    await page.click("#setup-done");

    const tabs = await page.evaluate(() => ({
      count: document.querySelectorAll('[role="tab"]').length,
      panels: document.querySelectorAll('[role="tabpanel"]').length,
      selected: document.querySelectorAll('[role="tab"][aria-selected="true"]').length,
      nav: performance.getEntriesByType("navigation")[0]?.domContentLoadedEventEnd || 0,
    }));
    if (tabs.count !== 3 || tabs.panels !== 3 || tabs.selected !== 1) throw new Error("tab semantics are incomplete");
    if (tabs.nav > 10000) throw new Error(`site load exceeded budget: ${Math.round(tabs.nav)}ms`);

    for (const tab of ["console", "workflows", "files"]) {
      await page.click(`#tab-${tab}`);
      await page.addScriptTag({ url: "/axe.min.js" });
      const axeResult = await page.evaluate(() => axe.run(document, { resultTypes: ["violations"] }));
      const serious = axeResult.violations.filter((violation) => ["serious", "critical"].includes(violation.impact));
      if (serious.length) {
        throw new Error(`accessibility violations in ${tab}: ${serious.map((violation) => violation.id).join(", ")}`);
      }
    }

    const serviceWorker = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return "unavailable";
      const registration = await navigator.serviceWorker.ready;
      return registration.active ? "active" : "inactive";
    });

    if (pageErrors.length) throw new Error(pageErrors.join("\n"));
    if (serviceWorker !== "active") throw new Error(`service worker ${serviceWorker}`);
    if ([...requestOrigins].some((origin) => origin !== `http://127.0.0.1:${port}`)) {
      throw new Error(`unexpected external request: ${[...requestOrigins].join(", ")}`);
    }

    await page.evaluate(() => { document.querySelector("#password").value = "test"; });
    for (const [version, label] of [["./bin/openssl-3.5.10/", "3.5.10"], ["./bin/openssl-4.1.1/", "4.1.1"]]) {
      await page.selectOption("#openssl-version", version);
      const versionResult = await page.evaluate(() => window.__CONSOLE_RUN__("version"));
      if (!versionResult || !versionResult.stdout.includes(label)) throw new Error(`version matrix failed for ${label}`);
      await page.evaluate(() => {
        const panel = document.querySelector("#result-panel");
        if (panel.open) document.getElementById("result-dismiss").click();
      });
      for (const workflow of ["pqc", "csr", "convert", "sign", "chain", "kem", "cms", "ca", "cms-encrypt"]) {
        await page.evaluate((name) => window.__CONSOLE_WORKFLOW__(name), workflow);
        const status = await page.textContent("#workflow-result");
        if (status.includes("failed")) throw new Error(`${workflow} failed on ${label}: ${status}`);
        await page.evaluate(() => document.getElementById("result-dismiss").click());
      }
    }
    console.log("Site console passed: version matrix, upload, PQC keygen, thirteen workflows, file manager, setup dialog, tabs, load budget, local-only requests, service worker");
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error("Site test failed:", error);
  process.exit(1);
});
