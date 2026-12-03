#!/usr/bin/env node
"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const packageJson = require(path.join(__dirname, "..", "package.json"));
const moduleDir = path.resolve(
  process.argv[2] || path.join(__dirname, "..", path.dirname(packageJson.main)),
);
const modulePath = path.join(moduleDir, "openssl.js");
const expectedVersion = process.env.OPENSSL_EXPECTED_VERSION || "";

let source;
try {
  source = fs.readFileSync(modulePath, "utf8");
} catch (error) {
  console.error(`Unable to read ${modulePath}:`, error);
  process.exit(2);
}

const modularized = /typeof\s+exports\s*===?\s*["']object["'][\s\S]{0,200}typeof\s+module\s*===?\s*["']object["'][\s\S]{0,200}module\.exports\s*=\s*Module/.test(source);
if (!modularized) {
  console.error(`FAIL module export: ${modulePath} is not modularized`);
  process.exit(2);
}

let factory;
try {
  factory = require(modulePath);
} catch (error) {
  console.error(`Unable to load ${modulePath}:`, error);
  process.exit(2);
}

let failures = 0;
let checks = 0;

function pass(name, detail) {
  checks += 1;
  console.log(detail ? `PASS ${name}: ${detail}` : `PASS ${name}`);
}

function skip(name, reason) {
  checks += 1;
  console.log(`SKIP ${name} (${reason})`);
}

function fail(name, detail) {
  checks += 1;
  failures += 1;
  console.error(`FAIL ${name}`);
  if (detail) {
    console.error(detail);
  }
}

function finish() {
  if (checks !== 15) {
    failures += 1;
    console.error(`expected 15 checks, ran ${checks}`);
  }
  if (failures > 0) {
    console.error(`${failures} smoke test(s) failed for ${moduleDir}`);
    process.exitCode = 1;
  } else {
    console.log(`All smoke tests passed for ${moduleDir}`);
  }
}

async function loadModule() {
  const stdout = [];
  const stderr = [];
  const module = await factory({
    print: (text) => stdout.push(text),
    printErr: (text) => stderr.push(text),
  });

  return { module, stdout, stderr };
}

function invoke(instance, args) {
  instance.stdout.length = 0;
  instance.stderr.length = 0;

  try {
    const code = instance.module.callMain(args);
    return {
      code,
      stdout: instance.stdout.join("\n"),
      stderr: instance.stderr.join("\n"),
    };
  } catch (error) {
    return {
      code: null,
      stdout: instance.stdout.join("\n"),
      stderr: instance.stderr.join("\n"),
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function checkCommand(name, args, verify, setup) {
  let instance;

  try {
    instance = await loadModule();
    if (setup) {
      setup(instance.module);
    }
  } catch (error) {
    fail(name, `unable to prepare module: ${error}`);
    return;
  }

  const result = invoke(instance, args);
  if (result.code !== 0) {
    fail(
      name,
      `exit code: ${result.code}\n${result.stderr || result.error || ""}`.trim(),
    );
    return;
  }

  try {
    verify(result, instance.module);
    pass(name);
  } catch (error) {
    fail(name, error instanceof Error ? error.message : String(error));
  }
}

function fileSize(module, file) {
  const entry = module.FS.analyzePath(file);
  return entry.exists ? module.FS.stat(file).size : -1;
}

async function detectVersion() {
  const instance = await loadModule();
  const result = invoke(instance, ["version", "-a"]);

  if (result.code !== 0) {
    throw new Error(
      `version exited with ${result.code}\n${result.stderr || result.error || ""}`.trim(),
    );
  }

  const match = result.stdout.match(/OpenSSL\s+(\d+)\.(\d+)\.(\d+)([^\s]*)/);
  if (!match) {
    throw new Error(`unable to parse version from: ${result.stdout}`);
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    suffix: match[4] || "",
    text: `${match[1]}.${match[2]}.${match[3]}${match[4] || ""}`,
    platform: (result.stdout.match(/platform:\s*(\S+)/) || [])[1] || "",
    config: instance.module.FS.analyzePath("/usr/local/ssl/openssl.cnf").exists,
  };
}

function versionMatchesExpected(actual, expected) {
  const escaped = expected.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped}([a-z].*|-.*)?$`).test(actual);
}

(async () => {
  let version;
  try {
    version = await detectVersion();
  } catch (error) {
    fail("version", error instanceof Error ? error.message : String(error));
    finish();
    return;
  }

  if (expectedVersion && !/^\d+\.\d+\.\d+/.test(expectedVersion)) {
    fail("expected version", `invalid expected version: ${expectedVersion}`);
  } else if (expectedVersion && !versionMatchesExpected(version.text, expectedVersion)) {
    fail("version", `expected ${expectedVersion}, got ${version.text}`);
  } else {
    pass("version", version.text);
  }

  if (version.platform === "linux-generic32") {
    pass("platform", version.platform);
  } else {
    fail("platform", `expected linux-generic32, got ${version.platform || "unknown"}`);
  }

  if (version.config) {
    pass("embedded config");
  } else {
    fail("embedded config", "/usr/local/ssl/openssl.cnf is missing");
  }

  const supportsPbkdf2 =
    version.major > 1 || (version.major === 1 && version.minor >= 1);

  if (version.major >= 3) {
    await checkCommand("providers", ["list", "-providers"], (result) => {
      assert(
        result.stdout.includes("default"),
        `default provider missing: ${result.stdout}`,
      );
    });
  } else {
    skip("providers", "OpenSSL 3.x only");
  }

  await checkCommand("random", ["rand", "-hex", "8"], (result) => {
    assert(
      /^[0-9a-f]{16}$/.test(result.stdout.trim()),
      `unexpected random output: ${result.stdout}`,
    );
  });

  const message = "hello from openssl-wasm";
  await checkCommand(
    "digest",
    ["dgst", "-sha256", "/message.txt"],
    (result) => {
      const expected = crypto
        .createHash("sha256")
        .update(message)
        .digest("hex");
      assert(
        result.stdout.includes(expected),
        `expected ${expected}, got ${result.stdout}`,
      );
    },
    (module) => module.FS.writeFile("/message.txt", message),
  );

  const encArgs = ["enc", "-aes-256-cbc"];
  if (supportsPbkdf2) {
    encArgs.push("-pbkdf2");
  }
  encArgs.push(
    "-pass",
    "pass:test",
    "-in",
    "/message.txt",
    "-out",
    "/message.enc",
  );

  let ciphertext;
  await checkCommand(
    "symmetric encryption",
    encArgs,
    (_result, module) => {
      assert(
        fileSize(module, "/message.enc") > 0,
        "encrypted file was not created",
      );
      ciphertext = module.FS.readFile("/message.enc");
    },
    (module) => module.FS.writeFile("/message.txt", message),
  );

  const decArgs = ["enc", "-d", "-aes-256-cbc"];
  if (supportsPbkdf2) {
    decArgs.push("-pbkdf2");
  }
  decArgs.push(
    "-pass",
    "pass:test",
    "-in",
    "/message.enc",
    "-out",
    "/message.dec",
  );

  await checkCommand(
    "symmetric decryption",
    decArgs,
    (_result, module) => {
      const decrypted = module.FS.readFile("/message.dec", {
        encoding: "utf8",
      });
      assert(
        decrypted === message,
        `decrypted text mismatch: ${JSON.stringify(decrypted)}`,
      );
    },
    (module) => {
      assert(ciphertext, "ciphertext was not produced");
      module.FS.writeFile("/message.enc", ciphertext);
    },
  );

  let rsaKey;
  await checkCommand(
    "RSA key generation",
    ["genrsa", "-out", "/rsa.pem", "1024"],
    (_result, module) => {
      assert(fileSize(module, "/rsa.pem") > 0, "RSA key file was not created");
      rsaKey = module.FS.readFile("/rsa.pem");
    },
  );

  await checkCommand(
    "RSA key validation",
    ["rsa", "-in", "/rsa.pem", "-check", "-noout"],
    () => {},
    (module) => {
      assert(rsaKey, "RSA key was not produced");
      module.FS.writeFile("/rsa.pem", rsaKey);
    },
  );

  let ecKey;
  await checkCommand(
    "EC key generation",
    ["ecparam", "-name", "prime256v1", "-genkey", "-out", "/ec.pem"],
    (_result, module) => {
      assert(fileSize(module, "/ec.pem") > 0, "EC key file was not created");
      ecKey = module.FS.readFile("/ec.pem");
    },
  );

  await checkCommand(
    "EC key validation",
    ["ec", "-in", "/ec.pem", "-check", "-noout"],
    () => {},
    (module) => {
      assert(ecKey, "EC key was not produced");
      module.FS.writeFile("/ec.pem", ecKey);
    },
  );

  let keyPem;
  let certPem;
  await checkCommand(
    "self-signed certificate",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:1024",
      "-nodes",
      "-keyout",
      "/key.pem",
      "-out",
      "/cert.pem",
      "-subj",
      "/CN=openssl-wasm",
      "-days",
      "1",
    ],
    (_result, module) => {
      assert(fileSize(module, "/key.pem") > 0, "private key was not created");
      assert(fileSize(module, "/cert.pem") > 0, "certificate was not created");
      keyPem = module.FS.readFile("/key.pem");
      certPem = module.FS.readFile("/cert.pem");
    },
  );

  await checkCommand(
    "certificate subject",
    ["x509", "-in", "/cert.pem", "-noout", "-subject"],
    (result) => {
      assert(
        /CN\s*=\s*openssl-wasm/.test(result.stdout),
        `unexpected certificate subject: ${result.stdout}`,
      );
    },
    (module) => {
      assert(certPem, "certificate was not produced");
      module.FS.writeFile("/cert.pem", certPem);
    },
  );

  await checkCommand(
    "certificate key validation",
    ["rsa", "-in", "/key.pem", "-check", "-noout"],
    () => {},
    (module) => {
      assert(keyPem, "certificate private key was not produced");
      module.FS.writeFile("/key.pem", keyPem);
    },
  );

  finish();
})();
