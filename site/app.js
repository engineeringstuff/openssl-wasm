"use strict";

(() => {
  const terminal = document.getElementById("terminal");
  const form = document.getElementById("command-form");
  const input = document.getElementById("command");
  const status = document.getElementById("status");
  const fileList = document.getElementById("file-list");
  const uploadButton = document.getElementById("upload-button");
  const downloadButton = document.getElementById("download-button");
  const resetButton = document.getElementById("reset-button");
  const fileInput = document.getElementById("file-input");
  const passwordInput = document.getElementById("password");
  const keyWarning = document.getElementById("key-warning");
  const workflowButtons = [...document.querySelectorAll("[data-workflow]")];
  const workflowResult = document.getElementById("workflow-result");
  const copyLogButton = document.getElementById("copy-log");
  const downloadLogButton = document.getElementById("download-log");
  const installButton = document.getElementById("install-button");
  const offlineStatus = document.getElementById("offline-status");
  const mapSelects = [...document.querySelectorAll("[data-map]")];
  const mapTargets = { cert: "cert.pem", key: "key.pem", chain: "chain.pem", message: "message.txt" };
  const base = window.OPENSSL_ARTIFACT_BASE || new URL("./bin/openssl-3.5.10/", window.location.href).href;
  const maxFileBytes = 10 * 1024 * 1024;
  const maxTotalBytes = 25 * 1024 * 1024;

  const files = new Map();
  const history = [];
  let historyIndex = 0;
  let sequence = 0;
  let running = false;
  const pending = new Map();
  const worker = new Worker(`./worker.js?base=${encodeURIComponent(base)}`);

  function append(text, kind = "output") {
    const value = kind === "command"
      ? `$ ${redactSecrets(text)}\n`
      : `${text}${text.endsWith("\n") ? "" : "\n"}`;
    const entry = document.createElement("div");
    entry.className = `terminal-entry ${kind}`;
    entry.textContent = value;
    terminal.appendChild(entry);
    terminal.scrollTop = terminal.scrollHeight;
  }

  function redactSecrets(line) {
    return String(line).replace(/(\bpass(?:in|out)?\s+pass:)\S+/gi, "$1******");
  }

  function focusCommand() {
    if (window.matchMedia("(min-width: 801px)").matches) input.focus({ preventScroll: true });
  }

  function setRunning(value) {
    running = value;
    input.disabled = value;
    form.querySelector("button").disabled = value;
    uploadButton.disabled = value;
    downloadButton.disabled = value;
    resetButton.disabled = value;
    for (const button of workflowButtons) button.disabled = value;
    status.textContent = value ? "running locally…" : "local only · no uploads";
    if (!value) focusCommand();
  }

  function fileKind(name, bytes) {
    const lower = name.toLowerCase();
    const head = new TextDecoder().decode(bytes.slice(0, 4096));
    if (head.includes("CERTIFICATE REQUEST")) return "csr";
    if (/BEGIN (NEW )?CERTIFICATE/.test(head)) return "certificate";
    if (head.includes("PUBLIC KEY")) return "public";
    if (head.includes("PRIVATE KEY")) return "key";
    if (/\.(p12|pfx)$/.test(lower)) return "pkcs12";
    if (bytes.length > 0 && bytes[0] === 0x30) return "der";
    if (/\.(pem|crt|cer|csr|key)$/.test(lower)) return "pem";
    if (/^[\x09\x0a\x0d\x20-\x7e]*$/.test(head) && bytes.length < 1024 * 1024) return "text";
    return "file";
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
      der: "DER",
      pem: "PEM",
      file: "file",
    }[kind] || "file";
  }

  function updateKeyWarning() {
    const hasKey = [...files.entries()].some(([name, bytes]) => fileKind(name, bytes) === "key");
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
      for (const name of [...files.keys()].sort()) {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        select.appendChild(option);
      }
      select.value = files.has(target) ? target : (files.has(previous) ? previous : "");
    }
  }

  function renderFiles() {
    fileList.textContent = "";
    const names = [...files.keys()].sort();
    if (names.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = "No files";
      empty.className = "hint";
      fileList.appendChild(empty);
      updateKeyWarning();
      renderMapping();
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
      detail.textContent = `${kindLabel(kind)} · ${formatBytes(bytes.byteLength)}`;
      meta.append(title, detail);

      const actions = document.createElement("div");
      actions.className = "file-actions";
      if (kind !== "file" && kind !== "pem") {
        const view = document.createElement("button");
        view.type = "button";
        view.textContent = "View";
        view.setAttribute("aria-label", `View ${name}`);
        view.addEventListener("click", () => void inspectFile(name));
        actions.appendChild(view);
      }
      const download = document.createElement("button");
      download.type = "button";
      download.textContent = "Download";
      download.setAttribute("aria-label", `Download ${name}`);
      download.addEventListener("click", () => downloadFile(name));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.setAttribute("aria-label", `Delete ${name}`);
      remove.addEventListener("click", () => {
        files.delete(name);
        renderFiles();
      });
      actions.append(download, remove);
      item.append(meta, actions);
      fileList.appendChild(item);
    }
    updateKeyWarning();
    renderMapping();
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

  function downloadFile(name) {
    const safe = safeName(name);
    if (!safe || !files.has(safe)) {
      append(`No such file: ${name}`);
      return;
    }
    const blob = new Blob([files.get(safe)], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = safe.split("/").pop();
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleFiles(fileListToLoad) {
    let total = [...files.values()].reduce((sum, bytes) => sum + bytes.byteLength, 0);
    for (const file of fileListToLoad || []) {
      const name = safeName(file.name);
      if (!name) {
        append(`Skipped unsafe file name: ${file.name}`);
        continue;
      }
      if (file.size > maxFileBytes) {
        append(`Skipped ${name}: larger than 10 MB`);
        continue;
      }
      const previous = files.get(name);
      const nextTotal = total - (previous ? previous.byteLength : 0) + file.size;
      if (nextTotal > maxTotalBytes) {
        append(`Skipped ${name}: total file size would exceed 25 MB`);
        continue;
      }
      files.set(name, new Uint8Array(await file.arrayBuffer()));
      total = nextTotal;
      append(`Opened ${name}`);
    }
    renderFiles();
  }

  async function applyMapping(select) {
    const target = mapTargets[select.dataset.map];
    const source = select.value;
    if (!source || !files.has(source)) return;
    if (source !== target) {
      files.set(target, files.get(source));
      append(`Mapped ${source} as ${target}`);
      renderFiles();
    }
  }

  async function runInventory() {
    setRunning(true);
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Building certificate inventory…";
    append("--- Certificate inventory workflow ---");
    try {
      const certificates = [...files.entries()].filter(([name, bytes]) => fileKind(name, bytes) === "certificate");
      if (certificates.length === 0) throw new Error("upload at least one certificate");
      const rows = [["file", "subject", "issuer", "serial", "notBefore", "notAfter", "san"]];
      for (const [name] of certificates) {
        const info = await runOpenSSL(["x509", "-in", name, "-noout", "-subject", "-issuer", "-serial", "-dates"]);
        if (!info || info.code !== 0) throw new Error(`could not inspect ${name}`);
        const san = await runOpenSSL(["x509", "-in", name, "-noout", "-ext", "subjectAltName"]);
        const field = (text, label) => (text.match(new RegExp(`^${label}=(.+)$`, "m")) || [])[1] || "";
        const sanText = san && san.code === 0 ? (san.stdout.split("\n").find((line) => line.includes("DNS:") || line.includes("IP:")) || "").trim() : "";
        rows.push([name, field(info.stdout, "subject"), field(info.stdout, "issuer"), field(info.stdout, "serial"), field(info.stdout, "notBefore"), field(info.stdout, "notAfter"), sanText]);
      }
      const escape = (value) => `"${String(value).replace(/"/g, '""')}"`;
      const csv = rows.map((row) => row.map(escape).join(",")).join("\n") + "\n";
      files.set("inventory.csv", new TextEncoder().encode(csv));
      renderFiles();
      append(`Created inventory.csv with ${certificates.length} certificate(s).`);
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = `Certificate inventory finished: ${certificates.length} certificate(s), inventory.csv.`;
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Certificate inventory failed: ${error instanceof Error ? error.message : String(error)}`;
    } finally {
      setRunning(false);
    }
  }

  async function runChainBuilder() {
    setRunning(true);
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Building certificate chain…";
    append("--- Chain builder workflow ---");
    try {
      if (!files.has("cert.pem") || !files.has("chain.pem")) {
        throw new Error("map a certificate and chain/CA bundle first");
      }
      const verify = await runLine("verify -CAfile chain.pem cert.pem", { keepRunning: true });
      if (!verify || verify.code !== 0) throw new Error("chain verification failed");
      const chain = new Uint8Array([...files.get("cert.pem"), ...files.get("chain.pem")]);
      files.set("chain-built.pem", chain);
      renderFiles();
      append(`Built chain-built.pem (${chain.byteLength} bytes).`);
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = "Chain builder finished: chain-built.pem created and verified.";
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `Chain builder failed: ${error instanceof Error ? error.message : String(error)}`;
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
    let args;
    if (kind === "certificate" || kind === "pem") {
      args = ["x509", "-in", safe, "-text", "-noout"];
    } else if (kind === "csr") {
      args = ["req", "-in", safe, "-text", "-noout"];
    } else if (kind === "key") {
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
      append(`No inspector available for ${safe}`);
      return;
    }
    setRunning(true);
    append(`Inspecting ${safe} (${kindLabel(kind)})`);
    try {
      const result = await runOpenSSL(args);
      const failed = Boolean(result.error) || result.code !== 0;
      if (result.stdout) append(result.stdout, failed ? "error" : "output");
      if (result.stderr) append(result.stderr, failed ? "error" : "output");
      if (result.error) append(`error: ${result.error}`, "error");
      if (result.code !== 0) append(`exit code: ${result.code}`, "error");
      files.clear();
      for (const file of result.files || []) writeLocalFile(file.name, file.data);
      renderFiles();
    } catch (error) {
      append(`error: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setRunning(false);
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

  function runOpenSSL(args) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      worker.postMessage({
        id,
        args,
        files: [...files.entries()].map(([name, data]) => ({ name, data })),
      });
    });
  }

  worker.onmessage = (event) => {
    const entry = pending.get(event.data.id);
    if (!entry) return;
    pending.delete(event.data.id);
    entry.resolve(event.data);
  };

  worker.onerror = (event) => {
    for (const entry of pending.values()) {
      entry.reject(new Error(event.message || "worker error"));
    }
    pending.clear();
  };

  async function openSSL(args, options = {}) {
    if (!options.keepRunning) setRunning(true);
    try {
      const result = await runOpenSSL(args);
      const failed = Boolean(result.error) || result.code !== 0;
      if (result.stdout) append(result.stdout, failed ? "error" : "output");
      if (result.stderr) append(result.stderr, failed ? "error" : "output");
      if (result.error) append(`error: ${result.error}`, "error");
      if (result.code !== 0) append(`exit code: ${result.code}`, "error");
      files.clear();
      for (const file of result.files || []) writeLocalFile(file.name, file.data);
      renderFiles();
      return result;
    } catch (error) {
      append(`error: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    } finally {
      if (!options.keepRunning) setRunning(false);
    }
  }

  async function runWorkflow(name) {
    if (running) return;
    if ((name === "pqc" || name === "sign" || name === "cms" || name === "cms-encrypt") && !files.has("message.txt")) {
      window.addEventListener("online", () => {
    if (offlineStatus.textContent.includes("Offline ready")) offlineStatus.textContent = "Online · offline ready";
  });
  window.addEventListener("offline", () => {
    if (offlineStatus.textContent.includes("ready")) offlineStatus.textContent = "Offline ready";
  });

  writeLocalFile("message.txt", new TextEncoder().encode("hello from openssl-wasm\n"));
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
          new TextEncoder().encode("[ ca ]\ndefault_ca = CA_default\n[ CA_default ]\ndir = /work\ndatabase = /work/index.txt\nnew_certs_dir = /work\ncertificate = /work/ca.pem\nprivate_key = /work/ca-key.pem\nserial = /work/serial\ncrlnumber = /work/crlnumber\ndefault_md = sha256\ndefault_crl_days = 30\npolicy = policy_any\n[ policy_any ]\ncommonName = supplied\n"),
        );
      }
      if (!files.has("index.txt")) writeLocalFile("index.txt", new TextEncoder().encode(""));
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
        "asn1parse -in mlkem.pem",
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
        "x509 -req -in leaf.csr -CA ca.pem -CAkey ca-key.pem -CAcreateserial -days 30 -extfile leaf.ext -out leaf.pem",
        "verify -CAfile ca.pem leaf.pem",
        "ca -gencrl -config ca.cnf -out ca.crl",
        "crl -in ca.crl -text -noout",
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
    const commands = workflows[name];
    if (!commands) return;
    const labels = {
      pqc: "PQC keygen + signing",
      csr: "CSR + certificate",
      convert: "PEM / DER / PKCS#12",
      sign: "Digest + sign/verify",
      chain: "Certificate chain verify",
      kem: "ML-KEM encap/decap",
      cms: "CMS sign + verify",
      ca: "Local CA issuance",
      tls: "TLS readiness check",
      inventory: "Certificate inventory",
      "chain-builder": "Chain builder",
      "cms-encrypt": "CMS encrypt/decrypt",
    };
    setRunning(true);
    workflowResult.className = "workflow-result";
    workflowResult.textContent = `Running ${labels[name]}…`;
    append(`--- ${labels[name]} workflow ---`);
    try {
      for (const step of commands) {
        const command = typeof step === "string" ? step : step.command;
        const display = typeof step === "string" ? redactSecrets(step) : step.display;
        const result = await runLine(command, { keepRunning: true, display });
        if (!result || result.code !== 0 || result.error) {
          throw new Error(`${display} failed${result ? ` with exit code ${result.code}` : ""}`);
        }
      }
      workflowResult.className = "workflow-result success";
      workflowResult.textContent = `${labels[name]} finished. Generated files are listed under Files.`;
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `${labels[name]} failed: ${error instanceof Error ? error.message : String(error)}`;
    } finally {
      setRunning(false);
    }
  }

  async function runTlsWorkflow() {
    setRunning(true);
    workflowResult.className = "workflow-result";
    workflowResult.textContent = "Checking TLS certificate readiness…";
    append("--- TLS readiness check workflow ---");
    try {
      if (!files.has("cert.pem") || !files.has("key.pem")) {
        await runLine(
          "req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 1 -subj /CN=example.test -addext subjectAltName=DNS:example.test -addext extendedKeyUsage=serverAuth -quiet",
          { keepRunning: true },
        );
      }
      if (!files.has("chain.pem") && files.has("cert.pem")) {
        writeLocalFile("chain.pem", files.get("cert.pem"));
      }
      const certPublic = await runLine("x509 -in cert.pem -pubkey -noout", { keepRunning: true });
      const keyPublic = await runLine("pkey -in key.pem -pubout", { keepRunning: true });
      const inspect = await runLine("x509 -in cert.pem -noout -subject -issuer -dates -ext subjectAltName -ext extendedKeyUsage", { keepRunning: true });
      const chain = await runLine(`verify -CAfile ${files.has("chain.pem") ? "chain.pem" : "cert.pem"} cert.pem`, { keepRunning: true });
      if (!certPublic || !keyPublic || certPublic.code !== 0 || keyPublic.code !== 0) {
        throw new Error("unable to read certificate/key public material");
      }
      const normalize = (value) => value.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "").replace(/\s+/g, "");
      if (normalize(certPublic.stdout) !== normalize(keyPublic.stdout)) {
        throw new Error("certificate and private key do not match");
      }
      if (!inspect || inspect.code !== 0) throw new Error("certificate inspection failed");
      if (!chain || chain.code !== 0) throw new Error("certificate chain verification failed");
      workflowResult.textContent = "TLS readiness passed: key match, certificate fields inspected, chain verified.";
      append("TLS readiness passed: key match, certificate fields inspected, chain verified.");
    } catch (error) {
      workflowResult.className = "workflow-result error";
      workflowResult.textContent = `TLS readiness failed: ${error instanceof Error ? error.message : String(error)}`;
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
    append(options.display || redactSecrets(line), "command");
    let tokens;
    try {
      tokens = tokenize(line);
    } catch (error) {
      append(`error: ${error instanceof Error ? error.message : String(error)}`);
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
        append(`No such file: ${tokens[1] || "(missing)"}`);
        return;
      }
      append(new TextDecoder().decode(files.get(name)));
      return;
    }
    if (command === "rm") {
      const name = safeName(tokens[1]);
      if (!name || !files.delete(name)) {
        append(`No such file: ${tokens[1] || "(missing)"}`);
      } else {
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
      resetWorkspace(false);
      return;
    }
    return openSSL(tokens, options);
  }

  function resetWorkspace(confirmFirst) {
    if (confirmFirst && !window.confirm("Remove all files and clear terminal output?")) return;
    files.clear();
    history.length = 0;
    historyIndex = 0;
    passwordInput.value = "";
    terminal.textContent = "";
    workflowResult.textContent = "";
    workflowResult.className = "workflow-result";
    renderFiles();
    append("Removed all files and cleared the terminal.");
    focusCommand();
  }

  async function submit(line) {
    if (running) return;
    const value = line ?? input.value;
    input.value = "";
    if (value.trim()) {
      history.push(redactSecrets(value.trim()));
      historyIndex = history.length;
    }
    try {
      await runLine(value);
    } finally {
      if (!running) focusCommand();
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

  for (const button of workflowButtons) {
    button.addEventListener("click", () => void runWorkflow(button.dataset.workflow));
  }
  for (const select of mapSelects) {
    select.addEventListener("change", () => void applyMapping(select));
  }

  uploadButton.addEventListener("click", () => fileInput.click());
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
  downloadButton.addEventListener("click", () => {
    if (files.size === 1) downloadFile([...files.keys()][0]);
    else append("Usage: download FILE");
  });
  resetButton.addEventListener("click", () => resetWorkspace(true));

  copyLogButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(terminal.textContent || "");
      status.textContent = "log copied";
    } catch {
      append("Clipboard access was denied. Select the output and copy it manually.", "error");
    }
  });

  downloadLogButton.addEventListener("click", () => {
    const blob = new Blob([terminal.textContent || ""], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "openssl-console.log";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  let installPrompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    installButton.hidden = false;
  });
  installButton.addEventListener("click", async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    installButton.hidden = true;
  });

  fileInput.addEventListener("change", async () => {
    await handleFiles(fileInput.files);
    fileInput.value = "";
  });

  window.addEventListener("unhandledrejection", (event) => {
    append(`error: ${event.reason instanceof Error ? event.reason.message : String(event.reason)}`);
  });

  if ("serviceWorker" in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || refreshing) return;
      if (files.size > 0) {
        status.textContent = "update ready · reload to apply";
        append("A new version is ready. Reload when you are ready; this clears the current files.");
        return;
      }
      refreshing = true;
      window.location.reload();
    });
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then(async (registration) => {
      registration.update().catch(() => {});
      await navigator.serviceWorker.ready;
      offlineStatus.textContent = "Offline ready · OpenSSL 3.5.10";
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") registration.update().catch(() => {});
      });
    }).catch(() => {
      offlineStatus.textContent = "Offline cache unavailable";
    });
  }

  window.addEventListener("online", () => {
    if (offlineStatus.textContent.includes("Offline ready")) offlineStatus.textContent = "Online · offline ready";
  });
  window.addEventListener("offline", () => {
    if (offlineStatus.textContent.includes("ready")) offlineStatus.textContent = "Offline ready";
  });

  writeLocalFile("message.txt", new TextEncoder().encode("hello from openssl-wasm\n"));
  renderFiles();
  append("OpenSSL 3.5.10 LTS command console.");
  append("Type `help` for commands. Files stay in this tab; refreshing clears them.");
  window.__CONSOLE_READY__ = true;
  window.__CONSOLE_RUN__ = runLine;
  window.__CONSOLE_WORKFLOW__ = runWorkflow;
  window.__CONSOLE_INSPECT__ = inspectFile;
  focusCommand();
})();
