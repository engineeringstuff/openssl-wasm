import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const packageJson = JSON.parse(fs.readFileSync(path.join(here, "..", "package.json"), "utf8"));
const target = path.resolve(
  process.argv[2] || path.join(here, "..", packageJson.main),
);
function expectedVersionForRef(ref) {
  let match = ref.match(/^openssl-([0-9]+\.[0-9]+\.[0-9]+)$/);
  if (match) return match[1];
  match = ref.match(/^OpenSSL_([0-9]+)_([0-9]+)_([0-9]+)-stable$/);
  if (match) return `${match[1]}.${match[2]}.${match[3]}`;
  match = ref.match(/^OpenSSL_([0-9]+)_([0-9]+)_([0-9]+)([a-z]+)$/);
  if (match) return `${match[1]}.${match[2]}.${match[3]}${match[4]}`;
  return "";
}
let expected = process.env.OPENSSL_EXPECTED_VERSION || "";
if (!expected) {
  const buildJson = path.join(path.dirname(target), "build.json");
  if (fs.existsSync(buildJson)) {
    expected = expectedVersionForRef(JSON.parse(fs.readFileSync(buildJson, "utf8")).ref || "");
  }
}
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
const prefix = `OpenSSL ${expected}`;
const versionOk = expected
  ? text.startsWith(prefix) && !/[0-9]/.test(text.charAt(prefix.length))
  : /OpenSSL\s+\d+\.\d+\.\d+/.test(text);
if (code !== 0 || !versionOk) {
  console.error(`ESM import failed: exit ${code}${text ? `: ${text}` : ""}${stderr.join("\n")}`);
  process.exit(1);
}

console.log(`ESM import passed: ${text}`);
