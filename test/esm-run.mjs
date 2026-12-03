import opensslWASM from "../bin/openssl-3.1.1/openssl.js";

const stdout = [];
const stderr = [];
const module = await opensslWASM({
  print: (text) => stdout.push(text),
  printErr: (text) => stderr.push(text),
});

const code = module.callMain(["version"]);
const text = stdout.join("\n").trim();
if (code !== 0 || !text.includes("3.1.1")) {
  console.error(`ESM import failed: exit ${code}${text ? `: ${text}` : ""}${stderr.join("\n")}`);
  process.exit(1);
}

console.log(`ESM import passed: ${text}`);
