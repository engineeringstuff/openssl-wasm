"use strict";

(function () {
  const output = document.getElementById("output");
  const base = window.OPENSSL_ARTIFACT_BASE;
  const result = { ok: false, checks: [] };

  function record(name, ok, detail) {
    result.checks.push({ name, ok: Boolean(ok), detail: detail || "" });
    output.textContent = result.checks
      .map((check) => `${check.ok ? "PASS" : "FAIL"} ${check.name}${check.detail ? `: ${check.detail}` : ""}`)
      .join("\n");
  }

  async function run(args, setup) {
    const stdout = [];
    const stderr = [];
    const module = await window.Module({
      locateFile: (file) => base + file,
      print: (text) => stdout.push(text),
      printErr: (text) => stderr.push(text),
    });
    if (setup) setup(module);
    let code;
    try {
      code = module.callMain(args);
    } catch (error) {
      return { code: null, stdout: stdout.join("\n"), stderr: stderr.join("\n"), error };
    }
    return { code, stdout: stdout.join("\n"), stderr: stderr.join("\n"), module };
  }

  function runWorker() {
    return new Promise((resolve) => {
      const worker = new Worker(`./worker.js?base=${encodeURIComponent(base)}`);
      const timer = setTimeout(() => {
        worker.terminate();
        resolve({ ok: false, detail: "worker timed out" });
      }, 60000);
      worker.onmessage = (event) => {
        clearTimeout(timer);
        worker.terminate();
        resolve(event.data);
      };
      worker.onerror = (event) => {
        clearTimeout(timer);
        worker.terminate();
        resolve({ ok: false, detail: event.message || "worker error" });
      };
    });
  }

  (async () => {
    try {
      const version = await run(["version"]);
      record("version", version.code === 0 && /OpenSSL\s+\d+\.\d+\.\d+/.test(version.stdout), version.stdout.trim());

      const message = "hello from openssl-wasm";
      const digest = await run(
        ["dgst", "-sha256", "/message.txt"],
        (module) => module.FS.writeFile("/message.txt", message),
      );
      record(
        "digest",
        digest.code === 0 && digest.stdout.includes("d327084dec4aeafe97fb692cfdb68a1e47012497dd0b1123b4453344f01793e5"),
        digest.stdout.trim(),
      );

      const worker = await runWorker();
      record("web worker", worker.ok, worker.detail || "");
      result.ok = result.checks.every((check) => check.ok);
    } catch (error) {
      record("example", false, error instanceof Error ? error.message : String(error));
    }
    window.__EXAMPLE_RESULT__ = result;
  })();
})();
