import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const packageJson = JSON.parse(fs.readFileSync(path.join(here, "..", "package.json"), "utf8"));
const target = path.resolve(
  process.argv[2] || path.join(here, "..", packageJson.main),
);
const imported = await import(pathToFileURL(target).href);
const opensslWASM = imported.default ?? imported;
const stdout = [];
const stderr = [];
const module = await opensslWASM({
  print: (text) => stdout.push(text),
  printErr: (text) => stderr.push(text),
});

const code = module.callMain(["version"]);
const text = stdout.join("\n").trim();
const expected = process.env.OPENSSL_EXPECTED_VERSION || "";
const prefix = `OpenSSL ${expected}`;
const versionOk = expected
  ? text.startsWith(prefix) && !/[0-9]/.test(text.charAt(prefix.length))
  : /OpenSSL\s+\d+\.\d+\.\d+/.test(text);
if (code !== 0 || !versionOk) {
  console.error(`ESM import failed: exit ${code}${text ? `: ${text}` : ""}${stderr.join("\n")}`);
  process.exit(1);
}

console.log(`ESM import passed: ${text}`);
