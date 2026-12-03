"use strict";

(function () {
  const BASE = "/bin/openssl-3.1.1/";
  const output = document.getElementById("output");
  const result = { ok: false, checks: [], errors: [] };

  function record(name, ok, detail) {
    result.checks.push({ name, ok: Boolean(ok), detail: detail || "" });
    if (!ok) {
      result.errors.push(`${name}: ${detail || "failed"}`);
    }
    output.textContent = result.checks
      .map((check) => `${check.ok ? "PASS" : "FAIL"} ${check.name}${check.detail ? `: ${check.detail}` : ""}`)
      .join("\n");
  }

  function assert(condition, message) {
    if (!condition) {
      throw new Error(message);
    }
  }

  async function loadModule() {
    const stdout = [];
    const stderr = [];
    const module = await window.Module({
      locateFile: (file) => BASE + file,
      print: (text) => stdout.push(text),
      printErr: (text) => stderr.push(text),
    });
    return { module, stdout, stderr };
  }

  async function run(args, setup) {
    const instance = await loadModule();
    if (setup) {
      setup(instance.module);
    }

    let code;
    try {
      code = instance.module.callMain(args);
    } catch (error) {
      return {
        code: null,
        stdout: instance.stdout.join("\n"),
        stderr: instance.stderr.join("\n"),
        error: error instanceof Error ? error.message : String(error),
      };
    }

    return {
      code,
      stdout: instance.stdout.join("\n"),
      stderr: instance.stderr.join("\n"),
      module: instance.module,
    };
  }

  function fileSize(module, file) {
    const entry = module.FS.analyzePath(file);
    return entry.exists ? module.FS.stat(file).size : -1;
  }

  function textFile(module, file) {
    return new TextDecoder().decode(module.FS.readFile(file));
  }

  async function checkRun(name, args, verify, setup) {
    try {
      const runResult = await run(args, setup);
      if (runResult.code !== 0) {
        record(name, false, `exit ${runResult.code}: ${runResult.stderr || runResult.error || ""}`);
        return null;
      }
      verify(runResult);
      record(name, true);
      return runResult;
    } catch (error) {
      record(name, false, error instanceof Error ? error.message : String(error));
      return null;
    }
  }

  async function runWorker() {
    return new Promise((resolve) => {
      const worker = new Worker("/test/browser/worker.js");
      const timer = setTimeout(() => {
        worker.terminate();
        resolve({ ok: false, error: "worker timed out" });
      }, 60000);

      worker.onmessage = (event) => {
        clearTimeout(timer);
        worker.terminate();
        resolve(event.data);
      };

      worker.onerror = (event) => {
        clearTimeout(timer);
        worker.terminate();
        resolve({ ok: false, error: event.message || "worker error" });
      };
    });
  }

  (async () => {
    try {
      await checkRun("version", ["version"], (runResult) => {
        assert(runResult.stdout.includes("3.1.1"), `unexpected version: ${runResult.stdout}`);
      });
      record("locateFile", true, BASE);

      const message = "hello from openssl-wasm";
      const expectedDigest = "d327084dec4aeafe97fb692cfdb68a1e47012497dd0b1123b4453344f01793e5";

      await checkRun(
        "digest",
        ["dgst", "-sha256", "/message.txt"],
        (runResult) => {
          assert(runResult.stdout.includes(expectedDigest), `unexpected digest: ${runResult.stdout}`);
        },
        (module) => module.FS.writeFile("/message.txt", message),
      );

      let ciphertext;
      await checkRun(
        "encryption",
        ["enc", "-aes-256-cbc", "-pbkdf2", "-pass", "pass:test", "-in", "/message.txt", "-out", "/message.enc"],
        (runResult) => {
          assert(fileSize(runResult.module, "/message.enc") > 0, "encrypted file was not created");
          ciphertext = runResult.module.FS.readFile("/message.enc");
        },
        (module) => module.FS.writeFile("/message.txt", message),
      );

      await checkRun(
        "decryption",
        ["enc", "-d", "-aes-256-cbc", "-pbkdf2", "-pass", "pass:test", "-in", "/message.enc", "-out", "/message.dec"],
        (runResult) => {
          assert(textFile(runResult.module, "/message.dec") === message, "decrypted text mismatch");
        },
        (module) => {
          assert(ciphertext, "ciphertext was not produced");
          module.FS.writeFile("/message.enc", ciphertext);
        },
      );

      let rsaKey;
      await checkRun(
        "RSA key generation",
        ["genrsa", "-out", "/rsa.pem", "1024"],
        (runResult) => {
          assert(fileSize(runResult.module, "/rsa.pem") > 0, "RSA key was not created");
          rsaKey = runResult.module.FS.readFile("/rsa.pem");
        },
      );

      await checkRun(
        "RSA key validation",
        ["rsa", "-in", "/rsa.pem", "-check", "-noout"],
        () => {},
        (module) => {
          assert(rsaKey, "RSA key was not produced");
          module.FS.writeFile("/rsa.pem", rsaKey);
        },
      );

      let ecKey;
      await checkRun(
        "EC key generation",
        ["ecparam", "-name", "prime256v1", "-genkey", "-out", "/ec.pem"],
        (runResult) => {
          assert(fileSize(runResult.module, "/ec.pem") > 0, "EC key was not created");
          ecKey = runResult.module.FS.readFile("/ec.pem");
        },
      );

      await checkRun(
        "EC key validation",
        ["ec", "-in", "/ec.pem", "-check", "-noout"],
        () => {},
        (module) => {
          assert(ecKey, "EC key was not produced");
          module.FS.writeFile("/ec.pem", ecKey);
        },
      );

      const workerResult = await runWorker();
      record("web worker", workerResult.ok, workerResult.error || workerResult.detail || "");

      result.ok = result.checks.every((check) => check.ok);
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : String(error));
    } finally {
      window.__TEST_RESULT__ = result;
      output.textContent += `\n${result.ok ? "ALL PASS" : "FAILURES"}`;
    }
  })();
})();
