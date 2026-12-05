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
        const title = document.createElement("h4");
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
    const heading = card.querySelector("h4");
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
  const resultBackButton = document.getElementById("result-back");
  const resultOpenFilesButton = document.getElementById("result-open-files");
  const resultScriptButton = document.getElementById("result-script");
  const resultReportButton = document.getElementById("result-report");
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
  const internalFiles = new Set(["ca.cnf", "index.txt", "index.txt.attr", "serial", "crlnumber", "leaf.ext"]);
  const mappedFrom = new Map();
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
    intermediate: ["certificate", "der"],
    root: ["certificate", "der"],
    chain: ["certificate", "der"],
    csr: ["csr"],
    message: ["text", "file"],
  };
  const mapTargets = {
    cert: "cert.pem",
    key: "key.pem",
    "ca-key": "ca-key.pem",
    intermediate: "intermediate.pem",
    root: "root.pem",
    chain: "chain.pem",
    csr: "request.csr",
    message: "message.txt",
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
    return String(line).replace(/(\bpass(?:in|out)?\s+pass:)\S+/gi, "$1******");
  }

  function focusCommand() {
    if (window.matchMedia("(min-width: 801px)").matches) input.focus({ preventScroll: true });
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
    if (name === "inventory") return hasCertificate ? null : "Needs a certificate";
    if (name === "chain-builder") {
      const missing = [];
      if (!files.has("cert.pem")) missing.push("leaf cert");
      if (!files.has("root.pem") && !files.has("chain.pem") && !files.has("intermediate.pem")) missing.push("chain/root");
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
      const ready = cards.filter((card) => !card.querySelector("[data-blocked='1']")).length;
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
      button.setAttribute("aria-disabled", "false");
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
  }

  function showResult(title, content, workflowName) {
    if (resultPanel.open) resultPanel.close();
    lastWorkflowName = workflowName || "";
    resultTitle.textContent = title;
    resultBody.textContent = "";
    if (content) resultBody.appendChild(content);
    resultFiles.textContent = "";
    resultScriptButton.hidden = lastWorkflowCommands.length === 0;
    resultReportButton.hidden = false;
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
    for (const button of [downloadAllButton, exportWorkspaceButton, importWorkspaceButton]) button.disabled = value;
    for (const select of mapSelects) select.disabled = value;
    passwordInput.disabled = value;
    for (const button of document.querySelectorAll("[data-command]")) button.disabled = value;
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
      select.value = files.has(target) ? target : (files.has(previous) ? previous : "");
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
        for (const [target, source] of mappedFrom) if (target === name || source === name) mappedFrom.delete(target);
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
        unmap.addEventListener("click", () => {
          mappedFrom.delete(mappedTarget);
          invalidateResults(`Unmapped ${name}.`);
          renderFiles();
        });
        actions.appendChild(unmap);
      }
      item.dataset.file = name;
      item.append(check, meta, actions);
      fileList.appendChild(item);
    }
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

  async function handleFiles(fileListToLoad) {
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
      if (mappedFrom.delete(target)) {
        invalidateResults(`Unmapped ${target}.`);
        append(`Unmapped ${target}`);
        renderFiles();
      }
      return;
    }
    if (!files.has(source)) return;
    if (source !== target) {
      if (files.has(target) && !await confirmDialog(`Replace existing mapped ${target}?`, { title: "Replace mapped file" })) return;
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

  async function runInventory() {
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
      .map((match) => new TextEncoder().encode(match[0]));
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

  async function runChainBuilder() {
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
      files.clear();
      for (const file of result.files || []) writeLocalFile(file.name, file.data);
      renderFiles();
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

  async function runWorkflow(name) {
    if (running) return;
    const focusTarget = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const outputs = workflowManifest[name]?.outputs || [];
    const existingOutputs = outputs.filter((file) => files.has(file));
    if (existingOutputs.length > 0 && !await confirmDialog(`This workflow will overwrite existing file(s): ${existingOutputs.join(", ")}. Continue?`, { title: "Overwrite existing files", confirmText: "Overwrite", danger: true })) return;
    if ((name === "pqc" || name === "sign" || name === "cms" || name === "cms-encrypt") && !files.has("message.txt")) {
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
    const secretCommand = (command, display) => ({ command, display });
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
        ),
        secretCommand(
          `pkcs12 -in bundle.p12 -info -noout -passin ${quoteToken(`pass:${password}`)}`,
          "pkcs12 -in bundle.p12 -info -noout -passin pass:******",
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
    if (name === "inventory") {
      await runInventory();
      return;
    }
    if (name === "chain-builder") {
      await runChainBuilder();
      return;
    }
    if (name === "csr-sign") {
      await runCsrSign();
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
      if (name === "convert" && !passwordInput.value.trim()) {
        throw new Error("enter a non-empty password before creating the encrypted PKCS#12 bundle");
      }
      for (const step of commands) {
        const command = typeof step === "string" ? step : step.command;
        const display = typeof step === "string" ? redactSecrets(step) : step.display;
        lastWorkflowCommands.push(command);
        const result = await runLine(command, { keepRunning: true, display });
        if (!result || result.code !== 0 || result.error) {
          throw new Error(`${display} failed${result ? ` with exit code ${result.code}` : ""}`);
        }
      }
      if (["pqc", "csr", "convert", "sign", "chain"].includes(name)) {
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

  async function runCsrSign() {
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
      const issue = await runLine(`x509 -req -in request.csr -CA ${caCert} -CAkey ${caKey} -CAcreateserial -days 30 -extfile leaf.ext -out signed.pem`, { keepRunning: true });
      if (!issue || issue.code !== 0) throw new Error("CSR signing failed");
      const verify = await runOpenSSL(["verify", "-CAfile", caCert, "signed.pem"]);
      if (!verify || verify.code !== 0) throw new Error("signed certificate verification failed");
      const csrVerify = await runOpenSSL(["req", "-in", "request.csr", "-noout", "-verify"]);
      if (!csrVerify || csrVerify.code !== 0) throw new Error("CSR signature verification failed");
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
      showResult("TLS readiness", checksContent(checks), "tls");
      const failures = checks.filter((check) => !check.ok);
      if (failures.length) throw new Error(failures.map((check) => check.name).join(", "));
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
    mappedFrom.clear();
    fileOrigins.clear();
    sessionTouched = false;
    history.length = 0;
    historyIndex = 0;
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
      for (let index = name.length - 1; index > 0; index -= 1) {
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
          .filter(([name]) => !isMappedSource(name))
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
    const store = await workspaceStore("readonly");
    const stored = await new Promise((resolve, reject) => {
      const request = store.get("default");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (!stored) return showFileResult("No saved workspace found in this browser.", true);
    const password = await promptDialog("Enter the password for the saved workspace.", { title: "Restore workspace", label: "Password", confirmText: "Restore" });
    if (!password) return;
    try {
      const payload = stored;
      const key = await workspaceKey(password, base64ToBytes(payload.salt), payload.iterations || 150000);
      const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(payload.iv) }, key, base64ToBytes(payload.data));
      const workspace = JSON.parse(new TextDecoder().decode(plaintext));
      if (!Array.isArray(workspace.files)) throw new Error("invalid saved workspace");
      files.clear();
      mappedFrom.clear();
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
        if (safeTarget && safeSource && files.has(safeTarget)) mappedFrom.set(safeTarget, safeSource);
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
      mappedFrom.clear();
      fileOrigins.clear();
      for (const [name, bytes] of imported) { files.set(name, bytes); fileOrigins.set(name, "imported"); }
      for (const [target, source] of payload.mappings || []) {
        const safeTarget = safeName(target);
        const safeSource = safeName(source);
        if (safeTarget && safeSource && files.has(safeTarget)) mappedFrom.set(safeTarget, safeSource);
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
    if (name === "csr-sign") {
      if (!files.has("request.csr")) return ["map-csr", "request.csr"];
      if (!files.has("ca.pem") && !files.has("root.pem") && !files.has("chain.pem")) return ["map-root", "root.pem or chain.pem"];
      if (!files.has("ca-key.pem") && !files.has("key.pem")) return ["map-ca-key", "ca-key.pem or key.pem"];
    }
    if (name === "inventory" && !files.has("cert.pem")) return ["upload-button", "a certificate file"];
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
    openSetupButton.addEventListener("click", () => openSetup("", "Map files and enter optional workflow values.", "password"));
  setupDoneButton.addEventListener("click", () => setupDialog.close());
  setupOpenFilesButton.addEventListener("click", () => fileInput.click());
  document.getElementById("setup-save-preset").addEventListener("click", () => {
    localStorage.setItem("openssl-wasm-preset", JSON.stringify({
      version: versionSelect.value,
      host: tlsHostInput.value,
      san: csrSanInput.value,
    }));
    showToast("Workflow settings preset saved (no files or passwords).");
  });
  document.getElementById("setup-load-preset").addEventListener("click", () => {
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
  resultReportButton.addEventListener("click", () => {
    const outputs = (workflowOutputs[lastWorkflowName] || []).filter((name) => files.has(name));
    const report = [
      `# ${lastWorkflowLabel || "OpenSSL workflow"} report`,
      "",
      `- OpenSSL: ${versionSelect.options[versionSelect.selectedIndex].textContent}`,
      `- Generated at: ${new Date().toISOString()}`,
      `- Workflow: ${lastWorkflowName || "unknown"}`,
      "",
      "## Outputs",
      ...outputs.map((name) => `- ${name}`),
      "",
      "## Commands",
      "```sh",
      ...lastWorkflowCommands,
      "```",
      "",
      "## Result text",
      "```text",
      resultBody.textContent.trim(),
      "```",
      "",
    ].join("\n");
    downloadBlob(new Blob([report], { type: "text/markdown" }), `${(lastWorkflowLabel || "openssl-workflow").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-report.md`);
  });
  resultScriptButton.addEventListener("click", () => {
    if (lastWorkflowCommands.length === 0) return;
    const script = [
      "#!/usr/bin/env bash",
      "set -euo pipefail",
      `# ${lastWorkflowLabel || "OpenSSL workflow"}`,
      "# Run from a directory containing the input files.",
      "",
      ...lastWorkflowCommands.map((command) => command.replace(/pass:\S+/g, "pass:${OPENSSL_PASSWORD}")),
    ].join("\n") + "\n";
    downloadBlob(new Blob([script], { type: "text/x-shellscript" }), `${(lastWorkflowLabel || "openssl-workflow").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.sh`);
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
  document.getElementById("setup-save-preset").addEventListener("click", () => {
    localStorage.setItem("openssl-wasm-preset", JSON.stringify({
      version: versionSelect.value,
      host: tlsHostInput.value,
      san: csrSanInput.value,
    }));
    showToast("Workflow settings preset saved (no files or passwords).");
  });
  document.getElementById("setup-load-preset").addEventListener("click", () => {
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
        artifactStatus.textContent = `Verified · ${meta.ref}`;
        artifactStatus.title = `${jsHash} · ${wasmHash}`;
      } else {
        artifactStatus.className = "artifact-status failed";
        artifactStatus.textContent = "Hash mismatch";
      }
    } catch {
      artifactStatus.className = "artifact-status";
      artifactStatus.textContent = "Unverified build";
    }
  }

  const versionSelect = document.getElementById("openssl-version");
  versionSelect.value = new URL(base).pathname.endsWith("/bin/openssl-4.1.1/") ? "./bin/openssl-4.1.1/" : "./bin/openssl-3.5.10/";
  versionSelect.addEventListener("change", () => {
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
    showTab("files");
    fileInput.click();
  });
  document.getElementById("onboarding-sample").addEventListener("click", async () => {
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
      for (const file of result.files || []) files.set(file.name, file.data);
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
      for (const [target, source] of mappedFrom) if (target === name || source === name) mappedFrom.delete(target);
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
    void handleFiles(event.dataTransfer.files);
  });
  resetButton.addEventListener("click", () => void resetWorkspace(true));

  document.getElementById("clear-log").addEventListener("click", () => {
    terminal.textContent = "";
    append("OpenSSL 3.5.10 LTS command console. Type `help` for commands.");
  });
  copyLogButton.addEventListener("click", async () => {
    const output = terminal.textContent || "";
    if ((/BEGIN (?:RSA |EC |ENCRYPTED )?PRIVATE KEY/.test(output)) &&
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
    if ((/BEGIN (?:RSA |EC |ENCRYPTED )?PRIVATE KEY/.test(output)) &&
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
  importWorkspaceButton.addEventListener("click", () => workspaceInput.click());
  saveBrowserButton.addEventListener("click", () => void saveWorkspaceToBrowser());
  restoreBrowserButton.addEventListener("click", () => void restoreWorkspaceFromBrowser());
  forgetBrowserButton.addEventListener("click", async () => {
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
