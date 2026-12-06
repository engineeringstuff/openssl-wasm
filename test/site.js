#!/usr/bin/env node
"use strict";

const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

let playwright;
try {
  playwright = require("playwright");
} catch {
  console.error("Playwright is required for the site test.");
  process.exit(2);
}

const root = path.resolve(__dirname, "..");
const site = path.join(root, "site", "dist");
const approverFixture = fs.mkdtempSync(path.join(os.tmpdir(), "openssl-wasm-approver-"));
const approverKey = path.join(approverFixture, "approver2-key.pem");
const approverCert = path.join(approverFixture, "approver2.pem");
execFileSync(process.env.OPENSSL_BIN || "openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=SecondApprover", "-days", "1", "-keyout", approverKey, "-out", approverCert], { stdio: "ignore" });
const axePath = require.resolve("axe-core/axe.min.js");
const securityHeaders = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};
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
      response.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", ...securityHeaders });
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
    response.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream", ...securityHeaders });
    response.end(data);
  });
}

(async () => {
  if (!fs.existsSync(path.join(root, "site", "build.sh"))) {
    console.log("SKIP site test: site source is not present in this package");
    return;
  }
  execFileSync("bash", [path.join(root, "site", "build.sh")], { stdio: "inherit" });
  for (const [file, maxBytes] of [["app.js", 250 * 1024], ["bin/openssl-3.5.10/openssl.js", 200 * 1024], ["bin/openssl-4.1.1/openssl.js", 200 * 1024], ["bin/openssl-3.5.10/openssl.wasm", 5 * 1024 * 1024], ["bin/openssl-4.1.1/openssl.wasm", 5 * 1024 * 1024]]) {
    if (fs.statSync(path.join(site, file)).size > maxBytes) throw new Error(`bundle budget exceeded for ${file}`);
  }
  if (!fs.existsSync(path.join(site, "_headers"))) throw new Error("security headers file was not built");
  const headerText = fs.readFileSync(path.join(site, "_headers"), "utf8");
  for (const header of ["Content-Security-Policy:", "Strict-Transport-Security:", "X-Frame-Options:", "Cross-Origin-Opener-Policy:"]) {
    if (!headerText.includes(header)) throw new Error(`security header config is missing ${header}`);
  }
  const server = http.createServer(serve);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const browserName = process.env.PLAYWRIGHT_BROWSER || "chromium";
  const browserType = playwright[browserName];
  if (!browserType) throw new Error(`unsupported PLAYWRIGHT_BROWSER ${browserName}`);
  const browser = await browserType.launch({ headless: true });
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
      window.__AUTO_CONFIRM = true;
      const observer = new MutationObserver(() => {
        if (window.__AUTO_CONFIRM === false) return;
        const dialog = document.getElementById("app-dialog");
        if (dialog?.open) document.getElementById("app-dialog-confirm").click();
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    });
    await page.waitForFunction(() => document.querySelector("#artifact-status").textContent.includes("Hash-matched"), { timeout: 60000 });
    await page.evaluate(() => window.__CONSOLE_RUN__("version"));
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("OpenSSL 3.5.10"));
    await page.selectOption("#openssl-version", "./bin/openssl-4.1.1/");
    const switchVersion = await page.evaluate(() => window.__CONSOLE_RUN__("version"));
    if (!switchVersion || !switchVersion.stdout.includes("OpenSSL 4.1.1")) throw new Error("4.1.1 version switch failed");
    await page.waitForFunction(() => document.querySelector("#artifact-status").textContent.includes("Hash-matched · openssl-4.1.1"));
    await page.selectOption("#openssl-version", "./bin/openssl-3.5.10/");
    const switchBack = await page.evaluate(() => window.__CONSOLE_RUN__("version"));
    if (!switchBack || !switchBack.stdout.includes("OpenSSL 3.5.10")) throw new Error("3.5.10 version switch failed");

    await page.setInputFiles("#file-input", {
      name: "message.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hello from console"),
    });
    await page.evaluate(() => window.__CONSOLE_RUN__("dgst -sha256 message.txt"));
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("SHA2-256"));

    await page.evaluate(() => window.__CONSOLE_RUN__("genpkey -algorithm ML-KEM-768 -out mlkem.pem"));
    await page.waitForFunction(() => document.querySelector("#file-list").textContent.includes("mlkem.pem"));

    const workflowLabels = {
      pqc: "PQC keygen + signing",
      csr: "CSR + certificate",
      convert: "PEM / DER / PKCS#12",
      sign: "Digest + sign/verify",
      chain: "Self-signed verify demo",
      kem: "ML-KEM encap/decap",
      cms: "CMS sign + verify",
      ca: "Local CA + CRL (revokes leaf)",
      "csr-review": "CSR ceremony review",
      "enrollment-handoff": "Enrollment handoff",
      "csr-sign": "Sign uploaded CSR",
      inventory: "Certificate inventory",
      "pqc-migration": "PQC migration report",
      "cert-policy": "Certificate policy check",
      "p12-tools": "PKCS#12 split/merge",
      "slh-dsa": "SLH-DSA signing lab",
      "hybrid-encrypt": "ML-KEM + AES encryption",
      "pqc-interop": "PQC interoperability checks",
      "cms-encrypt": "CMS encrypt/decrypt",
      "trust-store": "Build trust store",
      "renewal-monitor": "Renewal monitor",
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
        throw new Error(`workflow ${workflow} contained a failed command: ${text.slice(-1200)}`);
      }
      await page.waitForFunction(() => !document.querySelector("#workflow-result").textContent.includes("Running"));
      const workflowStatus = await page.textContent("#workflow-result");
      if (workflowStatus.includes("failed") || /exit code: [1-9]\d*/.test(workflowStatus)) {
        throw new Error(`workflow ${workflow} failed: ${workflowStatus}`);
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
    await page.evaluate(() => { document.querySelector("#tls-host").value = "wrong.example"; });
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("tls"));
    await page.waitForFunction(() => document.querySelector("#workflow-result").textContent.includes("TLS readiness failed"));
    await page.evaluate(() => {
      const result = document.querySelector("#result-panel");
      if (result.open) document.getElementById("result-dismiss").click();
    });
    await page.evaluate(() => { document.querySelector("#tls-host").value = "service.example"; });
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("tls"));
    if (!(await page.textContent("#workflow-result")).includes("TLS readiness passed")) {
      throw new Error("TLS readiness did not pass with mapped CA chain");
    }
    if (!(await page.evaluate(() => document.querySelector("#result-panel").open))) throw new Error("structured result panel was not shown");
    await page.click("#result-sign-report");
    await page.waitForFunction(() => document.querySelector("#file-list").textContent.includes("evidence.sig"));
    await page.evaluate(() => window.__CONSOLE_RUN__("pkeyutl -verify -rawin -certin -in evidence.md -inkey cert.pem -sigfile evidence.sig"));
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("Signature Verified Successfully"));
    await page.evaluate(() => document.getElementById("result-verify-evidence").click());
    await page.waitForFunction(() => document.querySelector("#file-result").textContent.includes("Evidence signature verified."));
    await page.evaluate(() => window.__CONSOLE_RUN__("rm evidence.sig"));
    await page.evaluate(() => document.getElementById("result-verify-evidence").click());
    await page.waitForFunction(() => document.querySelector("#file-result").textContent.includes("Evidence signature verification failed"));
    if (await page.locator("#result-next button").count() === 0) throw new Error("guided next-step action was not shown");
    await page.evaluate(() => document.getElementById("result-dismiss").click());
    await page.waitForFunction(() => !document.querySelector("#result-panel").open);
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("chain-builder"));
    if (!(await page.textContent("#workflow-result")).includes("Chain builder finished")) {
      throw new Error("chain builder did not finish after mapping");
    }
    await page.evaluate(() => document.getElementById("result-dismiss").click());
    await page.waitForFunction(() => !document.querySelector("#result-panel").open);
    for (const [workflow, expected] of [
      ["cert-renew", "Certificate renewal finished."],
      ["ocsp-request", "Offline OCSP request finished."],
      ["key-match", "Key/cert match verified."],
      ["approval", "Approval record created and signed."],
      ["chain-doctor", "Certificate chain doctor passed."],
      ["revocation", "Revocation check finished:"],
    ]) {
      await page.evaluate((name) => window.__CONSOLE_WORKFLOW__(name), workflow);
      await page.waitForFunction((text) => document.querySelector("#workflow-result").textContent.includes(text), expected, { timeout: 60000 }).catch(async () => {
        throw new Error(`${workflow} did not finish: ${await page.textContent("#workflow-result")}`);
      });
      if ((await page.textContent("#workflow-result")).includes("failed")) throw new Error(`${workflow} failed after mapping`);
      await page.evaluate(() => {
        const result = document.querySelector("#result-panel");
        if (result.open) document.getElementById("result-dismiss").click();
      });
    }
    await page.setInputFiles("#file-input", [
      approverCert,
      approverKey,
    ]);
    await page.waitForFunction(() => document.querySelector("#file-list").textContent.includes("approver2.pem"));
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("approval"));
    await page.waitForFunction(() => document.querySelector("#workflow-result").textContent.includes("two signatures"));
    await page.evaluate(() => {
      const result = document.querySelector("#result-panel");
      if (result.open) document.getElementById("result-dismiss").click();
    });
    await page.click("#open-setup");
    await page.selectOption("#policy-preset", "dual");
    await page.click("#policy-preset-apply");
    await page.click("#setup-done");
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("csr-sign"));
    await page.waitForFunction(() => document.querySelector("#workflow-result").textContent.includes("signed.pem created and verified"));
    await page.evaluate(() => {
      const result = document.querySelector("#result-panel");
      if (result.open) document.getElementById("result-dismiss").click();
    });
    await page.click("#open-setup");
    await page.selectOption("#policy-preset", "strict");
    await page.click("#policy-preset-apply");
    await page.click("#setup-done");
    await page.waitForFunction(() => document.querySelector("#file-list").textContent.includes("policy.json"));
    await page.setInputFiles("#file-input", {
      name: "policy.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ name: "strict", rules: { minimumRsaBits: 3072, allowSha1Signatures: false, requireSan: false, requireServerAuthEku: false, maximumValidityDays: 1 } })),
    });
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("cert-policy"));
    await page.waitForFunction(() => document.querySelector("#workflow-result").textContent.includes("Certificate policy report created"));
    await page.evaluate(() => window.__CONSOLE_INSPECT__("cert-policy.md"));
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("policy.json"));
    if (!(await page.textContent("#terminal")).includes("review")) throw new Error("custom policy did not mark the certificate for review");
    await page.evaluate(() => document.getElementById("result-dismiss").click());
    await page.click("#tab-files");
    await page.click("#open-setup");
    const oldOptions = await page.locator("#map-old option").evaluateAll((nodes) => nodes.map((node) => node.value));
    const newOptions = await page.locator("#map-new option").evaluateAll((nodes) => nodes.map((node) => node.value));
    if (!oldOptions.includes("cert.pem") || !newOptions.includes("renewed.pem")) throw new Error(`mapping options missing: old=${oldOptions.join(",")} new=${newOptions.join(",")}`);
    await page.selectOption("#map-old", "cert.pem");
    await page.selectOption("#map-new", "renewed.pem");
    await page.click("#setup-done");
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("cert-diff"));
    await page.waitForFunction(() => document.querySelector("#workflow-result").textContent.includes("Certificate diff finished"));
    await page.evaluate(() => {
      const result = document.querySelector("#result-panel");
      if (result.open) document.getElementById("result-dismiss").click();
    });
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("ct-sct"));
    await page.waitForFunction(() => document.querySelector("#workflow-result").textContent.includes("contains no embedded SCTs"));
    await page.click("#tab-files");
    const filesText = await page.textContent("#file-list");
    for (const expected of ["inventory.csv", "chain-built.pem", "ca.crl", "message.p7m", "decrypted.txt", "csr-review.md", "pqc-migration.md", "cert-policy.md", "renewed.pem", "ocsp.req", "bundle-merged.p12", "trust-store.pem", "revocation.md", "cert-diff.md", "approval.json", "approval.sig", "enrollment-handoff.md", "renewal-monitor.md", "renewal-monitor.json"]) {
      if (!filesText.includes(expected)) throw new Error(`missing workflow output ${expected}`);
    }

    await page.evaluate(() => { document.querySelector("#terminal").textContent = ""; window.__CONSOLE_INSPECT__("request.csr"); });
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("Certificate Request"));
    await page.evaluate(() => { document.querySelector("#terminal").textContent = ""; window.__CONSOLE_INSPECT__("cert.pem"); });
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("Signature Algorithm: ecdsa-with-SHA256"));
    await page.evaluate(() => { document.querySelector("#terminal").textContent = ""; window.__CONSOLE_INSPECT__("bundle.p12"); });
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("PKCS7 Encrypted data"));
    await page.click("#tab-files");
    if (await page.isHidden("#key-warning")) throw new Error("private key warning did not appear");

    await page.click("#reset-button");
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("sign"));
    await page.waitForFunction(() => document.querySelector("#workflow-result").textContent.includes("finished"));
    if ((await page.textContent("#workflow-result")).includes("failed")) throw new Error("workflow failed after reset");
    await page.evaluate(() => {
      const result = document.querySelector("#result-panel");
      if (result.open) document.getElementById("result-dismiss").click();
    });
    await page.click("#tab-files");
    const [evidenceDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#download-history"),
    ]);
    const evidencePath = await evidenceDownload.path();
    const evidence = JSON.parse(fs.readFileSync(evidencePath, "utf8"));
    if (!evidence.results.length) throw new Error("evidence chain was empty");
    if (!/^[a-f0-9]{64}$/.test(evidence.results[0].hash || "")) throw new Error("evidence entry was not hashed");
    if (evidence.results[0].previousHash && evidence.results[0].previousHash !== evidence.results[1]?.hash) throw new Error("evidence chain link is invalid");
    for (const entry of evidence.results) {
      const { hash, ...payload } = entry;
      const expectedHash = crypto.createHash("sha256").update(`${entry.previousHash || ""}${JSON.stringify(payload)}`).digest("hex");
      if (hash !== expectedHash) throw new Error("evidence entry hash does not verify");
    }

    await page.evaluate(() => { document.querySelector("#password").value = "test"; });
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("convert"));
    await page.waitForFunction(() => document.querySelector("#workflow-result").textContent.includes("PEM / DER / PKCS#12 finished."), { timeout: 60000 }).catch(async () => {
      throw new Error(`convert did not finish: ${await page.textContent("#workflow-result")}`);
    });
    const [reportDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#result-report"),
    ]);
    const reportText = fs.readFileSync(await reportDownload.path(), "utf8");
    if (reportText.includes("pass:test")) throw new Error("evidence report leaked the workspace password");
    const [scriptDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#result-script"),
    ]);
    const scriptText = fs.readFileSync(await scriptDownload.path(), "utf8");
    if (!scriptText.includes("openssl pkcs12") || !scriptText.includes("OPENSSL_PASSWORD") || scriptText.includes("pass:test")) {
      throw new Error("exported workflow script is not runnable or leaks the password");
    }

    await page.evaluate(() => {
      const result = document.querySelector("#result-panel");
      if (result.open) document.getElementById("result-dismiss").click();
      window.__AUTO_CONFIRM = false;
    });
    await page.waitForFunction(() => !document.querySelector("#result-panel").open);
    await page.click("#tab-files");
    await page.locator('[data-file="mldsa.pem"] button', { hasText: "Delete" }).click();
    await page.waitForSelector("#app-dialog[open]");
    await page.click("#app-dialog-cancel");
    if (!(await page.textContent("#file-list")).includes("mldsa.pem")) throw new Error("cancel did not preserve the file");
    await page.evaluate(() => { window.__AUTO_CONFIRM = true; });
    await page.click("#open-setup");
    await page.selectOption("#map-key", "mldsa.pem");
    await page.click("#setup-done");
    await page.waitForFunction(() => document.querySelector("#file-list").textContent.includes("key.pem"));
    await page.click("#open-setup");
    await page.selectOption("#map-key", "");
    await page.click("#setup-done");
    await page.waitForFunction(() => !document.querySelector("#file-list").textContent.includes("key.pem"));

    await page.setInputFiles("#file-input", {
      name: "oversized.pem",
      mimeType: "application/x-pem-file",
      buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
    });
    await page.waitForFunction(() => document.querySelector("#terminal").textContent.includes("Skipped oversized.pem"));
    await page.setInputFiles("#file-input", {
      name: "../unsafe.pem",
      mimeType: "application/x-pem-file",
      buffer: Buffer.from("not a certificate"),
    });
    await page.waitForFunction(() => [...document.querySelectorAll("#file-list .file-name")].every((node) => !node.textContent.includes("unsafe.pem")));
    await page.setInputFiles("#workspace-input", {
      name: "bad-workspace.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"files": "not-an-array"}'),
    });
    await page.waitForFunction(() => document.querySelector("#file-result").textContent.includes("invalid"));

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
    if (!fileUi.dropzone || !fileUi.search || !fileUi.filter || !fileUi.sort || !fileUi.selectAll || fileUi.actions === 0) {
      throw new Error("file-manager controls are incomplete");
    }
    if (fileUi.label !== "Files") throw new Error("file list is not labelled");
    const responseOptions = await page.locator("#map-response option").count();
    if (responseOptions < 1) throw new Error("OCSP response mapping has no selectable source");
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
    if (!tabs.nav) throw new Error("navigation timing was unavailable");
    if (tabs.nav > 10000) throw new Error(`site load exceeded budget: ${Math.round(tabs.nav)}ms`);

    await page.focus("#tab-console");
    await page.keyboard.press("ArrowRight");
    if (await page.getAttribute("#tab-workflows", "aria-selected") !== "true") throw new Error("keyboard tab navigation failed");
    await page.setViewportSize({ width: 390, height: 844 });
    if (!(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth + 1))) throw new Error("mobile layout overflows horizontally");
    await page.setViewportSize({ width: 1280, height: 900 });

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
    const tamperContext = await browser.newContext({ serviceWorkers: "block" });
    const tamperPage = await tamperContext.newPage();
    const build = JSON.parse(fs.readFileSync(path.join(site, "bin/openssl-3.5.10/build.json"), "utf8"));
    await tamperPage.route("**/bin/openssl-3.5.10/build.json", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ...build, opensslJsSha256: "0".repeat(64) }),
    }));
    await tamperPage.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
    await tamperPage.waitForFunction(() => /(Hash mismatch|Hash check failed)/.test(document.querySelector("#artifact-status").textContent));
    await tamperContext.close();

    await page.context().setOffline(true);
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => window.__CONSOLE_READY__ === true, { timeout: 60000 });
    const offlineVersion = await page.evaluate(() => window.__CONSOLE_RUN__("version"));
    if (!offlineVersion || !offlineVersion.stdout.includes("OpenSSL")) throw new Error("offline command execution failed");
    await page.context().setOffline(false);
    await page.setInputFiles("#file-input", [
      path.join(root, "test", "fixtures", "ocsp", "ca.pem"),
      path.join(root, "test", "fixtures", "ocsp", "cert.pem"),
      path.join(root, "test", "fixtures", "ocsp", "ocsp.resp"),
    ]);
    await page.waitForFunction(() => ["ca.pem", "cert.pem", "ocsp.resp"].every((name) => document.querySelector("#file-list").textContent.includes(name)));
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("ocsp-verify"));
    await page.waitForFunction(() => document.querySelector("#workflow-result").textContent.includes("OCSP response verified."), { timeout: 60000 }).catch(async () => {
      throw new Error(`OCSP verify did not finish: ${await page.textContent("#workflow-result")}`);
    });
    await page.waitForFunction(() => document.querySelector("#file-list").textContent.includes("ocsp-verify.md"));
    await page.evaluate(() => {
      const result = document.querySelector("#result-panel");
      if (result.open) document.getElementById("result-dismiss").click();
    });
    await page.click("#tab-files");
    await page.setInputFiles("#file-input", {
      name: "inventory.json",
      mimeType: "application/json",
      buffer: fs.readFileSync(path.join(root, "test", "fixtures", "k8s-secret.json")),
    });
    await page.waitForFunction(() => document.querySelector("#file-list").textContent.includes("inventory.json"));
    await page.evaluate(() => window.__CONSOLE_WORKFLOW__("batch-import"));
    await page.waitForFunction(() => document.querySelector("#workflow-result").textContent.includes("Batch import finished"));
    if (!(await page.textContent("#file-list")).includes("k8s-tls.crt")) throw new Error("Kubernetes secret import did not create a certificate");
    await page.evaluate(() => {
      const result = document.querySelector("#result-panel");
      if (result.open) document.getElementById("result-dismiss").click();
    });
    await page.evaluate(() => { window.__AUTO_CONFIRM = false; });
    await page.click("#save-browser");
    await page.waitForSelector("#app-dialog[open]");
    await page.fill("#app-dialog-input", "browserpass");
    await page.click("#app-dialog-confirm");
    await page.waitForFunction(() => document.querySelector("#file-result").textContent.includes("Encrypted workspace saved"));
    const storedWorkspace = await page.evaluate(async () => new Promise((resolve, reject) => {
      const request = indexedDB.open("openssl-wasm", 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const all = db.transaction("workspace", "readonly").objectStore("workspace").getAll();
        all.onsuccess = () => resolve(JSON.stringify(all.result));
        all.onerror = () => reject(all.error);
      };
    }));
    if (!storedWorkspace.includes("encrypted")) throw new Error(`browser workspace was not stored: ${storedWorkspace}`);
    if (storedWorkspace.includes("browserpass") || storedWorkspace.includes("mldsa.pem")) throw new Error("saved workspace contains plaintext or password material");
    await page.click("#reset-button");
    await page.waitForSelector("#app-dialog[open]");
    await page.click("#app-dialog-confirm");
    await page.waitForFunction(() => document.querySelectorAll("#file-list .file-item").length === 0);
    await page.click("#restore-browser");
    await page.waitForSelector("#app-dialog[open]");
    await page.fill("#app-dialog-input", "wrong");
    await page.click("#app-dialog-confirm");
    await page.waitForFunction(() => document.querySelector("#file-result").textContent.includes("Incorrect password"));
    await page.click("#restore-browser");
    await page.waitForSelector("#app-dialog[open]");
    await page.fill("#app-dialog-input", "browserpass");
    await page.click("#app-dialog-confirm");
    await page.waitForFunction(() => document.querySelector("#file-list").textContent.includes("ocsp-verify.md"));
    await page.click("#forget-browser");
    await page.waitForSelector("#app-dialog[open]");
    await page.click("#app-dialog-confirm");
    await page.waitForFunction(async () => new Promise((resolve) => {
      const request = indexedDB.open("openssl-wasm", 1);
      request.onsuccess = () => {
        const all = request.result.transaction("workspace", "readonly").objectStore("workspace").getAll();
        all.onsuccess = () => resolve(all.result.length === 0);
        all.onerror = () => resolve(false);
      };
    }));
    console.log("Site console passed: version matrix, upload, PQC keygen, core workflows, file manager, setup dialog, tabs, load budget, local-only requests, service worker, offline reload");
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(approverFixture, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error("Site test failed:", error);
  process.exit(1);
});
