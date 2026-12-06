"use strict";

(() => {
  const workflowDefs = window.WORKFLOW_MANIFEST || [];
  function renderWorkflowCards() {
    const grid = document.getElementById("workflow-grid");
    if (!grid) return;
    grid.textContent = "";
    const groups = [];
    for (const def of workflowDefs) {
      if (!groups.some((group) => group.id === def.group)) groups.push({ id: def.group, title: def.groupTitle });
    }
    for (const group of groups) {
      const section = document.createElement("details");
      section.className = "workflow-group";
      section.open = groups.findIndex((entry) => entry.id === group.id) === 0;
      section.setAttribute("aria-labelledby", `workflow-group-${group.id}`);
      const heading = document.createElement("summary");
      heading.className = "workflow-group-title";
      heading.id = `workflow-group-${group.id}`;
      heading.textContent = group.title;
      const content = document.createElement("div");
      content.className = "workflow-group-grid";
      section.append(heading, content);
      for (const def of workflowDefs.filter((entry) => entry.group === group.id)) {
        const card = document.createElement("article");
        card.className = `workflow-card${def.featured ? " featured" : ""}`;
        const title = document.createElement("h3");
        title.textContent = def.label;
        title.id = `workflow-title-${def.id}`;
        card.setAttribute("aria-labelledby", title.id);
        const details = document.createElement("details");
        details.className = "card-details";
        const summary = document.createElement("summary");
        summary.textContent = "Details";
        const description = document.createElement("p");
        description.textContent = def.description;
        const outputs = document.createElement("p");
        outputs.className = "outputs";
        outputs.textContent = `Needs: ${def.needs}${def.outputs.length ? ` · Creates: ${def.outputs.slice(0, 3).join(", ")}${def.outputs.length > 3 ? ", …" : ""}` : ""}.`;
        details.append(summary, description, outputs);
        const status = document.createElement("p");
        status.className = "card-status";
        status.dataset.cardStatus = def.id;
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.workflow = def.id;
        button.textContent = "Run workflow";
        button.setAttribute("aria-label", `Run ${def.label} workflow`);
        card.append(title, details, status, button);
        content.appendChild(card);
      }
      grid.appendChild(section);
    }
  }
  renderWorkflowCards();

  const terminal = document.getElementById("terminal");
  const form = document.getElementById("command-form");
  const input = document.getElementById("command");
  const status = document.getElementById("status");
  const fileList = document.getElementById("file-list");
  const fileSummary = document.getElementById("file-summary");
  const fileSearch = document.getElementById("file-search");
  const fileFilter = document.getElementById("file-filter");
  const fileSort = document.getElementById("file-sort");
  const selectAll = document.getElementById("select-all");
  const selectionBar = document.getElementById("selection-bar");
  const selectionCount = document.getElementById("selection-count");
  const bulkDownloadButton = document.getElementById("bulk-download");
  const bulkDeleteButton = document.getElementById("bulk-delete");
  const mappingSummary = document.getElementById("mapping-summary");
  const selectedFiles = new Set();
  const uploadButton = document.getElementById("upload-button");
  const resetButton = document.getElementById("reset-button");
  const fileInput = document.getElementById("file-input");
  const passwordInput = document.getElementById("password");
  const tlsHostInput = document.getElementById("tls-host");
  const csrSanInput = document.getElementById("csr-san");
  const keyWarning = document.getElementById("key-warning");
  const workflowButtons = [...document.querySelectorAll("[data-workflow]")];
  const readinessElements = new Map();
  for (const link of document.querySelectorAll(".workflow-jump a")) {
    link.addEventListener("click", (event) => {
      const target = document.querySelector(link.getAttribute("href"));
      if (!target) return;
      event.preventDefault();
      for (const item of document.querySelectorAll(".workflow-jump a")) item.removeAttribute("aria-current");
      link.setAttribute("aria-current", "true");
      target.scrollIntoView({ block: "start" });
      target.focus({ preventScroll: true });
    });
  }

  for (const button of workflowButtons) {
    const card = button.closest(".workflow-card");
    const heading = card?.querySelector("h3, h4");
    if (!heading) continue;
    const readiness = document.createElement("span");
    readiness.className = "readiness";
    readiness.dataset.readinessFor = button.dataset.workflow;
    readiness.id = `readiness-${button.dataset.workflow}`;
    button.setAttribute("aria-describedby", readiness.id);
    heading.after(readiness);
    readinessElements.set(button.dataset.workflow, readiness);
  }
  for (const card of document.querySelectorAll(".workflow-card")) {
    const heading = card.querySelector("h3");
    const button = card.querySelector("[data-workflow]");
    if (heading && button) {
      heading.id = `workflow-title-${button.dataset.workflow}`;
      card.setAttribute("aria-labelledby", heading.id);
    }
  }
  const workflowResult = document.getElementById("workflow-result");
  const copyLogButton = document.getElementById("copy-log");
  const downloadLogButton = document.getElementById("download-log");
  const installButton = document.getElementById("install-button");
  const reloadUpdateButton = document.getElementById("reload-update");
  const installHint = document.getElementById("install-hint");
  const announcer = document.getElementById("announcer");
  const toast = document.getElementById("toast");
  let toastTimer = 0;
  const offlineStatus = document.getElementById("offline-status");
  const artifactStatus = document.getElementById("artifact-status");
  const resultPanel = document.getElementById("result-panel");
  const resultTitle = document.getElementById("result-title");
  const resultBody = document.getElementById("result-body");
  const resultFiles = document.getElementById("result-files");
  const resultNext = document.getElementById("result-next");
  const resultBackButton = document.getElementById("result-back");
  const resultOpenFilesButton = document.getElementById("result-open-files");
  const resultScriptButton = document.getElementById("result-script");
  const resultReportButton = document.getElementById("result-report");
  const resultRedactedButton = document.getElementById("result-redacted");
  const resultSignReportButton = document.getElementById("result-sign-report");
  const resultVerifyEvidenceButton = document.getElementById("result-verify-evidence");
  const resultDismissButton = document.getElementById("result-dismiss");
  let lastWorkflowName = "";
  let lastWorkflowCommands = [];
  let lastWorkflowLabel = "";
  const downloadAllButton = document.getElementById("download-all");
  const exportWorkspaceButton = document.getElementById("export-workspace");
  const importWorkspaceButton = document.getElementById("import-workspace");
  const saveBrowserButton = document.getElementById("save-browser");
  const restoreBrowserButton = document.getElementById("restore-browser");
  const forgetBrowserButton = document.getElementById("forget-browser");
  const workspaceInput = document.getElementById("workspace-input");
  const fileResult = document.getElementById("file-result");
  const historyList = document.getElementById("history-list");
  const downloadHistoryButton = document.getElementById("download-history");
  const resultHistory = [];
  let evidenceQueue = Promise.resolve();
  const setupDialog = document.getElementById("setup-dialog");
  const setupDialogTitle = document.getElementById("setup-dialog-title");
  const setupDialogMessage = document.getElementById("setup-dialog-message");
  const openSetupButton = document.getElementById("open-setup");
  const setupDoneButton = document.getElementById("setup-done");
  const setupOpenFilesButton = document.getElementById("setup-open-files");
  const tabButtons = [...document.querySelectorAll(".workspace-tabs [role=tab]")];
  const tabPanels = [...document.querySelectorAll(".tab-panel")];
  const workflowCount = document.getElementById("workflow-count");
  const fileCount = document.getElementById("file-count");
  const appDialog = document.getElementById("app-dialog");
  const appDialogTitle = document.getElementById("app-dialog-title");
  const appDialogMessage = document.getElementById("app-dialog-message");
  const appDialogLabel = document.getElementById("app-dialog-label");
  const appDialogInput = document.getElementById("app-dialog-input");
  const appDialogConfirm = document.getElementById("app-dialog-confirm");
  const appDialogCancel = document.getElementById("app-dialog-cancel");
  const workspaceDialog = document.getElementById("workspace-dialog");
  const workspaceDialogTitle = document.getElementById("workspace-dialog-title");
  const workspacePassword = document.getElementById("workspace-password");
  const mapSelects = [...document.querySelectorAll("[data-map]")];
  const cardStatuses = new Map([...document.querySelectorAll("[data-card-status]")].map((element) => {
    element.removeAttribute("role");
    return [element.dataset.cardStatus, element];
  }));
  const internalFiles = new Set(["ca.cnf", "index.txt", "index.txt.attr", "serial", "crlnumber", "ca.srl", "leaf.ext"]);
  const mappedFrom = new Map();
  const mappingBackups = new Map();
  const keyWorkflows = new Set(["pqc", "csr", "convert", "sign", "kem", "cms", "ca", "csr-sign", "cms-encrypt"]);
  const workflowManifest = Object.fromEntries(workflowDefs.map((def) => [def.id, def]));
  const workflowOutputs = Object.fromEntries(workflowDefs.map((def) => [def.id, def.outputs]));
  const workflowNeeds = Object.fromEntries(workflowDefs.map((def) => [def.id, def.needs]));
  const workflowLabels = Object.fromEntries(workflowDefs.map((def) => [def.id, def.label]));
  const setupTargets = {
    tls: ["map-cert", "map-key", "map-root"],
    inventory: ["upload-button"],
    "chain-builder": ["map-cert", "map-root"],
    "csr-sign": ["map-csr", "map-root", "map-ca-key"],
    convert: ["password"],
  };
  const fileOrigins = new Map();
  const readinessErrors = new Map();
  let readinessTimer = 0;
  let readinessToken = 0;
  let sessionTouched = false;
  let updatePending = false;
  let lastReadinessSignature = "";
  const mapKinds = {
    cert: ["certificate", "der"],
    key: ["key"],
    "ca-key": ["key"],
    ca: ["certificate", "der"],
    intermediate: ["certificate", "der"],
    root: ["certificate", "der"],
    chain: ["certificate", "der"],
    csr: ["csr"],
    message: ["text", "file"],
    p12: ["pkcs12"],
    policy: ["text", "file"],
    response: ["der", "file", "signature"],
    old: ["certificate", "der"],
    new: ["certificate", "der"],
    crl: ["file", "text"],
    approver2: ["certificate", "der"],
    "approver2-key": ["key"],
  };
  const mapTargets = {
    cert: "cert.pem",
    key: "key.pem",
    "ca-key": "ca-key.pem",
    ca: "ca.pem",
    intermediate: "intermediate.pem",
    root: "root.pem",
    chain: "chain.pem",
    csr: "request.csr",
    message: "message.txt",
    p12: "bundle.p12",
    response: "ocsp.resp",
    old: "old.pem",
    new: "new.pem",
    crl: "ca.crl",
    approver2: "approver2.pem",
    "approver2-key": "approver2-key.pem",
    policy: "policy.json",
  };
  let base = window.OPENSSL_ARTIFACT_BASE || new URL("./bin/openssl-3.5.10/", window.location.href).href;
  const maxFileBytes = 10 * 1024 * 1024;
  const maxTotalBytes = 25 * 1024 * 1024;

  const files = new Map();
  const history = [];
  let historyIndex = 0;
  let sequence = 0;
  let running = false;
  const pending = new Map();
  let worker = new Worker("./worker.js");

  function append(text, kind = "output") {
    const value = kind === "command"
      ? `$ ${redactSecrets(text)}\n`
      : `${text}${text.endsWith("\n") ? "" : "\n"}`;
    const entry = document.createElement("span");
    entry.className = `terminal-entry ${kind}`;
    entry.textContent = value;
    terminal.appendChild(entry);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) terminal.scrollTop = terminal.scrollHeight;
    if (document.getElementById("panel-console")?.hidden) document.getElementById("console-indicator").hidden = false;
  }

  function redactSecrets(line) {
    return String(line).replace(/(-pass(?:in|out)?\s+)(?:'pass:[^']*'|"pass:[^"]*"|pass:\S+)/gi, "$1pass:******");
  }

  function exportCommand(line) {
    return String(line).replace(/(-pass(?:in|out)?\s+)(?:'pass:[^']*'|"pass:[^"]*"|pass:\S+)/gi, "$1pass:${OPENSSL_PASSWORD}");
  }

  function focusCommand() {
    if (window.matchMedia("(min-width: 801px)").matches) input.focus({ preventScroll: true });
  }

  function renderHistory() {
    historyList.textContent = "";
    for (const entry of resultHistory) {
      const item = document.createElement("li");
      item.textContent = `${new Date(entry.at).toLocaleString()} · ${entry.title} · ${entry.version}${entry.hash ? ` · ${entry.hash.slice(0, 12)}…` : ""}`;
      historyList.appendChild(item);
    }
  }

  function setCardStatus(name, state, text) {
    const element = cardStatuses.get(name);
    if (!element) return;
    element.className = `card-status ${state}`;
    element.textContent = text;
  }

  function readinessFor(name) {
    const hasCertificate = [...files.entries()].some(([file, bytes]) => ["certificate", "der"].includes(fileKind(file, bytes)));
    if (name === "tls") {
      const missing = [];
      if (!files.has("cert.pem")) missing.push("cert.pem");
      if (!files.has("key.pem")) missing.push("key.pem");
      if (!files.has("root.pem") && !files.has("chain.pem")) missing.push("root/chain");
      return missing.length ? `Needs ${missing.join(", ")}` : null;
    }
    if (name === "convert") return passwordInput.value.trim() ? null : "Needs bundle password";
    if (name === "csr-review") return files.has("request.csr") ? null : "Needs request.csr";
    if (name === "inventory" || name === "pqc-migration" || name === "cert-policy") return hasCertificate ? null : "Needs a certificate";
    if (name === "key-match") return files.has("cert.pem") && files.has("key.pem") ? null : "Needs cert.pem + key.pem";
    if (name === "p12-tools") return files.has("bundle.p12") && passwordInput.value.trim() ? null : "Needs bundle.p12 + password";
    if (name === "chain-doctor") return files.has("cert.pem") && (files.has("root.pem") || files.has("chain.pem")) ? null : "Needs leaf + root/chain";
    if (name === "ocsp-request") return files.has("cert.pem") && files.has("ca.pem") ? null : "Needs cert.pem + ca.pem";
    if (name === "ocsp-verify") return files.has("ocsp.resp") && files.has("cert.pem") && files.has("ca.pem") ? null : "Needs ocsp.resp + cert.pem + ca.pem";
    if (name === "cert-diff") return files.has("old.pem") && files.has("new.pem") ? null : "Needs old.pem + new.pem";
    if (name === "revocation") return files.has("cert.pem") && files.has("ca.pem") && (files.has("ca.crl") || files.has("ocsp.resp")) ? null : "Needs cert.pem + ca.pem + CRL/response";
    if (name === "trust-store" || name === "renewal-monitor") return hasCertificate ? null : "Needs a certificate";
    if (name === "batch-import") {
      if (files.has("inventory.json")) return null;
      if (files.has("inventory.csv")) {
        const text = new TextDecoder().decode(files.get("inventory.csv")).trimStart();
        return text.startsWith("name,") ? null : "CSV must use name,base64 format";
      }
      return "Needs inventory.json/csv";
    }
    if (name === "approval") return files.has("request.csr") && files.has("cert.pem") && files.has("key.pem") ? null : "Needs request.csr + cert.pem + key.pem";
    if (name === "enrollment-handoff") return files.has("request.csr") ? null : "Needs request.csr";
    if (name === "ct-sct") return files.has("cert.pem") ? null : "Needs cert.pem";
    if (name === "cert-renew") return files.has("cert.pem") && files.has("key.pem") && files.has("ca.pem") && files.has("ca-key.pem") ? null : "Needs cert.pem + key.pem + CA";
    if (name === "chain-builder") {
      const missing = [];
      if (!files.has("cert.pem")) missing.push("leaf cert");
      if (!files.has("root.pem") && !files.has("chain.pem")) missing.push("chain/root");
      return missing.length ? `Needs ${missing.join(", ")}` : null;
    }
    if (name === "csr-sign") {
      const missing = [];
      if (!files.has("request.csr")) missing.push("CSR");
      if (!files.has("ca.pem") && !files.has("root.pem") && !files.has("chain.pem")) missing.push("CA cert");
      if (!files.has("ca-key.pem") && !files.has("key.pem")) missing.push("CA key");
      return missing.length ? `Needs ${missing.join(", ")}` : null;
    }
    return null;
  }

  function updateInputsSummary() {
    if (!openSetupButton) return;
    const ready = workflowButtons.filter((button) => !button.dataset.blocked).length;
    const missing = workflowButtons.length - ready;
    openSetupButton.textContent = `Set up workflow inputs · ${ready} ready${missing ? ` · ${missing} need setup` : ""}`;
  }

  function updateGroupCounts() {
    for (const section of document.querySelectorAll(".workflow-group")) {
      const cards = [...section.querySelectorAll(".workflow-card")];
      const ready = cards.filter((card) => card.dataset.blocked !== "1").length;
      const heading = section.querySelector(".workflow-group-title");
      if (!heading) continue;
      if (!heading.dataset.label) heading.dataset.label = heading.textContent;
      heading.textContent = `${heading.dataset.label} · ${ready}/${cards.length} ready`;
    }
  }

  function updateReadiness() {
    for (const button of workflowButtons) {
      const name = button.dataset.workflow;
      const missing = readinessErrors.get(name) || readinessFor(name);
      const readiness = readinessElements.get(name);
      if (readiness) {
        readiness.textContent = missing || "Ready";
        readiness.className = `readiness ${missing ? "needs" : "ready"}`;
      }
      button.dataset.blocked = missing ? "1" : "";
      button.closest(".workflow-card")?.setAttribute("data-blocked", missing ? "1" : "0");
      button.title = missing || "";
      button.setAttribute("aria-disabled", running ? "true" : "false");
      button.disabled = running;
      button.textContent = missing ? "Set up inputs" : "Run workflow";
      const label = workflowLabels[name] || name;
      button.setAttribute("aria-label", missing ? `Set up inputs for ${label}` : `Run ${label} workflow`);
    }
    updateInputsSummary();
    updateTabCounts();
    updateGroupCounts();
    const signature = workflowButtons.map((button) => `${button.dataset.workflow}:${button.dataset.blocked}`).join("|");
    if (signature !== lastReadinessSignature) {
      lastReadinessSignature = signature;
      if (!running) {
        const ready = workflowButtons.filter((button) => !button.dataset.blocked).length;
        announce(`Workflows ready: ${ready} of ${workflowButtons.length}.`);
      }
    }
  }

  function announce(text) {
    if (announcer) announcer.textContent = text;
  }

  function showToast(message, isError = false) {
    toast.textContent = message;
    toast.className = `toast${isError ? " error" : ""}`;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
  }

  function isMappedSource(name) {
    return [...mappedFrom.values()].includes(name) && !mappedFrom.has(name);
  }

  function isInternal(name) {
    return internalFiles.has(name) || name.startsWith("__") || name.endsWith(".old") || /^\d+\.pem$/.test(name) || /^(serial|crlnumber|index\.txt)/.test(name);
  }

  function invalidateResults(reason) {
    if (resultPanel.open) resultPanel.close();
    resultBody.textContent = "";
    resultFiles.textContent = "";
    fileResult.hidden = true;
    lastWorkflowName = "";
    lastWorkflowCommands = [];
    lastWorkflowLabel = "";
    for (const [name] of cardStatuses) setCardStatus(name, "", "");
    workflowResult.textContent = "";
    workflowResult.className = "workflow-result";
    fileResult.hidden = true;
    if (reason) announce(reason);
  }

  function scheduleReadiness() {
    clearTimeout(readinessTimer);
    readinessTimer = window.setTimeout(() => { void validateReadiness(); }, 100);
  }

  async function validateReadiness() {
    if (running) return;
    const token = ++readinessToken;
    const nextErrors = new Map();
    const publicKey = async (certName, keyName) => {
      const cert = await runOpenSSL(["x509", "-in", certName, "-pubkey", "-noout"]);
      const key = await runOpenSSL(["pkey", "-in", keyName, "-pubout"]);
      if (!cert || !key || cert.code !== 0 || key.code !== 0) return "Certificate or key cannot be read";
      const normalize = (value) => value.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "").replace(/\s+/g, "");
      return normalize(cert.stdout) === normalize(key.stdout) ? null : "Key does not match certificate";
    };
    try {
      if (!readinessFor("tls") && files.has("cert.pem") && files.has("key.pem")) {
        const error = await publicKey("cert.pem", "key.pem");
        if (error) nextErrors.set("tls", error);
      }
      if (!readinessFor("csr-sign") && files.has("request.csr")) {
        const caCert = files.has("ca.pem") ? "ca.pem" : (files.has("root.pem") ? "root.pem" : "chain.pem");
        const caKey = files.has("ca-key.pem") ? "ca-key.pem" : "key.pem";
        if (files.has(caCert) && files.has(caKey)) {
          const error = await publicKey(caCert, caKey);
          if (error) nextErrors.set("csr-sign", `CA ${error.toLowerCase()}`);
        }
      }
    } finally {
      if (token === readinessToken) {
        readinessErrors.clear();
        for (const [name, error] of nextErrors) readinessErrors.set(name, error);
        updateReadiness();
      }
    }
  }

  const workflowNextSteps = {
    csr: ["csr-review", "tls", "inventory"],
    "csr-review": ["csr-sign", "chain-doctor"],
    "csr-sign": ["chain-doctor", "tls"],
    ca: ["csr-sign", "ocsp-request", "cert-renew"],
    sign: ["cms", "inventory"],
    cms: ["inventory"],
    pqc: ["pqc-interop", "pqc-migration"],
    "pqc-interop": ["pqc-migration"],
    inventory: ["pqc-migration", "cert-policy"],
    "chain-doctor": ["tls", "ocsp-request"],
    tls: ["cert-policy", "inventory"],
    "cert-renew": ["chain-doctor", "tls"],
    "ocsp-request": ["chain-doctor"],
    "ocsp-verify": ["chain-doctor"],
    "cert-diff": ["tls", "cert-policy"],
    revocation: ["chain-doctor", "cert-renew"],
    "trust-store": ["chain-builder"],
    "renewal-monitor": ["cert-renew", "cert-policy"],
    "batch-import": ["inventory"],
    approval: ["csr-sign", "inventory"],
    "enrollment-handoff": ["approval", "inventory"],
    "ct-sct": ["tls", "inventory"],
  };

  function beginWorkflow(name, label) {
    if (resultPanel.open) resultPanel.close();
    resultBody.textContent = "";
    resultFiles.textContent = "";
    fileResult.hidden = true;
    for (const [name] of cardStatuses) setCardStatus(name, "", "");
    setCardStatus(name, "running", `Running ${label}…`);
  }

  function finishWorkflow(name, ok, text) {
    const hasPrivateKey = keyWorkflows.has(name) && [...files.entries()].some(([file, bytes]) => fileKind(file, bytes) === "key");
    const message = hasPrivateKey ? `${text} Private key generated; use test keys.` : text;
    setCardStatus(name, ok ? "success" : "error", message);
    announce(message);
    if (!ok) {
      const evidence = { workflow: name, title: `${workflowLabels[name] || name} failed`, at: new Date().toISOString(), status: "failed", error: text, outputs: [], commands: lastWorkflowCommands.map((command) => redactSecrets(command)) };
      evidenceQueue = evidenceQueue.then(async () => {
        evidence.previousHash = resultHistory[0]?.hash || "";
        evidence.hash = await sha256Hex(new TextEncoder().encode(`${evidence.previousHash}${JSON.stringify(evidence)}`));
        resultHistory.unshift(evidence);
        renderHistory();
      });
    }
  }

  function showResult(title, content, workflowName) {
    if (resultPanel.open) resultPanel.close();
    lastWorkflowName = workflowName || "";
    resultTitle.textContent = title;
    resultBody.textContent = "";
    if (content) resultBody.appendChild(content);
    resultFiles.textContent = "";
    resultNext.replaceChildren();
    const nextSteps = workflowNextSteps[workflowName] || [];
    for (const next of nextSteps) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `Next: ${workflowLabels[next] || next}`;
      button.addEventListener("click", () => {
        resultPanel.close();
        openSetup(next, `Next step: ${workflowLabels[next] || next}. Map the required inputs.`);
      });
      resultNext.append(button);
    }
    resultNext.hidden = nextSteps.length === 0;
    resultScriptButton.hidden = lastWorkflowCommands.length === 0;
    resultReportButton.hidden = false;
    resultRedactedButton.hidden = false;
    resultSignReportButton.hidden = false;
    resultVerifyEvidenceButton.hidden = false;
    const outputs = (workflowOutputs[workflowName] || []).filter((name) => files.has(name));
    if (outputs.length) {
      for (const name of outputs) {
        fileOrigins.set(name, `generated by ${title}`);
        const row = document.createElement("div");
        row.className = "result-file";
        const label = document.createElement("span");
        const origin = fileOrigins.get(name);
        label.textContent = origin ? `${name} · ${origin}` : name;
        const actions = document.createElement("div");
        const openFile = document.createElement("button");
        openFile.type = "button";
        openFile.textContent = "Open";
        openFile.setAttribute("aria-label", `Open ${name} in Files`);
        openFile.addEventListener("click", () => openFileInFiles(name));
        const view = document.createElement("button");
        view.type = "button";
        view.textContent = "View";
        view.setAttribute("aria-label", `View ${name}`);
        view.addEventListener("click", () => void inspectFile(name));
        const download = document.createElement("button");
        download.type = "button";
        download.textContent = "Download";
        download.setAttribute("aria-label", `Download ${name}`);
        download.addEventListener("click", () => downloadFile(name));
        actions.append(openFile, view, download);
        row.append(label, actions);
        resultFiles.appendChild(row);
      }
      renderFiles();
    }
    if (workflowName) {
      const evidence = {
        workflow: workflowName,
        title: lastWorkflowLabel || title,
        status: "success",
        at: new Date().toISOString(),
        version: versionSelect.options[versionSelect.selectedIndex].textContent,
        outputs: (workflowOutputs[workflowName] || []).filter((name) => files.has(name)),
        commands: lastWorkflowCommands.map((command) => redactSecrets(command)),
      };
      evidenceQueue = evidenceQueue.then(async () => {
        evidence.previousHash = resultHistory[0]?.hash || "";
        evidence.hash = await sha256Hex(new TextEncoder().encode(`${evidence.previousHash}${JSON.stringify(evidence)}`));
        resultHistory.unshift(evidence);
        renderHistory();
      });
      const card = document.querySelector(`[data-workflow="${workflowName}"]`)?.closest(".workflow-card");
      if (card) {
        document.querySelectorAll(".workflow-card.selected").forEach((entry) => entry.classList.remove("selected"));
        card.classList.add("selected");
      }
    }
    resultPanel.showModal();
    resultPanel.focus({ preventScroll: true });
  }

  function showFileResult(message, isError = false) {
    fileResult.textContent = message;
    fileResult.className = `file-result${isError ? " error" : ""}`;
    fileResult.hidden = false;
  }

  function checksContent(checks) {
    const list = document.createElement("ul");
    list.className = "result-checks";
    for (const check of checks) {
      const item = document.createElement("li");
      item.className = "result-check";
      const status = document.createElement("span");
      status.className = `status ${check.ok ? "ok" : "fail"}`;
      status.textContent = check.ok ? "PASS " : "FAIL ";
      const text = document.createElement("span");
      text.textContent = `${check.name}${check.detail ? ` — ${check.detail}` : ""}`;
      item.append(status, text);
      list.appendChild(item);
    }
    return list;
  }

  function tableContent(headers, rows, caption, sortIndex = -1) {
    const table = document.createElement("table");
    table.className = "result-table";
    if (caption) {
      const captionElement = document.createElement("caption");
      captionElement.textContent = caption;
      table.appendChild(captionElement);
    }
    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    headers.forEach((header, index) => {
      const cell = document.createElement("th");
      cell.scope = "col";
      if (index === sortIndex) cell.setAttribute("aria-sort", "ascending");
      cell.textContent = header;
      headRow.appendChild(cell);
    });
    head.appendChild(headRow);
    const body = document.createElement("tbody");
    for (const row of rows) {
      const tr = document.createElement("tr");
      row.forEach((value, index) => {
        const cell = document.createElement(index === 0 ? "th" : "td");
        if (index === 0) cell.scope = "row";
        cell.dataset.label = headers[index] || "";
        cell.textContent = value;
        tr.appendChild(cell);
      });
      body.appendChild(tr);
    }
    table.append(head, body);
    const wrapper = document.createElement("div");
    wrapper.className = "table-scroll";
    wrapper.appendChild(table);
    return wrapper;
  }

  function setRunning(value) {
    running = value;
    input.disabled = value;
    form.querySelector("button").disabled = value;
    uploadButton.disabled = value;
    for (const button of document.querySelectorAll("#file-list button")) button.disabled = value;
    resetButton.disabled = value;
    for (const button of workflowButtons) button.disabled = value;
    for (const button of [downloadAllButton, exportWorkspaceButton, importWorkspaceButton, saveBrowserButton, restoreBrowserButton, forgetBrowserButton, bulkDownloadButton, bulkDeleteButton, selectAll]) button.disabled = value;
    for (const select of mapSelects) select.disabled = value;
    passwordInput.disabled = value;
    for (const button of document.querySelectorAll("[data-command]")) button.disabled = value;
    for (const id of ["setup-save-preset", "setup-load-preset", "setup-open-files", "setup-done", "onboarding-open-files", "onboarding-sample"]) {
      const button = document.getElementById(id);
      if (button) button.disabled = value;
    }
    const versionControl = document.getElementById("openssl-version");
    if (versionControl) versionControl.disabled = value;
    for (const id of ["result-back", "result-open-files", "result-script", "result-report", "result-sign-report"]) {
      const button = document.getElementById(id);
      if (button) button.disabled = value;
    }
    openSetupButton.disabled = value;
    workspaceInput.disabled = value;
    fileInput.disabled = value;
    tlsHostInput.disabled = value;
    csrSanInput.disabled = value;
    status.textContent = value ? "running locally…" : "local only · no uploads";
    if (!value) updateReadiness();
  }

  function fileKind(name, bytes) {
    const lower = name.toLowerCase();
    const head = new TextDecoder().decode(bytes.slice(0, 4096));
    if (head.includes("CERTIFICATE REQUEST")) return "csr";
    if (head.includes("PRIVATE KEY")) return "key";
    if (head.includes("PUBLIC KEY")) return "public";
    if (/BEGIN (NEW )?CERTIFICATE/.test(head)) return "certificate";
    if (/\.(p12|pfx)$/.test(lower)) return "pkcs12";
    if (/\.(sig|p7s|p7m|p7b)$/.test(lower)) return "signature";
    if (bytes.length > 0 && bytes[0] === 0x30) return "der";
    if (/\.(pem|crt|cer|csr|key)$/.test(lower)) return "pem";
    if (/^[\x09\x0a\x0d\x20-\x7e]*$/.test(head) && bytes.length < 1024 * 1024) return "text";
    return "file";
  }

  function bytesEqual(left, right) {
    if (!left || !right || left.byteLength !== right.byteLength) return false;
    for (let index = 0; index < left.byteLength; index += 1) if (left[index] !== right[index]) return false;
    return true;
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function kindLabel(kind) {
    return {
      certificate: "certificate",
      csr: "CSR",
      key: "private key",
      public: "public key",
      text: "text",
      pkcs12: "PKCS#12",
      signature: "signature",
      der: "DER",
      pem: "PEM",
      file: "file",
    }[kind] || "file";
  }

  function loadPolicy() {
    let policy = { minimumRsaBits: 2048, allowSha1Signatures: false, requireSan: true, requireServerAuthEku: true, maximumValidityDays: 397, requireDualApproval: false };
    if (files.has("policy.json")) {
      try {
        const parsed = JSON.parse(new TextDecoder().decode(files.get("policy.json")));
        const rules = parsed && typeof parsed === "object" && parsed.rules && typeof parsed.rules === "object" ? parsed.rules : parsed;
        policy = { ...policy, ...(rules && typeof rules === "object" ? rules : {}) };
      } catch {
        throw new Error("policy.json is not valid JSON");
      }
    }
    if (!Number.isInteger(policy.minimumRsaBits) || policy.minimumRsaBits < 1024) throw new Error("policy.json minimumRsaBits is invalid");
    if (!Number.isInteger(policy.maximumValidityDays) || policy.maximumValidityDays < 1) throw new Error("policy.json maximumValidityDays is invalid");
    for (const key of ["allowSha1Signatures", "requireSan", "requireServerAuthEku", "requireDualApproval"]) {
      if (typeof policy[key] !== "boolean") throw new Error(`policy.json ${key} must be boolean`);
    }
    return policy;
  }

  function updateKeyWarning() {
    const hasKey = [...files.entries()].some(([name, bytes]) => ["key", "pkcs12"].includes(fileKind(name, bytes)));
    keyWarning.hidden = !hasKey;
  }

  function renderMapping() {
    for (const select of mapSelects) {
      const target = mapTargets[select.dataset.map];
      const previous = select.value;
      select.textContent = "";
      const empty = document.createElement("option");
      empty.value = "";
      empty.textContent = files.size ? "Not mapped" : "No files";
      select.appendChild(empty);
      const allowed = mapKinds[select.dataset.map] || [];
      for (const name of [...files.keys()].sort()) {
        if (isInternal(name) || isMappedSource(name)) continue;
        if (!allowed.includes(fileKind(name, files.get(name)))) continue;
        const option = document.createElement("option");
        option.value = name;
        option.textContent = mappedFrom.has(name) ? `${name} (mapped from ${mappedFrom.get(name)})` : name;
        select.appendChild(option);
      }
      select.value = mappedFrom.has(target) && files.has(target) ? target : (files.has(previous) && files.has(previous) ? previous : "");
    }
  }

  function renderFiles() {
    fileList.textContent = "";
    const query = fileSearch.value.trim().toLowerCase();
    let names = [...files.keys()].filter((name) => !isInternal(name));
    if (query) names = names.filter((name) => name.toLowerCase().includes(query));
    const filter = fileFilter.value;
    if (filter) names = names.filter((name) => fileKind(name, files.get(name)) === filter);
    const sort = fileSort.value;
    names.sort((left, right) => sort === "size"
      ? files.get(right).byteLength - files.get(left).byteLength
      : sort === "type"
        ? kindLabel(fileKind(left, files.get(left))).localeCompare(kindLabel(fileKind(right, files.get(right))))
        : left.localeCompare(right));
    const visibleTotal = names.reduce((sum, name) => sum + files.get(name).byteLength, 0);
    fileSummary.textContent = `${names.length} file${names.length === 1 ? "" : "s"} · ${formatBytes(visibleTotal)} · limit 25 MB`;
    mappingSummary.textContent = `${mappedFrom.size} workflow input${mappedFrom.size === 1 ? "" : "s"} mapped`;
    for (const name of [...selectedFiles]) if (!files.has(name)) selectedFiles.delete(name);
    selectionBar.hidden = selectedFiles.size === 0;
    selectionCount.textContent = `${selectedFiles.size} selected`;
    if (names.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = "No files";
      empty.className = "hint";
      fileList.appendChild(empty);
      updateKeyWarning();
      renderMapping();
      updateReadiness();
      scheduleReadiness();
      mappingSummary.textContent = `${mappedFrom.size} workflow input${mappedFrom.size === 1 ? "" : "s"} mapped`;
      selectionBar.hidden = true;
      return;
    }
    for (const name of names) {
      const bytes = files.get(name);
      const kind = fileKind(name, bytes);
      const item = document.createElement("li");
      const meta = document.createElement("div");
      meta.className = "file-meta";
      const title = document.createElement("strong");
      title.textContent = name;
      const detail = document.createElement("small");
      const mapped = mappedFrom.get(name);
      const sourceFor = [...mappedFrom.entries()].find(([, source]) => source === name)?.[0];
      const origin = fileOrigins.get(name);
      detail.textContent = `${kindLabel(kind)} · ${formatBytes(bytes.byteLength)}${mapped ? ` · from ${mapped}` : ""}${sourceFor ? ` · → ${sourceFor}` : ""}${origin ? ` · ${origin}` : ""}`;
      meta.append(title, detail);

      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = selectedFiles.has(name);
      check.setAttribute("aria-label", `Select ${name}`);
      check.addEventListener("change", () => {
        if (check.checked) selectedFiles.add(name);
        else selectedFiles.delete(name);
        renderFiles();
      });

      const actions = document.createElement("div");
      actions.className = "file-actions";
      if (["certificate", "csr", "key", "public", "text", "pkcs12", "der"].includes(kind)) {
        const view = document.createElement("button");
        view.type = "button";
        view.textContent = "Inspect";
        view.setAttribute("aria-label", `Inspect ${name}`);
        view.addEventListener("click", () => void inspectFile(name));
        actions.appendChild(view);
      }
      const download = document.createElement("button");
      download.type = "button";
      download.textContent = "Download";
      download.setAttribute("aria-label", `Download ${name}`);
      download.addEventListener("click", () => downloadFile(name));
      actions.appendChild(download);
      const map = document.createElement("button");
      map.type = "button";
      map.textContent = "Map";
      map.setAttribute("aria-label", `Map ${name} to a workflow input`);
      map.addEventListener("click", () => {
        const targetId = kind === "key" ? "map-key" : kind === "csr" ? "map-csr" : kind === "text" ? "map-message" : "map-cert";
        openSetup("", `Map ${name} to a workflow input.`, targetId);
      });
      actions.appendChild(map);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.className = "danger";
      remove.setAttribute("aria-label", `Delete ${name}`);
      remove.addEventListener("click", async () => {
        if (!await confirmDialog(`Delete ${name}?`, { title: "Delete file", confirmText: "Delete", danger: true })) return;
        files.delete(name);
        fileOrigins.delete(name);
        selectedFiles.delete(name);
        for (const [target, source] of mappedFrom) {
          if (target === name || source === name) {
            mappedFrom.delete(target);
            mappingBackups.delete(target);
          }
        }
        invalidateResults(`Deleted ${name}.`);
        renderFiles();
        document.getElementById("files-title").focus();
      });
      actions.appendChild(remove);
      const mappedTarget = [...mappedFrom.entries()].find(([target, source]) => target === name || source === name)?.[0];
      if (mappedTarget) {
        const unmap = document.createElement("button");
        unmap.type = "button";
        unmap.textContent = "Unmap";
        unmap.setAttribute("aria-label", `Unmap ${name}`);
        unmap.addEventListener("click", () => unmapTarget(mappedTarget));
        actions.appendChild(unmap);
      }
      item.dataset.file = name;
      item.append(check, meta, actions);
      fileList.appendChild(item);
    }
    if (running) for (const button of document.querySelectorAll("#file-list button")) button.disabled = true;
    updateKeyWarning();
    renderMapping();
    updateReadiness();
    scheduleReadiness();
    updateTabCounts();
  }

  function safeName(name) {
    const value = String(name || "").replace(/\\/g, "/").replace(/^\/+/, "");
    const parts = value.split("/").filter(Boolean);
    if (parts.length === 0 || parts.some((part) => part === "." || part === "..")) return "";
    return parts.join("/");
  }

  function writeLocalFile(name, bytes) {
    const safe = safeName(name);
    if (!safe) return;
    files.set(safe, bytes);
    renderFiles();
  }

  async function downloadFile(name) {
    const safe = safeName(name);
    if (!safe || !files.has(safe)) {
      append(`No such file: ${name}`, "error");
      return;
    }
    if (["key", "pkcs12"].includes(fileKind(safe, files.get(safe))) &&
        !await confirmDialog("This file contains private key material. Download it anyway?", { title: "Private key download", confirmText: "Download", danger: true })) return;
    const blob = new Blob([files.get(safe)], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = safe.split("/").pop();
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function unzipEntries(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    for (let index = bytes.byteLength - 22; index >= Math.max(0, bytes.byteLength - 65557); index -= 1) {
      if (view.getUint32(index, true) === 0x06054b50) { eocd = index; break; }
    }
    if (eocd < 0) throw new Error("invalid ZIP archive");
    const count = view.getUint16(eocd + 10, true);
    let offset = view.getUint32(eocd + 16, true);
    const entries = [];
    for (let index = 0; index < count; index += 1) {
      if (view.getUint32(offset, true) !== 0x02014b50) throw new Error("invalid ZIP central directory");
      const method = view.getUint16(offset + 10, true);
      const compressedSize = view.getUint32(offset + 20, true);
      const uncompressedSize = view.getUint32(offset + 24, true);
      if (uncompressedSize > maxFileBytes) throw new Error(`ZIP entry exceeds 10 MB: ${uncompressedSize} bytes`);
      const nameLength = view.getUint16(offset + 28, true);
      const extraLength = view.getUint16(offset + 30, true);
      const commentLength = view.getUint16(offset + 32, true);
      const localOffset = view.getUint32(offset + 42, true);
      const name = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nameLength));
      offset += 46 + nameLength + extraLength + commentLength;
      if (!name || name.endsWith("/")) continue;
      if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error("invalid ZIP local header");
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = bytes.slice(start, start + compressedSize);
      let data;
      if (method === 0) data = compressed;
      else if (method === 8 && typeof DecompressionStream === "function") {
        const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        const reader = new Response(stream).body.getReader();
        const chunks = [];
        let totalSize = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          totalSize += value.byteLength;
          if (totalSize > maxFileBytes) {
            await reader.cancel();
            throw new Error(`ZIP entry ${name} exceeds 10 MB after decompression`);
          }
          chunks.push(value);
        }
        data = new Uint8Array(totalSize);
        let offset = 0;
        for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.byteLength; }
      } else throw new Error(`unsupported ZIP compression method ${method}`);
      entries.push({ name, data });
    }
    return entries;
  }

  async function handleFiles(fileListToLoad) {
    if (running) return;
    invalidateResults("Files changed; previous results cleared.");
    sessionTouched = true;
    let total = [...files.values()].reduce((sum, bytes) => sum + bytes.byteLength, 0);
    for (const file of fileListToLoad || []) {
      const name = safeName(file.name);
      if (!name) {
        append(`Skipped unsafe file name: ${file.name}`);
        continue;
      }
      if (file.size > maxFileBytes) {
        const message = `Skipped ${name}: larger than 10 MB`;
        append(message, "error");
        showFileResult(message, true);
        showToast(message, true);
        continue;
      }
      if (name.toLowerCase().endsWith(".zip")) {
        try {
          const entries = await unzipEntries(new Uint8Array(await file.arrayBuffer()));
          for (const entry of entries) {
            const entryName = safeName(entry.name);
            if (!entryName || entry.data.byteLength > maxFileBytes) continue;
            const old = files.get(entryName);
            const projected = total - (old ? old.byteLength : 0) + entry.data.byteLength;
            if (projected > maxTotalBytes) continue;
            files.set(entryName, entry.data);
            fileOrigins.set(entryName, "zip import");
            total = projected;
            append(`Extracted ${entryName} from ${name}`);
          }
          renderFiles();
        } catch (error) {
          const message = `Could not extract ${name}: ${error instanceof Error ? error.message : String(error)}`;
          append(message, "error");
          showFileResult(message, true);
          showToast(message, true);
        }
        continue;
      }
      const previous = files.get(name);
      const nextTotal = total - (previous ? previous.byteLength : 0) + file.size;
      if (nextTotal > maxTotalBytes) {
        const message = `Skipped ${name}: total file size would exceed 25 MB`;
        append(message, "error");
        showFileResult(message, true);
        showToast(message, true);
        continue;
      }
      files.set(name, new Uint8Array(await file.arrayBuffer()));
      fileOrigins.set(name, "uploaded");
      if (mappedFrom.has(name)) {
        mappedFrom.delete(name);
        mappingBackups.delete(name);
        append(`Uploaded canonical ${name}; cleared its mapping.`);
      }
      for (const [target, source] of mappedFrom) {
        if (source === name) {
          files.set(target, files.get(name));
          append(`Updated mapped ${target} from ${name}`);
        }
      }
      total = nextTotal;
      append(`Opened ${name}`);
    }
    renderFiles();
  }

  async function applyMapping(select) {
    const target = mapTargets[select.dataset.map];
    const source = select.value;
    if (!source) {
      unmapTarget(target);
      return;
    }
    if (!files.has(source)) return;
    if (source !== target) {
      if (files.has(target) && !mappedFrom.has(target) && !await confirmDialog(`Replace existing mapped ${target}?`, { title: "Replace mapped file" })) {
        renderMapping();
        return;
      }
      if (!mappingBackups.has(target)) mappingBackups.set(target, files.has(target) ? files.get(target) : null);
      let bytes = files.get(source);
      if (fileKind(source, bytes) === "der" && target.endsWith(".pem")) {
        const temp = "__mapped-cert.pem";
        const converted = await runOpenSSL(["x509", "-inform", "DER", "-in", source, "-outform", "PEM", "-out", temp]);
        const output = converted?.files?.find((entry) => entry.name === temp);
        if (!converted || converted.code !== 0 || !output) {
          showFileResult(`Could not convert ${source} from DER to PEM.`, true);
          return;
        }
        bytes = output.data;
      }
      files.set(target, bytes);
      fileOrigins.set(target, `mapped from ${source}`);
      mappedFrom.set(target, source);
      invalidateResults(`Mapped ${source} to ${target}.`);
      append(`Mapped ${source} as ${target}`);
      renderFiles();
    }
  }

  function clearMappings() {
    mappedFrom.clear();
    mappingBackups.clear();
  }

  function unmapTarget(target) {
    if (!mappedFrom.has(target)) return;
    const source = mappedFrom.get(target);
    mappedFrom.delete(target);
    const backup = mappingBackups.get(target);
    if (source !== target) {
      if (backup) files.set(target, backup);
      else if (files.has(source)) files.delete(target);
      // If the mapped source is missing, keep the target as the only copy.
      fileOrigins.delete(target);
    }
    mappingBackups.delete(target);
    invalidateResults(`Unmapped ${target}.`);
    append(`Unmapped ${target}`);
    renderFiles();
  }

  async function runInventory() {
    sessionTouched = true;
    lastWorkflowCommands = ['for file in *.pem; do openssl x509 -in "$file" -noout -subject -issuer -serial -dates; done'];
    lastWorkflowLabel = "Certificate inventory";
    setRunning(true);
    beginWorkflow("inventory", "Certificate inventory");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Building certificate inventory…";
    append("--- Certificate inventory workflow ---");
    try {
      const certificates = [...files.entries()].filter(([name, bytes]) => !isInternal(name) && ["certificate", "der"].includes(fileKind(name, bytes)));
      if (certificates.length === 0) throw new Error("upload at least one certificate");
      const rows = [["file", "subject", "issuer", "serial", "notBefore", "notAfter", "san"]];
      const seenCertificates = new Set();
      let tempIndex = 0;
      for (const [name, sourceBytes] of certificates) {
        const kind = fileKind(name, sourceBytes);
        const blocks = kind === "certificate" ? splitPemCertificates(sourceBytes) : [sourceBytes];
        for (let blockIndex = 0; blockIndex < blocks.length; blockIndex += 1) {
          const tempName = `__inventory-${tempIndex += 1}.pem`;
          files.set(tempName, blocks[blockIndex]);
          const inform = kind === "der" ? ["-inform", "DER"] : [];
          const info = await runOpenSSL(["x509", ...inform, "-in", tempName, "-noout", "-subject", "-issuer", "-serial", "-dates"]);
          const san = await runOpenSSL(["x509", ...inform, "-in", tempName, "-noout", "-ext", "subjectAltName"]);
          files.delete(tempName);
          if (!info || info.code !== 0) {
            if (kind === "der") continue;
            throw new Error(`could not inspect ${name}`);
          }
          const field = (text, label) => (text.match(new RegExp(`^${label}=(.+)$`, "m")) || [])[1] || "";
          const subject = field(info.stdout, "subject");
          const serial = field(info.stdout, "serial");
          const identity = `${subject}\n${serial}`;
          if (seenCertificates.has(identity)) continue;
          seenCertificates.add(identity);
          const sanText = san && san.code === 0 ? (san.stdout.split("\n").find((line) => line.includes("DNS:") || line.includes("IP:")) || "").trim() : "";
          const label = blocks.length > 1 ? `${name}#${blockIndex + 1}` : name;
          rows.push([label, subject, field(info.stdout, "issuer"), serial, field(info.stdout, "notBefore"), field(info.stdout, "notAfter"), sanText]);
        }
      }
      if (rows.length === 1) throw new Error("no readable certificates found");
      const dataRows = rows.slice(1).sort((left, right) => Date.parse(left[5]) - Date.parse(right[5]));
      const escape = (value) => {
        const text = String(value);
        const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      const csv = [rows[0], ...dataRows].map((row) => row.map(escape).join(",")).join("\n") + "\n";
      files.set("inventory.csv", new TextEncoder().encode(csv));
      renderFiles();
      const now = Date.now();
      const soon = now + 30 * 24 * 60 * 60 * 1000;
      const expiredCount = dataRows.filter((row) => Date.parse(row[5]) < now).length;
      const expiringCount = dataRows.filter((row) => Date.parse(row[5]) >= now && Date.parse(row[5]) <= soon).length;
      const result = tableContent(rows[0], dataRows, "Certificate inventory, sorted by expiry", 5);
      const download = document.createElement("button");
      download.type = "button";
      download.textContent = "Download inventory.csv";
      download.addEventListener("click", () => downloadFile("inventory.csv"));
      result.appendChild(download);
      const inventoryContent = document.createDocumentFragment();
      inventoryContent.append(checksContent([
        { name: "Certificates parsed", ok: true, detail: `${seenCertificates.size}` },
        { name: "Expired certificates", ok: expiredCount === 0, detail: `${expiredCount}` },
        { name: "Expiring within 30 days", ok: expiringCount === 0, detail: `${expiringCount}` },
      ]), result);
      showResult("Certificate inventory", inventoryContent, "inventory");
      const inventoryCount = seenCertificates.size;
      const countText = inventoryCount === 1 ? "1 certificate" : `${inventoryCount} certificates`;
      append(`Created inventory.csv with ${countText}.`);
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = `Certificate inventory finished: ${countText}, inventory.csv.`;
      finishWorkflow("inventory", true, `Finished: ${countText}, inventory.csv.`);
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Certificate inventory failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("inventory", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  function splitPemCertificates(bytes) {
    const text = new TextDecoder().decode(bytes);
    return [...text.matchAll(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g)]
      .map((match) => new TextEncoder().encode(`${match[0]}\n`));
  }

  async function certificateIdentity(bytes, index) {
    const name = `__chain-${index}.pem`;
    files.set(name, bytes);
    const result = await runOpenSSL(["x509", "-in", name, "-noout", "-subject", "-issuer"]);
    files.delete(name);
    if (!result || result.code !== 0) return null;
    const subject = (/^subject=(.+)$/m.exec(result.stdout) || [])[1] || "";
    const issuer = (/^issuer=(.+)$/m.exec(result.stdout) || [])[1] || "";
    return { bytes, subject, issuer };
  }

  async function runKeyMatch() {
    lastWorkflowCommands = ["openssl x509 -in cert.pem -pubkey -noout", "openssl pkey -in key.pem -pubout"];
    lastWorkflowLabel = "Key/cert match";
    setRunning(true);
    beginWorkflow("key-match", "Key/cert match");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Checking key/cert match…";
    append("--- Key/cert match workflow ---");
    try {
      if (!files.has("cert.pem") || !files.has("key.pem")) throw new Error("map cert.pem and key.pem first");
      const cert = await runOpenSSL(["x509", "-in", "cert.pem", "-pubkey", "-noout"]);
      const key = await runOpenSSL(["pkey", "-in", "key.pem", "-pubout"]);
      const normalize = (value) => value.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "").replace(/\s+/g, "");
      const match = Boolean(cert && key && cert.code === 0 && key.code === 0 && normalize(cert.stdout) === normalize(key.stdout));
      showResult("Key/cert match", checksContent([
        { name: "Certificate public key readable", ok: Boolean(cert && cert.code === 0) },
        { name: "Private key public material readable", ok: Boolean(key && key.code === 0) },
        { name: "Key matches certificate", ok: match, detail: match ? "match" : "mismatch" },
      ]), "key-match");
      if (!match) throw new Error("key does not match certificate");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = "Key/cert match verified.";
      finishWorkflow("key-match", true, "Key/cert match verified.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Key/cert match failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("key-match", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function certificateTextEntries(entries) {
    const output = [];
    for (const [name, bytes] of entries) {
      const kind = fileKind(name, bytes);
      const blocks = kind === "der" ? [bytes] : splitPemCertificates(bytes);
      for (let index = 0; index < blocks.length; index += 1) {
        const temp = `__scan-${index}.pem`;
        files.set(temp, blocks[index]);
        const result = await runOpenSSL(kind === "der" ? ["x509", "-inform", "DER", "-in", temp, "-noout", "-text"] : ["x509", "-in", temp, "-noout", "-text"]);
        files.delete(temp);
        if (result && result.code === 0) output.push({ name: blocks.length > 1 ? `${name}#${index + 1}` : name, text: result.stdout });
      }
    }
    return output;
  }

  async function runPqcMigration() {
    sessionTouched = true;
    lastWorkflowCommands = ["for file in *.pem; do openssl x509 -in \"$file\" -noout -text; done"];
    lastWorkflowLabel = "PQC migration report";
    setRunning(true);
    beginWorkflow("pqc-migration", "PQC migration report");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Scanning certificates for PQC readiness…";
    append("--- PQC migration report workflow ---");
    try {
      const policy = loadPolicy();
      const certificates = [...files.entries()].filter(([name, bytes]) => !isInternal(name) && ["certificate", "der"].includes(fileKind(name, bytes)));
      if (certificates.length === 0 && !files.has("cbom.json")) throw new Error("upload a certificate or cbom.json");
      const rows = [];
      for (const { name, text } of await certificateTextEntries(certificates)) {
        const algorithm = (/Public Key Algorithm:\s*([^\n]+)/i.exec(text)?.[1] || /Signature Algorithm:\s*([^\n]+)/i.exec(text)?.[1] || "unknown").trim();
        const signature = (/Signature Algorithm:\s*([^\n]+)/i.exec(text)?.[1] || "unknown").trim();
        const bits = Number(/Public-Key: \((\d+) bit\)/.exec(text)?.[1] || 0);
        const notBefore = /Not Before\s*:\s*(.+)/.exec(text)?.[1] || "";
        const notAfter = /Not After\s*:\s*(.+)/.exec(text)?.[1] || "";
        const starts = notBefore ? Date.parse(notBefore) : NaN;
        const expiry = notAfter ? Date.parse(notAfter) : NaN;
        const totalDays = Number.isFinite(starts) && Number.isFinite(expiry) ? (expiry - starts) / 86400000 : NaN;
        const pqc = /ML-DSA|SLH-DSA|ML-KEM/i.test(text);
        const weak = (!policy.allowSha1Signatures && /sha1/i.test(signature)) || (/rsa/i.test(algorithm) && bits > 0 && bits < policy.minimumRsaBits);
        const policyOk = !weak
          && Number.isFinite(expiry) && expiry > Date.now()
          && (!Number.isFinite(totalDays) || totalDays <= policy.maximumValidityDays)
          && (!policy.requireSan || /Subject Alternative Name:/.test(text))
          && (!policy.requireServerAuthEku || /TLS Web Server Authentication/.test(text));
        rows.push([name, algorithm, pqc ? "PQC" : "classical", pqc && policyOk ? "ready" : "review"]);
      }
      if (files.has("cbom.json")) {
        try {
          const cbom = JSON.parse(new TextDecoder().decode(files.get("cbom.json")));
          for (const component of cbom.components || []) {
            const props = component.cryptoProperties?.algorithmProperties || {};
            const family = props.algorithmFamily || props.primitive || "unknown";
            const pqc = /ML-DSA|SLH-DSA|ML-KEM|post-quantum/i.test(`${family} ${props.primitive || ""}`);
            rows.push([component.name || "cbom-component", family, pqc ? "PQC" : "classical", pqc ? "ready" : "review"]);
          }
        } catch {
          throw new Error("cbom.json is not valid CycloneDX JSON");
        }
      }
      if (rows.length === 0) throw new Error("no readable certificates or CBOM components found");
      const scored = rows.map((row) => ({ asset: row[0], algorithm: row[1], class: row[2], status: row[3], risk: row[2] === "PQC" ? "low" : row[3] === "ready" ? "low" : "high" }));
      files.set("pqc-scored.json", new TextEncoder().encode(JSON.stringify({ generatedAt: new Date().toISOString(), assets: scored }, null, 2) + "\n"));
      const report = [
        "# PQC migration report", "",
        `- Generated: ${new Date().toISOString()}`,
        `- Certificates inspected: ${rows.length}`,
        `- Policy: ${files.has("policy.json") ? "policy.json" : "built-in baseline"}`, "",
        "| File | Public key algorithm | Class | Status |",
        "| --- | --- | --- | --- |",
        ...rows.map((row) => `| ${row.join(" | ")} |`), "",
        `Scored assets: ${scored.length}; high-risk: ${scored.filter((asset) => asset.risk === "high").length}.`,
        "PQC here means the asset uses a recognized post-quantum signature/key algorithm. This is a readiness report, not a security certification.",
      ].join("\n") + "\n";
      files.set("pqc-migration.md", new TextEncoder().encode(report));
      const cbom = {
        bomFormat: "CycloneDX", specVersion: "1.5",
        metadata: { timestamp: new Date().toISOString(), component: { type: "application", name: "openssl-wasm-pqc-migration" } },
        components: rows.map((row, index) => ({
          type: "cryptographic-asset", "bom-ref": `cert-${index + 1}`,
          name: row[0],
          cryptoProperties: { assetType: "certificate", algorithmProperties: { primitive: row[2] === "PQC" ? "post-quantum" : "classical", algorithmFamily: row[1] } },
        })),
      };
      files.set("pqc-migration.cdx.json", new TextEncoder().encode(JSON.stringify(cbom, null, 2) + "\n"));
      renderFiles();
      const content = document.createDocumentFragment();
      content.append(checksContent([
        { name: "Certificates scanned", ok: rows.length > 0, detail: `${rows.length}` },
        { name: "PQC algorithms found", ok: rows.some((row) => row[2] === "PQC"), detail: `${rows.filter((row) => row[2] === "PQC").length}` },
        { name: "Classical algorithms to review", ok: rows.every((row) => row[2] !== "classical"), detail: `${rows.filter((row) => row[2] === "classical").length}` },
      ]), tableContent(["file", "algorithm", "class", "status"], rows, "PQC migration inventory"));
      showResult("PQC migration report", content, "pqc-migration");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = "PQC migration report created: pqc-migration.md.";
      finishWorkflow("pqc-migration", true, "PQC migration report created.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `PQC migration report failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("pqc-migration", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runCertPolicy() {
    sessionTouched = true;
    lastWorkflowCommands = ["for file in *.pem; do openssl x509 -in \"$file\" -noout -text; done"];
    lastWorkflowLabel = "Certificate policy check";
    setRunning(true);
    beginWorkflow("cert-policy", "Certificate policy check");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Checking certificate policy…";
    append("--- Certificate policy check workflow ---");
    try {
      const policy = loadPolicy();
      const certificates = [...files.entries()].filter(([name, bytes]) => !isInternal(name) && ["certificate", "der"].includes(fileKind(name, bytes)));
      if (certificates.length === 0) throw new Error("upload at least one certificate");
      const rows = [];
      for (const { name, text } of await certificateTextEntries(certificates)) {
        const algorithm = (/Public Key Algorithm:\s*([^\n]+)/i.exec(text)?.[1] || "unknown").trim();
        const sig = (/Signature Algorithm:\s*([^\n]+)/i.exec(text)?.[1] || "unknown").trim();
        const bits = /Public-Key: \((\d+) bit\)/.exec(text)?.[1] || "";
        const notBefore = /Not Before\s*:\s*(.+)/.exec(text)?.[1] || "";
        const notAfter = /Not After\s*:\s*(.+)/.exec(text)?.[1] || "";
        const san = /Subject Alternative Name:/.test(text);
        const eku = /TLS Web Server Authentication|serverAuth/i.test(text);
        const weak = (!policy.allowSha1Signatures && /sha1/i.test(sig)) || (algorithm.includes("rsaEncryption") && bits && Number(bits) < policy.minimumRsaBits);
        const starts = notBefore ? Date.parse(notBefore) : NaN;
        const expiry = notAfter ? Date.parse(notAfter) : NaN;
        const totalDays = Number.isFinite(starts) && Number.isFinite(expiry) ? (expiry - starts) / 86400000 : NaN;
        const policyOk = !weak
          && Number.isFinite(expiry) && expiry > Date.now()
          && (!Number.isFinite(totalDays) || totalDays <= policy.maximumValidityDays)
          && (!policy.requireSan || san)
          && (!policy.requireServerAuthEku || eku);
        rows.push([name, algorithm, sig, bits || "—", policyOk ? "ok" : "review", san ? "yes" : "no", eku ? "yes" : "no", Number.isFinite(expiry) && expiry > Date.now() ? "valid" : "check"]);
      }
      if (rows.length === 0) throw new Error("no readable certificates found");
      const report = [
        "# Certificate policy report", "",
        `- Generated: ${new Date().toISOString()}`, `- Certificates inspected: ${rows.length}`, `- Policy: ${files.has("policy.json") ? "policy.json" : "built-in baseline"}`, "",
        "| File | Key algorithm | Signature | Bits | Policy | SAN | EKU | Validity |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
        ...rows.map((row) => `| ${row.join(" | ")} |`), "",
        "This local report is a policy review aid, not a compliance certification.",
      ].join("\n") + "\n";
      files.set("cert-policy.md", new TextEncoder().encode(report));
      renderFiles();
      const content = document.createDocumentFragment();
      content.append(checksContent([
        { name: "Certificates checked", ok: rows.length > 0, detail: `${rows.length}` },
        { name: "No weak key/signature policy hits", ok: rows.every((row) => row[4] === "ok"), detail: `${rows.filter((row) => row[4] === "review").length} to review` },
        { name: "SAN present", ok: rows.every((row) => row[5] === "yes"), detail: `${rows.filter((row) => row[5] !== "yes").length} missing` },
      ]), tableContent(["file", "key", "signature", "bits", "policy", "SAN", "EKU", "validity"], rows, "Certificate policy inventory"));
      showResult("Certificate policy check", content, "cert-policy");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = "Certificate policy report created: cert-policy.md.";
      finishWorkflow("cert-policy", true, "Certificate policy report created.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Certificate policy check failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("cert-policy", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runChainDoctor() {
    lastWorkflowCommands = ["openssl verify -CAfile root.pem cert.pem", "openssl x509 -in cert.pem -noout -text", "openssl pkey -in key.pem -pubout"];
    lastWorkflowLabel = "Certificate & chain doctor";
    setRunning(true);
    beginWorkflow("chain-doctor", "Certificate & chain doctor");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Diagnosing certificate chain…";
    append("--- Certificate & chain doctor workflow ---");
    try {
      if (!files.has("cert.pem")) throw new Error("map cert.pem first");
      const rootName = files.has("root.pem") ? "root.pem" : "chain.pem";
      if (!files.has(rootName)) throw new Error("map root.pem or chain.pem");
      const leaf = await certificateIdentity(splitPemCertificates(files.get("cert.pem"))[0], "doctor-leaf");
      const root = await certificateIdentity(splitPemCertificates(files.get(rootName))[0], "doctor-root");
      if (!leaf || !root) throw new Error("certificate parsing failed");
      const verifyArgs = ["verify", "-CAfile", rootName];
      if (files.has("intermediate.pem")) verifyArgs.push("-untrusted", "intermediate.pem");
      verifyArgs.push("cert.pem");
      lastWorkflowCommands = [
        `openssl ${verifyArgs.join(" ")}`,
        "openssl x509 -in cert.pem -noout -text",
        ...(files.has("key.pem") ? ["openssl pkey -in key.pem -pubout"] : []),
      ];
      const verify = await runOpenSSL(verifyArgs);
      const inspect = await runOpenSSL(["x509", "-in", "cert.pem", "-noout", "-subject", "-issuer", "-dates", "-text"]);
      const notAfter = /notAfter=(.+)/.exec(inspect?.stdout || "");
      const expires = notAfter ? Date.parse(notAfter[1]) : NaN;
      const key = files.has("key.pem") ? await runOpenSSL(["pkey", "-in", "key.pem", "-pubout"]) : null;
      const certPublic = await runOpenSSL(["x509", "-in", "cert.pem", "-pubkey", "-noout"]);
      const normalize = (value) => value.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "").replace(/\s+/g, "");
      const keyMatch = Boolean(key && certPublic && normalize(key.stdout) === normalize(certPublic.stdout));
      const checks = [
        { name: "Leaf certificate parsed", ok: true, detail: leaf.subject },
        { name: "Leaf issuer matches available chain", ok: leaf.subject === leaf.issuer || leaf.issuer === root.subject, detail: leaf.issuer },
        { name: "Chain verification", ok: Boolean(verify && verify.code === 0), detail: verify && verify.code !== 0 ? "missing intermediate or wrong root" : "verified" },
        { name: "Certificate is not expired", ok: Number.isFinite(expires) && expires > Date.now(), detail: notAfter ? notAfter[1] : "unknown" },
        { name: "Key matches certificate", ok: !files.has("key.pem") || keyMatch, detail: files.has("key.pem") ? (keyMatch ? "match" : "mismatch") : "key not supplied" },
      ];
      showResult("Certificate & chain doctor", checksContent(checks), "chain-doctor");
      const failed = checks.filter((check) => !check.ok);
      if (failed.length) throw new Error(failed.map((check) => check.name).join(", "));
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = "Certificate chain doctor passed.";
      finishWorkflow("chain-doctor", true, "Certificate chain doctor passed.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Certificate & chain doctor failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("chain-doctor", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runChainBuilder() {
    sessionTouched = true;
    lastWorkflowCommands = ['openssl verify -CAfile root.pem cert.pem'];
    lastWorkflowLabel = "Chain builder";
    setRunning(true);
    beginWorkflow("chain-builder", "Chain builder");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Building certificate chain…";
    append("--- Chain builder workflow ---");
    try {
      if (!files.has("cert.pem")) throw new Error("map a leaf certificate first");
      const sources = [];
      if (files.has("intermediate.pem")) sources.push(...splitPemCertificates(files.get("intermediate.pem")));
      if (files.has("root.pem")) sources.push(...splitPemCertificates(files.get("root.pem")));
      if (files.has("chain.pem")) sources.push(...splitPemCertificates(files.get("chain.pem")));
      if (sources.length === 0) throw new Error("map an intermediate, root, or chain bundle first");
      const leafBytes = splitPemCertificates(files.get("cert.pem"))[0];
      if (!leafBytes) throw new Error("leaf certificate is not PEM");
      const leaf = await certificateIdentity(leafBytes, "leaf");
      if (!leaf) throw new Error("could not parse leaf certificate");
      const candidates = [];
      for (let index = 0; index < sources.length; index += 1) {
        const identity = await certificateIdentity(sources[index], `candidate-${index}`);
        if (identity && !candidates.some((entry) => entry.subject === identity.subject && entry.issuer === identity.issuer)) candidates.push(identity);
      }
      const ordered = [leaf];
      let current = leaf;
      while (current.subject !== current.issuer) {
        const next = candidates.find((entry) => entry.subject === current.issuer);
        if (!next || ordered.includes(next)) break;
        ordered.push(next);
        current = next;
      }
      if (current.subject !== current.issuer) throw new Error("missing intermediate or root certificate");
      const leafRecord = ordered[0];
      const root = ordered[ordered.length - 1];
      const intermediates = ordered.slice(1, -1);
      const untrustedName = "__untrusted.pem";
      const rootName = "__root.pem";
      const leafName = "__leaf.pem";
      files.set(untrustedName, new Uint8Array(intermediates.flatMap((entry) => [...entry.bytes])));
      files.set(rootName, root.bytes);
      files.set(leafName, leafRecord.bytes);
      const verifyArgs = intermediates.length
        ? ["verify", "-CAfile", rootName, "-untrusted", untrustedName, leafName]
        : ["verify", "-CAfile", rootName, leafName];
      const userRoot = files.has("root.pem") ? "root.pem" : "chain.pem";
      lastWorkflowCommands = [
        `openssl verify -CAfile ${userRoot}${files.has("intermediate.pem") ? " -untrusted intermediate.pem" : ""} cert.pem`,
      ];
      if (root.subject !== root.issuer) verifyArgs.push("-partial_chain");
      const verify = await runOpenSSL(verifyArgs);
      for (const name of [untrustedName, rootName, leafName]) files.delete(name);
      if (!verify || verify.code !== 0) throw new Error("chain verification failed");
      const chain = new Uint8Array(ordered.reduce((sum, entry) => sum + entry.bytes.byteLength, 0));
      let offset = 0;
      for (const entry of ordered) {
        chain.set(entry.bytes, offset);
        offset += entry.bytes.byteLength;
      }
      files.set("chain-built.pem", chain);
      renderFiles();
      const chainContent = document.createDocumentFragment();
      chainContent.append(checksContent([
        { name: "Leaf certificate parsed", ok: true },
        { name: "Intermediate/root order resolved", ok: true, detail: `${ordered.length} certificate(s)` },
        { name: "Trust anchor used", ok: true, detail: root.subject },
        { name: "Chain verification", ok: true, detail: "ordered bundle" },
      ]), tableContent(["position", "subject", "issuer"], ordered.map((entry, index) => [String(index + 1), entry.subject, entry.issuer]), "Ordered certificate chain"));
      showResult("Chain builder", chainContent, "chain-builder");
      append(`Built chain-built.pem (${chain.byteLength} bytes).`);
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = "Chain builder finished: ordered chain-built.pem created and verified.";
      finishWorkflow("chain-builder", true, "Finished: ordered chain-built.pem created and verified.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Chain builder failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("chain-builder", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function inspectFile(name) {
    const safe = safeName(name);
    if (!safe || !files.has(safe) || running) return;
    const bytes = files.get(safe);
    const kind = fileKind(safe, bytes);
    const head = new TextDecoder().decode(bytes.slice(0, 4096));
    const password = passwordInput.value;
    if (resultPanel.open) resultPanel.close();
    showTab("console");
    const focusTarget = document.getElementById("terminal");
    let args;
    if (kind === "certificate" || kind === "pem") {
      args = ["x509", "-in", safe, "-text", "-noout"];
    } else if (kind === "csr") {
      args = ["req", "-in", safe, "-text", "-noout"];
    } else if (kind === "key") {
      if (!await confirmDialog("This will display private key material in the terminal. Continue?", { title: "Display private key", confirmText: "Display", danger: true })) return;
      args = ["pkey", "-in", safe, "-text", "-noout"];
      if (head.includes("ENCRYPTED PRIVATE KEY")) args.push("-passin", `pass:${password}`);
    } else if (kind === "public") {
      args = ["pkey", "-pubin", "-in", safe, "-text", "-noout"];
    } else if (kind === "text") {
      append(new TextDecoder().decode(bytes));
      return;
    } else if (kind === "pkcs12") {
      args = ["pkcs12", "-in", safe, "-info", "-noout", "-passin", `pass:${password}`];
    } else if (kind === "der") {
      args = ["asn1parse", "-inform", "DER", "-in", safe];
    } else {
      append(`No inspector available for ${safe}`, "error");
      return;
    }
    setRunning(true);
    invalidateResults(`Inspecting ${safe}.`);
    append(`Inspecting ${safe} (${kindLabel(kind)})`);
    try {
      const result = await runOpenSSL(args);
      const failed = Boolean(result.error) || result.code !== 0;
      if (result.stdout) append(result.stdout, failed ? "error" : "output");
      if (result.stderr) append(result.stderr, failed ? "error" : "output");
      if (result.error) append(`error: ${result.error}`, "error");
      if (result.code !== 0) append(`exit code: ${result.code}`, "error");
      announce(failed ? `Inspection failed${result.code !== 0 ? ` with exit code ${result.code}` : ""}.` : `Inspected ${safe}.`);
      if (!result.error) {
        files.clear();
        for (const file of result.files || []) writeLocalFile(file.name, file.data);
        renderFiles();
      }
    } catch (error) {
      append(`error: ${error instanceof Error ? error.message : String(error)}`, "error");
    } finally {
      setRunning(false);
      if (focusTarget instanceof HTMLElement) focusTarget.focus({ preventScroll: true });
    }
  }

  function tokenize(line) {
    const tokens = [];
    let token = "";
    let quote = "";
    let escaped = false;
    for (const character of line) {
      if (escaped) {
        token += character;
        escaped = false;
      } else if (character === "\\" && quote !== "'") {
        escaped = true;
      } else if (quote) {
        if (character === quote) quote = "";
        else token += character;
      } else if (character === "'" || character === '"') {
        quote = character;
      } else if (/\s/.test(character)) {
        if (token) {
          tokens.push(token);
          token = "";
        }
      } else {
        token += character;
      }
    }
    if (quote) throw new Error("Unterminated quote");
    if (escaped) token += "\\";
    if (token) tokens.push(token);
    return tokens;
  }

  function resetWorker() {
    try {
      worker.terminate();
    } catch {
      // ignore worker teardown errors
    }
    worker = new Worker("./worker.js");
    attachWorker(worker);
  }

  function attachWorker(target) {
    target.onmessage = (event) => {
      const entry = pending.get(event.data.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pending.delete(event.data.id);
      entry.resolve(event.data);
    };
    target.onerror = (event) => {
      for (const entry of pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(new Error(event.message || "worker error"));
      }
      pending.clear();
    };
  }

  function runOpenSSL(args) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        resetWorker();
        reject(new Error("OpenSSL worker timed out; the UI has been reset"));
      }, 120000);
      pending.set(id, { resolve, reject, timer });
      worker.postMessage({
        id,
        base,
        args,
        files: [...files.entries()].map(([name, data]) => ({ name, data })),
      });
    });
  }

  attachWorker(worker);

  async function openSSL(args, options = {}) {
    if (!options.keepRunning) setRunning(true);
    try {
      const result = await runOpenSSL(args);
      const failed = Boolean(result.error) || result.code !== 0;
      if (result.stdout) append(result.stdout, failed ? "error" : "output");
      if (result.stderr) append(result.stderr, failed ? "error" : "output");
      if (result.error) append(`error: ${result.error}`, "error");
      if (result.code !== 0) append(`exit code: ${result.code}`, "error");
      announce(failed ? `Command failed${result.code !== 0 ? ` with exit code ${result.code}` : ""}.` : "Command completed.");
      if (!result.error) {
        files.clear();
        for (const file of result.files || []) writeLocalFile(file.name, file.data);
        renderFiles();
      }
      return result;
    } catch (error) {
      append(`error: ${error instanceof Error ? error.message : String(error)}`, "error");
      return null;
    } finally {
      if (!options.keepRunning) setRunning(false);
    }
  }

  async function certificateFields(name) {
    const result = await runOpenSSL(["x509", "-in", name, "-noout", "-subject", "-issuer", "-serial", "-dates", "-fingerprint", "-sha256", "-ext", "subjectAltName", "-ext", "extendedKeyUsage"]);
    if (!result || result.code !== 0) throw new Error(`could not read ${name}`);
    const field = (label) => (result.stdout.match(new RegExp(`^${label}=(.+)$`, "m")) || [])[1] || "";
    const block = (label) => {
      const match = result.stdout.match(new RegExp(`${label}:[\s\S]*?(?=\n\s*X509v3 |\n\s*Signature Algorithm|$)`, "i"));
      return (match ? match[0].replace(/\s+/g, " ").trim() : "");
    };
    const fingerprint = (result.stdout.match(/^(?:SHA(?:2-)?256 Fingerprint|Fingerprint)=(.+)$/im) || [])[1] || "";
    return {
      subject: field("subject"), issuer: field("issuer"), serial: field("serial"),
      notBefore: field("notBefore"), notAfter: field("notAfter"), fingerprint,
      san: block("X509v3 Subject Alternative Name") || "absent",
      eku: block("X509v3 Extended Key Usage") || "absent",
    };
  }

  async function runCertDiff() {
    sessionTouched = true;
    lastWorkflowCommands = ["openssl x509 -in old.pem -noout -text", "openssl x509 -in new.pem -noout -text"];
    lastWorkflowLabel = "Certificate diff";
    setRunning(true);
    beginWorkflow("cert-diff", "Certificate diff");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Comparing certificates…";
    append("--- Certificate diff workflow ---");
    try {
      if (!files.has("old.pem") || !files.has("new.pem")) throw new Error("map old.pem and new.pem first");
      const old = await certificateFields("old.pem");
      const next = await certificateFields("new.pem");
      const fields = ["subject", "issuer", "serial", "notBefore", "notAfter", "fingerprint", "san", "eku"];
      const rows = fields.map((field) => [field, old[field] || "", next[field] || "", old[field] === next[field] ? "same" : "changed"]);
      const changed = rows.filter((row) => row[3] === "changed");
      const report = [
        "# Certificate diff", "",
        `- Old SHA-256: ${old.fingerprint}`,
        `- New SHA-256: ${next.fingerprint}`,
        `- Changed fields: ${changed.length ? changed.map((row) => row[0]).join(", ") : "none"}`, "",
        "| Field | Old | New | Status |", "| --- | --- | --- | --- |",
        ...rows.map((row) => `| ${row.join(" | ")} |`),
      ].join("\n") + "\n";
      files.set("cert-diff.md", new TextEncoder().encode(report));
      renderFiles();
      showResult("Certificate diff", tableContent(["field", "old", "new", "status"], rows, "Certificate comparison"), "cert-diff");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = `Certificate diff finished: ${changed.length} changed field(s).`;
      finishWorkflow("cert-diff", true, "Certificate diff report is ready.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Certificate diff failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("cert-diff", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runRevocation() {
    sessionTouched = true;
    lastWorkflowCommands = ["openssl verify -crl_check -CAfile ca.pem -CRLfile ca.crl cert.pem"];
    lastWorkflowLabel = "Revocation check";
    setRunning(true);
    beginWorkflow("revocation", "Revocation check");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Checking revocation…";
    append("--- Revocation workflow ---");
    try {
      if (!files.has("cert.pem") || !files.has("ca.pem")) throw new Error("map cert.pem and ca.pem first");
      let status = "unknown";
      let detail = "";
      if (files.has("ca.crl")) {
        const result = await runOpenSSL(["verify", "-crl_check", "-CAfile", "ca.pem", "-CRLfile", "ca.crl", "cert.pem"]);
        const revoked = Boolean(result && result.code !== 0 && /revoked/i.test(result.stderr || ""));
        status = revoked ? "revoked" : result?.code === 0 ? "good" : "invalid";
        detail = result?.stderr || result?.stdout || "";
      } else if (files.has("ocsp.resp")) {
        lastWorkflowCommands = ["openssl ocsp -respin ocsp.resp -CAfile ca.pem -no_nonce -text"];
        const result = await runOpenSSL(["ocsp", "-respin", "ocsp.resp", "-CAfile", "ca.pem", "-no_nonce", "-text"]);
        const output = `${result?.stdout || ""}\n${result?.stderr || ""}`;
        if (!result || result.code !== 0 || !/Response verify OK/i.test(output)) throw new Error("OCSP response did not verify");
        status = (/Cert Status:\s*([^\n]+)/i.exec(output) || [])[1] || "unknown";
        const certSerial = ((await runOpenSSL(["x509", "-in", "cert.pem", "-noout", "-serial"]))?.stdout.match(/serial=([0-9A-F]+)/i) || [])[1] || "";
        const responseSerial = (output.match(/Serial Number:\s*([0-9A-F:]+)/i) || [])[1] || "";
        if (!responseSerial || responseSerial.replace(/:/g, "").toLowerCase() !== certSerial.toLowerCase()) throw new Error("OCSP response serial does not match cert.pem");
        const nextUpdate = (output.match(/Next Update:\s*([^\n]+)/i) || [])[1] || "";
        const next = nextUpdate ? Date.parse(nextUpdate) : NaN;
        if (!Number.isFinite(next) || next <= Date.now()) throw new Error("OCSP response freshness could not be established");
        detail = output.split("\n").find((line) => /Cert Status:/i.test(line)) || "";
      } else {
        throw new Error("map ca.crl or ocsp.resp first");
      }
      const report = [
        "# Revocation check", "",
        `- Checked at: ${new Date().toISOString()}`,
        `- Certificate: cert.pem`,
        `- Status: ${status}`, "",
        "Local check only; confirm responder/CRL freshness and source trust independently.",
      ].join("\n") + "\n";
      files.set("revocation.md", new TextEncoder().encode(report));
      renderFiles();
      const good = status.trim().toLowerCase() === "good";
      showResult("Revocation check", checksContent([
        { name: "Certificate status", ok: good, detail: status.trim() },
        { name: "Revocation source", ok: true, detail: files.has("ca.crl") ? "ca.crl" : "ocsp.resp" },
      ]), "revocation");
      workflowResult.className = good ? "workflow-result success" : "workflow-result error";
      workflowResult.textContent = `Revocation check finished: ${status.trim()}.`;
      finishWorkflow("revocation", good, "Revocation report is ready.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Revocation check failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("revocation", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runEnrollmentHandoff() {
    sessionTouched = true;
    lastWorkflowCommands = ["# External enrollment handoff; no network requests are made by the workbench."];
    lastWorkflowLabel = "Enrollment handoff";
    setRunning(true);
    beginWorkflow("enrollment-handoff", "Enrollment handoff");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Preparing enrollment handoff…";
    append("--- Enrollment handoff workflow ---");
    try {
      if (!files.has("request.csr")) throw new Error("map request.csr first");
      const verify = await runOpenSSL(["req", "-in", "request.csr", "-noout", "-verify"]);
      if (!verify || verify.code !== 0) throw new Error("CSR verification failed");
      const subject = (await runOpenSSL(["req", "-in", "request.csr", "-noout", "-subject"]))?.stdout.trim() || "unknown";
      const hash = await sha256Hex(files.get("request.csr"));
      const report = [
        "# Enrollment handoff", "",
        `- CSR SHA-256: ${hash}`,
        `- Subject: ${subject.replace(/^subject=/, "")}`,
        "- Network calls: none (local handoff only)", "",
        "## ACME", "```sh",
        'certbot certonly --csr request.csr --cert-path cert.pem --chain-path chain.pem',
        "```", "", "## EST", "```sh",
        '# Use a netrc/config file for EST credentials; do not put passwords in argv.',
        'curl --fail --netrc-file "$EST_NETRC" -H "Content-Type: application/pkcs10" \\',
        '  --data-binary @request.csr "$EST_URL/.well-known/est/simpleenroll" -o est-response.p7',
        "```", "", "## SCEP", "```sh",
        'sscep enroll -c ca.pem -u "$SCEP_URL" -k key.pem -r request.csr -e cert.pem',
        "```", "", "## CA operator",
        "Provide this CSR, its SHA-256, and the approval record to the CA operator; verify the returned certificate chain locally.",
      ].join("\n") + "\n";
      files.set("enrollment-handoff.md", new TextEncoder().encode(report));
      renderFiles();
      showResult("Enrollment handoff", checksContent([
        { name: "CSR verified", ok: true, detail: hash },
        { name: "Handoff generated", ok: true, detail: "enrollment-handoff.md" },
      ]), "enrollment-handoff");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = "Enrollment handoff is ready.";
      finishWorkflow("enrollment-handoff", true, "Enrollment handoff is ready.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Enrollment handoff failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("enrollment-handoff", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runCtSct() {
    sessionTouched = true;
    lastWorkflowCommands = ["openssl x509 -in cert.pem -noout -text"];
    lastWorkflowLabel = "CT SCT inspection";
    setRunning(true);
    beginWorkflow("ct-sct", "CT SCT inspection");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Extracting embedded SCTs…";
    append("--- CT SCT inspection workflow ---");
    try {
      if (!files.has("cert.pem")) throw new Error("map cert.pem first");
      const result = await runOpenSSL(["x509", "-in", "cert.pem", "-noout", "-text"]);
      if (!result || result.code !== 0) throw new Error("certificate could not be read");
      const text = result.stdout || "";
      if (!/CT Precertificate SCTs/i.test(text)) throw new Error("certificate contains no embedded SCTs");
      const count = (text.match(/Signed Certificate Timestamp:/gi) || []).length || 1;
      const report = [
        "# CT SCT inspection", "",
        `- Embedded SCT count: ${count}`,
        "- Scope: offline extraction from the certificate only; log inclusion was not verified.", "",
        "```text",
        text.slice(text.search(/CT Precertificate SCTs/i)),
        "```",
      ].join("\n") + "\n";
      files.set("ct-sct.md", new TextEncoder().encode(report));
      renderFiles();
      showResult("CT SCT inspection", checksContent([
        { name: "Embedded SCTs found", ok: true, detail: String(count) },
        { name: "Log inclusion", ok: false, detail: "not checked offline" },
      ]), "ct-sct");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = `CT SCT inspection found ${count} embedded SCT(s).`;
      finishWorkflow("ct-sct", true, "CT SCT report is ready.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `CT SCT inspection failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("ct-sct", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runBatchImport() {
    sessionTouched = true;
    lastWorkflowCommands = ["# parse inventory.json or base64 inventory.csv locally"];
    lastWorkflowLabel = "Batch certificate import";
    setRunning(true);
    beginWorkflow("batch-import", "Batch certificate import");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Importing certificate inventory…";
    append("--- Batch certificate import workflow ---");
    try {
      const imported = [];
      let importTotal = [...files.values()].reduce((sum, bytes) => sum + bytes.byteLength, 0);
      const storeImport = (name, bytes) => {
        if (!name || bytes.byteLength > maxFileBytes) return false;
        const old = files.get(name);
        const projected = importTotal - (old ? old.byteLength : 0) + bytes.byteLength;
        if (projected > maxTotalBytes) return false;
        files.set(name, bytes);
        importTotal = projected;
        return true;
      };
      if (files.has("inventory.json")) {
        const payload = JSON.parse(new TextDecoder().decode(files.get("inventory.json")));
        if (payload && payload.kind === "Secret" && (payload.data || payload.stringData)) {
          for (const [key, value] of Object.entries({ ...(payload.data || {}) })) {
            const name = safeName(`k8s-${key.replace(/[^A-Za-z0-9._-]/g, "-")}`);
            if (!name) continue;
            try {
              if (!storeImport(name, base64ToBytes(value))) continue;
              fileOrigins.set(name, "kubernetes secret");
              imported.push(name);
            } catch {
              continue;
            }
          }
          for (const [key, value] of Object.entries(payload.stringData || {})) {
            const name = safeName(`k8s-${key.replace(/[^A-Za-z0-9._-]/g, "-")}`);
            if (name) { const bytes = new TextEncoder().encode(value); if (!storeImport(name, bytes)) continue; fileOrigins.set(name, "kubernetes secret"); imported.push(name); }
          }
          const report = ["# Batch certificate import", "", `- Imported: ${imported.length}`, "", ...imported.map((name) => `- ${name}`)].join("\n") + "\n";
          files.set("inventory-import.md", new TextEncoder().encode(report));
          renderFiles();
          showResult("Batch certificate import", checksContent([{ name: "Kubernetes secret imported", ok: true, detail: String(imported.length) }]), "batch-import");
          workflowResult.className = "workflow-result success";
          workflowResult.textContent = `Batch import finished: ${imported.length} item(s).`;
          finishWorkflow("batch-import", true, "Kubernetes secret imported.");
          return;
        }
        if (payload && typeof payload.Certificate === "string") {
          if (storeImport("cloud-certificate.pem", new TextEncoder().encode(payload.Certificate))) {
            fileOrigins.set("cloud-certificate.pem", "cloud inventory");
            imported.push("cloud-certificate.pem");
          }
        } else if (payload && typeof payload.pemCertificate === "string") {
          if (storeImport("cloud-certificate.pem", new TextEncoder().encode(payload.pemCertificate))) {
            fileOrigins.set("cloud-certificate.pem", "cloud inventory");
            imported.push("cloud-certificate.pem");
          }
        } else if (payload && Array.isArray(payload.value)) {
          let index = 0;
          for (const item of payload.value) {
            const pem = item?.pemCertificate || item?.certificate || (item?.cer ? `-----BEGIN CERTIFICATE-----\n${item.cer}\n-----END CERTIFICATE-----\n` : "");
            if (!pem) continue;
            index += 1;
            const name = `cloud-certificate-${index}.pem`;
            if (!storeImport(name, new TextEncoder().encode(pem))) continue;
            fileOrigins.set(name, "cloud inventory");
            imported.push(name);
          }
        }
        const entries = Array.isArray(payload) ? payload : payload.certificates;
        if (imported.length > 0) {
          const report = ["# Batch certificate import", "", `- Imported: ${imported.length}`, "", ...imported.map((name) => `- ${name}`)].join("\n") + "\n";
          files.set("inventory-import.md", new TextEncoder().encode(report));
          renderFiles();
          showResult("Batch certificate import", checksContent([{ name: "Cloud inventory imported", ok: true, detail: String(imported.length) }]), "batch-import");
          workflowResult.className = "workflow-result success";
          workflowResult.textContent = `Batch import finished: ${imported.length} item(s).`;
          finishWorkflow("batch-import", true, "Cloud inventory imported.");
          return;
        }
        if (!Array.isArray(entries)) throw new Error("inventory.json must contain a certificates array");
        for (const entry of entries) {
          if (!entry || typeof entry.name !== "string" || typeof entry.pem !== "string") continue;
          const name = safeName(entry.name);
          if (!name || splitPemCertificates(new TextEncoder().encode(entry.pem)).length === 0) continue;
          if (!storeImport(name, new TextEncoder().encode(entry.pem))) continue;
          fileOrigins.set(name, "batch inventory");
          imported.push(name);
        }
      } else if (files.has("inventory.csv")) {
        const lines = new TextDecoder().decode(files.get("inventory.csv")).split(/\r?\n/).filter(Boolean);
        for (const line of lines) {
          const [rawName, encoded] = line.split(",", 2);
          if (!encoded || rawName === "name") continue;
          const name = safeName(rawName.trim());
          if (!name) continue;
          try {
            const bytes = base64ToBytes(encoded.trim());
            if (splitPemCertificates(bytes).length === 0) continue;
            if (!storeImport(name, bytes)) continue;
            fileOrigins.set(name, "batch inventory");
            imported.push(name);
          } catch {
            continue;
          }
        }
      } else {
        throw new Error("add inventory.json or inventory.csv first");
      }
      if (imported.length === 0) throw new Error("no valid certificates found in inventory");
      const report = ["# Batch certificate import", "", `- Imported: ${imported.length}`, "", ...imported.map((name) => `- ${name}`)].join("\n") + "\n";
      files.set("inventory-import.md", new TextEncoder().encode(report));
      renderFiles();
      showResult("Batch certificate import", checksContent([
        { name: "Certificates imported", ok: true, detail: String(imported.length) },
        { name: "Inventory report", ok: true, detail: "inventory-import.md" },
      ]), "batch-import");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = `Batch import finished: ${imported.length} certificate(s).`;
      finishWorkflow("batch-import", true, "Batch import report is ready.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Batch import failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("batch-import", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runApproval() {
    sessionTouched = true;
    lastWorkflowCommands = ["openssl req -in request.csr -noout -verify", "openssl pkeyutl -sign -rawin -inkey key.pem -in approval.json -out approval.sig"];
    lastWorkflowLabel = "Create approval record";
    setRunning(true);
    beginWorkflow("approval", "Create approval record");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Creating signed approval record…";
    append("--- Approval record workflow ---");
    try {
      if (!files.has("request.csr") || !files.has("cert.pem") || !files.has("key.pem")) throw new Error("map request.csr, cert.pem, and key.pem first");
      const csrVerify = await runOpenSSL(["req", "-in", "request.csr", "-noout", "-verify"]);
      if (!csrVerify || csrVerify.code !== 0) throw new Error("CSR verification failed");
      const subject = (await runOpenSSL(["x509", "-in", "cert.pem", "-noout", "-subject"]))?.stdout.trim() || "unknown";
      const approval = {
        version: 1,
        type: "csr-approval",
        csrSha256: await sha256Hex(files.get("request.csr")),
        approverSubject: subject,
        approvedAt: new Date().toISOString(),
        note: "Local approval record; verify signer identity and ceremony policy independently.",
      };
      files.set("approval.json", new TextEncoder().encode(`${JSON.stringify(approval, null, 2)}\n`));
      let signed = await runOpenSSL(["pkeyutl", "-sign", "-rawin", "-inkey", "key.pem", "-in", "approval.json", "-out", "approval.sig"]);
      if (!signed || signed.code !== 0) signed = await runOpenSSL(["dgst", "-sha256", "-sign", "key.pem", "-out", "approval.sig", "approval.json"]);
      if (!signed || signed.code !== 0) throw new Error("approval signing failed");
      const signedFile = (signed.files || []).find((file) => file.name === "approval.sig");
      if (signedFile) files.set("approval.sig", signedFile.data);
      let verified = await runOpenSSL(["pkeyutl", "-verify", "-rawin", "-certin", "-inkey", "cert.pem", "-in", "approval.json", "-sigfile", "approval.sig"]);
      if (!verified || verified.code !== 0) {
        files.set("__approval-pub.pem", new TextEncoder().encode((await runOpenSSL(["x509", "-in", "cert.pem", "-pubkey", "-noout"]))?.stdout || ""));
        verified = await runOpenSSL(["dgst", "-sha256", "-verify", "__approval-pub.pem", "-signature", "approval.sig", "approval.json"]);
        files.delete("__approval-pub.pem");
      }
      if (!verified || verified.code !== 0) throw new Error(`approval signature verification failed (sign=${signed.code}, verify=${verified?.code}, ${verified?.stderr || ""})`);
      let secondApproved = false;
      if (files.has("approver2.pem") && files.has("approver2-key.pem")) {
        if (await publicKeyMaterial("cert.pem") === await publicKeyMaterial("approver2.pem")) throw new Error("second approver must use a distinct key");
        let second = await runOpenSSL(["pkeyutl", "-sign", "-rawin", "-inkey", "approver2-key.pem", "-in", "approval.json", "-out", "approval-2.sig"]);
        if (!second || second.code !== 0) second = await runOpenSSL(["dgst", "-sha256", "-sign", "approver2-key.pem", "-out", "approval-2.sig", "approval.json"]);
        if (!second || second.code !== 0) throw new Error("second approver signing failed");
        const secondFile = (second.files || []).find((file) => file.name === "approval-2.sig");
        if (secondFile) files.set("approval-2.sig", secondFile.data);
        if (!await verifyDetachedSignature("approval-2.sig", "approver2.pem", "approval.json")) throw new Error("second approver signature verification failed");
        secondApproved = true;
      }
      renderFiles();
      showResult("Create approval record", checksContent([
        { name: "CSR verified", ok: true, detail: approval.csrSha256 },
        { name: "Approver", ok: true, detail: subject },
        { name: "Approval signature verified", ok: true, detail: "approval.sig" },
        { name: "Second approver", ok: secondApproved, detail: secondApproved ? "approval-2.sig" : "not provided" },
      ]), "approval");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = secondApproved ? "Approval record created with two signatures." : "Approval record created and signed.";
      finishWorkflow("approval", true, workflowResult.textContent);
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Approval record failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("approval", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runRenewalMonitor() {
    sessionTouched = true;
    lastWorkflowCommands = ["openssl x509 -in <certificate> -noout -enddate"];
    lastWorkflowLabel = "Renewal monitor";
    setRunning(true);
    beginWorkflow("renewal-monitor", "Renewal monitor");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Scanning certificate expiry…";
    append("--- Renewal monitor workflow ---");
    try {
      const rows = [];
      for (const [name, bytes] of [...files.entries()].sort(([a], [b]) => a.localeCompare(b))) {
        if (isInternal(name)) continue;
        const kind = fileKind(name, bytes);
        if (kind !== "certificate" && kind !== "der") continue;
        const blocks = kind === "der" ? [bytes] : splitPemCertificates(bytes);
        for (let index = 0; index < blocks.length; index += 1) {
          const tempName = `__renewal-${index}.pem`;
          files.set(tempName, blocks[index]);
          const args = kind === "der" ? ["x509", "-inform", "DER", "-in", tempName, "-noout", "-enddate", "-subject"] : ["x509", "-in", tempName, "-noout", "-enddate", "-subject"];
          const result = await runOpenSSL(args);
          files.delete(tempName);
          if (!result || result.code !== 0) continue;
          const end = (result.stdout.match(/notAfter=(.+)/) || [])[1] || "";
          const subject = (result.stdout.match(/subject=(.+)/) || [])[1] || "";
          const expiry = end ? Date.parse(end) : NaN;
          const days = Number.isFinite(expiry) ? Math.ceil((expiry - Date.now()) / 86400000) : null;
          rows.push({ name: blocks.length > 1 ? `${name}#${index + 1}` : name, subject, notAfter: end, days });
        }
      }
      if (rows.length === 0) throw new Error("no readable certificates found");
      const expired = rows.filter((row) => row.days !== null && row.days < 0);
      const attention = rows.filter((row) => row.days !== null && row.days >= 0 && row.days <= 30);
      const report = [
        "# Renewal monitor", "",
        `- Certificates scanned: ${rows.length}`,
        `- Expired: ${expired.length}`,
        `- Expiring within 30 days: ${attention.length}`, "",
        "| File | Subject | Not After | Days |", "| --- | --- | --- | --- |",
        ...rows.map((row) => `| ${row.name} | ${row.subject} | ${row.notAfter} | ${row.days ?? "unknown"} |`),
      ].join("\n") + "\n";
      files.set("renewal-monitor.md", new TextEncoder().encode(report));
      files.set("renewal-monitor.json", new TextEncoder().encode(JSON.stringify({ generatedAt: new Date().toISOString(), certificates: rows }, null, 2) + "\n"));
      renderFiles();
      showResult("Renewal monitor", tableContent(["file", "subject", "not after", "days"], rows.map((row) => [row.name, row.subject, row.notAfter, String(row.days ?? "unknown")]), "Certificate expiry scan"), "renewal-monitor");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = `Renewal monitor finished: ${attention.length} certificate(s) within 30 days.`;
      finishWorkflow("renewal-monitor", true, "Renewal monitor report is ready.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Renewal monitor failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("renewal-monitor", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runTrustStore() {
    sessionTouched = true;
    lastWorkflowCommands = ["# trust-store.pem is generated locally from certificate blocks"];
    lastWorkflowLabel = "Build trust store";
    setRunning(true);
    beginWorkflow("trust-store", "Build trust store");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Building trust store…";
    append("--- Build trust store workflow ---");
    try {
      const entries = [...files.entries()].filter(([name, bytes]) => !isInternal(name) && ["certificate", "der"].includes(fileKind(name, bytes)));
      if (entries.length === 0) throw new Error("add at least one certificate");
      const blocks = [];
      const manifest = [];
      for (const [name, bytes] of entries) {
        if (fileKind(name, bytes) === "certificate") {
          const certs = splitPemCertificates(bytes);
          blocks.push(...certs);
          manifest.push({ file: name, certificates: certs.length });
        } else if (fileKind(name, bytes) === "der") {
          const temp = "__trust-der.pem";
          files.set(temp, bytes);
          const out = await runOpenSSL(["x509", "-inform", "DER", "-in", temp, "-out", temp + ".out"]);
          const pem = out && out.code === 0 ? (out.files || []).find((file) => file.name === temp + ".out")?.data : null;
          files.delete(temp);
          files.delete(temp + ".out");
          if (pem) { blocks.push(pem); manifest.push({ file: name, certificates: 1 }); }
        }
      }
      if (blocks.length === 0) throw new Error("no PEM certificates found; convert DER inputs first");
      const pem = new Uint8Array(blocks.reduce((sum, block) => sum + block.byteLength, 0));
      let offset = 0;
      for (const block of blocks) { pem.set(block, offset); offset += block.byteLength; }
      files.set("trust-store.pem", pem);
      files.set("trust-store.json", new TextEncoder().encode(JSON.stringify({ generatedAt: new Date().toISOString(), certificates: blocks.length, sources: manifest }, null, 2) + "\n"));
      renderFiles();
      showResult("Build trust store", checksContent([
        { name: "Certificates bundled", ok: true, detail: String(blocks.length) },
        { name: "Output", ok: true, detail: "trust-store.pem + trust-store.json" },
      ]), "trust-store");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = `Trust store built with ${blocks.length} certificate(s).`;
      finishWorkflow("trust-store", true, "Trust store outputs are listed under Files.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Trust store failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("trust-store", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runOcspVerify() {
    sessionTouched = true;
    lastWorkflowCommands = ["openssl ocsp -respin ocsp.resp -CAfile ca.pem -no_nonce -text", "openssl x509 -in cert.pem -noout -serial"];
    lastWorkflowLabel = "Verify OCSP response";
    setRunning(true);
    beginWorkflow("ocsp-verify", "Verify OCSP response");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Verifying OCSP response…";
    append("--- OCSP response verification workflow ---");
    try {
      if (!files.has("ocsp.resp") || !files.has("cert.pem") || !files.has("ca.pem")) throw new Error("map ocsp.resp, cert.pem, and ca.pem first");
      const result = await runOpenSSL(["ocsp", "-respin", "ocsp.resp", "-CAfile", "ca.pem", "-no_nonce", "-text"]);
      if (!result || result.code !== 0) throw new Error("OCSP response verification failed");
      const output = `${result.stdout || ""}\n${result.stderr || ""}`;
      if (!/Response verify OK/i.test(output)) throw new Error("OCSP response signer did not verify");
      const status = (/Cert Status:\s*([^\n]+)/i.exec(output) || /ocsp\.resp:\s*([^\n]+)/i.exec(output) || [])[1] || "unknown";
      const certSerial = ((await runOpenSSL(["x509", "-in", "cert.pem", "-noout", "-serial"]))?.stdout.match(/serial=([0-9A-F]+)/i) || [])[1] || "";
      const responseSerial = (output.match(/Serial Number:\s*([0-9A-F:]+)/i) || [])[1] || "";
      if (!responseSerial || responseSerial.replace(/:/g, "").toLowerCase() !== certSerial.toLowerCase()) throw new Error("OCSP response serial does not match cert.pem");
      const nextUpdate = (output.match(/Next Update:\s*([^\n]+)/i) || [])[1] || "";
      const next = nextUpdate ? Date.parse(nextUpdate) : NaN;
      if (!Number.isFinite(next) || next <= Date.now()) throw new Error("OCSP response freshness could not be established");
      const report = [
        "# OCSP response verification",
        "",
        `- Verified at: ${new Date().toISOString()}`,
        `- Response SHA-256: ${await sha256Hex(files.get("ocsp.resp"))}`,
        `- Response signer: verified against ca.pem`,
        `- Certificate status: ${status}`,
        "",
        "Local verification only. Check the responder policy and response freshness independently.",
      ].join("\n") + "\n";
      files.set("ocsp-verify.md", new TextEncoder().encode(report));
      renderFiles();
      showResult("Verify OCSP response", checksContent([
        { name: "Response signer verified", ok: true, detail: "ca.pem" },
        { name: "Certificate serial matches response", ok: true, detail: responseSerial || certSerial },
        { name: "Response is not expired", ok: true, detail: nextUpdate || "no Next Update" },
        { name: "Certificate status", ok: !/unknown|revoked/i.test(status), detail: status },
      ]), "ocsp-verify");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = "OCSP response verified. ocsp-verify.md is ready.";
      finishWorkflow("ocsp-verify", true, "OCSP response verification finished.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `OCSP response verification failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("ocsp-verify", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runWorkflow(name) {
    if (["cert-renew", "ca"].includes(name) && loadPolicy().requireDualApproval) {
      showToast("Dual-control policy requires an approval-bound CSR workflow for issuance.", true);
      return;
    }
    for (const [target, source] of mappedFrom) {
      if (files.has(source) && files.has(target)) files.set(target, files.get(source));
    }
    for (const output of workflowOutputs[name] || []) {
      if (mappedFrom.has(output)) unmapTarget(output);
    }
    if (running) return;
    const focusTarget = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const outputs = workflowManifest[name]?.outputs || [];
    const existingOutputs = outputs.filter((file) => files.has(file));
    if (existingOutputs.length > 0 && !await confirmDialog(`This workflow will overwrite existing file(s): ${existingOutputs.join(", ")}. Continue?`, { title: "Overwrite existing files", confirmText: "Overwrite", danger: true })) return;
    if (["pqc", "sign", "cms", "cms-encrypt", "hybrid-encrypt", "pqc-interop", "slh-dsa"].includes(name) && !files.has("message.txt")) {
      if (!("serviceWorker" in navigator)) offlineStatus.textContent = "Offline cache unavailable";
  if (window.matchMedia("(display-mode: standalone)").matches) installHint.hidden = true;

  writeLocalFile("message.txt", new TextEncoder().encode("hello from openssl-wasm\n"));
    }
    if (name === "csr-sign" && !files.has("leaf.ext")) {
      writeLocalFile(
        "leaf.ext",
        new TextEncoder().encode("basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=DNS:service.example\n"),
      );
    }
    if (name === "ca") {
      if (!files.has("leaf.ext")) {
        writeLocalFile(
          "leaf.ext",
          new TextEncoder().encode("basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=DNS:service.example\n"),
        );
      }
      if (!files.has("ca.cnf")) {
        writeLocalFile(
          "ca.cnf",
          new TextEncoder().encode("[ ca ]\ndefault_ca = CA_default\n[ CA_default ]\ndir = /work\ndatabase = /work/index.txt\nnew_certs_dir = /work\ncertificate = /work/ca.pem\nprivate_key = /work/ca-key.pem\nserial = /work/serial\ncrlnumber = /work/crlnumber\ndefault_md = sha256\ndefault_days = 30\ndefault_crl_days = 30\npolicy = policy_any\nunique_subject = no\n[ policy_any ]\ncommonName = supplied\n[ leaf_ext ]\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=DNS:service.example\n"),
        );
      }
      if (!files.has("index.txt")) writeLocalFile("index.txt", new TextEncoder().encode(""));
      if (!files.has("index.txt.attr")) writeLocalFile("index.txt.attr", new TextEncoder().encode("unique_subject = no\n"));
      if (!files.has("serial")) writeLocalFile("serial", new TextEncoder().encode("1000\n"));
      if (!files.has("crlnumber")) writeLocalFile("crlnumber", new TextEncoder().encode("1000\n"));
    }
    const password = passwordInput.value;
    const quoteToken = (value) => /^[A-Za-z0-9_./:=+-]+$/.test(value)
      ? value
      : `'${value.replace(/'/g, "'\\''")}'`;
    const secretCommand = (command, display, script) => ({ command, display, script: script || exportCommand(command) });
    const workflows = {
      pqc: [
        "genpkey -algorithm ML-KEM-768 -out mlkem.pem",
        "genpkey -algorithm ML-DSA-65 -out mldsa.pem",
        "pkey -in mlkem.pem -pubout -out mlkem.pub",
        "pkey -in mldsa.pem -pubout -out mldsa.pub",
        "asn1parse -in mlkem.pub",
        "pkeyutl -sign -inkey mldsa.pem -in message.txt -out message.sig",
        "pkeyutl -verify -pubin -inkey mldsa.pub -in message.txt -sigfile message.sig",
      ],
      csr: [
        "genpkey -algorithm ML-DSA-65 -out mldsa.pem",
        "req -new -key mldsa.pem -subj /CN=example.test -out request.csr",
        "x509 -req -in request.csr -signkey mldsa.pem -days 1 -out cert.pem",
        "x509 -in cert.pem -text -noout",
      ],
      convert: [
        "genpkey -algorithm ML-DSA-65 -out mldsa.pem",
        "req -new -key mldsa.pem -subj /CN=example.test -out request.csr",
        "x509 -req -in request.csr -signkey mldsa.pem -days 1 -out cert.pem",
        "x509 -in cert.pem -outform DER -out cert.der",
        "x509 -inform DER -in cert.der -text -noout",
        secretCommand(
          `pkcs12 -export -inkey mldsa.pem -in cert.pem -out bundle.p12 -passout ${quoteToken(`pass:${password}`)}`,
          "pkcs12 -export -inkey mldsa.pem -in cert.pem -out bundle.p12 -passout pass:******",
          'pkcs12 -export -inkey mldsa.pem -in cert.pem -out bundle.p12 -passout "pass:${OPENSSL_PASSWORD}"',
        ),
        secretCommand(
          `pkcs12 -in bundle.p12 -info -noout -passin ${quoteToken(`pass:${password}`)}`,
          "pkcs12 -in bundle.p12 -info -noout -passin pass:******",
          'pkcs12 -in bundle.p12 -info -noout -passin "pass:${OPENSSL_PASSWORD}"',
        ),
      ],
      sign: [
        "dgst -sha256 message.txt",
        "genpkey -algorithm ML-DSA-65 -out mldsa.pem",
        "pkey -in mldsa.pem -pubout -out mldsa.pub",
        "pkeyutl -sign -inkey mldsa.pem -in message.txt -out message.sig",
        "pkeyutl -verify -pubin -inkey mldsa.pub -in message.txt -sigfile message.sig",
      ],
      chain: [
        "genpkey -algorithm ML-DSA-65 -out mldsa.pem",
        "req -new -key mldsa.pem -subj /CN=example.test -out request.csr",
        "x509 -req -in request.csr -signkey mldsa.pem -days 1 -out cert.pem",
        "verify -CAfile cert.pem cert.pem",
      ],
      kem: [
        "genpkey -algorithm ML-KEM-768 -out mlkem.pem",
        "pkey -in mlkem.pem -pubout -out mlkem.pub",
        "pkeyutl -encap -inkey mlkem.pub -out ciphertext.bin -secret secret.enc",
        "pkeyutl -decap -inkey mlkem.pem -in ciphertext.bin -out secret.dec",
        "dgst -sha256 secret.enc",
        "dgst -sha256 secret.dec",
      ],
      cms: [
        "req -x509 -newkey rsa:2048 -nodes -keyout cms-key.pem -out cms-cert.pem -days 1 -subj /CN=example.test -quiet",
        "cms -sign -in message.txt -signer cms-cert.pem -inkey cms-key.pem -out message.p7s -nodetach -binary",
        "cms -verify -in message.p7s -inform SMIME -CAfile cms-cert.pem -out verified.txt -binary",
        "dgst -sha256 message.txt",
        "dgst -sha256 verified.txt",
      ],
      ca: [
        "genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out ca-key.pem",
        "req -x509 -new -key ca-key.pem -subj /CN=Local-Test-CA -days 365 -out ca.pem -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign,cRLSign -quiet",
        "genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out leaf-key.pem",
        "req -new -key leaf-key.pem -subj /CN=service.example -out leaf.csr -quiet",
        "ca -batch -config ca.cnf -in leaf.csr -out leaf.pem -extensions leaf_ext -days 30",
        "ca -revoke leaf.pem -config ca.cnf",
        "ca -gencrl -config ca.cnf -out ca.crl",
        "crl -in ca.crl -text -noout",
      ],
      "csr-sign": [
        "x509 -req -in request.csr -CA ca.pem -CAkey ca-key.pem -CAcreateserial -days 30 -extfile leaf.ext -out signed.pem",
        "verify -CAfile ca.pem signed.pem",
      ],
      "pqc-interop": [
        "genpkey -algorithm ML-KEM-768 -out matrix-kem.pem",
        "pkey -in matrix-kem.pem -pubout -out matrix-kem.pub",
        "pkeyutl -encap -inkey matrix-kem.pub -out matrix-kem.ciphertext -secret matrix-kem.secret",
        "pkeyutl -decap -inkey matrix-kem.pem -in matrix-kem.ciphertext -out matrix-kem.recovered",
        "genpkey -algorithm ML-DSA-65 -out matrix-mldsa.pem",
        "pkey -in matrix-mldsa.pem -pubout -out matrix-mldsa.pub",
        "pkeyutl -sign -inkey matrix-mldsa.pem -in message.txt -out matrix-mldsa.sig",
        "pkeyutl -verify -pubin -inkey matrix-mldsa.pub -in message.txt -sigfile matrix-mldsa.sig",
        "genpkey -algorithm SLH-DSA-SHA2-128s -out matrix-slhdsa.pem",
        "pkey -in matrix-slhdsa.pem -pubout -out matrix-slhdsa.pub",
        "pkeyutl -sign -inkey matrix-slhdsa.pem -in message.txt -out matrix-slhdsa.sig",
        "pkeyutl -verify -pubin -inkey matrix-slhdsa.pub -in message.txt -sigfile matrix-slhdsa.sig",
      ],
      "ocsp-request": [
        "ocsp -issuer ca.pem -cert cert.pem -reqout ocsp.req",
        "ocsp -reqin ocsp.req -text",
      ],
      "cert-renew": [
        "x509 -x509toreq -in cert.pem -signkey key.pem -copy_extensions copy -out renew.csr",
        "x509 -req -in renew.csr -CA ca.pem -CAkey ca-key.pem -CAcreateserial -copy_extensions copy -days 30 -out renewed.pem",
        "verify -CAfile ca.pem renewed.pem",
      ],
      "hybrid-encrypt": [
        "genpkey -algorithm ML-KEM-768 -out hybrid-key.pem",
        "pkey -in hybrid-key.pem -pubout -out hybrid.pub",
        "pkeyutl -encap -inkey hybrid.pub -out hybrid.ciphertext -secret hybrid.secret",
        "pkeyutl -decap -inkey hybrid-key.pem -in hybrid.ciphertext -out hybrid.recovered",
        "enc -aes-256-cbc -pbkdf2 -in message.txt -out message.hybrid.enc -pass file:hybrid.secret",
        "enc -d -aes-256-cbc -pbkdf2 -in message.hybrid.enc -out message.hybrid.dec -pass file:hybrid.recovered",
        "dgst -sha256 message.txt",
        "dgst -sha256 message.hybrid.dec",
      ],
      "slh-dsa": [
        "genpkey -algorithm SLH-DSA-SHA2-128s -out slhdsa.pem",
        "pkey -in slhdsa.pem -pubout -out slhdsa.pub",
        "pkeyutl -sign -inkey slhdsa.pem -in message.txt -out message.slh.sig",
        "pkeyutl -verify -pubin -inkey slhdsa.pub -in message.txt -sigfile message.slh.sig",
      ],
      "p12-tools": [],
      "cms-encrypt": [
        "req -x509 -newkey rsa:2048 -nodes -keyout cms-key.pem -out cms-cert.pem -days 1 -subj /CN=example.test -quiet",
        "cms -encrypt -binary -in message.txt -out message.p7m -recip cms-cert.pem -aes-256-cbc",
        "cms -decrypt -binary -in message.p7m -recip cms-cert.pem -inkey cms-key.pem -out decrypted.txt",
        "dgst -sha256 message.txt",
        "dgst -sha256 decrypted.txt",
      ],
    };
    if (name === "tls") {
      await runTlsWorkflow();
      return;
    }
    if (name === "ocsp-verify") {
      await runOcspVerify();
      return;
    }
    if (name === "cert-diff") {
      await runCertDiff();
      return;
    }
    if (name === "revocation") {
      await runRevocation();
      return;
    }
    if (name === "trust-store") {
      await runTrustStore();
      return;
    }
    if (name === "renewal-monitor") {
      await runRenewalMonitor();
      return;
    }
    if (name === "enrollment-handoff") {
      await runEnrollmentHandoff();
      return;
    }
    if (name === "ct-sct") {
      await runCtSct();
      return;
    }
    if (name === "batch-import") {
      await runBatchImport();
      return;
    }
    if (name === "approval") {
      await runApproval();
      return;
    }
    if (name === "inventory") {
      await runInventory();
      return;
    }
    if (name === "chain-builder") {
      await runChainBuilder();
      return;
    }
    if (name === "csr-review") {
      await runCsrReview();
      return;
    }
    if (name === "csr-sign") {
      await runCsrSign();
      return;
    }
    if (name === "chain-doctor") {
      await runChainDoctor();
      return;
    }
    if (name === "key-match") {
      await runKeyMatch();
      return;
    }
    if (name === "pqc-migration") {
      await runPqcMigration();
      return;
    }
    if (name === "cert-policy") {
      await runCertPolicy();
      return;
    }
    const commands = workflows[name];
    if (!commands) return;
    const labels = workflowLabels;
    sessionTouched = true;
    setRunning(true);
    beginWorkflow(name, labels[name]);
    lastWorkflowLabel = labels[name];
    lastWorkflowCommands = [];
    workflowResult.className = "workflow-result";
    workflowResult.textContent = `Running ${labels[name]}…`;
    append(`--- ${labels[name]} workflow ---`);
    try {
      if ((name === "convert" || name === "p12-tools") && !passwordInput.value.trim()) {
        throw new Error("enter a non-empty password before using PKCS#12");
      }
      if (name === "p12-tools") {
        const pass = passwordInput.value;
        const passArg = quoteToken(`pass:${pass}`);
        const scriptPass = '"pass:${OPENSSL_PASSWORD}"';
        commands.length = 0;
        commands.push(
          secretCommand(`pkcs12 -in bundle.p12 -nodes -passin ${passArg} -out bundle.pem`, "pkcs12 -in bundle.p12 -nodes -passin pass:****** -out bundle.pem", `pkcs12 -in bundle.p12 -nodes -passin ${scriptPass} -out bundle.pem`),
          secretCommand(`pkcs12 -in bundle.p12 -nocerts -nodes -passin ${passArg} -out split-key.pem`, "pkcs12 -in bundle.p12 -nocerts -nodes -passin pass:****** -out split-key.pem", `pkcs12 -in bundle.p12 -nocerts -nodes -passin ${scriptPass} -out split-key.pem`),
          secretCommand(`pkcs12 -in bundle.p12 -nokeys -clcerts -passin ${passArg} -out split-cert.pem`, "pkcs12 -in bundle.p12 -nokeys -clcerts -passin pass:****** -out split-cert.pem", `pkcs12 -in bundle.p12 -nokeys -clcerts -passin ${scriptPass} -out split-cert.pem`),
          secretCommand(`pkcs12 -in bundle.p12 -nokeys -cacerts -passin ${passArg} -out split-chain.pem`, "pkcs12 -in bundle.p12 -nokeys -cacerts -passin pass:****** -out split-chain.pem", `pkcs12 -in bundle.p12 -nokeys -cacerts -passin ${scriptPass} -out split-chain.pem`),
          {
            resolve: () => {
              const chain = files.get("split-chain.pem");
              const hasChain = Boolean(chain && new TextDecoder().decode(chain).includes("BEGIN CERTIFICATE"));
              const certfile = hasChain ? " -certfile split-chain.pem" : "";
              return secretCommand(
                `pkcs12 -export -inkey split-key.pem -in split-cert.pem${certfile} -out bundle-merged.p12 -passout ${passArg}`,
                `pkcs12 -export -inkey split-key.pem -in split-cert.pem${certfile} -out bundle-merged.p12 -passout pass:******`,
                `pkcs12 -export -inkey split-key.pem -in split-cert.pem${certfile} -out bundle-merged.p12 -passout ${scriptPass}`,
              );
            },
          },
        );
      }
      for (const originalStep of commands) {
        const step = typeof originalStep === "object" && typeof originalStep.resolve === "function" ? originalStep.resolve() : originalStep;
        const command = typeof step === "string" ? step : step.command;
        const display = typeof step === "string" ? redactSecrets(step) : step.display;
        lastWorkflowCommands.push(typeof step === "string" ? exportCommand(command) : step.script || exportCommand(command));
        const result = await runLine(command, { keepRunning: true, display });
        if (!result || result.code !== 0 || result.error) {
          throw new Error(`${display} failed${result ? ` with exit code ${result.code}` : ""}`);
        }
      }
      if (!["kem", "cms", "cms-encrypt", "ca"].includes(name)) {
        const outputs = (workflowOutputs[name] || []).filter((file) => files.has(file));
        showResult(labels[name], checksContent([
          { name: "Workflow completed", ok: true },
          { name: "Outputs", ok: outputs.length > 0, detail: outputs.join(", ") },
        ]), name);
      }
      if (name === "kem") {
        const same = bytesEqual(files.get("secret.enc"), files.get("secret.dec"));
        showResult("ML-KEM encapsulation", checksContent([
          { name: "Ciphertext generated", ok: files.has("ciphertext.bin") },
          { name: "Encapsulated secret recovered", ok: same, detail: same ? "secrets match" : "secrets differ" },
        ]), "kem");
        if (!same) throw new Error("decapsulated secret does not match");
      }
      if (name === "cms" || name === "cms-encrypt") {
        const recovered = name === "cms" ? files.get("verified.txt") : files.get("decrypted.txt");
        const same = bytesEqual(files.get("message.txt"), recovered);
        showResult(name === "cms" ? "CMS sign + verify" : "CMS encrypt/decrypt", checksContent([
          { name: "Recovered content matches", ok: same, detail: same ? "byte-identical" : "content differs" },
        ]), name);
        if (!same) throw new Error("recovered content does not match");
      }
      if (name === "ca") {
        const revocation = await runOpenSSL(["verify", "-crl_check", "-CAfile", "ca.pem", "-CRLfile", "ca.crl", "leaf.pem"]);
        const revoked = Boolean(revocation && revocation.code !== 0 && /revoked/i.test(revocation.stderr));
        const leafInfo = await runOpenSSL(["x509", "-in", "leaf.pem", "-noout", "-subject", "-issuer", "-serial", "-dates", "-ext", "subjectAltName"]);
        const field = (text, label) => (text.match(new RegExp(`^${label}=(.+)$`, "m")) || [])[1] || "";
        showResult("Local CA + CRL", checksContent([
          { name: "CA and leaf issued", ok: files.has("ca.pem") && files.has("leaf.pem") },
          { name: "Leaf subject", ok: Boolean(leafInfo && leafInfo.code === 0), detail: field(leafInfo?.stdout || "", "subject") },
          { name: "Leaf serial", ok: Boolean(leafInfo && leafInfo.code === 0), detail: field(leafInfo?.stdout || "", "serial") },
          { name: "Leaf revoked in CRL", ok: revoked, detail: revoked ? "verify -crl_check rejected leaf" : "revocation not detected" },
          { name: "CRL generated", ok: files.has("ca.crl"), detail: "ca.crl" },
        ]), "ca");
        if (!revoked) throw new Error("CRL did not reject the revoked leaf");
      }
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = `${labels[name]} finished. Generated files are listed under Files.`;
      finishWorkflow(name, true, "Finished. Outputs are listed under Files.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `${labels[name]} failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow(name, false, workflowResult.textContent);
    } finally {
      setRunning(false);
      if (focusTarget && !resultPanel.open) focusTarget.focus({ preventScroll: true });
    }
  }

  async function verifyDetachedSignature(signatureName, certName, dataName) {
    let result = await runOpenSSL(["pkeyutl", "-verify", "-rawin", "-certin", "-inkey", certName, "-in", dataName, "-sigfile", signatureName]);
    if (result && result.code === 0) return true;
    const pub = await runOpenSSL(["x509", "-in", certName, "-pubkey", "-noout"]);
    if (!pub || pub.code !== 0) return false;
    const pubName = "__verify-pub.pem";
    files.set(pubName, new TextEncoder().encode(pub.stdout || ""));
    result = await runOpenSSL(["dgst", "-sha256", "-verify", pubName, "-signature", signatureName, dataName]);
    files.delete(pubName);
    return Boolean(result && result.code === 0);
  }

  async function publicKeyMaterial(certName) {
    const result = await runOpenSSL(["x509", "-in", certName, "-pubkey", "-noout"]);
    if (!result || result.code !== 0) throw new Error(`could not read public key from ${certName}`);
    return result.stdout.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "").replace(/\s+/g, "");
  }

  async function enforceDualApproval() {
    if (!files.has("approval.json") || !files.has("approval.sig") || !files.has("approval-2.sig") || !files.has("approver2.pem")) {
      throw new Error("policy requires approval.json, approval.sig, approval-2.sig, and approver2.pem");
    }
    let approval;
    try { approval = JSON.parse(new TextDecoder().decode(files.get("approval.json"))); } catch { throw new Error("approval.json is invalid"); }
    if (approval.csrSha256 !== await sha256Hex(files.get("request.csr"))) throw new Error("approval does not match request.csr");
    if (await publicKeyMaterial("cert.pem") === await publicKeyMaterial("approver2.pem")) throw new Error("second approver must use a distinct key");
    if (!await verifyDetachedSignature("approval.sig", "cert.pem", "approval.json")) throw new Error("primary approval signature is invalid");
    if (!await verifyDetachedSignature("approval-2.sig", "approver2.pem", "approval.json")) throw new Error("second approval signature is invalid");
    append("Dual-control approval signatures verified.");
  }

  async function runCsrReview() {
    sessionTouched = true;
    lastWorkflowCommands = [
      "req -in request.csr -noout -verify",
      "req -in request.csr -noout -text",
      "dgst -sha256 request.csr",
    ];
    lastWorkflowLabel = "CSR ceremony review";
    setRunning(true);
    beginWorkflow("csr-review", "CSR ceremony review");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Reviewing CSR for ceremony approval…";
    append("--- CSR ceremony review workflow ---");
    try {
      if (!files.has("request.csr")) throw new Error("map an HSM-generated CSR to request.csr first");
      const verify = await runOpenSSL(["req", "-in", "request.csr", "-noout", "-verify"]);
      if (!verify || verify.code !== 0) throw new Error("CSR signature verification failed");
      const details = await runOpenSSL(["req", "-in", "request.csr", "-noout", "-text"]);
      if (!details || details.code !== 0) throw new Error("CSR inspection failed");
      const text = details.stdout || "";
      const field = (label) => (text.match(new RegExp(`^\\s*${label}:\\s*(.+)$`, "m")) || [])[1] || "unknown";
      const sans = [...text.matchAll(/DNS:([^,\n]+)/g)].map((match) => match[1].trim());
      const csrHash = await sha256Hex(files.get("request.csr"));
      const report = [
        "# CSR ceremony review",
        "",
        `- Reviewed at: ${new Date().toISOString()}`,
        `- CSR SHA-256: ${csrHash}`,
        `- Signature verification: PASS`,
        `- Subject: ${field("Subject")}`,
        `- Public key algorithm: ${field("Public Key Algorithm")}`,
        `- Signature algorithm: ${field("Signature Algorithm")}`,
        `- Requested SANs: ${sans.length ? sans.join(", ") : "none"}`,
        "",
        "No private key was imported or used by this review. Approve the CSR before",
        "issuing it with a mapped CA, or sign it in the external HSM ceremony.",
      ].join("\n") + "\n";
      files.set("csr-review.md", new TextEncoder().encode(report));
      renderFiles();
      showResult("CSR ceremony review", checksContent([
        { name: "CSR signature valid", ok: true },
        { name: "Public key algorithm", ok: true, detail: field("Public Key Algorithm") },
        { name: "Signature algorithm", ok: true, detail: field("Signature Algorithm") },
        { name: "Requested SANs", ok: sans.length > 0, detail: sans.length ? sans.join(", ") : "none requested" },
      ]), "csr-review");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = "CSR ceremony review finished. csr-review.md is ready.";
      finishWorkflow("csr-review", true, "Finished. Review report is listed under Files.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `CSR ceremony review failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("csr-review", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  async function runCsrSign() {
    sessionTouched = true;
    lastWorkflowCommands = ['openssl x509 -req -in request.csr -CA root.pem -CAkey key.pem -CAcreateserial -days 30 -extfile leaf.ext -out signed.pem', 'openssl verify -CAfile root.pem signed.pem'];
    lastWorkflowLabel = "Sign uploaded CSR";
    setRunning(true);
    beginWorkflow("csr-sign", "Sign uploaded CSR");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Signing uploaded CSR…";
    append("--- Sign uploaded CSR workflow ---");
    try {
      if (!files.has("request.csr")) throw new Error("map a CSR to request.csr first");
      const sanValues = (csrSanInput.value.trim() || "service.example").split(",").map((value) => value.trim()).filter(Boolean);
      if (sanValues.length === 0 || sanValues.some((value) => !/^[A-Za-z0-9*.-]+$/.test(value))) {
        throw new Error("CSR SAN must contain valid DNS names");
      }
      writeLocalFile(
        "leaf.ext",
        new TextEncoder().encode(`basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=${sanValues.map((value) => `DNS:${value}`).join(",")}\n`),
      );
      const caCert = files.has("ca.pem") ? "ca.pem" : (files.has("root.pem") ? "root.pem" : "chain.pem");
      const caKey = files.has("ca-key.pem") ? "ca-key.pem" : "key.pem";
      if (!files.has(caCert) || !files.has(caKey)) throw new Error(`map ${caCert} and ${caKey} first`);
      lastWorkflowCommands = [
        `openssl x509 -req -in request.csr -CA ${caCert} -CAkey ${caKey} -CAcreateserial -days 30 -extfile leaf.ext -out signed.pem`,
        `openssl verify -CAfile ${caCert} signed.pem`,
      ];
      const csrVerify = await runOpenSSL(["req", "-in", "request.csr", "-noout", "-verify"]);
      if (!csrVerify || csrVerify.code !== 0) throw new Error("CSR signature verification failed");
      if (loadPolicy().requireDualApproval) await enforceDualApproval();
      const issue = await runLine(`x509 -req -in request.csr -CA ${caCert} -CAkey ${caKey} -CAcreateserial -days 30 -extfile leaf.ext -out signed.pem`, { keepRunning: true });
      if (!issue || issue.code !== 0) throw new Error("CSR signing failed");
      const verify = await runOpenSSL(["verify", "-CAfile", caCert, "signed.pem"]);
      if (!verify || verify.code !== 0) throw new Error("signed certificate verification failed");
      const issued = await runOpenSSL(["x509", "-in", "signed.pem", "-noout", "-subject", "-issuer", "-serial", "-dates", "-ext", "subjectAltName", "-ext", "extendedKeyUsage"]);
      const field = (text, label) => (text.match(new RegExp(`^${label}=(.+)$`, "m")) || [])[1] || "";
      renderFiles();
      showResult("Uploaded CSR signing", checksContent([
        { name: "CSR signature valid", ok: true },
        { name: "Issued subject", ok: Boolean(issued && issued.code === 0), detail: field(issued?.stdout || "", "subject") },
        { name: "Issued serial", ok: Boolean(issued && issued.code === 0), detail: field(issued?.stdout || "", "serial") },
        { name: "Signed certificate verifies", ok: true, detail: caCert },
      ]), "csr-sign");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = "Sign uploaded CSR finished: signed.pem created and verified.";
      finishWorkflow("csr-sign", true, "Finished: signed.pem created and verified.");
    } catch (error) {
      files.delete("signed.pem");
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Sign uploaded CSR failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("csr-sign", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  function sanMatchesHost(sanText, hostname) {
    if (!hostname) return true;
    const target = hostname.trim().toLowerCase();
    for (const match of sanText.matchAll(/DNS:([^,\s]+)/g)) {
      const name = match[1].toLowerCase();
      if (name === target) return true;
      if (name.startsWith("*.") && target.endsWith(name.slice(1)) && target.split(".").length === name.split(".").length) return true;
    }
    for (const match of sanText.matchAll(/IP Address:([^,\s]+)/g)) {
      if (match[1].toLowerCase() === target) return true;
    }
    return false;
  }

  async function runTlsWorkflow() {
    lastWorkflowCommands = ['openssl x509 -in cert.pem -noout -subject -issuer -dates', 'openssl x509 -in cert.pem -noout -ext subjectAltName -ext extendedKeyUsage', 'openssl x509 -in cert.pem -pubkey -noout', 'openssl pkey -in key.pem -pubout', 'openssl verify -CAfile root.pem cert.pem'];
    lastWorkflowLabel = "TLS readiness check";
    setRunning(true);
    beginWorkflow("tls", "TLS readiness check");
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Checking TLS certificate readiness…";
    append("--- TLS readiness check workflow ---");
    const checks = [];
    try {
      for (const required of ["cert.pem", "key.pem"]) checks.push({ name: `${required} mapped`, ok: files.has(required) });
      const rootName = files.has("root.pem") ? "root.pem" : "chain.pem";
      checks.push({ name: "root/chain mapped", ok: files.has(rootName), detail: rootName });
      lastWorkflowCommands = [
        "openssl x509 -in cert.pem -noout -subject -issuer -dates",
        "openssl x509 -in cert.pem -noout -ext subjectAltName -ext extendedKeyUsage",
        "openssl x509 -in cert.pem -pubkey -noout",
        "openssl pkey -in key.pem -pubout",
        `openssl verify -CAfile ${rootName}${files.has("intermediate.pem") ? " -untrusted intermediate.pem" : ""} cert.pem`,
      ];
      if (checks.some((check) => !check.ok)) throw new Error("map a leaf certificate, private key, and root/chain first");
      const rootBlocks = splitPemCertificates(files.get(rootName));
      if (rootBlocks.length === 0) throw new Error("root/chain contains no PEM certificates");
      const rootIdentities = [];
      for (let index = 0; index < rootBlocks.length; index += 1) {
        const identity = await certificateIdentity(rootBlocks[index], `tls-root-${index}`);
        if (identity) rootIdentities.push(identity);
      }
      const rootEntry = rootIdentities.find((entry) => entry.subject === entry.issuer) || rootIdentities[0];
      if (!rootEntry) throw new Error("could not parse root/chain certificates");
      const untrustedParts = rootIdentities
        .filter((entry) => entry !== rootEntry)
        .map((entry) => entry.bytes);
      if (files.has("intermediate.pem")) untrustedParts.push(...splitPemCertificates(files.get("intermediate.pem")));
      const leafBlocks = splitPemCertificates(files.get("cert.pem"));
      if (leafBlocks.length === 0) throw new Error("leaf certificate is not PEM");
      const rootTemp = "__tls-root.pem";
      const leafTemp = "__tls-leaf.pem";
      const untrustedTemp = "__tls-untrusted.pem";
      files.set(rootTemp, rootEntry.bytes);
      files.set(leafTemp, leafBlocks[0]);
      const tempFiles = [rootTemp, leafTemp];
      if (untrustedParts.length) {
        const untrusted = new Uint8Array(untrustedParts.reduce((sum, part) => sum + part.byteLength, 0));
        let offset = 0;
        for (const part of untrustedParts) {
          untrusted.set(part, offset);
          offset += part.byteLength;
        }
        files.set(untrustedTemp, untrusted);
        tempFiles.push(untrustedTemp);
      }
      const rootSubject = rootEntry.subject;
      const rootIssuer = rootEntry.issuer;
      checks.push({ name: "Root is self-signed", ok: rootSubject === rootIssuer, detail: rootSubject });
      if (files.has("ca.crl")) {
        const crlCheck = await runOpenSSL(["crl", "-in", "ca.crl", "-CAfile", rootTemp, "-noout"]);
        if (!crlCheck || crlCheck.code !== 0) throw new Error("ca.crl does not verify against the mapped root");
        checks.push({ name: "CRL verifies against root", ok: true, detail: "ca.crl" });
      }
      const certPublic = await runOpenSSL(["x509", "-in", "cert.pem", "-pubkey", "-noout"]);
      const keyPublic = await runOpenSSL(["pkey", "-in", "key.pem", "-pubout"]);
      const inspect = await runOpenSSL(["x509", "-in", "cert.pem", "-noout", "-subject", "-issuer", "-dates"]);
      const text = await runOpenSSL(["x509", "-in", "cert.pem", "-noout", "-text"]);
      const san = await runOpenSSL(["x509", "-in", "cert.pem", "-noout", "-ext", "subjectAltName"]);
      const eku = await runOpenSSL(["x509", "-in", "cert.pem", "-noout", "-ext", "extendedKeyUsage"]);
      const verifyArgs = ["verify", "-CAfile", rootTemp];
      if (untrustedParts.length) verifyArgs.push("-untrusted", untrustedTemp);
      if (files.has("ca.crl")) verifyArgs.push("-CRLfile", "ca.crl", "-crl_check");
      verifyArgs.push(leafTemp);
      const chain = await runOpenSSL(verifyArgs);
      for (const name of tempFiles) files.delete(name);
      if (!certPublic || !keyPublic || certPublic.code !== 0 || keyPublic.code !== 0) {
        throw new Error("unable to read certificate/key public material");
      }
      const normalize = (value) => value.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "").replace(/\s+/g, "");
      checks.push({ name: "Certificate and key match", ok: normalize(certPublic.stdout) === normalize(keyPublic.stdout) });
      const chainDetail = chain && chain.code !== 0
        ? (/revoked/i.test(chain.stderr) ? "revoked by ca.crl" : "verification failed")
        : (files.has("ca.crl") ? "CRL checked" : "CRL not supplied");
      checks.push({ name: "Certificate chain verifies", ok: Boolean(chain && chain.code === 0), detail: chainDetail });
      checks.push({ name: "Subject Alternative Name present", ok: Boolean(san && san.code === 0 && /DNS:|IP Address:/.test(san.stdout)), detail: "SAN" });
      const tlsHost = tlsHostInput.value.trim();
      if (tlsHost) {
        checks.push({ name: `SAN matches ${tlsHost}`, ok: Boolean(san && san.code === 0 && sanMatchesHost(san.stdout, tlsHost)), detail: "hostname" });
      }
      checks.push({ name: "Extended Key Usage permits serverAuth", ok: !eku || eku.code !== 0 || !/Extended Key Usage:/i.test(eku.stdout) || /TLS Web Server Authentication|serverAuth/.test(eku.stdout), detail: eku && eku.code === 0 ? ( /Extended Key Usage:/i.test(eku.stdout) ? "serverAuth" : "not restricted") : "not restricted" });
      if (!inspect || inspect.code !== 0) throw new Error("certificate inspection failed");
      const notBefore = /notBefore=(.+)/.exec(inspect.stdout);
      const notAfter = /notAfter=(.+)/.exec(inspect.stdout);
      const starts = notBefore ? Date.parse(notBefore[1]) : NaN;
      const expires = notAfter ? Date.parse(notAfter[1]) : NaN;
      checks.push({ name: "Certificate is within validity", ok: Number.isFinite(starts) && Number.isFinite(expires) && starts <= Date.now() && expires > Date.now(), detail: notAfter ? `until ${notAfter[1]}` : "unknown" });
      checks.push({ name: "Certificate is not a CA", ok: Boolean(text && text.code === 0 && !/CA:TRUE/.test(text.stdout)), detail: "basicConstraints" });
      const failures = checks.filter((check) => !check.ok);
      if (failures.length) throw new Error(failures.map((check) => check.name).join(", "));
      showResult("TLS readiness", checksContent(checks), "tls");
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = "TLS readiness passed: key match, SAN/EKU present, chain verified.";
      finishWorkflow("tls", true, "TLS readiness passed.");
      append("TLS readiness passed: key match, SAN/EKU present, chain verified.");
    } catch (error) {
      if (checks.length) showResult("TLS readiness", checksContent(checks), "tls");
      else showResult("TLS readiness", document.createTextNode(error instanceof Error ? error.message : String(error)), "tls");
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `TLS readiness failed: ${error instanceof Error ? error.message : String(error)}`;
      finishWorkflow("tls", false, workflowResult.textContent);
    } finally {
      setRunning(false);
    }
  }

  function showHelp() {
    append([
      "Commands:",
      "  version                         show the OpenSSL version",
      "  help                            show this help",
      "  ls                              list virtual files",
      "  cat FILE                        print a text file",
      "  rm FILE                         remove a file",
      "  download FILE                   download a file",
      "  upload                          open the file picker",
      "  reset                           remove all virtual files",
      "  clear                           clear this terminal",
      "  openssl ...                     run an OpenSSL command",
      "",
      "All commands use the OpenSSL CLI; `openssl` prefix is optional.",
      "Each command gets a fresh OpenSSL instance. Relative paths use /work.",
      "Network commands, engines, hardware tokens, and interactive TTY prompts are unavailable.",
    ].join("\n"));
  }

  async function runLine(rawLine, options = {}) {
    const line = rawLine.trim();
    if (!line) return;
    if (!options.keepRunning && !running) invalidateResults("Previous result cleared by a new command.");
    append(options.display || redactSecrets(line), "command");
    let tokens;
    try {
      tokens = tokenize(line);
    } catch (error) {
      append(`error: ${error instanceof Error ? error.message : String(error)}`, "error");
      return;
    }
    if (tokens[0] === "openssl") tokens.shift();
    if (tokens.length === 0) return;

    const command = tokens[0].toLowerCase();
    if (command === "help") {
      showHelp();
      return;
    }
    if (command === "clear") {
      terminal.textContent = "";
      return;
    }
    if (command === "ls") {
      if (files.size === 0) append("No files");
      else append([...files.keys()].sort().join("\n"));
      return;
    }
    if (command === "cat") {
      const name = safeName(tokens[1]);
      if (!name || !files.has(name)) {
        append(`No such file: ${tokens[1] || "(missing)"}`, "error");
        return;
      }
      if (fileKind(name, files.get(name)) === "key" &&
          !await confirmDialog("This file contains private key material. Display it anyway?", { title: "Display private key", confirmText: "Display", danger: true })) return;
      append(new TextDecoder().decode(files.get(name)));
      return;
    }
    if (command === "rm") {
      const name = safeName(tokens[1]);
      if (!name || !files.delete(name)) {
        append(`No such file: ${tokens[1] || "(missing)"}`, "error");
      } else {
        fileOrigins.delete(name);
        for (const [target, source] of mappedFrom) {
          if (target === name || source === name) {
            mappedFrom.delete(target);
            mappingBackups.delete(target);
            if (source === name) files.delete(target);
          }
        }
        invalidateResults(`Removed ${name}.`);
        renderFiles();
        append(`Removed ${name}`);
      }
      return;
    }
    if (command === "download") {
      if (tokens[1]) downloadFile(tokens[1]);
      else if (files.size === 1) downloadFile([...files.keys()][0]);
      else append("Usage: download FILE");
      return;
    }
    if (command === "upload") {
      fileInput.click();
      return;
    }
    if (command === "reset") {
      void resetWorkspace(true);
      return;
    }
    return openSSL(tokens, options);
  }

  async function resetWorkspace(confirmFirst) {
    if (confirmFirst && !await confirmDialog("Remove all files and clear terminal output?", { title: "Reset workspace", confirmText: "Reset", danger: true })) return;
    files.clear();
    clearMappings();
    fileOrigins.clear();
    sessionTouched = false;
    history.length = 0;
    historyIndex = 0;
    resultHistory.length = 0;
    renderHistory();
    passwordInput.value = "";
    terminal.textContent = "";
    workflowResult.textContent = "";
    workflowResult.className = "workflow-result";
    if (resultPanel.open) resultPanel.close();
    resultBody.textContent = "";
    fileResult.hidden = true;
    lastWorkflowName = "";
    lastWorkflowCommands = [];
    lastWorkflowLabel = "";
    for (const [name] of cardStatuses) setCardStatus(name, "", "");
    renderFiles();
    append("Removed all files and cleared the terminal.");
    focusCommand();
  }

  function bytesToBase64(bytes) {
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return btoa(binary);
  }

  function base64ToBytes(value) {
    const binary = atob(value);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  }

  async function workspaceKey(password, salt, iterations = 150000) {
    const material = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations },
      material,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  }

  function askDialog({ title, message, confirmText = "Continue", input = null, danger = false }) {
    return new Promise((resolve) => {
      appDialogTitle.textContent = title;
      appDialogMessage.textContent = message;
      appDialogConfirm.textContent = confirmText;
      appDialogConfirm.className = danger ? "danger" : "";
      appDialogLabel.hidden = !input;
      appDialogLabel.textContent = input || "";
      appDialogInput.hidden = !input;
      appDialogInput.type = input && /password/i.test(input) ? "password" : "text";
      appDialogInput.value = "";
      appDialog.returnValue = "";
      const onClose = () => {
        appDialog.removeEventListener("close", onClose);
        resolve(appDialog.returnValue === "confirm" ? (input ? appDialogInput.value : true) : null);
      };
      appDialog.addEventListener("close", onClose);
      appDialog.showModal();
      (input ? appDialogInput : (danger ? appDialogCancel : appDialogConfirm)).focus();
    });
  }

  async function confirmDialog(message, options = {}) {
    return (await askDialog({ title: options.title || "Confirm", message, confirmText: options.confirmText || "Continue", danger: options.danger })) === true;
  }

  async function promptDialog(message, options = {}) {
    return askDialog({ title: options.title || "Enter value", message, confirmText: options.confirmText || "Continue", input: options.label || "Value" });
  }

  function askWorkspacePassword(title) {
    return new Promise((resolve) => {
      workspaceDialogTitle.textContent = title;
      workspacePassword.value = "";
      workspaceDialog.returnValue = "";
      const onClose = () => {
        workspaceDialog.removeEventListener("close", onClose);
        resolve(workspaceDialog.returnValue === "confirm" ? workspacePassword.value : null);
      };
      workspaceDialog.addEventListener("close", onClose);
      const confirmButton = document.getElementById("workspace-confirm");
      confirmButton.addEventListener("click", () => { workspaceDialog.returnValue = "confirm"; }, { once: true });
      workspaceDialog.showModal();
      workspacePassword.focus();
    });
  }

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function createTar(entries) {
    const chunks = [];
    const encoder = new TextEncoder();
    const pad = (size) => (512 - (size % 512)) % 512;
    let truncated = 0;
    const splitName = (name) => {
      if (name.length <= 100) return { name, prefix: "" };
      for (let index = name.lastIndexOf("/"); index > 0; index = name.lastIndexOf("/", index - 1)) {
        const prefix = name.slice(0, index);
        const suffix = name.slice(index + 1);
        if (prefix.length <= 155 && suffix.length <= 100) return { prefix, name: suffix };
      }
      truncated += 1;
      return { name: name.slice(-100), prefix: "" };
    };
    for (const [name, bytes] of entries) {
      const parts = splitName(name);
      const header = new Uint8Array(512);
      const write = (offset, value, length) => {
        const encoded = encoder.encode(value);
        header.set(encoded.slice(0, length), offset);
      };
      write(0, parts.name, 100);
      write(100, "0000644\0", 8);
      write(108, "0000000\0", 8);
      write(116, "0000000\0", 8);
      write(124, `${bytes.byteLength.toString(8).padStart(11, "0")}\0`, 12);
      write(136, `${Math.floor(Date.now() / 1000).toString(8).padStart(11, "0")}\0`, 12);
      write(148, "        ", 8);
      write(156, "0", 1);
      write(257, "ustar\0", 6);
      write(263, "00", 2);
      write(345, parts.prefix, 155);
      let checksum = 0;
      for (const byte of header) checksum += byte;
      write(148, `${checksum.toString(8).padStart(6, "0")}\0 `, 8);
      chunks.push(header, bytes, new Uint8Array(pad(bytes.byteLength)));
    }
    chunks.push(new Uint8Array(1024));
    return { blob: new Blob(chunks, { type: "application/x-tar" }), truncated };
  }

  async function exportWorkspace() {
    const password = await promptDialog("Enter a password for the encrypted workspace export.", { title: "Encrypt workspace", label: "Password", confirmText: "Encrypt" });
    if (!password) return;
    try {
      const plaintext = JSON.stringify({
        version: 2,
        exportedAt: new Date().toISOString(),
        mappings: [...mappedFrom.entries()],
        files: [...files.entries()]
          .map(([name, bytes]) => ({ name, data: bytesToBase64(bytes) })),
      });
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await workspaceKey(password, salt);
      const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plaintext)));
      const payload = {
        version: 2,
        encrypted: true,
        kdf: "PBKDF2-SHA256",
        iterations: 150000,
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        data: bytesToBase64(encrypted),
      };
      downloadBlob(new Blob([JSON.stringify(payload)], { type: "application/json" }), "openssl-workspace.json");
      showFileResult("Encrypted workspace exported. Store the password separately.");
    } catch (error) {
      showFileResult(error instanceof Error ? error.message : String(error), true);
    }
  }

  function workspaceDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("openssl-wasm", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("workspace");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function workspaceStore(mode) {
    const db = await workspaceDb();
    return db.transaction("workspace", mode).objectStore("workspace");
  }

  async function saveWorkspaceToBrowser() {
    const password = await promptDialog("Enter a password to save an encrypted copy in this browser.", { title: "Save workspace", label: "Password", confirmText: "Save" });
    if (!password) return;
    try {
      const plaintext = {
        version: 2,
        exportedAt: new Date().toISOString(),
        mappings: [...mappedFrom.entries()],
        files: [...files.entries()].filter(([name]) => !isInternal(name) && !isMappedSource(name)).map(([name, bytes]) => ({ name, data: bytesToBase64(bytes) })),
      };
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await workspaceKey(password, salt);
      const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(plaintext))));
      const payload = { version: 2, encrypted: true, salt: bytesToBase64(salt), iv: bytesToBase64(iv), data: bytesToBase64(data) };
      if (new Blob([JSON.stringify(payload)]).size > 20 * 1024 * 1024) throw new Error("workspace is too large for browser storage");
      const store = await workspaceStore("readwrite");
      await new Promise((resolve, reject) => {
        const request = store.put(payload, "default");
        request.onsuccess = resolve;
        request.onerror = () => reject(request.error);
      });
      showFileResult("Encrypted workspace saved in this browser.");
      showToast("Encrypted workspace saved in this browser.");
    } catch (error) {
      showFileResult(error instanceof Error ? error.message : String(error), true);
    }
  }

  async function restoreWorkspaceFromBrowser() {
    let stored;
    try {
      const store = await workspaceStore("readonly");
      stored = await new Promise((resolve, reject) => {
        const request = store.get("default");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } catch (error) {
      showFileResult(error instanceof Error ? error.message : String(error), true);
      return;
    }
    if (!stored) return showFileResult("No saved workspace found in this browser.", true);
    const password = await promptDialog("Enter the password for the saved workspace.", { title: "Restore workspace", label: "Password", confirmText: "Restore" });
    if (!password) return;
    try {
      const payload = stored;
      const key = await workspaceKey(password, base64ToBytes(payload.salt), payload.iterations || 150000);
      const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(payload.iv) }, key, base64ToBytes(payload.data));
      const workspace = JSON.parse(new TextDecoder().decode(plaintext));
      if (!Array.isArray(workspace.files)) throw new Error("invalid saved workspace");
      if (files.size && !await confirmDialog("Restoring replaces the current workspace. Continue?", { title: "Replace workspace", confirmText: "Restore", danger: true })) return;
      files.clear();
      clearMappings();
      fileOrigins.clear();
      for (const entry of workspace.files) {
        const name = safeName(entry.name);
        if (!name) continue;
        files.set(name, base64ToBytes(entry.data));
        fileOrigins.set(name, "saved in browser");
      }
      for (const [target, source] of workspace.mappings || []) {
        const safeTarget = safeName(target);
        const safeSource = safeName(source);
        if (safeTarget && safeSource && files.has(safeTarget) && files.has(safeSource)) mappedFrom.set(safeTarget, safeSource);
      }
      sessionTouched = true;
      invalidateResults("Saved workspace restored.");
      renderFiles();
      showFileResult("Saved workspace restored.");
    } catch (error) {
      showFileResult(error?.name === "OperationError" ? "Incorrect password or invalid saved workspace." : (error instanceof Error ? error.message : String(error)), true);
    }
  }

  async function importWorkspace(file) {
    if (!file) return;
    try {
      let payload = JSON.parse(await file.text());
      if (payload.encrypted) {
        const password = await askWorkspacePassword("Enter the workspace export password");
        if (!password) return;
        const salt = base64ToBytes(payload.salt);
        const iv = base64ToBytes(payload.iv);
        const iterations = Number(payload.iterations || 150000);
        if (!Number.isInteger(iterations) || iterations < 1000 || iterations > 1000000) throw new Error("invalid workspace KDF parameters");
        const key = await workspaceKey(password, salt, iterations);
        const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, base64ToBytes(payload.data));
        payload = JSON.parse(new TextDecoder().decode(decrypted));
      } else if (!await confirmDialog("This is an unencrypted workspace containing private keys. Import it?", { title: "Unencrypted workspace", confirmText: "Import", danger: true })) {
        return;
      }
      if (!Array.isArray(payload.files)) throw new Error("invalid workspace");
      const imported = new Map();
      let total = 0;
      for (const entry of payload.files) {
        const name = safeName(entry.name);
        if (!name || typeof entry.data !== "string") continue;
        const bytes = base64ToBytes(entry.data);
        if (bytes.length > maxFileBytes || total + bytes.length > maxTotalBytes) {
          throw new Error("workspace exceeds the file size limits");
        }
        total += bytes.length;
        imported.set(name, bytes);
      }
      if (!await confirmDialog(`Importing ${imported.size} valid file(s), ${formatBytes(total)}, replaces all current files. Continue?`, { title: "Import workspace", confirmText: "Import", danger: true })) return;
      files.clear();
      clearMappings();
      fileOrigins.clear();
      for (const [name, bytes] of imported) { files.set(name, bytes); fileOrigins.set(name, "imported"); }
      for (const [target, source] of payload.mappings || []) {
        const safeTarget = safeName(target);
        const safeSource = safeName(source);
        if (safeTarget && safeSource && files.has(safeTarget) && files.has(safeSource)) mappedFrom.set(safeTarget, safeSource);
      }
      sessionTouched = true;
      invalidateResults("Workspace imported; previous results cleared.");
      renderFiles();
      showFileResult(`Imported ${files.size} file(s). Treat the contents as sensitive.`);
    } catch (error) {
      showFileResult(error?.name === "OperationError" ? "Incorrect password or invalid workspace." : (error instanceof Error ? error.message : String(error)), true);
    }
  }

  function commandFormButton() {
    return document.querySelector("#command-form button[type=submit]");
  }

  async function submit(line) {
    if (running) return;
    const focusBefore = document.activeElement;
    const value = line ?? input.value;
    input.value = "";
    if (value.trim()) {
      history.push(redactSecrets(value.trim()));
      historyIndex = history.length;
    }
    try {
      await runLine(value);
    } finally {
      if (!running && (focusBefore === input || focusBefore === commandFormButton())) input.focus({ preventScroll: true });
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void submit();
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (historyIndex > 0) historyIndex -= 1;
      input.value = history[historyIndex] || "";
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (historyIndex < history.length) historyIndex += 1;
      input.value = history[historyIndex] || "";
    }
  });

  function firstMissingSetup(name) {
    if (name === "tls") {
      if (!files.has("cert.pem")) return ["map-cert", "cert.pem"];
      if (!files.has("key.pem")) return ["map-key", "key.pem"];
      if (!files.has("root.pem") && !files.has("chain.pem")) return ["map-root", "root.pem or chain.pem"];
    }
    if (name === "chain-builder") {
      if (!files.has("cert.pem")) return ["map-cert", "cert.pem"];
      if (!files.has("root.pem") && !files.has("chain.pem") && !files.has("intermediate.pem")) return ["map-root", "root.pem or chain.pem"];
    }
    if (name === "csr-review" && !files.has("request.csr")) return ["map-csr", "request.csr"];
    if (name === "csr-sign") {
      if (!files.has("request.csr")) return ["map-csr", "request.csr"];
      if (!files.has("ca.pem") && !files.has("root.pem") && !files.has("chain.pem")) return ["map-root", "root.pem or chain.pem"];
      if (!files.has("ca-key.pem") && !files.has("key.pem")) return ["map-ca-key", "ca-key.pem or key.pem"];
    }
    if (name === "inventory" && !files.has("cert.pem")) return ["setup-open-files", "a certificate file"];
    if ((name === "pqc-migration" || name === "cert-policy") && ![...files.entries()].some(([file, bytes]) => ["certificate", "der"].includes(fileKind(file, bytes)))) return ["setup-open-files", "a certificate file"];
    if (name === "key-match") return files.has("cert.pem") ? ["map-key", "key.pem"] : ["map-cert", "cert.pem"];
    if (name === "p12-tools") return files.has("bundle.p12") ? ["password", "bundle password"] : ["map-p12", "bundle.p12"];
    if (name === "chain-doctor") return files.has("cert.pem") ? ["map-root", "root/chain"] : ["map-cert", "cert.pem"];
    if (name === "ocsp-request") {
      if (!files.has("cert.pem")) return ["map-cert", "cert.pem"];
      if (!files.has("ca.pem")) return ["map-ca", "issuer ca.pem"];
    }
    if (name === "ocsp-verify") {
      if (!files.has("ocsp.resp")) return ["map-response", "OCSP response"];
      if (!files.has("cert.pem")) return ["map-cert", "cert.pem"];
      if (!files.has("ca.pem")) return ["map-ca", "issuer ca.pem"];
    }
    if (name === "cert-diff") {
      if (!files.has("old.pem")) return ["map-old", "old.pem"];
      if (!files.has("new.pem")) return ["map-new", "new.pem"];
    }
    if (name === "revocation") {
      if (!files.has("cert.pem")) return ["map-cert", "cert.pem"];
      if (!files.has("ca.pem")) return ["map-ca", "issuer ca.pem"];
      if (!files.has("ca.crl") && !files.has("ocsp.resp")) return ["map-crl", "CRL or OCSP response"];
    }
    if ((name === "trust-store" || name === "renewal-monitor") && ![...files.entries()].some(([file, bytes]) => ["certificate", "der"].includes(fileKind(file, bytes)))) return ["setup-open-files", "a certificate file"];
    if (name === "batch-import" && !files.has("inventory.json") && !(files.has("inventory.csv") && new TextDecoder().decode(files.get("inventory.csv")).trimStart().startsWith("name,"))) return ["setup-open-files", "inventory.json or name,base64 CSV"];
    if (name === "approval") {
      if (!files.has("request.csr")) return ["map-csr", "request.csr"];
      if (!files.has("cert.pem")) return ["map-cert", "cert.pem"];
      if (!files.has("key.pem")) return ["map-key", "key.pem"];
    }
    if (name === "enrollment-handoff" && !files.has("request.csr")) return ["map-csr", "request.csr"];
    if (name === "ct-sct" && !files.has("cert.pem")) return ["map-cert", "cert.pem"];
    if (name === "cert-renew") {
      if (!files.has("cert.pem")) return ["map-cert", "cert.pem"];
      if (!files.has("key.pem")) return ["map-key", "key.pem"];
      if (!files.has("ca.pem")) return ["map-ca", "CA certificate"];
      if (!files.has("ca-key.pem")) return ["map-ca-key", "CA private key"];
    }
    if (name === "convert" && !passwordInput.value.trim()) return ["password", "bundle password"];
    return ["upload-button", "the required inputs"];
  }

  function openSetup(name = "", message = "", focusTarget = "password") {
    if (setupDialog.open) setupDialog.close();
    setupDialogTitle.textContent = name ? `Set up ${workflowLabels[name] || name}` : "Set up workflow inputs";
    setupDialogMessage.textContent = message || "Map files and enter optional workflow values.";
    setupDialog.showModal();
    document.getElementById(focusTarget)?.focus({ preventScroll: true });
  }

  for (const button of workflowButtons) {
    button.addEventListener("click", () => {
      if (button.dataset.blocked) {
        const [focusTarget, missingName] = firstMissingSetup(button.dataset.workflow);
        openSetup(button.dataset.workflow, `Missing ${missingName}.`, focusTarget);
        return;
      }
      void runWorkflow(button.dataset.workflow);
    });
  }
  for (const select of mapSelects) {
    select.addEventListener("change", () => void applyMapping(select));
  }

  function showTab(name, focus = true) {
    const target = tabButtons.find((button) => button.id === `tab-${name}`);
    if (!target) return;
  for (const button of tabButtons) {
      const active = button === target;
      button.setAttribute("aria-selected", active ? "true" : "false");
      button.tabIndex = active ? 0 : -1;
    }
    for (const panel of tabPanels) panel.hidden = panel.id !== `panel-${name}`;
    if (name === "console") document.getElementById("console-indicator").hidden = true;
    if (location.hash !== `#${name}`) window.history.replaceState(null, "", `#${name}`);
    if (focus) target.focus({ preventScroll: true });
  }

  function updateTabCounts() {
    if (workflowCount) {
      const ready = workflowButtons.filter((button) => !button.dataset.blocked).length;
      workflowCount.textContent = `· ${ready} of ${workflowButtons.length} ready`;
    }
    if (fileCount) {
      const count = [...files.keys()].filter((name) => !isInternal(name)).length;
      fileCount.textContent = `· ${count}`;
    }
  }

  function openFileInFiles(name) {
    if (!files.has(name)) return;
    if (resultPanel.open) resultPanel.close();
    showTab("files");
    fileSearch.value = "";
    fileFilter.value = "";
    renderFiles();
    const row = fileList.querySelector(`[data-file="${CSS.escape(name)}"]`);
    row?.scrollIntoView({ block: "center" });
    row?.classList.add("selected");
    row?.querySelector("button")?.focus({ preventScroll: true });
    setTimeout(() => row?.classList.remove("selected"), 2000);
  }

  resultBackButton.addEventListener("click", () => {
    if (resultPanel.open) resultPanel.close();
    showTab("workflows");
    const card = lastWorkflowName ? document.querySelector(`[data-workflow="${lastWorkflowName}"]`)?.closest(".workflow-card") : null;
    card?.scrollIntoView({ block: "center" });
    card?.querySelector("[data-workflow]")?.focus({ preventScroll: true });
  });
  downloadHistoryButton.addEventListener("click", async () => {
    await evidenceQueue;
    downloadBlob(new Blob([JSON.stringify({ generatedAt: new Date().toISOString(), entryCount: resultHistory.length, headHash: resultHistory[0]?.hash || "", results: resultHistory }, null, 2)], { type: "application/json" }), "openssl-wasm-evidence.json");
  });
  resultRedactedButton.addEventListener("click", () => {
    const report = [
      `# ${lastWorkflowLabel || "OpenSSL workflow"} shareable summary`,
      `OpenSSL: ${versionSelect.options[versionSelect.selectedIndex].textContent}`,
      `Workflow: ${lastWorkflowName || "unknown"}`,
      `Generated: ${new Date().toISOString()}`,
      "",
      "This summary omits file names, commands, and key material.",
      "",
      resultBody.textContent
        .replace(/[A-Za-z0-9_.-]+\.(?:pem|der|p12|crt|cer|csr|crl|json|md|txt|sig|p7s)/gi, "<file>")
        .replace(/\b(?:CN|C|O|OU|L|ST|DC|emailAddress)\s*=\s*[^,\n]+/gi, "<subject-attribute>")
        .replace(/(?:DNS|IP Address):[^,\n]+/gi, "<identifier>")
        .replace(/\b(?:[0-9A-F]{2}:){5,}[0-9A-F]{2}\b/gi, "<serial>")
        .replace(/\b(?:(?:\d{1,3})\.){3}\d{1,3}\b/g, "<ip>")
        .replace(/SHA(?:2-)?256 Fingerprint=\S+/gi, "SHA256 Fingerprint=<redacted>")
        .replace(/\b(?:Not Before|Not After)\s*:\s*[^\n]+/gi, "<validity>")
        .trim(),
    ].join("\n") + "\n";
    downloadBlob(new Blob([report], { type: "text/markdown" }), `${(lastWorkflowLabel || "openssl-workflow").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-shareable.md`);
  });
  resultVerifyEvidenceButton.addEventListener("click", async () => {
    if (running) return;
    if (!files.has("evidence.md") || !files.has("evidence.sig") || !files.has("cert.pem")) {
      showFileResult("Evidence signature verification failed: evidence.md, evidence.sig, and cert.pem are required.", true);
      showToast("Evidence signature verification failed: required files are missing.", true);
      return;
    }
    setRunning(true);
    try {
      if (!await verifyDetachedSignature("evidence.sig", "cert.pem", "evidence.md")) throw new Error("Evidence signature verification failed");
      showFileResult("Evidence signature verified.");
      showToast("Evidence signature verified.");
    } catch (error) {
      showFileResult(error instanceof Error ? error.message : String(error), true);
      showToast(error instanceof Error ? error.message : String(error), true);
    } finally {
      setRunning(false);
    }
  });
  resultSignReportButton.addEventListener("click", async () => {
    if (running) return;
    if (!files.has("cert.pem") || !files.has("key.pem")) {
      showToast("Map cert.pem and key.pem to sign evidence.", true);
      return;
    }
    await evidenceQueue;
    const report = [
      `# ${lastWorkflowLabel || "OpenSSL workflow"} evidence`,
      `OpenSSL: ${versionSelect.options[versionSelect.selectedIndex].textContent}`,
      `Workflow: ${lastWorkflowName || "unknown"}`,
      `Generated: ${new Date().toISOString()}`,
      `Evidence chain hash: ${resultHistory[0]?.hash || "unavailable"}`,
      "",
      resultBody.textContent.trim(),
    ].join("\n") + "\n";
    setRunning(true);
    try {
      files.set("evidence.md", new TextEncoder().encode(report));
      let result = await runOpenSSL(["pkeyutl", "-sign", "-rawin", "-inkey", "key.pem", "-in", "evidence.md", "-out", "evidence.sig"]);
      if (!result || result.code !== 0) {
        result = await runOpenSSL(["dgst", "-sha256", "-sign", "key.pem", "-out", "evidence.sig", "evidence.md"]);
      }
      if (!result || result.code !== 0) throw new Error("Evidence signing failed");
      const output = (result.files || []).find((file) => file.name === "evidence.sig");
      if (!output) throw new Error("signature output missing");
      files.set("evidence.sig", output.data);
      let verified = await runOpenSSL(["pkeyutl", "-verify", "-rawin", "-certin", "-inkey", "cert.pem", "-in", "evidence.md", "-sigfile", "evidence.sig"]);
      if (!verified || verified.code !== 0) {
        files.set("__evidence-pub.pem", new TextEncoder().encode((await runOpenSSL(["x509", "-in", "cert.pem", "-pubkey", "-noout"]))?.stdout || ""));
        verified = await runOpenSSL(["dgst", "-sha256", "-verify", "__evidence-pub.pem", "-signature", "evidence.sig", "evidence.md"]);
        files.delete("__evidence-pub.pem");
      }
      if (!verified || verified.code !== 0) throw new Error("evidence signature verification failed");
      renderFiles();
      showToast("Detached evidence signature created and verified: evidence.md + evidence.sig.");
      showFileResult("Detached evidence signature created and verified: evidence.md + evidence.sig.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), true);
    } finally {
      setRunning(false);
    }
  });
  resultReportButton.addEventListener("click", async () => {
    await evidenceQueue;
    const outputs = (workflowOutputs[lastWorkflowName] || []).filter((name) => files.has(name));
    let build = null;
    try { build = await fetch(new URL("build.json", base), { cache: "force-cache" }).then((response) => response.json()); } catch {}
    const outputLines = [];
    for (const name of outputs) {
      outputLines.push(`- ${name} · sha256:${await sha256Hex(files.get(name))}`);
    }
    const report = [
      `# ${lastWorkflowLabel || "OpenSSL workflow"} report`,
      "",
      `- OpenSSL: ${versionSelect.options[versionSelect.selectedIndex].textContent}`,
      `- Generated at: ${new Date().toISOString()}`,
      `- Workflow: ${lastWorkflowName || "unknown"}`,
      `- Artifact ref: ${build?.ref || "unknown"}`,
      `- Artifact commit: ${build?.commit || "unknown"}`,
      `- Artifact JS SHA-256: ${build?.opensslJsSha256 || "unknown"}`,
      `- Artifact WASM SHA-256: ${build?.opensslWasmSha256 || "unknown"}`,
      `- Evidence chain hash: ${resultHistory[0]?.hash || "unavailable"}`,
      "",
      "## Outputs",
      ...outputLines,
      "",
      "## Commands",
      "```sh",
      ...lastWorkflowCommands.map((command) => redactSecrets(command)),
      "```",
      "",
      "## Result text",
      "```text",
      resultBody.textContent.trim(),
      "```",
      "",
      "This is a local evidence report, not a cryptographic signature or compliance certification.",
    ].join("\n");
    downloadBlob(new Blob([report], { type: "text/markdown" }), `${(lastWorkflowLabel || "openssl-workflow").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-report.md`);
  });
  resultScriptButton.addEventListener("click", () => {
    if (lastWorkflowCommands.length === 0) return;
    const commands = lastWorkflowCommands.map((command) =>
      /^(?:openssl\b|for\b|if\b|while\b|#)/.test(command) ? command : `openssl ${command}`,
    );
    const lines = [
      "#!/usr/bin/env bash",
      "set -euo pipefail",
      `# ${lastWorkflowLabel || "OpenSSL workflow"}`,
      "# Run from a directory containing the input files.",
    ];
    if (commands.some((command) => command.includes("${OPENSSL_PASSWORD}"))) {
      lines.push(': "${OPENSSL_PASSWORD:?Set OPENSSL_PASSWORD before running}"');
    }
    const caState = ["ca.cnf", "index.txt", "index.txt.attr", "serial", "crlnumber", "leaf.ext"];
    const needsCaState = commands.some((command) => command.includes("ca.cnf") || command.includes("ca -"));
    for (const name of caState) {
      if (!files.has(name)) continue;
      if (!needsCaState && !commands.some((command) => command.includes(name))) continue;
      const content = new TextDecoder().decode(files.get(name)).replaceAll("/work", ".");
      lines.push("", `cat > ${name} <<'OPENSSL_WASM_CONFIG'`, content.replace(/\n$/, ""), "OPENSSL_WASM_CONFIG");
    }
    lines.push("", ...commands);
    downloadBlob(new Blob([lines.join("\n") + "\n"], { type: "text/x-shellscript" }), `${(lastWorkflowLabel || "openssl-workflow").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.sh`);
  });
  resultOpenFilesButton.addEventListener("click", () => {
    if (resultPanel.open) resultPanel.close();
    const outputs = workflowOutputs[lastWorkflowName] || [];
    const target = outputs.find((name) => files.has(name));
    if (target) openFileInFiles(target);
    else showTab("files");
  });
  resultDismissButton.addEventListener("click", () => invalidateResults("Result dismissed."));

  function openFiles() {
    showTab("files");
    document.getElementById("upload-button")?.focus({ preventScroll: true });
  }

  openSetupButton.addEventListener("click", () => openSetup("", "Map files and enter optional workflow values.", "password"));
  setupDoneButton.addEventListener("click", () => setupDialog.close());
  setupOpenFilesButton.addEventListener("click", () => fileInput.click());
  document.getElementById("policy-preset-apply").addEventListener("click", () => {
    if (running) return;
    const presets = {
      strict: { name: "strict", rules: { minimumRsaBits: 3072, allowSha1Signatures: false, requireSan: true, requireServerAuthEku: true, maximumValidityDays: 397 } },
      webpki: { name: "webpki", rules: { minimumRsaBits: 2048, allowSha1Signatures: false, requireSan: true, requireServerAuthEku: true, maximumValidityDays: 398 } },
      iot: { name: "iot", rules: { minimumRsaBits: 3072, allowSha1Signatures: false, requireSan: true, requireServerAuthEku: false, maximumValidityDays: 825 } },
      codesign: { name: "codesign", rules: { minimumRsaBits: 3072, allowSha1Signatures: false, requireSan: false, requireServerAuthEku: false, maximumValidityDays: 825 } },
      pqc: { name: "pqc", rules: { minimumRsaBits: 3072, allowSha1Signatures: false, requireSan: true, requireServerAuthEku: true, maximumValidityDays: 397, requireDualApproval: false } },
      dual: { name: "dual-control", rules: { minimumRsaBits: 3072, allowSha1Signatures: false, requireSan: true, requireServerAuthEku: true, maximumValidityDays: 397, requireDualApproval: true } },
      legacy: { name: "legacy", rules: { minimumRsaBits: 2048, allowSha1Signatures: true, requireSan: false, requireServerAuthEku: false, maximumValidityDays: 825 } },
    };
    const preset = presets[document.getElementById("policy-preset").value];
    if (!preset) return showToast("Choose a policy preset first.", true);
    files.set("policy.json", new TextEncoder().encode(`${JSON.stringify(preset, null, 2)}\n`));
    fileOrigins.set("policy.json", "policy preset");
    sessionTouched = true;
    renderFiles();
    showToast(`Applied ${preset.name} policy pack to policy.json.`);
  });

  document.getElementById("setup-save-preset").addEventListener("click", () => {
    if (running) return;
    localStorage.setItem("openssl-wasm-preset", JSON.stringify({
      version: versionSelect.value,
      host: tlsHostInput.value,
      san: csrSanInput.value,
    }));
    showToast("Workflow settings preset saved (no files or passwords).");
  });
  document.getElementById("setup-load-preset").addEventListener("click", () => {
    if (running) return;
    try {
      const preset = JSON.parse(localStorage.getItem("openssl-wasm-preset") || "null");
      if (!preset) return showToast("No saved workflow settings preset found.", true);
      versionSelect.value = preset.version || versionSelect.value;
      base = new URL(versionSelect.value, window.location.href).href;
      resetWorker();
      tlsHostInput.value = preset.host || "";
      csrSanInput.value = preset.san || "";
      invalidateResults("Workflow settings preset loaded.");
      showToast("Workflow settings preset loaded (files and passwords unchanged).");
    } catch {
      showToast("Could not load workflow settings preset.", true);
    }
  });

  for (const button of tabButtons) {
    button.addEventListener("click", () => showTab(button.id.replace("tab-", ""), false));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const index = tabButtons.indexOf(button);
      const next = event.key === "Home" ? 0 : event.key === "End" ? tabButtons.length - 1
        : event.key === "ArrowRight" ? (index + 1) % tabButtons.length : (index - 1 + tabButtons.length) % tabButtons.length;
      showTab(tabButtons[next].id.replace("tab-", ""), true);
    });
  }

  document.querySelector(".skip-link")?.addEventListener("click", (event) => {
    event.preventDefault();
    showTab("console");
    document.getElementById("terminal")?.focus();
  });

  window.addEventListener("hashchange", () => {
    const name = location.hash.replace(/^#/, "");
    if (["console", "workflows", "files"].includes(name)) showTab(name, false);
    else if (name.startsWith("workflow-") || name === "result-panel") showTab("workflows", false);
    else if (name === "terminal" || name === "main") showTab("console", false);
  });

  async function sha256Hex(buffer) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
    return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  async function verifyArtifact(baseUrl) {
    artifactStatus.className = "artifact-status";
    artifactStatus.textContent = "Checking build…";
    try {
      const meta = await fetch(new URL("build.json", baseUrl), { cache: "no-store" }).then((response) => {
        if (!response.ok) throw new Error("no build metadata");
        return response.json();
      });
      const [js, wasm] = await Promise.all([
        fetch(new URL("openssl.js", baseUrl), { cache: "force-cache" }).then((response) => response.arrayBuffer()),
        fetch(new URL("openssl.wasm", baseUrl), { cache: "force-cache" }).then((response) => response.arrayBuffer()),
      ]);
      const [jsHash, wasmHash] = await Promise.all([sha256Hex(js), sha256Hex(wasm)]);
      if (jsHash === meta.opensslJsSha256 && wasmHash === meta.opensslWasmSha256) {
        artifactStatus.className = "artifact-status verified";
        artifactStatus.textContent = `Hash-matched · ${meta.ref}${meta.ref === "openssl-4.1.1" ? " · unsigned" : ""}`;
        artifactStatus.title = `${jsHash} · ${wasmHash}`;
      } else {
        artifactStatus.className = "artifact-status failed";
        artifactStatus.textContent = "Hash mismatch";
      }
    } catch {
      artifactStatus.className = "artifact-status";
      artifactStatus.textContent = navigator.onLine ? "Hash check failed" : "Offline — artifact hash not checked";
    }
  }

  const versionSelect = document.getElementById("openssl-version");
  versionSelect.value = new URL(base).pathname.endsWith("/bin/openssl-4.1.1/") ? "./bin/openssl-4.1.1/" : "./bin/openssl-3.5.10/";
  versionSelect.addEventListener("change", () => {
    if (running) return;
    base = new URL(versionSelect.value, window.location.href).href;
    resetWorker();
    document.getElementById("version-subtitle").textContent = versionSelect.options[versionSelect.selectedIndex].textContent;
    append(`Selected ${versionSelect.options[versionSelect.selectedIndex].textContent}.`);
    showToast(`Using ${versionSelect.options[versionSelect.selectedIndex].textContent}`);
    void verifyArtifact(base);
  });

  void verifyArtifact(base);
  const initialTab = ["console", "workflows", "files"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "console";
  updateReadiness();
  showTab(initialTab, false);
  updateTabCounts();
  document.getElementById("onboarding-open-files").addEventListener("click", () => {
    if (running) return;
    showTab("files");
    fileInput.click();
  });
  document.getElementById("onboarding-sample").addEventListener("click", async () => {
    if (running) return;
    if (files.size && !await confirmDialog("Generating sample TLS files replaces the current workspace. Continue?", { title: "Replace workspace with sample", confirmText: "Replace", danger: true })) return;
    setRunning(true);
    try {
      const result = await runOpenSSL([
        "req", "-x509", "-newkey", "rsa:2048", "-nodes",
        "-keyout", "key.pem", "-out", "cert.pem", "-days", "1",
        "-subj", "/CN=example.test", "-addext", "subjectAltName=DNS:example.test",
        "-addext", "extendedKeyUsage=serverAuth", "-quiet",
      ]);
      if (!result || result.code !== 0) throw new Error("sample generation failed");
      files.clear();
      clearMappings();
      for (const file of result.files || []) {
        if (file.name === "key.pem" || file.name === "cert.pem") files.set(file.name, file.data);
      }
      files.set("chain.pem", files.get("cert.pem"));
      fileOrigins.set("cert.pem", "sample TLS certificate");
      fileOrigins.set("key.pem", "sample TLS key");
      fileOrigins.set("chain.pem", "sample TLS chain");
      sessionTouched = true;
      renderFiles();
      showFileResult("Sample TLS certificate, key, and chain generated.");
      showToast("Sample TLS files generated; TLS readiness is ready.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), true);
    } finally {
      setRunning(false);
    }
  });

  for (const button of document.querySelectorAll("[data-command]")) {
    button.addEventListener("click", () => {
      showTab("console");
      void submit(button.dataset.command);
    });
  }
  for (const button of document.querySelectorAll("[data-quick]")) {
    button.addEventListener("click", () => {
      showTab("workflows");
      const card = document.querySelector(`[data-workflow="${button.dataset.quick}"]`)?.closest(".workflow-card");
      card?.scrollIntoView({ block: "center" });
      card?.querySelector("[data-workflow]")?.focus({ preventScroll: true });
    });
  }
  uploadButton.addEventListener("click", () => fileInput.click());
  document.getElementById("dropzone").addEventListener("click", (event) => {
    if (event.target.closest("button")) return;
    fileInput.click();
  });
  fileSearch.addEventListener("input", renderFiles);
  fileFilter.addEventListener("change", renderFiles);
  fileSort.addEventListener("change", renderFiles);
  selectAll.addEventListener("change", () => {
    const names = [...files.keys()].filter((name) => !isInternal(name));
    if (selectAll.checked) for (const name of names) selectedFiles.add(name);
    else selectedFiles.clear();
    renderFiles();
  });
  bulkDownloadButton.addEventListener("click", async () => {
    const entries = [...selectedFiles].filter((name) => files.has(name)).map((name) => [name, files.get(name)]);
    if (entries.length === 0) return;
    if (!await confirmDialog(`Download ${entries.length} selected file(s)?`, { title: "Download selected files", confirmText: "Download" })) return;
    downloadBlob(createTar(entries).blob, "openssl-selected.tar");
  });
  bulkDeleteButton.addEventListener("click", async () => {
    const names = [...selectedFiles].filter((name) => files.has(name));
    if (names.length === 0) return;
    if (!await confirmDialog(`Delete ${names.length} selected file(s)?`, { title: "Delete selected files", confirmText: "Delete", danger: true })) return;
    for (const name of names) {
      files.delete(name);
      fileOrigins.delete(name);
      for (const [target, source] of mappedFrom) {
        if (target === name || source === name) {
          mappedFrom.delete(target);
          mappingBackups.delete(target);
        }
      }
    }
    selectedFiles.clear();
    invalidateResults("Selected files deleted.");
    renderFiles();
    document.getElementById("files-title").focus();
  });
  window.addEventListener("dragenter", (event) => {
    event.preventDefault();
    document.body.classList.add("dragging");
  });
  window.addEventListener("dragover", (event) => event.preventDefault());
  window.addEventListener("dragleave", (event) => {
    if (event.relatedTarget === null) document.body.classList.remove("dragging");
  });
  window.addEventListener("drop", (event) => {
    event.preventDefault();
    document.body.classList.remove("dragging");
    if (running) return;
    void handleFiles(event.dataTransfer.files);
  });
  resetButton.addEventListener("click", () => void resetWorkspace(true));

  document.getElementById("clear-log").addEventListener("click", () => {
    terminal.textContent = "";
    append("OpenSSL 3.5.10 LTS command console. Type `help` for commands.");
  });
  copyLogButton.addEventListener("click", async () => {
    const output = terminal.textContent || "";
    if ((/BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY|Private-Key:|^priv:/im.test(output)) &&
        !await confirmDialog("The log contains private key material. Copy it anyway?", { title: "Copy private key log", confirmText: "Copy", danger: true })) return;
    try {
      await navigator.clipboard.writeText(output);
      append("Log copied to clipboard.", "success");
      announce("Log copied to clipboard.");
      showToast("Log copied to clipboard.");
    } catch {
      append("Clipboard access was denied. Select the output and copy it manually.", "error");
    }
  });

  downloadLogButton.addEventListener("click", async () => {
    const output = terminal.textContent || "";
    if ((/BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY|Private-Key:|^priv:/im.test(output)) &&
        !await confirmDialog("The log contains private key material. Download it anyway?", { title: "Download private key log", confirmText: "Download", danger: true })) return;
    const blob = new Blob([output], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `openssl-console-${new Date().toISOString().slice(0, 10)}.log`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  let installPrompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    installButton.hidden = false;
    installHint.hidden = true;
  });
  let allowUnload = false;
  reloadUpdateButton.addEventListener("click", async () => {
    if (await confirmDialog("Reload to apply the update? Current files will be cleared.", { title: "Reload to update", confirmText: "Reload", danger: true })) {
      allowUnload = true;
      window.location.reload();
    }
  });

  installButton.addEventListener("click", async () => {
    if (!installPrompt) {
      installHint.hidden = false;
      installHint.textContent = "Use your browser menu to install this app.";
      return;
    }
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    installPrompt = null;
    if (choice.outcome === "accepted") {
      installButton.hidden = true;
      installHint.hidden = true;
    } else {
      installButton.hidden = false;
      installHint.hidden = false;
      installHint.textContent = "Install from your browser menu when ready.";
    }
  });

  fileInput.addEventListener("change", async () => {
    await handleFiles(fileInput.files);
    fileInput.value = "";
  });
  downloadAllButton.addEventListener("click", async () => {
    if (files.size === 0) return append("No files to download.");
    if (!await confirmDialog("The archive includes private keys and other sensitive files. Continue?", { title: "Download archive", confirmText: "Download", danger: true })) return;
    const archiveEntries = [...files.entries()].filter(([name]) => !isInternal(name) && !isMappedSource(name));
    const archive = createTar(archiveEntries);
    if (archive.truncated > 0) append(`${archive.truncated} long file name(s) were truncated in the TAR archive.`);
    downloadBlob(archive.blob, "openssl-workspace.tar");
  });
  exportWorkspaceButton.addEventListener("click", exportWorkspace);
  importWorkspaceButton.addEventListener("click", () => { if (!running) workspaceInput.click(); });
  saveBrowserButton.addEventListener("click", () => { if (!running) void saveWorkspaceToBrowser(); });
  restoreBrowserButton.addEventListener("click", () => { if (!running) void restoreWorkspaceFromBrowser(); });
  forgetBrowserButton.addEventListener("click", async () => {
    if (running) return;
    if (!await confirmDialog("Delete the saved browser workspace? This cannot be undone.", { title: "Forget saved workspace", confirmText: "Delete", danger: true })) return;
    try {
      const store = await workspaceStore("readwrite");
      await new Promise((resolve, reject) => {
        const request = store.delete("default");
        request.onsuccess = resolve;
        request.onerror = () => reject(request.error);
      });
      showFileResult("Saved browser workspace removed.");
      showToast("Saved browser workspace removed.");
    } catch (error) {
      showFileResult(error instanceof Error ? error.message : String(error), true);
    }
  });
  workspaceInput.addEventListener("change", async () => {
    await importWorkspace(workspaceInput.files[0]);
    workspaceInput.value = "";
  });

  window.addEventListener("unhandledrejection", (event) => {
    append(`error: ${event.reason instanceof Error ? event.reason.message : String(event.reason)}`);
  });

  if ("serviceWorker" in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || refreshing) return;
      reloadUpdateButton.hidden = false;
      updatePending = true;
      append("A new version is ready. Reload to apply it; this clears the current files.");
    });
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then(async (registration) => {
      registration.update().catch(() => {});
      await navigator.serviceWorker.ready;
      offlineStatus.textContent = "Offline-ready";
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") registration.update().catch(() => {});
      });
    }).catch(() => {
      offlineStatus.textContent = "Offline cache unavailable";
    });
  }

  window.addEventListener("beforeunload", (event) => {
    if (allowUnload || !sessionTouched || files.size === 0) return;
    event.preventDefault();
    event.returnValue = "";
  });

  window.addEventListener("online", () => {
    offlineStatus.textContent = "Online";
  });
  window.addEventListener("offline", () => {
    offlineStatus.textContent = "Offline";
  });

  if (!("serviceWorker" in navigator)) offlineStatus.textContent = "Offline cache unavailable";
  if (window.matchMedia("(display-mode: standalone)").matches) installHint.hidden = true;

  writeLocalFile("message.txt", new TextEncoder().encode("hello from openssl-wasm\n"));
  renderFiles();
  append("OpenSSL 3.5.10 LTS command console.");
  append("Type `help` for commands, or try a chip below.");
  append("Files never leave your browser; refreshing clears them.");
  document.getElementById("console-indicator").hidden = true;
  window.__CONSOLE_READY__ = true;
  window.__CONSOLE_RUN__ = runLine;
  window.__CONSOLE_WORKFLOW__ = runWorkflow;
  window.__CONSOLE_INSPECT__ = inspectFile;
})();
